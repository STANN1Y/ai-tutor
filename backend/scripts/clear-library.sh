#!/usr/bin/env bash
# Clear the Margin RAG library: delete the SQLite database, Chroma vector
# indexes, and processed Markdown files. This wipes ALL courses, sources,
# sections, and turns.
#
# Usage:
#   ./backend/scripts/clear-library.sh --confirm
#
# Without --confirm, the script only prints what would be deleted.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

CONFIRM=false
if [[ "${1:-}" == "--confirm" ]]; then
  CONFIRM=true
fi

# Resolve paths relative to backend/
DB_PATH="$ROOT_DIR/state.db"
CHROMA_ROOT="$ROOT_DIR/chroma_db"
DATA_ROOT="$ROOT_DIR/processed_md"

echo "==> Margin Library Clear"
echo ""
echo "   Backend root: $ROOT_DIR"
echo "   SQLite DB:    $DB_PATH"
echo "   Chroma root:  $CHROMA_ROOT"
echo "   Processed MD: $DATA_ROOT"
echo ""

# Check what exists
exists=false
if [[ -f "$DB_PATH" ]]; then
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
if [[ -f "$DB_PATH" ]]; then
  rm -f "$DB_PATH"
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
echo "   Restart the servers to re-seed (if you have a seed script)."
