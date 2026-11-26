#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COREGETH_DIR="$ROOT_DIR/clients/minerva-node/coregeth"

if [[ -n "${GO_BIN:-}" ]]; then
  GO_CMD="$GO_BIN"
elif command -v go1.22.12 >/dev/null 2>&1; then
  GO_CMD="go1.22.12"
elif [[ -x "$HOME/go/bin/go1.22.12" ]]; then
  GO_CMD="$HOME/go/bin/go1.22.12"
elif [[ -x "$HOME/sdk/go1.22.12/bin/go" ]]; then
  GO_CMD="$HOME/sdk/go1.22.12/bin/go"
else
  GO_CMD="go"
fi

# The vendored blst bindings declare `typedef _Bool bool`, which GCC 15 (C23
# default) rejects. Pin the C standard unless the caller set CGO_CFLAGS.
export CGO_CFLAGS="${CGO_CFLAGS:--O2 -g -std=gnu17}"

cd "$COREGETH_DIR"
GOWORK=off "$GO_CMD" test ./core/types -run 'MinervaPQ|TestMinerva' -count=1
GOWORK=off "$GO_CMD" test ./core -run 'MinervaPQ|TestMinerva' -count=1
GOWORK=off "$GO_CMD" test ./core/vm -run 'Minerva|TestIsPrecompiledContractEnabled' -count=1
GOWORK=off "$GO_CMD" test ./internal/ethapi -run 'Minerva|SendRawPQ' -count=1
GOWORK=off "$GO_CMD" test ./params/types/coregeth -count=1
