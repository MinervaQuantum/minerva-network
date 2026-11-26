#!/usr/bin/env bash
# Builds the node twice into separate directories and fails unless the binaries
# and archives are byte-identical.
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
A="${1:-$ROOT_DIR/build/repro-a}"; B="${2:-$ROOT_DIR/build/repro-b}"
rm -rf "$A" "$B"
bash "$ROOT_DIR/scripts/release/build-node.sh" "$A" >/dev/null
bash "$ROOT_DIR/scripts/release/build-node.sh" "$B" >/dev/null
if diff <(cut -d' ' -f1 "$A/SHA256SUMS") <(cut -d' ' -f1 "$B/SHA256SUMS") >/dev/null; then
  echo "[minerva-release] reproducible: $(head -1 "$A/SHA256SUMS")"
else
  echo "[minerva-release] NOT reproducible:" >&2; cat "$A/SHA256SUMS" "$B/SHA256SUMS" >&2; exit 1
fi
