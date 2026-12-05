#!/usr/bin/env bash
# Container entrypoint for a Minerva node: initialises the data directory from /genesis.json,
# refuses to start when the genesis hash differs from the pinned one, then runs minerva-geth
# with the Minerva RPC namespaces. Mining needs MINERVA_MINER_ETHERBASE, a Minerva account.
set -euo pipefail
DATADIR="${MINERVA_DATADIR:-/data}"
GENESIS="${MINERVA_GENESIS_CONTAINER_FILE:-/genesis.json}"
: "${MINERVA_NETWORK:?MINERVA_NETWORK is required (minerva-testnet or minerva-mainnet)}"
: "${MINERVA_NETWORK_ID:?MINERVA_NETWORK_ID is required}"

if [[ -n "${MINERVA_GENESIS_HASH:-}" ]]; then
  actual="$(minerva-geth genesis-hash "$GENESIS" 2>/dev/null)"
  if [[ "$actual" != "$MINERVA_GENESIS_HASH" ]]; then
    echo "[minerva-node] genesis hash $actual does not match the pinned $MINERVA_GENESIS_HASH; refusing to start" >&2
    exit 1
  fi
fi
# Run init on every start. On a new data directory it writes the genesis; on an existing
# one it stores the chain config from /genesis.json, which is how a scheduled network
# upgrade (a fork block added to genesis.json) reaches a running node. The genesis hash
# is unaffected, and init refuses a config that conflicts with the chain already stored.
minerva-geth --datadir "$DATADIR" init "$GENESIS"

args=(
  --datadir "$DATADIR"
  --networkid "$MINERVA_NETWORK_ID"
  --port "${MINERVA_P2P_TCP_PORT:-30303}"
  --syncmode full
  --gcmode "${MINERVA_GCMODE:-full}"
  --http --http.addr "${MINERVA_HTTP_ADDR:-0.0.0.0}" --http.port "${MINERVA_HTTP_PORT:-8545}"
  --http.api "${MINERVA_HTTP_API:-eth,net,web3,minerva,minerva,txpool}"
  --http.vhosts "${MINERVA_HTTP_VHOSTS:-*}"
  --http.corsdomain "${MINERVA_HTTP_CORS:-}"
  --authrpc.addr 127.0.0.1 --authrpc.port "${MINERVA_AUTHRPC_PORT:-8551}"
)
[[ -n "${MINERVA_BOOTNODES:-}" ]] && args+=(--bootnodes "$MINERVA_BOOTNODES")
[[ -n "${MINERVA_NODEKEY_CONTAINER_FILE:-}" && -f "${MINERVA_NODEKEY_CONTAINER_FILE:-}" ]] && args+=(--nodekey "$MINERVA_NODEKEY_CONTAINER_FILE")
[[ -n "${MINERVA_P2P_NAT:-}" ]] && args+=(--nat "$MINERVA_P2P_NAT")
[[ "${MINERVA_DISCOVERY:-1}" == "0" ]] && args+=(--nodiscover)
[[ -n "${MINERVA_MAX_PEERS:-}" ]] && args+=(--maxpeers "$MINERVA_MAX_PEERS")
if [[ -n "${MINERVA_MINER_ETHERBASE:-}" ]]; then
  args+=(--mine --miner.threads "${MINERVA_MINER_THREADS:-1}" --miner.etherbase "$MINERVA_MINER_ETHERBASE" --miner.gaslimit "${MINERVA_MINER_GASLIMIT:-30000000}")
fi
exec minerva-geth "${args[@]}" "$@"
