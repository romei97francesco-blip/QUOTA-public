#!/usr/bin/env bash
# Deploy di Quota sul VPS della tailnet.
# Uso: QUOTA_DEPLOY_HOST=server-esempio npm run deploy
# Override: QUOTA_DEPLOY_HOST=... QUOTA_DEPLOY_DIR=... npm run deploy
#
# Prove locali (nessun accesso remoto):
#   QUOTA_DEPLOY_LOCAL_DIR=/tmp/quota-deploy QUOTA_DEPLOY_DRY_RUN=1 bash deploy/deploy.sh
set -euo pipefail

HOST="${QUOTA_DEPLOY_HOST:-}"
REMOTE_DIR="${QUOTA_DEPLOY_DIR:-/opt/quota}"
REMOTE_PATH="/opt/node22/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
DRY_RUN="${QUOTA_DEPLOY_DRY_RUN:-0}"
LOCAL_DIR="${QUOTA_DEPLOY_LOCAL_DIR:-}"

if [ -z "$LOCAL_DIR" ]; then
  : "${QUOTA_DEPLOY_HOST:?Imposta QUOTA_DEPLOY_HOST con il tuo alias SSH}"
  if [[ ! "$HOST" =~ ^[a-zA-Z0-9][a-zA-Z0-9._-]*$ || ! "$REMOTE_DIR" =~ ^/[a-zA-Z0-9_-][a-zA-Z0-9_./-]*$ || "$REMOTE_DIR" == *..* ]]; then
    echo "Host o percorso di deploy non valido" >&2
    exit 1
  fi
fi

cd "$(dirname "$0")/.."

if [ "$DRY_RUN" = "1" ]; then
  echo "▸ Dry-run: salto typecheck e test"
else
  echo "▸ Verifiche locali (typecheck + test)"
  npm run typecheck
  npm test
fi

# Elenco esplicito dei soli file necessari. `--exclude '*'` finale esclude
# tutto il resto: database, copie di backup, file laterali SQLite (-wal/-shm),
# segreti, log, file di ambiente, dati, repository e dipendenze non partono mai.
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

RSYNC_FLAGS=(-az --delete)
if [ "$DRY_RUN" = "1" ]; then
  RSYNC_FLAGS+=(--dry-run --itemize-changes)
fi

if [ -n "$LOCAL_DIR" ]; then
  DEST="$LOCAL_DIR"
  mkdir -p "$DEST"
else
  DEST="deploy@$HOST:$REMOTE_DIR/"
fi

echo "▸ Sync sorgenti → $DEST"
rsync "${RSYNC_FLAGS[@]}" "${INCLUDES[@]}" ./ "$DEST"

if [ "$DRY_RUN" = "1" ] || [ -n "$LOCAL_DIR" ]; then
  echo "✓ Dry-run completato (nessun accesso remoto)"
  exit 0
fi

echo "▸ Install, build e restart sul VPS"
ssh "$HOST" "cd $REMOTE_DIR && env PATH=$REMOTE_PATH npm ci && env PATH=$REMOTE_PATH npm run build && sudo systemctl restart quota"

echo "▸ Verifica servizio"
ssh "$HOST" "systemctl is-active quota && ls -1 $REMOTE_DIR/web/dist/assets/index-*"

echo "✓ Deploy completato"
