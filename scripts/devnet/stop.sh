#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
NETWORK="${MINERVA_NETWORK:-${MINERVA_NETWORK_PROFILE:-minerva-devnet}}"
DATA_DIR="${MINERVA_DATA_DIR:-$ROOT_DIR/data/$NETWORK}"
PID_FILE="$DATA_DIR/minerva-node.pid"

if [[ ! -f "$PID_FILE" ]]; then
  echo "[minerva-$NETWORK] no pid file"
  exit 0
fi

PID="$(cat "$PID_FILE")"
if kill -0 "$PID" >/dev/null 2>&1; then
  kill "$PID"
  echo "[minerva-$NETWORK] stopped pid $PID"
else
  echo "[minerva-$NETWORK] pid $PID is not running"
fi
rm -f "$PID_FILE"
