#!/usr/bin/env bash
# Reproducible release build of the Minerva node.
#
#   bash scripts/release/build-node.sh [out-dir]
#
# Two builds of the same commit with the same Go toolchain and C compiler
# produce byte-identical binaries (verified by scripts/release/check-reproducible.sh):
#   - pinned Go toolchain (go1.22.12), GOFLAGS=-trimpath, -buildvcs=false
#   - deterministic link (-buildid=), no local paths in cgo objects
#   - version metadata from the commit, not the clock
# Output: <out-dir>/minerva-geth-<version>-<os>-<arch>[.exe], its .tar.gz, SHA256SUMS,
# and (when MINERVA_RELEASE_KEY points at an SSH private key) SHA256SUMS.sig.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COREGETH_DIR="$ROOT_DIR/clients/minerva-node/coregeth"
OUT_DIR="${1:-$ROOT_DIR/build/release}"
NAMESPACE="minerva-release"

if [[ -n "${GO_BIN:-}" ]]; then GO_CMD="$GO_BIN"
elif command -v go1.22.12 >/dev/null 2>&1; then GO_CMD="go1.22.12"
elif [[ -x "$HOME/go/bin/go1.22.12" ]]; then GO_CMD="$HOME/go/bin/go1.22.12"
elif [[ -x "$HOME/sdk/go1.22.12/bin/go" ]]; then GO_CMD="$HOME/sdk/go1.22.12/bin/go"
else GO_CMD="go"; fi

cd "$COREGETH_DIR"
COMMIT="$(git -C "$ROOT_DIR" rev-parse HEAD 2>/dev/null || echo unknown)"
COMMIT_DATE="$(git -C "$ROOT_DIR" show -s --format=%cd --date=format:%Y%m%d "$COMMIT" 2>/dev/null || echo 00000000)"
VERSION="$(sed -n 's/.*VersionMajor *= *\([0-9]*\).*/\1/p' params/version.go | head -1).$(sed -n 's/.*VersionMinor *= *\([0-9]*\).*/\1/p' params/version.go | head -1).$(sed -n 's/.*VersionPatch *= *\([0-9]*\).*/\1/p' params/version.go | head -1)"
GOOS_V="$(GOWORK=off "$GO_CMD" env GOOS)"; GOARCH_V="$(GOWORK=off "$GO_CMD" env GOARCH)"
NAME="minerva-geth-${VERSION}-${COMMIT:0:8}-${GOOS_V}-${GOARCH_V}"
[[ "$GOOS_V" == "windows" ]] && NAME="$NAME.exe"

mkdir -p "$OUT_DIR"
export GOWORK=off GOFLAGS="-trimpath -buildvcs=false" GOTOOLCHAIN=local
export SOURCE_DATE_EPOCH="$(git -C "$ROOT_DIR" show -s --format=%ct "$COMMIT" 2>/dev/null || echo 0)"
# No -g: debug info would embed the compiler's working paths; prefix-map covers the rest.
export CGO_CFLAGS="${CGO_CFLAGS:--O2 -std=gnu17 -ffile-prefix-map=$COREGETH_DIR=/minerva -fdebug-prefix-map=$COREGETH_DIR=/minerva}"

echo "[minerva-release] go: $("$GO_CMD" version)"
echo "[minerva-release] commit $COMMIT ($COMMIT_DATE), version $VERSION, target $GOOS_V/$GOARCH_V"
"$GO_CMD" build \
  -ldflags "-buildid= -X github.com/ethereum/go-ethereum/internal/version.gitCommit=$COMMIT -X github.com/ethereum/go-ethereum/internal/version.gitDate=$COMMIT_DATE" \
  -o "$OUT_DIR/$NAME" ./cmd/geth

cd "$OUT_DIR"
tar --sort=name --owner=0 --group=0 --numeric-owner --mtime="@$SOURCE_DATE_EPOCH" -cf - "$NAME" | gzip -n > "$NAME.tar.gz"
sha256sum "$NAME" "$NAME.tar.gz" > SHA256SUMS
echo "[minerva-release] $(cat SHA256SUMS | tr '\n' ';')"

if [[ -n "${MINERVA_RELEASE_KEY:-}" ]]; then
  ssh-keygen -Y sign -f "$MINERVA_RELEASE_KEY" -n "$NAMESPACE" SHA256SUMS
  echo "[minerva-release] signed SHA256SUMS with $MINERVA_RELEASE_KEY (namespace $NAMESPACE)"
else
  echo "[minerva-release] not SSH-signed (set MINERVA_RELEASE_KEY=/path/to/ssh_key to sign)"
fi
if [[ -n "${MINERVA_RELEASE_PQ_SEED_FILE:-}" ]]; then
  (cd "$ROOT_DIR" && pnpm --silent --filter @minervaquantum/pq-native-tx release:pq sign "$MINERVA_RELEASE_PQ_SEED_FILE" "$OUT_DIR/SHA256SUMS" "$OUT_DIR/SHA256SUMS.mldsa65.json")
else
  echo "[minerva-release] not PQ-signed (set MINERVA_RELEASE_PQ_SEED_FILE to add an ML-DSA-65 signature)"
fi
echo "[minerva-release] artifacts in $OUT_DIR"
