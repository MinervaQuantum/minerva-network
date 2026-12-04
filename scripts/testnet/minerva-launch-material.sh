#!/usr/bin/env bash
# Launch material for a Minerva public network profile (default minerva-testnet):
# bootnode keys and enodes, a bootnodes manifest that pins the genesis hash, and an env file for
# infra/docker-compose.minerva-testnet.yml. The material holds no EOA key and no PQ seed: the
# faucet treasury, the miner etherbase and the migration-reserve controller are PQ accounts whose
# seeds are managed outside this directory.
#
#   MINERVA_BOOTNODE_PUBLIC_HOSTS=203.0.113.10,203.0.113.11 pnpm testnet:minerva:material
#   MINERVA_BOOTNODE_KEY_DIR=artifacts/testnet/minerva-launch/<old stamp>/keys ...   # keep the enodes
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
COREGETH_DIR="$ROOT_DIR/clients/minerva-node/coregeth"
NETWORK="${MINERVA_NETWORK:-minerva-testnet}"
# Genesis balances the preflight accepts: the allocations named in MErva/docs/05-supply-statement.md
# (mainnet: migration reserve 0x...0205 and the bridge reserve in the native vault 0x...0303).
case "$NETWORK" in
  minerva-testnet) CHAIN_ID=77138; ALLOWED_PREFUNDS="${MINERVA_ALLOWED_PREFUNDS:-}" ;;
  minerva-mainnet) CHAIN_ID=77139; ALLOWED_PREFUNDS="${MINERVA_ALLOWED_PREFUNDS:-0x0000000000000000000000000000000000000205,0x0000000000000000000000000000000000000303}" ;;
  *) echo "[minerva-launch] MINERVA_NETWORK must be minerva-testnet or minerva-mainnet (got $NETWORK)" >&2; exit 1 ;;
esac
GENESIS="${MINERVA_GENESIS_FILE:-$ROOT_DIR/clients/minerva-node/config/$NETWORK/genesis.json}"
GETH="${MINERVA_GETH_BIN:-$ROOT_DIR/build/bin/minerva-geth}"
DEVP2P="${MINERVA_DEVP2P_BIN:-$ROOT_DIR/build/bin/devp2p}"
HOSTS_RAW="${MINERVA_BOOTNODE_PUBLIC_HOSTS:-127.0.0.1}"
TCP_PORT="${MINERVA_P2P_TCP_PORT:-30303}"
UDP_PORT="${MINERVA_P2P_UDP_PORT:-$TCP_PORT}"
MIN_COUNT="${MINERVA_BOOTNODE_MIN_COUNT:-1}"
STAMP="${MINERVA_TESTNET_MATERIAL_STAMP:-$(date -u +%Y%m%dT%H%M%SZ)}"
OUT_DIR="${MINERVA_TESTNET_MATERIAL_DIR:-$ROOT_DIR/artifacts/testnet/minerva-launch}/$STAMP"
KEY_DIR="$OUT_DIR/keys"

fail() { echo "[minerva-launch] $*" >&2; exit 1; }
[[ -f "$GENESIS" ]] || fail "genesis missing: $GENESIS"
[[ -x "$GETH" ]] || fail "node binary missing: $GETH (bash scripts/coregeth-build.sh)"
if [[ ! -x "$DEVP2P" ]]; then
  echo "[minerva-launch] building devp2p into $DEVP2P"
  (cd "$COREGETH_DIR" && GOWORK=off CGO_CFLAGS="${CGO_CFLAGS:--O2 -g -std=gnu17}" "${GO_BIN:-$(command -v go1.22.12 || ls "$HOME/sdk/go1.22.12/bin/go" 2>/dev/null || echo go)}" build -o "$DEVP2P" ./cmd/devp2p)
fi
[[ -n "${MINERVA_EOA_TXS:-}" ]] && fail "MINERVA_EOA_TXS is a pre-Minerva setting; Minerva rejects legacy transactions by consensus"

GENESIS_HASH="$("$GETH" genesis-hash "$GENESIS" 2>/dev/null)"
[[ "$GENESIS_HASH" =~ ^0x[0-9a-f]{64}$ ]] || fail "could not compute the genesis hash"
GENESIS_CHAIN_ID="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).config.chainId)' "$GENESIS")"
[[ "$GENESIS_CHAIN_ID" == "$CHAIN_ID" ]] || fail "genesis chainId $GENESIS_CHAIN_ID does not match $NETWORK ($CHAIN_ID)"

