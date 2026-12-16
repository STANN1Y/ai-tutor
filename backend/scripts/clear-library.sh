#!/usr/bin/env bash
# Clear the Margin RAG library: delete the SQLite database, Chroma vector
# indexes, and processed Markdown files. This wipes ALL courses, sources,
# sections, and turns.
#
# Usage:
#   ./backend/scripts/clear-library.sh --confirm
#
# Without --confirm, the script only prints what would be deleted.
#
# Paths are resolved from the backend config (`.env` + environment) so a
# custom DB_PATH / DATA_ROOT / CHROMA_ROOT is honored; they fall back to the
# defaults under backend/ when the app config cannot be imported.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

CONFIRM=false
case "${1:-}" in
  --confirm) CONFIRM=true ;;
  -h | --help)
    echo "Usage: $0 [--confirm]"
    echo "  --confirm  Actually delete (default is a dry run)."
    exit 0
    ;;
esac

# Resolve a setting from the backend config; relative values are resolved
# against the backend root.
resolve_setting() {
  local name="$1" default="$2" value=""
  value="$(cd "$ROOT_DIR" && python3 -c \
    "from app.config import settings; print(getattr(settings, '$name'))" 2>/dev/null || true)"
  [[ -n "$value" ]] || value="$default"
  if [[ "$value" = /* ]]; then
    printf '%s\n' "$value"
  else
    printf '%s\n' "$ROOT_DIR/$value"
  fi
}

DB_PATH="$(resolve_setting DB_PATH state.db)"
CHROMA_ROOT="$(resolve_setting CHROMA_ROOT chroma_db)"
DATA_ROOT="$(resolve_setting DATA_ROOT processed_md)"
RAW_MATERIALS="$ROOT_DIR/raw_materials"

echo "==> Margin Library Clear"
echo ""
echo "   Backend root: $ROOT_DIR"
echo "   SQLite DB:    $DB_PATH"
echo "   Chroma root:  $CHROMA_ROOT"
echo "   Processed MD: $DATA_ROOT"
echo ""

# Check what exists
exists=false
if [[ -f "$DB_PATH" || -f "$DB_PATH-wal" || -f "$DB_PATH-shm" ]]; then
  exists=true
  echo "   [EXISTS] SQLite DB ($DB_PATH)"
fi
if [[ -d "$CHROMA_ROOT" ]]; then
  exists=true
  echo "   [EXISTS] Chroma root ($CHROMA_ROOT)"
fi
if [[ -d "$DATA_ROOT" ]]; then
  exists=true
  echo "   [EXISTS] Processed MD ($DATA_ROOT)"
fi

if ! $exists; then
  echo "   Nothing to clear — library is already empty."
  exit 0
fi

echo ""

if ! $CONFIRM; then
  echo "   DRY RUN: No files will be deleted."
  echo "   To actually delete, run: $0 --confirm"
  exit 0
fi

echo "   Deleting..."

deleted=0
if [[ -f "$DB_PATH" || -f "$DB_PATH-wal" || -f "$DB_PATH-shm" ]]; then
  rm -f "$DB_PATH" "$DB_PATH-wal" "$DB_PATH-shm"
  echo "   Deleted SQLite DB."
  deleted=$((deleted + 1))
fi
if [[ -d "$CHROMA_ROOT" ]]; then
  rm -rf "$CHROMA_ROOT"
  echo "   Deleted Chroma root."
  deleted=$((deleted + 1))
fi
if [[ -d "$DATA_ROOT" ]]; then
  rm -rf "$DATA_ROOT"
  echo "   Deleted Processed MD."
  deleted=$((deleted + 1))
fi

echo ""
echo "==> Cleared $deleted item(s). Library is empty."
if [[ -d "$RAW_MATERIALS" ]]; then
  echo "   Note: raw source files in $RAW_MATERIALS were kept."
fi
echo "   Restart the servers so the schema is recreated."
