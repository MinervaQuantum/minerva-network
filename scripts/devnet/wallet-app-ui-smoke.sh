#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
WALLET_DIR="${MINERVA_WALLET_DIR:-$ROOT_DIR/../Minerva}"
ARTIFACT_DIR="${MINERVA_MOBILE_UI_SMOKE_ARTIFACT_DIR:-$ROOT_DIR/logs/devnet-acceptance/mobile-ui-smoke}"

if [[ ! -d "$WALLET_DIR" ]]; then
  echo "[minerva-wallet-app-ui-smoke] missing wallet repo: $WALLET_DIR" >&2
  exit 1
fi

if ! command -v pnpm >/dev/null 2>&1; then
  echo "[minerva-wallet-app-ui-smoke] pnpm is required" >&2
  exit 1
fi

(
  cd "$WALLET_DIR"
  EXPO_PUBLIC_MINERVA_CHAIN_ID="${EXPO_PUBLIC_MINERVA_CHAIN_ID:-77137}" \
  EXPO_PUBLIC_MINERVA_RPC_URL="${EXPO_PUBLIC_MINERVA_RPC_URL:-http://127.0.0.1:18545/rpc}" \
  EXPO_PUBLIC_MINERVA_FAUCET_URL="${EXPO_PUBLIC_MINERVA_FAUCET_URL:-http://127.0.0.1:18546}" \
  EXPO_PUBLIC_MINERVA_PQ_RELAYER_URL="${EXPO_PUBLIC_MINERVA_PQ_RELAYER_URL:-http://127.0.0.1:18548}" \
  MINERVA_MOBILE_UI_SMOKE_ARTIFACT_DIR="$ARTIFACT_DIR" \
  pnpm mobile:devnet-ui-smoke
)