mkdir -p "$KEY_DIR"
chmod 700 "$KEY_DIR"
IFS=',' read -r -a HOSTS <<< "$HOSTS_RAW"
ENODES=()
NODE_ROWS=()
index=0
for host in "${HOSTS[@]}"; do
  host="${host// /}"
  [[ -n "$host" ]] || continue
  index=$((index + 1))
  key_file="$KEY_DIR/bootnode-$index.key"
  if [[ -n "${MINERVA_BOOTNODE_KEY_DIR:-}" && -f "$MINERVA_BOOTNODE_KEY_DIR/bootnode-$index.key" ]]; then
    # Reuse an existing bootnode identity (e.g. after a genesis change) so the published enode stays valid.
    cp "$MINERVA_BOOTNODE_KEY_DIR/bootnode-$index.key" "$key_file"
  else
    "$DEVP2P" key generate "$key_file" >/dev/null
  fi
  chmod 600 "$key_file"
  enode="$("$DEVP2P" key to-enode -ip "$host" -tcp "$TCP_PORT" -udp "$UDP_PORT" "$key_file")"
  ENODES+=("$enode")
  NODE_ROWS+=("$index" "$host" "$TCP_PORT" "$UDP_PORT" "keys/bootnode-$index.key" "$enode")
done
[[ "${#ENODES[@]}" -ge "$MIN_COUNT" ]] || fail "need at least $MIN_COUNT bootnode host(s), got ${#ENODES[@]}"

BOOTNODES_CSV="$(IFS=,; printf '%s' "${ENODES[*]}")"
node - "$OUT_DIR/bootnodes.json" "$NETWORK" "$CHAIN_ID" "$GENESIS_HASH" "$MIN_COUNT" "${NODE_ROWS[@]}" <<'NODE'
const fs = require("fs");
const [file, network, chainId, genesisHash, minCount, ...rows] = process.argv.slice(2);
const nodes = [];
for (let i = 0; i + 5 < rows.length; i += 6) {
  const [index, host, tcp, udp, keyFile, enode] = rows.slice(i, i + 6);
  nodes.push({ index: Number(index), host, tcp: Number(tcp), udp: Number(udp), keyFile, enode });
}
fs.writeFileSync(file, `${JSON.stringify({
  network, chainId: Number(chainId), genesisHash, generatedAt: new Date().toISOString(),
  minBootnodes: Number(minCount), bootnodes: nodes.map((n) => n.enode), nodes,
}, null, 2)}\n`);
NODE

PRIMARY_HOST="${HOSTS[0]// /}"
P2P_NAT=""
[[ "$PRIMARY_HOST" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ && "$PRIMARY_HOST" != 127.* ]] && P2P_NAT="extip:$PRIMARY_HOST"
if [[ "$OUT_DIR" == "$ROOT_DIR/"* ]]; then OUT_REL="${OUT_DIR#"$ROOT_DIR/"}"; else OUT_REL="$OUT_DIR"; fi

cat > "$OUT_DIR/.env.$NETWORK.local" <<ENV
# Generated Minerva launch material ($NETWORK). Keep the keys/ directory private.
MINERVA_NETWORK=$NETWORK
MINERVA_NETWORK_ID=$CHAIN_ID
MINERVA_GENESIS_FILE=clients/minerva-node/config/$NETWORK/genesis.json
MINERVA_GENESIS_HOST_FILE=../clients/minerva-node/config/$NETWORK/genesis.json
MINERVA_GENESIS_HASH=$GENESIS_HASH
MINERVA_BOOTNODES_FILE=$OUT_REL/bootnodes.json
MINERVA_BOOTNODES=$BOOTNODES_CSV
MINERVA_BOOTNODE_MIN_COUNT=$MIN_COUNT
MINERVA_BOOTNODE_PUBLIC_HOSTS=$HOSTS_RAW
MINERVA_NODEKEY_FILE=$OUT_REL/keys/bootnode-1.key
MINERVA_NODEKEY_HOST_FILE=../$OUT_REL/keys/bootnode-1.key
MINERVA_P2P_TCP_PORT=$TCP_PORT
MINERVA_P2P_UDP_PORT=$UDP_PORT
MINERVA_P2P_NAT=$P2P_NAT
MINERVA_DISCOVERY=1
MINERVA_HTTP_API=eth,net,web3,minerva,txpool
MINERVA_ALLOWED_PREFUNDS=$ALLOWED_PREFUNDS
# A Minerva account (PQ-controlled) that receives block rewards and the 30 % base-fee share.
# Leave empty on a non-mining node; never an EOA.
MINERVA_MINER_ETHERBASE=
ENV
(cd "$OUT_DIR" && sha256sum bootnodes.json ".env.$NETWORK.local" > SHA256SUMS)

echo "[minerva-launch] network $NETWORK (chain $CHAIN_ID)"
echo "[minerva-launch] genesis hash $GENESIS_HASH  <- publish this with the release"
for enode in "${ENODES[@]}"; do echo "[minerva-launch] bootnode $enode"; done
echo "[minerva-launch] material in $OUT_DIR (env file .env.$NETWORK.local, keys/, bootnodes.json, SHA256SUMS)"
