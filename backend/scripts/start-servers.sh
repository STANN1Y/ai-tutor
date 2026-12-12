#!/usr/bin/env bash
# Start the Margin RAG servers (backend + frontend).
#
# Usage: ./backend/scripts/start-servers.sh
#
# Starts:
#   - FastAPI backend on http://localhost:8000
#   - Vite frontend dev server on http://localhost:4300 (proxies /api to :8000)

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FRONTEND_DIR="$ROOT_DIR/../frontend"

BACKEND_LOG="/tmp/margin-backend.log"
FRONTEND_LOG="/tmp/margin-frontend.log"
BACKEND_PID_FILE="/tmp/margin-backend.pid"
FRONTEND_PID_FILE="/tmp/margin-frontend.pid"

echo "==> Checking if servers are already running..."
if [[ -f "$BACKEND_PID_FILE" ]] && kill -0 "$(cat "$BACKEND_PID_FILE")" 2>/dev/null; then
  echo "Backend already running (PID $(cat "$BACKEND_PID_FILE"))."
else
  echo "==> Starting backend on http://localhost:8000 ..."
  cd "$ROOT_DIR"
  nohup python3 -m uvicorn app.main:app --host 127.0.0.1 --port 8000 > "$BACKEND_LOG" 2>&1 &
  echo $! > "$BACKEND_PID_FILE"
  sleep 3
  if kill -0 "$(cat "$BACKEND_PID_FILE")" 2>/dev/null; then
    echo "   Backend started (PID $(cat "$BACKEND_PID_FILE")). Log: $BACKEND_LOG"
  else
    echo "   ERROR: Backend failed to start. Check $BACKEND_LOG"
    tail -20 "$BACKEND_LOG" >&2
    exit 1
  fi
fi

if [[ -f "$FRONTEND_PID_FILE" ]] && kill -0 "$(cat "$FRONTEND_PID_FILE")" 2>/dev/null; then
  echo "Frontend already running (PID $(cat "$FRONTEND_PID_FILE"))."
else
  echo "==> Starting frontend on http://localhost:4300 ..."
  export PATH="/home/pc/.local/node/bin:$PATH"
  cd "$FRONTEND_DIR"
  VITE_ENABLE_MOCKS=false nohup npm run dev > "$FRONTEND_LOG" 2>&1 &
  echo $! > "$FRONTEND_PID_FILE"
  sleep 6
  if kill -0 "$(cat "$FRONTEND_PID_FILE")" 2>/dev/null; then
    echo "   Frontend started (PID $(cat "$FRONTEND_PID_FILE")). Log: $FRONTEND_LOG"
  else
    echo "   ERROR: Frontend failed to start. Check $FRONTEND_LOG"
    tail -20 "$FRONTEND_LOG" >&2
    exit 1
  fi
fi

echo ""
echo "==> Servers running:"
echo "   Backend:  http://localhost:8000"
echo "   Frontend: http://localhost:4300"
echo ""
echo "   Stop:     ./backend/scripts/stop-servers.sh"
echo "   Logs:     $BACKEND_LOG  $FRONTEND_LOG"
