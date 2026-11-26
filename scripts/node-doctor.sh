#!/usr/bin/env bash
# minerva doctor: checks a running node (chain id, Minerva fork activations,
# system contracts, genesis hash, head age, clock, peers, disk).
#   pnpm node:doctor                      # local devnet defaults
#   MINERVA_NETWORK=minerva-testnet MINERVA_RPC_URL=http://host:8545 pnpm node:doctor
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NETWORK="${MINERVA_NETWORK:-${MINERVA_NETWORK_PROFILE:-minerva-devnet}}"
RPC_URL="${MINERVA_RPC_URL:-http://127.0.0.1:8545}"
GENESIS="${MINERVA_GENESIS:-$ROOT_DIR/clients/minerva-node/config/$NETWORK/genesis.json}"
DATA_DIR="${MINERVA_DATA_DIR:-$ROOT_DIR/data/$NETWORK}"
GETH="${MINERVA_GETH_BIN:-$ROOT_DIR/build/bin/minerva-geth}"

if [[ ! -x "$GETH" ]]; then
  echo "[minerva-doctor] node binary missing: $GETH (run: bash scripts/coregeth-build.sh)" >&2
  exit 1
fi

args=(doctor --rpc "$RPC_URL" --network "$NETWORK")
[[ -f "$GENESIS" ]] && args+=(--genesis "$GENESIS")
[[ -d "$DATA_DIR" ]] && args+=(--datadir "$DATA_DIR")
[[ "${MINERVA_DOCTOR_JSON:-0}" == "1" ]] && args+=(--json)

exec "$GETH" "${args[@]}" "$@"
