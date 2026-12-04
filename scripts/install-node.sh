#!/usr/bin/env bash
# Minerva mainnet node installer.
#
# One command from a fresh Ubuntu, Debian, Fedora or RHEL-family server to a running, verified
# mainnet peer: installs git, curl and Docker, opens the peer port in ufw or firewalld, builds
# minerva-geth from source, checks the genesis hash and starts the node under Docker with
# restart-on-reboot. Safe to run again: it updates the source, rebuilds and restarts the node,
# keeping the chain data.
#
#   curl -fsSL https://minervachain.org/install-node.sh -o install-node.sh
#   less install-node.sh            # read it first
#   sudo bash install-node.sh
#
# Options (environment variables):
#   MINERVA_HOME=/opt/minerva        where source, genesis and settings live
#   MINERVA_PUBLIC_IP=1.2.3.4        skip detection and advertise this address
#   MINERVA_SKIP_FIREWALL=1          do not touch ufw or firewalld
#   MINERVA_MINER_ADDRESS=0x...      also mine, paying rewards to this Minerva Account
#   MINERVA_MINER_THREADS=1          CPU threads to mine with
#
# A node holds no keys. The only secret on this host is Docker's optional node key.
set -euo pipefail

NETWORK=minerva-mainnet
NETWORK_ID=77139
GENESIS_URL=https://mainnet.minervachain.org/genesis.json
GENESIS_HASH=0xc6c1ed201cf79b13116217843a4711628f02d58bedfa4100a7fb3b4385f7dd07
BOOTNODES="enode://d2c423002b5fe7564791948210966b521434010ccf7041d31df0205ffe4a31223895974f1778ede6e742bea0ab4cb7f25f8833e2c7da5bde0d35d2ee0240aa17@40.160.80.95:30303,enode://78cf6e41f4c046cdbfce7b339f1ed4cbb54ff30660323e323fa12f9717bcd865aa4c5619aea0368e904e7b83e858c71f491eb6e1b0a3282a80d4ae0fb9ff0bd0@148.113.222.230:30303"
REPO=https://github.com/MinervaQuantum/minerva-network
IMAGE=minerva/minerva-geth:local
CONTAINER=minerva-node
VOLUME=minerva-mainnet-data
MINERVA_HOME=${MINERVA_HOME:-/opt/minerva}

say()  { printf '\n\033[1m== %s\033[0m\n' "$*"; }
fail() { printf '\n\033[31merror:\033[0m %s\n' "$*" >&2; exit 1; }

# ---------------------------------------------------------------- root and distro
if [[ $EUID -ne 0 ]]; then
  command -v sudo >/dev/null || fail "run this script as root (sudo bash install-node.sh)"
  exec sudo -E bash "$0" "$@"
fi
[[ "$(uname -s)" == Linux ]] || fail "this installer supports Linux servers only"
[[ "$(uname -m)" =~ ^(x86_64|aarch64|arm64)$ ]] || fail "unsupported CPU architecture $(uname -m)"

if command -v apt-get >/dev/null; then PKG=apt
elif command -v dnf >/dev/null; then PKG=dnf
elif command -v yum >/dev/null; then PKG=yum
else fail "no apt-get, dnf or yum found; install git, curl and Docker by hand, then run the manual steps in the node guide"; fi

# ---------------------------------------------------------------- packages
say "Installing git and curl"
case $PKG in
  apt) export DEBIAN_FRONTEND=noninteractive; apt-get update -qq; apt-get install -y -qq ca-certificates curl git >/dev/null ;;
  dnf) dnf install -y -q ca-certificates curl git >/dev/null ;;
  yum) yum install -y -q ca-certificates curl git >/dev/null ;;
esac

say "Installing Docker"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com -o /tmp/get-docker.sh
  sh /tmp/get-docker.sh >/dev/null
  rm -f /tmp/get-docker.sh
fi
systemctl enable --now docker >/dev/null 2>&1 || true
docker info >/dev/null 2>&1 || fail "Docker is installed but not running; start it (systemctl start docker) and run this script again"
if [[ -n "${SUDO_USER:-}" && "$SUDO_USER" != root ]]; then
  usermod -aG docker "$SUDO_USER" 2>/dev/null || true
fi

# ---------------------------------------------------------------- firewall
if [[ "${MINERVA_SKIP_FIREWALL:-0}" != 1 ]]; then
  say "Opening the peer port 30303 (TCP and UDP)"
  if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q "Status: active"; then
    ufw allow 30303/tcp >/dev/null; ufw allow 30303/udp >/dev/null
    echo "ufw: 30303/tcp and 30303/udp allowed"
  elif command -v firewall-cmd >/dev/null && firewall-cmd --state >/dev/null 2>&1; then
    firewall-cmd --permanent --add-port=30303/tcp >/dev/null; firewall-cmd --permanent --add-port=30303/udp >/dev/null
    firewall-cmd --reload >/dev/null
    echo "firewalld: 30303/tcp and 30303/udp opened"
  else
    echo "no active ufw or firewalld found; nothing to change on this host"
  fi
  echo "If this server sits behind a cloud security group (AWS, Hetzner, OVH, GCP...), also allow"
  echo "inbound TCP and UDP 30303 there. The node syncs either way; the port only affects whether"
  echo "other peers can connect to you."
