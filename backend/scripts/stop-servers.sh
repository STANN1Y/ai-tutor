#!/usr/bin/env bash
# Stop the Margin RAG servers (backend + frontend).
#
# Usage: ./backend/scripts/stop-servers.sh

set -euo pipefail

BACKEND_PID_FILE="/tmp/margin-backend.pid"
FRONTEND_PID_FILE="/tmp/margin-frontend.pid"

stop_if_running() {
  local pid_file="$1"
  local name="$2"
  if [[ -f "$pid_file" ]]; then
    local pid
    pid="$(cat "$pid_file")"
    if kill -0 "$pid" 2>/dev/null; then
      echo "==> Stopping $name (PID $pid)..."
      kill "$pid" 2>/dev/null || true
      # Wait up to 10 seconds for graceful shutdown
      for i in $(seq 1 10); do
        if ! kill -0 "$pid" 2>/dev/null; then
          echo "   $name stopped."
          break
        fi
        sleep 1
      done
      if kill -0 "$pid" 2>/dev/null; then
        echo "   $name did not stop gracefully, forcing..."
        kill -9 "$pid" 2>/dev/null || true
      fi
    else
      echo "$name (PID $pid) is not running."
    fi
    rm -f "$pid_file"
  else
    echo "No $name PID file found ($pid_file)."
  fi
}

stop_if_running "$BACKEND_PID_FILE" "backend"
stop_if_running "$FRONTEND_PID_FILE" "frontend"

# Fallback: kill any remaining uvicorn/vite processes for this project
if pgrep -f "uvicorn app.main:app" > /dev/null 2>&1; then
  echo "==> Killing remaining backend processes..."
  pkill -f "uvicorn app.main:app" 2>/dev/null || true
fi
if pgrep -f "vite" > /dev/null 2>&1; then
  echo "==> Killing remaining frontend processes..."
  pkill -f "vite" 2>/dev/null || true
fi

echo ""
echo "==> All servers stopped."
