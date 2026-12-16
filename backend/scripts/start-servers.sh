#!/usr/bin/env bash
# Start the Margin RAG servers (backend + frontend).
#
# Usage: ./backend/scripts/start-servers.sh
#
# Starts:
#   - FastAPI backend on http://localhost:8000
#   - Vite frontend dev server on http://localhost:4300 (proxies /api to :8000)
#
# Idempotent: a server is only started when it is neither tracked by a live
# PID file nor already listening on its port.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FRONTEND_DIR="$ROOT_DIR/../frontend"

BACKEND_LOG="/tmp/margin-backend.log"
FRONTEND_LOG="/tmp/margin-frontend.log"
BACKEND_PID_FILE="/tmp/margin-backend.pid"
FRONTEND_PID_FILE="/tmp/margin-frontend.pid"

BACKEND_PORT=8000
FRONTEND_PORT=4300

# True when the PID file points at a live process whose command line matches
# `pattern` (guards against stale PID files reused by unrelated processes).
pid_matches() {
  local pid_file="$1" pattern="$2" pid
  [[ -f "$pid_file" ]] || return 1
  pid="$(cat "$pid_file" 2>/dev/null || true)"
  [[ -n "$pid" ]] || return 1
  kill -0 "$pid" 2>/dev/null || return 1
  ps -o args= -p "$pid" 2>/dev/null | grep -Eq -- "$pattern"
}

# True when something is already listening on 127.0.0.1:<port>.
port_in_use() {
  (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null
}

echo "==> Checking if servers are already running..."

if pid_matches "$BACKEND_PID_FILE" "uvicorn app.main:app"; then
  echo "Backend already running (PID $(cat "$BACKEND_PID_FILE"))."
elif port_in_use "$BACKEND_PORT"; then
  echo "Backend port $BACKEND_PORT is already in use; not starting a second instance."
  echo "   No matching PID file at $BACKEND_PID_FILE — stop it manually or via stop-servers.sh."
else
  echo "==> Starting backend on http://localhost:$BACKEND_PORT ..."
  cd "$ROOT_DIR"
  nohup python3 -m uvicorn app.main:app --host 127.0.0.1 --port "$BACKEND_PORT" > "$BACKEND_LOG" 2>&1 &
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

if pid_matches "$FRONTEND_PID_FILE" "npm run dev|vite"; then
  echo "Frontend already running (PID $(cat "$FRONTEND_PID_FILE"))."
elif port_in_use "$FRONTEND_PORT"; then
  echo "Frontend port $FRONTEND_PORT is already in use; not starting a second instance."
  echo "   No matching PID file at $FRONTEND_PID_FILE — stop it manually or via stop-servers.sh."
else
  echo "==> Starting frontend on http://localhost:$FRONTEND_PORT ..."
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
echo "   Backend:  http://localhost:$BACKEND_PORT"
echo "   Frontend: http://localhost:$FRONTEND_PORT"
echo ""
echo "   Stop:     ./backend/scripts/stop-servers.sh"
echo "   Logs:     $BACKEND_LOG  $FRONTEND_LOG"
