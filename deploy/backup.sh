#!/bin/sh
# Backup consistente del database SQLite di Quota.
#
# - apre la sorgente in sola lettura;
# - copia con l'API .backup su un file temporaneo;
# - verifica integrità e schema atteso;
# - rinomina atomicamente solo dopo il successo;
# - ruota i backup solo dopo il successo, così le copie buone restano intatte
#   in caso di errore.
set -eu

DB="${DB_PATH:-/var/lib/quota/quota.db}"
DEST="${BACKUP_DIR:-/var/backups/quota}"
KEEP="${BACKUP_KEEP:-14}"

case "$KEEP" in
  ''|*[!0-9]*)
    echo "BACKUP_KEEP deve essere un intero positivo (ricevuto: $KEEP)" >&2
    exit 2
    ;;
esac
if [ "$KEEP" -le 0 ]; then
  echo "BACKUP_KEEP deve essere un intero positivo (ricevuto: $KEEP)" >&2
  exit 2
fi

if [ ! -f "$DB" ]; then
  echo "Database non trovato: $DB" >&2
  exit 3
fi

mkdir -p "$DEST"
STAMP="$(date +%Y%m%d-%H%M%S)"
TMP="$DEST/.quota-$STAMP.tmp.db"
OUT="$DEST/quota-$STAMP.db"

cleanup() {
  rm -f "$TMP"
}
trap cleanup EXIT HUP INT TERM

# Sorgente in sola lettura: il backup non deve mai modificare il DB attivo.
sqlite3 -readonly "$DB" ".backup '$TMP'"

INTEGRITY="$(sqlite3 "$TMP" 'PRAGMA integrity_check;')"
if [ "$INTEGRITY" != "ok" ]; then
  echo "Verifica di integrità fallita: $INTEGRITY" >&2
  exit 4
fi

TABLES="$(sqlite3 "$TMP" "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN ('users','groups','expenses','expense_shares','settlements','shopping_items');")"
if [ "$TABLES" -ne 6 ]; then
  echo "Schema inatteso: trovate $TABLES/6 tabelle attese" >&2
  exit 5
fi

# Rinomina atomica solo dopo integrità e schema verificati.
mv "$TMP" "$OUT"
trap - EXIT HUP INT TERM

# Rotazione solo dopo il successo: le copie buone restano intatte in caso d'errore.
ls -1t "$DEST"/quota-*.db 2>/dev/null | tail -n +"$((KEEP + 1))" | while IFS= read -r old; do
  rm -f "$old"
done

echo "backup ok: $OUT"
