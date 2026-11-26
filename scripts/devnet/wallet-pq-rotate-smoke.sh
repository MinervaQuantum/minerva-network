#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
WALLET_DIR="${MINERVA_WALLET_DIR:-$ROOT_DIR/../Minerva}"

if [[ ! -d "$WALLET_DIR" ]]; then
  echo "[minerva-wallet-pq-rotate] missing wallet repo: $WALLET_DIR" >&2
  exit 1
fi

if ! command -v pnpm >/dev/null 2>&1; then
  echo "[minerva-wallet-pq-rotate] pnpm is required" >&2
  exit 1
fi

(
  cd "$WALLET_DIR"
  EXPO_PUBLIC_MINERVA_CHAIN_ID="${EXPO_PUBLIC_MINERVA_CHAIN_ID:-77137}" \
  EXPO_PUBLIC_MINERVA_RPC_URL="${EXPO_PUBLIC_MINERVA_RPC_URL:-${MINERVA_RPC_URL:-http://127.0.0.1:8545}}" \
  EXPO_PUBLIC_MINERVA_FAUCET_URL="${EXPO_PUBLIC_MINERVA_FAUCET_URL:-${MINERVA_FAUCET_URL:-http://127.0.0.1:18546}}" \
  EXPO_PUBLIC_MINERVA_PQ_RELAYER_URL="${EXPO_PUBLIC_MINERVA_PQ_RELAYER_URL:-${MINERVA_PQ_RELAYER_URL:-http://127.0.0.1:18548}}" \
  MINERVA_MOBILE_ROTATE_ACCEPTANCE_TARGET="${MINERVA_WALLET_PQ_ROTATE_SMOKE_TARGET:-0x000000000000000000000000000000000000dEaD}" \
  MINERVA_MOBILE_ROTATE_ACCEPTANCE_VALUE_WEI="${MINERVA_WALLET_PQ_ROTATE_SMOKE_VALUE_WEI:-54321}" \
  pnpm --filter @minerva/mobile devnet:rotate-acceptance
)

echo "[minerva-wallet-pq-rotate] ok"
