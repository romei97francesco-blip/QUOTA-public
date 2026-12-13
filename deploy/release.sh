#!/usr/bin/env bash
# Rilascio di Quota in una directory separata con promozione atomica e rollback.
#
# Il servizio attivo continua a usare la release corrente finché la nuova non è
# stata installata, compilata e verificata. Solo allora il symlink `current`
# viene sostituito con una rename atomica. Se qualcosa fallisce, la release
# incompleta viene rimossa e `current` resta invariato.
#
# Uso locale (simulazione, nessun accesso remoto):
#   QUOTA_RELEASE_ROOT=/tmp/quota-releases bash deploy/release.sh
#   QUOTA_RELEASE_ROOT=/tmp/quota-releases bash deploy/release.sh --rollback
#   QUOTA_RELEASE_ROOT=/tmp/quota-releases bash deploy/release.sh --status
#   QUOTA_RELEASE_ROOT=/tmp/quota-releases bash deploy/release.sh --check-db /path/db
#
# Variabili:
#   QUOTA_RELEASE_ROOT      radice con `releases/` e `current` (default /opt/quota)
#   QUOTA_RELEASE_SOURCE    sorgenti da copiare (default: radice del repo)
#   QUOTA_RELEASE_BUILD_CMD comando di build (default: npm ci && npm run build)
#   QUOTA_RELEASE_KEEP      release da conservare (default 5)
#   QUOTA_RELEASE_SKIP_BUILD=1  salta la build (solo per prove locali)
#
# Non esegue deploy remoti: la promozione avviene sulla directory indicata.
set -euo pipefail

ROOT="${QUOTA_RELEASE_ROOT:-/opt/quota}"
RELEASES="$ROOT/releases"
CURRENT="$ROOT/current"
KEEP="${QUOTA_RELEASE_KEEP:-5}"
SOURCE_DIR="${QUOTA_RELEASE_SOURCE:-$(cd "$(dirname "$0")/.." && pwd)}"
BUILD_CMD="${QUOTA_RELEASE_BUILD_CMD:-npm ci && npm run build}"

log() { printf '▸ %s\n' "$*"; }
fail() { printf '✗ %s\n' "$*" >&2; exit 1; }

# rename(2) atomico e portabile: sostituisce il symlink `current` in un colpo
# solo. GNU mv ha -T; su macOS usiamo os.replace di Python.
promote() {
  local target="$1"
  local tmp="$ROOT/.current.$$"
  ln -sfn "$target" "$tmp"
  if mv --version >/dev/null 2>&1; then
    mv -Tf "$tmp" "$CURRENT"
  else
    python3 - "$tmp" "$CURRENT" <<'PY'
import os, sys
os.replace(sys.argv[1], sys.argv[2])
PY
  fi
}

current_release() {
  [ -L "$CURRENT" ] || return 1
  readlink "$CURRENT"
}

