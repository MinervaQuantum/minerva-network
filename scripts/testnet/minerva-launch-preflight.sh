#!/usr/bin/env bash
# Preflight for a Minerva public network node before `docker compose up` or a bare-metal start:
# profile and chain id, genesis contents and hash, bootnodes manifest, key files, and (when an
# RPC is reachable) `minerva doctor`.
#
#   MINERVA_MINERVA_ENV_FILE=artifacts/testnet/minerva-launch/<stamp>/.env.minerva-testnet.local pnpm testnet:minerva:preflight
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${MINERVA_MINERVA_ENV_FILE:-}"
if [[ -z "$ENV_FILE" ]]; then
  ENV_FILE="$(ls -1d "$ROOT_DIR"/artifacts/testnet/minerva-launch/*/.env.minerva-*.local 2>/dev/null | sort | tail -1 || true)"
fi
fail() { echo "[minerva-preflight] FAIL $*" >&2; exit 1; }
pass() { echo "[minerva-preflight] ok   $*"; }
[[ -n "$ENV_FILE" && -f "$ENV_FILE" ]] || fail "no env file; run pnpm testnet:minerva:material or set MINERVA_MINERVA_ENV_FILE"
[[ "$ENV_FILE" == /* ]] || ENV_FILE="$ROOT_DIR/$ENV_FILE"
set -a; source "$ENV_FILE"; set +a
pass "env file $ENV_FILE"

case "${MINERVA_NETWORK:-}" in
  minerva-testnet) EXPECTED_ID=77138 ;;
  minerva-mainnet) EXPECTED_ID=77139 ;;
  *) fail "MINERVA_NETWORK must be minerva-testnet or minerva-mainnet" ;;
esac
[[ "${MINERVA_NETWORK_ID:-}" == "$EXPECTED_ID" ]] || fail "MINERVA_NETWORK_ID must be $EXPECTED_ID for $MINERVA_NETWORK"
[[ -z "${MINERVA_EOA_TXS:-}" ]] || fail "MINERVA_EOA_TXS is a pre-Minerva setting; remove it"
pass "profile $MINERVA_NETWORK, chain id $EXPECTED_ID"

GENESIS="${MINERVA_GENESIS_FILE:-clients/minerva-node/config/$MINERVA_NETWORK/genesis.json}"
[[ "$GENESIS" == /* ]] || GENESIS="$ROOT_DIR/$GENESIS"
[[ -f "$GENESIS" ]] || fail "genesis missing: $GENESIS"
GETH="${MINERVA_GETH_BIN:-$ROOT_DIR/build/bin/minerva-geth}"
[[ -x "$GETH" ]] || fail "node binary missing: $GETH"
node - "$GENESIS" "$EXPECTED_ID" "${MINERVA_ALLOWED_PREFUNDS:-}" <<'NODE'
const fs = require("fs");
const [file, chainId, allowedRaw] = process.argv.slice(2);
const g = JSON.parse(fs.readFileSync(file, "utf8"));
const fail = (m) => { console.error(`[minerva-preflight] FAIL ${m}`); process.exit(1); };
if (String(g.config.chainId) !== chainId || String(g.config.networkId) !== chainId) fail(`genesis chainId/networkId must be ${chainId}`);
for (const fork of ["minervaNativeOnlyFBlock", "minervaMLDSA65PrecompileFBlock", "minervaAccountControlFBlock", "minervaEmissionFBlock"]) {
  if (typeof g.config[fork] !== "number") fail(`genesis config lacks ${fork}`);
}
const alloc = g.alloc ?? {};
for (const addr of ["0000000000000000000000000000000000000201", "0000000000000000000000000000000000000202", "0000000000000000000000000000000000000203", "0000000000000000000000000000000000000204", "0000000000000000000000000000000000000205"]) {
  const code = alloc[addr]?.code;
  if (!code || code === "0x") fail(`system contract 0x${addr} has no code in genesis`);
}
const allowed = new Set(allowedRaw.split(",").map((a) => a.trim().toLowerCase().replace(/^0x/, "")).filter(Boolean));
const toBig = (b) => (typeof b === "string" && b.startsWith("0x") ? BigInt(b) : BigInt(b ?? 0));
for (const [addr, entry] of Object.entries(alloc)) {
  const bal = toBig(entry.balance);
  if (bal > 0n && !allowed.has(addr.toLowerCase())) fail(`unexpected prefund of ${bal} wei at 0x${addr}; list it in MINERVA_ALLOWED_PREFUNDS if the supply statement names it`);
}
console.log(`[minerva-preflight] ok   genesis: chain ${chainId}, Minerva forks configured, system contracts 0x201..0x205 present, prefunds ${Object.values(alloc).filter((e) => toBig(e.balance) > 0n).length}`);
NODE

ACTUAL_HASH="$("$GETH" genesis-hash "$GENESIS" 2>/dev/null)"
[[ -n "${MINERVA_GENESIS_HASH:-}" ]] || fail "MINERVA_GENESIS_HASH missing from the env file"
[[ "$ACTUAL_HASH" == "$MINERVA_GENESIS_HASH" ]] || fail "genesis hash is $ACTUAL_HASH but the material pins $MINERVA_GENESIS_HASH; regenerate the material after changing the genesis"
pass "genesis hash $ACTUAL_HASH"

BOOTNODES_FILE="${MINERVA_BOOTNODES_FILE:-}"
[[ -n "$BOOTNODES_FILE" ]] || fail "MINERVA_BOOTNODES_FILE missing"
[[ "$BOOTNODES_FILE" == /* ]] || BOOTNODES_FILE="$ROOT_DIR/$BOOTNODES_FILE"
[[ -f "$BOOTNODES_FILE" ]] || fail "bootnodes manifest missing: $BOOTNODES_FILE"
node - "$BOOTNODES_FILE" "$MINERVA_NETWORK" "$EXPECTED_ID" "$ACTUAL_HASH" "${MINERVA_BOOTNODE_MIN_COUNT:-1}" "${MINERVA_BOOTNODES:-}" <<'NODE'
const fs = require("fs");
const [file, network, chainId, genesisHash, minCount, csv] = process.argv.slice(2);
const m = JSON.parse(fs.readFileSync(file, "utf8"));
const fail = (msg) => { console.error(`[minerva-preflight] FAIL ${msg}`); process.exit(1); };
if (m.network !== network) fail(`bootnodes manifest network ${m.network} != ${network}`);
if (String(m.chainId) !== chainId) fail(`bootnodes manifest chainId ${m.chainId} != ${chainId}`);
if (m.genesisHash !== genesisHash) fail(`bootnodes manifest genesis hash ${m.genesisHash} != ${genesisHash}`);
if (!Array.isArray(m.bootnodes) || m.bootnodes.length < Number(minCount)) fail(`need at least ${minCount} bootnodes`);
for (const enode of m.bootnodes) if (!/^enode:\/\/[0-9a-f]{128}@[^:]+:\d+(\?discport=\d+)?$/.test(enode)) fail(`malformed enode ${enode}`);
if (csv && csv.split(",").join(",") !== m.bootnodes.join(",")) fail("MINERVA_BOOTNODES in the env file differs from the manifest");
console.log(`[minerva-preflight] ok   bootnodes manifest: ${m.bootnodes.length} enode(s), genesis hash pinned`);
NODE

NODEKEY="${MINERVA_NODEKEY_FILE:-}"
if [[ -n "$NODEKEY" ]]; then
  [[ "$NODEKEY" == /* ]] || NODEKEY="$ROOT_DIR/$NODEKEY"
  [[ -f "$NODEKEY" ]] || fail "node key missing: $NODEKEY"
  mode="$(stat -c '%a' "$NODEKEY")"
  [[ "$mode" == "600" ]] || fail "node key $NODEKEY must be mode 600 (is $mode)"
  pass "node key present, mode 600"
fi
if [[ -n "${MINERVA_MINER_ETHERBASE:-}" ]]; then
  [[ "$MINERVA_MINER_ETHERBASE" =~ ^0x[0-9a-fA-F]{40}$ ]] || fail "MINERVA_MINER_ETHERBASE must be a 0x address of a Minerva account"
  pass "miner etherbase $MINERVA_MINER_ETHERBASE (must be a PQ-controlled account)"
else
  echo "[minerva-preflight] note mining off (MINERVA_MINER_ETHERBASE empty)"
fi

if [[ -n "${MINERVA_RPC_URL:-}" ]] && curl -s -m 3 -H 'content-type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}' "$MINERVA_RPC_URL" | grep -q result; then
  "$GETH" doctor --rpc "$MINERVA_RPC_URL" --network "$MINERVA_NETWORK" --genesis "$GENESIS" 2>/dev/null | grep -E 'PASS|WARN|FAIL|summary' | sed 's/^/[minerva-preflight] doctor /'
  "$GETH" doctor --rpc "$MINERVA_RPC_URL" --network "$MINERVA_NETWORK" --genesis "$GENESIS" >/dev/null 2>&1 || fail "minerva doctor reported failures"
else
  echo "[minerva-preflight] note no reachable MINERVA_RPC_URL; run again with the node up to include minerva doctor"
fi
echo "[minerva-preflight] ready: $MINERVA_NETWORK can start"
