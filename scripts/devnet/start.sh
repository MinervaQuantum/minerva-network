#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
NETWORK="${MINERVA_NETWORK:-${MINERVA_NETWORK_PROFILE:-minerva-devnet}}"
DATA_DIR="${MINERVA_DATA_DIR:-$ROOT_DIR/data/$NETWORK}"
LOG_DIR="$ROOT_DIR/logs"
GENESIS="${MINERVA_GENESIS_FILE:-$ROOT_DIR/clients/minerva-node/config/$NETWORK/genesis.json}"
PID_FILE="$DATA_DIR/minerva-node.pid"
LOCAL_BIN="$ROOT_DIR/build/bin/minerva-geth"
BIN="${MINERVA_COREGETH_BIN:-}"

case "$NETWORK" in
  minerva-devnet) CHAIN_ID="${MINERVA_NETWORK_ID:-77137}" ;;
  minerva-testnet) CHAIN_ID="${MINERVA_NETWORK_ID:-77138}" ;;
  minerva-mainnet) CHAIN_ID="${MINERVA_NETWORK_ID:-77139}" ;;
  devnet) CHAIN_ID="${MINERVA_NETWORK_ID:-77137}" ;;
  testnet) CHAIN_ID="${MINERVA_NETWORK_ID:-77138}" ;;
  mainnet) CHAIN_ID="${MINERVA_NETWORK_ID:-77139}" ;;
  *)
    echo "[minerva-node] unsupported MINERVA_NETWORK=$NETWORK. Use minerva-devnet, minerva-testnet, minerva-mainnet (or legacy devnet, testnet, mainnet)." >&2
    exit 1
    ;;
esac

if [[ -z "$BIN" ]]; then
  if [[ -x "$LOCAL_BIN" ]]; then
    BIN="$LOCAL_BIN"
  elif command -v core-geth >/dev/null 2>&1; then
    BIN="core-geth"
  elif [[ "${MINERVA_ALLOW_STOCK_GETH_FALLBACK:-0}" == "1" ]] && command -v geth >/dev/null 2>&1; then
    BIN="geth"
    echo "[minerva-$NETWORK] warning: using stock geth fallback. Modern geth may refuse Ethash sealing, and the Minerva ML-DSA precompile will not be available."
  else
    echo "[minerva-$NETWORK] no CoreGeth-compatible binary found. Set MINERVA_COREGETH_BIN=/path/to/core-geth." >&2
    echo "[minerva-$NETWORK] or build the local Minerva fork with: pnpm coregeth:build" >&2
    echo "[minerva-$NETWORK] stock geth fallback is disabled because modern geth does not seal Ethash private networks." >&2
    exit 1
  fi
fi

mkdir -p "$DATA_DIR" "$LOG_DIR"

if [[ ! -f "$GENESIS" ]]; then
  echo "[minerva-$NETWORK] missing genesis file: $GENESIS" >&2
  exit 1
fi

if [[ "${MINERVA_SYSTEM_CONTRACTS_INSTALL:-1}" == "1" ]]; then
  echo "[minerva-$NETWORK] refreshing genesis system contracts"
  forge build --root "$ROOT_DIR/contracts" >/dev/null
  node "$ROOT_DIR/scripts/devnet/install-system-contracts.mjs" \
    --network "$NETWORK" \
    --genesis "$GENESIS" \
    --deployments-dir "${MINERVA_DEPLOYMENTS_DIR:-$ROOT_DIR/contracts/deployments/$NETWORK}" >/dev/null
fi

DEFAULT_MINER_ETHERBASE="$(
  node -e "const fs=require('fs'); const p=process.argv[1]; try { const d=JSON.parse(fs.readFileSync(p, 'utf8')); console.log(d.devnetPQAccount || '0x0000000000000000000000000000000000000000'); } catch { console.log('0x0000000000000000000000000000000000000000'); }" \
    "${MINERVA_DEPLOYMENTS_DIR:-$ROOT_DIR/contracts/deployments/$NETWORK}/deployments.json"
)"

if [[ ! -d "$DATA_DIR/geth/chaindata" ]]; then
  "$BIN" init --datadir "$DATA_DIR" "$GENESIS"
fi

if [[ -f "$PID_FILE" ]] && kill -0 "$(cat "$PID_FILE")" >/dev/null 2>&1; then
  echo "[minerva-$NETWORK] already running with pid $(cat "$PID_FILE")"
  exit 0
fi

echo "[minerva-$NETWORK] starting node with $BIN"
NODE_ARGS=(
  --datadir "$DATA_DIR"
  --networkid "$CHAIN_ID"
  --http
  --http.addr "${MINERVA_HTTP_ADDR:-127.0.0.1}"
  --http.port "${MINERVA_NODE_RPC_PORT:-8545}"
  --http.api eth,net,web3,minerva,minerva,txpool,miner,admin,debug
  --http.corsdomain "*"
  --http.vhosts "*"
  --ws
  --ws.addr "${MINERVA_WS_ADDR:-127.0.0.1}"
  --ws.port "${MINERVA_NODE_WS_PORT:-8546}"
  --ws.api eth,net,web3
  --mine
  --miner.threads "${MINERVA_MINER_THREADS:-1}"
  --miner.etherbase "${MINERVA_MINER_ETHERBASE:-$DEFAULT_MINER_ETHERBASE}"
  --miner.gaslimit "${MINERVA_MINER_GASLIMIT:-30000000}"
  --verbosity "${MINERVA_GETH_VERBOSITY:-3}"
)

if [[ -n "${MINERVA_NODEKEY_FILE:-}" ]]; then
  NODE_ARGS+=(--nodekey "$MINERVA_NODEKEY_FILE")
fi

if [[ -n "${MINERVA_BOOTNODES:-}" ]]; then
  NODE_ARGS+=(--bootnodes "$MINERVA_BOOTNODES")
elif [[ "${MINERVA_DISCOVERY:-0}" != "1" ]]; then
  NODE_ARGS+=(--nodiscover)
fi

if command -v setsid >/dev/null 2>&1; then
  setsid "$BIN" "${NODE_ARGS[@]}" < /dev/null > "$LOG_DIR/minerva-node.log" 2>&1 &
else
  nohup "$BIN" "${NODE_ARGS[@]}" < /dev/null > "$LOG_DIR/minerva-node.log" 2>&1 &
fi

echo "$!" > "$PID_FILE"
disown "$(cat "$PID_FILE")" >/dev/null 2>&1 || true

sleep 1
if ! kill -0 "$(cat "$PID_FILE")" >/dev/null 2>&1; then
  echo "[minerva-$NETWORK] node exited during startup. Last log lines:" >&2
  tail -n 80 "$LOG_DIR/minerva-node.log" >&2 || true
  exit 1
fi

echo "[minerva-$NETWORK] pid $(cat "$PID_FILE"), rpc http://${MINERVA_HTTP_ADDR:-127.0.0.1}:${MINERVA_NODE_RPC_PORT:-8545}"
echo "[minerva-$NETWORK] logs $LOG_DIR/minerva-node.log"
