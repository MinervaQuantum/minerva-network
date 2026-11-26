#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
NETWORK="${MINERVA_NETWORK:-${MINERVA_NETWORK_PROFILE:-minerva-devnet}}"
DATA_DIR="${MINERVA_DATA_DIR:-$ROOT_DIR/data/$NETWORK}"
DEPLOYMENTS_DIR="${MINERVA_DEPLOYMENTS_DIR:-$ROOT_DIR/contracts/deployments/$NETWORK}"

bash "$ROOT_DIR/scripts/devnet/stop.sh"
rm -rf "$DATA_DIR"
echo "[minerva-$NETWORK] removed $DATA_DIR"
rm -rf "$DEPLOYMENTS_DIR"
echo "[minerva-$NETWORK] removed $DEPLOYMENTS_DIR"
