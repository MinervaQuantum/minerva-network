#!/usr/bin/env bash
set -euo pipefail

NETWORK="${MINERVA_NETWORK:-${MINERVA_NETWORK_PROFILE:-minerva-devnet}}"
RPC_URL="${MINERVA_RPC_URL:-http://127.0.0.1:8545}"

case "$NETWORK" in
  minerva-devnet) EXPECTED_CHAIN_ID="${MINERVA_NETWORK_ID:-77137}" ;;
  minerva-testnet) EXPECTED_CHAIN_ID="${MINERVA_NETWORK_ID:-77138}" ;;
  minerva-mainnet) EXPECTED_CHAIN_ID="${MINERVA_NETWORK_ID:-77139}" ;;
  devnet) EXPECTED_CHAIN_ID="${MINERVA_NETWORK_ID:-77137}" ;;
  testnet) EXPECTED_CHAIN_ID="${MINERVA_NETWORK_ID:-77138}" ;;
  mainnet) EXPECTED_CHAIN_ID="${MINERVA_NETWORK_ID:-77139}" ;;
  *)
    echo "[minerva-health] unsupported MINERVA_NETWORK=$NETWORK. Use devnet, testnet, or mainnet." >&2
    exit 1
    ;;
esac
EXPECTED_CHAIN_ID_HEX="$(printf '0x%x' "$EXPECTED_CHAIN_ID")"

if ! command -v curl >/dev/null 2>&1; then
  echo "[minerva-$NETWORK] curl is required for health checks" >&2
  exit 1
fi

CHAIN_ID_RESPONSE="$(curl -sS -X POST "$RPC_URL" -H 'content-type: application/json' --data '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}' || true)"
BLOCK_NUMBER="$(curl -sS -X POST "$RPC_URL" -H 'content-type: application/json' --data '{"jsonrpc":"2.0","id":2,"method":"eth_blockNumber","params":[]}' || true)"

echo "[minerva-$NETWORK] rpc: $RPC_URL"
echo "[minerva-$NETWORK] eth_chainId: $CHAIN_ID_RESPONSE"
echo "[minerva-$NETWORK] eth_blockNumber: $BLOCK_NUMBER"

if [[ "$CHAIN_ID_RESPONSE" != *"$EXPECTED_CHAIN_ID_HEX"* ]]; then
  echo "[minerva-$NETWORK] expected chain ID $EXPECTED_CHAIN_ID_HEX ($EXPECTED_CHAIN_ID)" >&2
  exit 1
fi
