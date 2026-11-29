#!/usr/bin/env bash
# Verify a Minerva node release: checksums, and the maintainers' signature when
# an allowed-signers file is given.
#
#   bash scripts/release/verify-release.sh <release-dir> [allowed_signers]
#
# allowed_signers format (one line per maintainer key):
#   release@minerva namespaces="minerva-release" ssh-ed25519 AAAA...
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DIR="${1:?release directory}"
ALLOWED="${2:-}"
NAMESPACE="minerva-release"

cd "$DIR"
[[ -f SHA256SUMS ]] || { echo "[minerva-verify] SHA256SUMS missing in $DIR" >&2; exit 1; }
sha256sum --check --strict SHA256SUMS
if [[ -n "$ALLOWED" ]]; then
  [[ -f SHA256SUMS.sig ]] || { echo "[minerva-verify] SHA256SUMS.sig missing; release is unsigned" >&2; exit 1; }
  SIGNER="$(ssh-keygen -Y find-principals -s SHA256SUMS.sig -f "$ALLOWED")"
  ssh-keygen -Y verify -f "$ALLOWED" -I "$SIGNER" -n "$NAMESPACE" -s SHA256SUMS.sig < SHA256SUMS
  echo "[minerva-verify] signature ok: $SIGNER"
else
  echo "[minerva-verify] checksums ok; pass an allowed_signers file to verify the signature"
fi
if [[ -n "${MINERVA_RELEASE_PQ_PUBLIC_KEY_FILE:-}" ]]; then
  [[ -f SHA256SUMS.mldsa65.json ]] || { echo "[minerva-verify] SHA256SUMS.mldsa65.json missing; release has no ML-DSA-65 signature" >&2; exit 1; }
  (cd "$ROOT_DIR" && pnpm --silent --filter @minervaquantum/pq-native-tx release:pq verify "$MINERVA_RELEASE_PQ_PUBLIC_KEY_FILE" "$DIR/SHA256SUMS" "$DIR/SHA256SUMS.mldsa65.json")
else
  echo "[minerva-verify] set MINERVA_RELEASE_PQ_PUBLIC_KEY_FILE to verify the ML-DSA-65 signature"
fi