list_releases() {
  [ -d "$RELEASES" ] || return 0
  # Più recenti prima.
  ls -1dt "$RELEASES"/*/ 2>/dev/null | sed 's:/$::'
}

verify_release() {
  local dir="$1"
  [ -f "$dir/web/dist/index.html" ] || { echo "manca web/dist/index.html"; return 1; }
  [ -f "$dir/web/dist/quick.html" ] || { echo "manca web/dist/quick.html"; return 1; }
  [ -f "$dir/server/dist/index.js" ] || { echo "manca server/dist/index.js"; return 1; }
  ls "$dir"/web/dist/assets/* >/dev/null 2>&1 || { echo "mancano gli asset hashati"; return 1; }
}

# Controllo di compatibilità del DB, separato dal rilascio del codice. Apre il
# database in sola lettura e verifica integrità e tabelle attese. Non modifica
# nulla e non viene mai eseguito su percorsi reali da questo script di prova.
check_db() {
  local db="$1"
  [ -f "$db" ] || fail "database non trovato: $db"
  command -v sqlite3 >/dev/null 2>&1 || fail "sqlite3 non disponibile per il controllo"
  local integrity
  integrity="$(sqlite3 "file:$db?mode=ro" 'PRAGMA integrity_check;')"
  [ "$integrity" = "ok" ] || fail "integrity_check: $integrity"
  local missing=""
  for table in users groups group_members expenses expense_shares settlements shopping_items activity; do
    local found
    found="$(sqlite3 "file:$db?mode=ro" "SELECT 1 FROM sqlite_master WHERE type='table' AND name='$table';")"
    [ "$found" = "1" ] || missing="$missing $table"
  done
  [ -z "$missing" ] || fail "tabelle mancanti:$missing"
  log "DB compatibile: $db"
}

case "${1:-}" in
  --status)
    if target="$(current_release)"; then
      log "Release corrente: $target"
    else
      log "Nessuna release promossa"
    fi
    exit 0
    ;;
  --check-db)
    [ $# -ge 2 ] || fail "uso: $0 --check-db <percorso>"
    check_db "$2"
    exit 0
    ;;
  --rollback)
    all=()
    while IFS= read -r line; do [ -n "$line" ] && all+=("$line"); done < <(list_releases)
    [ "${#all[@]}" -ge 1 ] || fail "nessuna release da cui tornare"
    current="$(current_release || true)"
    previous=""
    for release in "${all[@]}"; do
      if [ "$release" != "$current" ]; then
        previous="$release"
        break
      fi
    done
    [ -n "$previous" ] || fail "nessuna release precedente"
    verify_release "$previous" || fail "la release precedente non è valida"
    promote "$previous"
    log "Rollback a $previous"
    exit 0
    ;;
  "")
    ;;
  *)
    fail "opzione sconosciuta: $1"
    ;;
esac

mkdir -p "$RELEASES"
RELEASE_ID="$(date -u +%Y%m%dT%H%M%SZ)-$$"
RELEASE_DIR="$RELEASES/$RELEASE_ID"

cleanup_failed() {
  if [ -d "$RELEASE_DIR" ]; then
    rm -rf "$RELEASE_DIR"
  fi
}
trap cleanup_failed ERR

log "Nuova release: $RELEASE_DIR"
mkdir -p "$RELEASE_DIR"

# Copia esplicita dei soli sorgenti necessari (stessi filtri del deploy).
INCLUDES=(
  --include='package.json'
  --include='package-lock.json'
  --include='README.md'
  --include='server/'
  --include='server/package.json'
  --include='server/tsconfig.json'
  --include='server/src/***'
  --include='shared/'
  --include='shared/***'
  --include='web/'
  --include='web/package.json'
  --include='web/tsconfig.json'
  --include='web/vite.config.ts'
  --include='web/index.html'
  --include='web/src/***'
  --include='web/public/***'
  --include='deploy/***'
  --exclude='*'
)
rsync -a "${INCLUDES[@]}" "$SOURCE_DIR/" "$RELEASE_DIR/" || {
  cleanup_failed
  fail "copia dei sorgenti fallita"
}

if [ "${QUOTA_RELEASE_SKIP_BUILD:-0}" = "1" ]; then
  log "Build saltata (QUOTA_RELEASE_SKIP_BUILD=1)"
else
  log "Install e build nella release"
  if ! ( cd "$RELEASE_DIR" && eval "$BUILD_CMD" ); then
    cleanup_failed
    fail "build fallita: la release corrente resta attiva"
  fi
fi

log "Verifica della release"
if ! verify_release "$RELEASE_DIR"; then
  cleanup_failed
  fail "verifica fallita: la release corrente resta attiva"
fi

# Promozione atomica: da qui in poi il servizio usa la nuova release.
promote "$RELEASE_DIR"
trap - ERR
log "Promossa: $RELEASE_DIR"

# Rotazione: conserva le ultime KEEP release (inclusa quella corrente).
all=()
while IFS= read -r line; do [ -n "$line" ] && all+=("$line"); done < <(list_releases)
current="$(current_release || true)"
index=0
for release in "${all[@]}"; do
  index=$((index + 1))
  if [ "$index" -gt "$KEEP" ] && [ "$release" != "$current" ]; then
    rm -rf "$release"
    log "Rimossa release vecchia: $release"
  fi
done

log "Rilascio completato. Rollback: $0 --rollback"
