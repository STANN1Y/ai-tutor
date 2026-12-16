#!/usr/bin/env bash
# Stop the Margin RAG servers (backend + frontend).
#
# Usage: ./backend/scripts/stop-servers.sh
#
# Stops the processes tracked by /tmp/margin-*.pid (after checking the PID
# still belongs to this app), then sweeps any leftover listeners on the
# backend/frontend ports for this checkout.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

BACKEND_PID_FILE="/tmp/margin-backend.pid"
FRONTEND_PID_FILE="/tmp/margin-frontend.pid"

BACKEND_PORT=8000
FRONTEND_PORT=4300

# Send SIGTERM to a process and all of its descendants (npm -> sh -> vite).
kill_tree() {
  local pid="$1" child
  for child in $(pgrep -P "$pid" 2>/dev/null || true); do
    kill_tree "$child"
  done
  kill "$pid" 2>/dev/null || true
}

stop_if_running() {
  local pid_file="$1" name="$2" pattern="$3" pid

  if [[ ! -f "$pid_file" ]]; then
    echo "No $name PID file found ($pid_file)."
    return
  fi

  pid="$(cat "$pid_file" 2>/dev/null || true)"

  if [[ -z "$pid" ]] || ! kill -0 "$pid" 2>/dev/null; then
    echo "$name (PID ${pid:-?}) is not running."
    rm -f "$pid_file"
    return
  fi

  # Refuse to kill a PID that no longer looks like this service (stale PID
  # file reused by an unrelated process).
  if [[ -n "$pattern" ]] && ! ps -o args= -p "$pid" 2>/dev/null | grep -Eq -- "$pattern"; then
    echo "$name (PID $pid) does not look like '$pattern'; leaving it alone."
    rm -f "$pid_file"
    return
  fi

  echo "==> Stopping $name (PID $pid)..."
  kill_tree "$pid"
  for _ in $(seq 1 10); do
    if ! kill -0 "$pid" 2>/dev/null; then
      echo "   $name stopped."
      rm -f "$pid_file"
      return
    fi
    sleep 1
  done

  echo "   $name did not stop gracefully, forcing..."
  kill -9 "$pid" 2>/dev/null || true
  rm -f "$pid_file"
}

# PIDs listening on a TCP port (best-effort; uses whichever tool exists).
pids_on_port() {
  local port="$1"
  if command -v ss > /dev/null 2>&1; then
    ss -ltnp 2>/dev/null | awk -v p=":$port" '$4 ~ (p "$")' \
      | grep -oE 'pid=[0-9]+' | cut -d= -f2 | sort -u || true
  elif command -v lsof > /dev/null 2>&1; then
    lsof -tiTCP:"$port" -sTCP:LISTEN 2>/dev/null | sort -u || true
  elif command -v fuser > /dev/null 2>&1; then
    fuser "$port/tcp" 2>/dev/null | tr ' ' '\n' | grep -E '^[0-9]+$' | sort -u || true
  fi
  return 0
}

stop_if_running "$BACKEND_PID_FILE" "backend" "uvicorn app.main:app"
stop_if_running "$FRONTEND_PID_FILE" "frontend" "npm run dev|vite"

# Fallback: kill whatever is still listening on the expected ports. This is
# scoped by port (not by command-line text), so it can never match this
# script or unrelated processes.
for port in "$BACKEND_PORT" "$FRONTEND_PORT"; do
  for pid in $(pids_on_port "$port"); do
    echo "==> Killing leftover listener on port $port (PID $pid)..."
    kill "$pid" 2>/dev/null || true
  done
done

echo ""
echo "==> All servers stopped."