fi

# ---------------------------------------------------------------- source and image
say "Fetching the node source"
mkdir -p "$MINERVA_HOME"
if [[ -d "$MINERVA_HOME/network/.git" ]]; then
  git -C "$MINERVA_HOME/network" pull --ff-only -q
else
  git clone -q "$REPO" "$MINERVA_HOME/network"
fi
COMMIT=$(git -C "$MINERVA_HOME/network" rev-parse --short HEAD)

say "Building minerva-geth from source at commit $COMMIT (this takes a few minutes)"
docker build -q -f "$MINERVA_HOME/network/infra/Dockerfile.node" -t "$IMAGE" "$MINERVA_HOME/network" >/dev/null

# ---------------------------------------------------------------- genesis
say "Fetching and checking the genesis"
curl -fsSL "$GENESIS_URL" -o "$MINERVA_HOME/genesis.json"
GOT=$(docker run --rm -v "$MINERVA_HOME/genesis.json:/genesis.json:ro" --entrypoint minerva-geth "$IMAGE" genesis-hash /genesis.json | tr -d '[:space:]')
[[ "$GOT" == "$GENESIS_HASH" ]] || fail "genesis hash mismatch: expected $GENESIS_HASH, file gives $GOT. Do not start the node."
echo "genesis hash $GENESIS_HASH confirmed"

# ---------------------------------------------------------------- public address
PUBLIC_IP=${MINERVA_PUBLIC_IP:-}
if [[ -z "$PUBLIC_IP" ]]; then
  for u in https://api.ipify.org https://ifconfig.me/ip https://icanhazip.com; do
    PUBLIC_IP=$(curl -fsS --max-time 5 "$u" 2>/dev/null | tr -d '[:space:]') && [[ -n "$PUBLIC_IP" ]] && break
  done
fi
NAT_ARGS=()
if [[ "$PUBLIC_IP" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  NAT_ARGS=(-e "MINERVA_P2P_NAT=extip:$PUBLIC_IP")
  echo "advertising $PUBLIC_IP to peers"
else
  echo "public address not detected; leaving NAT discovery to the node"
fi

MINER_ARGS=()
if [[ -n "${MINERVA_MINER_ADDRESS:-}" ]]; then
  [[ "$MINERVA_MINER_ADDRESS" =~ ^0x[0-9a-fA-F]{40}$ ]] || fail "MINERVA_MINER_ADDRESS is not a 0x address"
  MINER_ARGS=(-e "MINERVA_MINER_ETHERBASE=$MINERVA_MINER_ADDRESS" -e "MINERVA_MINER_THREADS=${MINERVA_MINER_THREADS:-1}")
  echo "mining enabled, rewards to $MINERVA_MINER_ADDRESS"
fi

# ---------------------------------------------------------------- start
say "Starting the node"
if docker ps -a --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  docker rm -f "$CONTAINER" >/dev/null
  echo "replaced the existing $CONTAINER container (chain data kept in volume $VOLUME)"
fi
docker run -d --name "$CONTAINER" --restart unless-stopped \
  -e MINERVA_NETWORK="$NETWORK" \
  -e MINERVA_NETWORK_ID="$NETWORK_ID" \
  -e MINERVA_GENESIS_HASH="$GENESIS_HASH" \
  -e MINERVA_BOOTNODES="$BOOTNODES" \
  "${NAT_ARGS[@]}" "${MINER_ARGS[@]}" \
  -v "$MINERVA_HOME/genesis.json:/genesis.json:ro" \
  -v "$VOLUME:/data" \
  -p 30303:30303/tcp -p 30303:30303/udp \
  -p 127.0.0.1:8545:8545 \
  "$IMAGE" >/dev/null

sleep 8
if ! docker ps --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  docker logs "$CONTAINER" | tail -n 40
  fail "the node exited right after start; the log above says why"
fi

cat <<DONE

Minerva node is running (chain $NETWORK_ID, source commit $COMMIT).

  follow the log      docker logs -f $CONTAINER
  health check        docker exec $CONTAINER minerva-geth doctor --rpc http://127.0.0.1:8545 --network $NETWORK --genesis /genesis.json
  local RPC           http://127.0.0.1:8545   (not exposed to the internet)
  stop / start        docker stop $CONTAINER / docker start $CONTAINER
  update              run this script again

"no peers" is normal in the first minute. Expect the doctor to pass every check once synced;
the chain is young, so a full sync takes minutes.
DONE
