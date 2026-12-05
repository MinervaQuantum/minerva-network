#!/usr/bin/env bash
# Minerva mainnet node installer.
#
# One command from a fresh Ubuntu, Debian, Fedora, RHEL-family or Arch server to a running, verified
# mainnet peer: installs git, curl and Docker, opens the peer port in ufw or firewalld, builds
# minerva-geth from source, checks the genesis hash and starts the node under Docker with
# restart-on-reboot. Safe to run again: it updates the source, rebuilds and restarts the node,
# keeping the chain data.
#
#   curl -fsSL https://minervachain.org/install-node.sh -o install-node.sh
#   less install-node.sh            # read it first
#   sudo bash install-node.sh
#
# Options go on the sudo command line, after "sudo" (sudo drops variables set before it):
#   sudo MINERVA_MINER_ADDRESS=0x... bash install-node.sh
#
#   MINERVA_HOME=/opt/minerva        where source, genesis and settings live
#   MINERVA_PUBLIC_IP=1.2.3.4        skip detection and advertise this IPv4 or IPv6 address
#   MINERVA_SKIP_FIREWALL=1          do not touch ufw or firewalld
#   MINERVA_MINER_ADDRESS=0x...      also mine, paying rewards to this Minerva Account
#   MINERVA_MINER_THREADS=1          CPU threads to mine with
#
# Options are saved to MINERVA_HOME/node.env, so a plain re-run keeps the same settings; pass an
# option again to change it, or MINERVA_MINER_ADDRESS= (empty) to stop mining.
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

# Settings from the previous run apply unless the same variable is given again now.
SETTINGS="$MINERVA_HOME/node.env"
if [[ -f "$SETTINGS" ]]; then
  while IFS='=' read -r k v; do
    case $k in MINERVA_PUBLIC_IP|MINERVA_SKIP_FIREWALL|MINERVA_MINER_ADDRESS|MINERVA_MINER_THREADS)
      [[ -z "${!k+x}" ]] && printf -v "$k" '%s' "$v" ;;
    esac
  done < <(grep -E '^MINERVA_[A-Z_]+=[^[:space:]]*$' "$SETTINGS")
fi
[[ "$(uname -s)" == Linux ]] || fail "this installer supports Linux servers only"
[[ "$(uname -m)" =~ ^(x86_64|aarch64|arm64)$ ]] || fail "unsupported CPU architecture $(uname -m)"

if command -v apt-get >/dev/null; then PKG=apt
elif command -v dnf >/dev/null; then PKG=dnf
elif command -v yum >/dev/null; then PKG=yum
elif command -v pacman >/dev/null; then PKG=pacman
else fail "no apt-get, dnf, yum or pacman found; install git, curl and Docker by hand, then run the manual steps in the node guide"; fi

# ---------------------------------------------------------------- packages
say "Installing git and curl"
# Only what is missing: RHEL-family images ship curl-minimal, which conflicts with the curl package.
PKGS=(ca-certificates)
command -v curl >/dev/null || PKGS+=(curl)
command -v git >/dev/null || PKGS+=(git)
if [[ $PKG == apt ]]; then
  export DEBIAN_FRONTEND=noninteractive
  # A fresh cloud image runs apt-daily and unattended-upgrades right after boot and holds the apt
  # locks for minutes. Wait for them, and give every apt-get call (including Docker's installer)
  # a lock timeout instead of failing at once.
  if command -v systemctl >/dev/null; then
    for i in $(seq 1 120); do
      systemctl is-active -q apt-daily.service apt-daily-upgrade.service 2>/dev/null || break
      [[ $i == 1 ]] && echo "waiting for the system's first-boot package update to finish"
      sleep 5
    done
  fi
  APT_LOCK_CONF=/etc/apt/apt.conf.d/99minerva-install-lock-timeout
  echo 'DPkg::Lock::Timeout "600";' > "$APT_LOCK_CONF"
  trap 'rm -f "$APT_LOCK_CONF"' EXIT
  if command -v fuser >/dev/null; then
    for i in $(seq 1 120); do fuser /var/lib/apt/lists/lock /var/lib/dpkg/lock-frontend >/dev/null 2>&1 || break; sleep 5; done
  fi
fi
case $PKG in
  apt) apt-get update -qq; apt-get install -y -qq "${PKGS[@]}" >/dev/null ;;
  dnf) dnf install -y -q "${PKGS[@]}" >/dev/null ;;
  yum) yum install -y -q "${PKGS[@]}" >/dev/null ;;
  # Arch supports only full upgrades (-Syu); a partial -Sy can break installed libraries.
  pacman) pacman -Syu --noconfirm --needed "${PKGS[@]}" >/dev/null ;;
esac

say "Installing Docker"
if [[ $PKG == pacman ]]; then
  # get.docker.com does not support Arch; Docker and its build plugin come from the Arch repos.
  pacman -S --noconfirm --needed docker docker-buildx >/dev/null
elif ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com -o /tmp/get-docker.sh
  sh /tmp/get-docker.sh >/dev/null
  rm -f /tmp/get-docker.sh
fi
systemctl enable --now docker >/dev/null 2>&1 || true
if ! docker info >/dev/null 2>&1; then
  if [[ $PKG == pacman ]]; then
    fail "Docker is installed but not running. On Arch this usually means the kernel was just upgraded: reboot, then run this script again"
  fi
  fail "Docker is installed but not running; start it (systemctl start docker) and run this script again"
fi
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
  # The clone is owned by this installer: follow the published branch exactly.
  git -C "$MINERVA_HOME/network" fetch -q origin
  git -C "$MINERVA_HOME/network" reset -q --hard origin/main
else
  git clone -q "$REPO" "$MINERVA_HOME/network"
fi
COMMIT=$(git -C "$MINERVA_HOME/network" rev-parse --short HEAD)

say "Building minerva-geth from source at commit $COMMIT (one to twenty minutes depending on the CPU; needs about 3 GB of RAM)"
docker build -f "$MINERVA_HOME/network/infra/Dockerfile.node" -t "$IMAGE" "$MINERVA_HOME/network"

# ---------------------------------------------------------------- genesis
say "Fetching and checking the genesis"
curl -fsSL "$GENESIS_URL" -o "$MINERVA_HOME/genesis.json"
GOT=$(docker run --rm -v "$MINERVA_HOME/genesis.json:/genesis.json:ro" --entrypoint minerva-geth "$IMAGE" genesis-hash /genesis.json | tr -d '[:space:]')
[[ "$GOT" == "$GENESIS_HASH" ]] || fail "genesis hash mismatch: expected $GENESIS_HASH, file gives $GOT. Do not start the node."
echo "genesis hash $GENESIS_HASH confirmed"

# ---------------------------------------------------------------- public address
is_ipv4() { [[ "$1" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; }
is_ip()   { is_ipv4 "$1" || [[ "$1" =~ ^[0-9a-fA-F:]+:[0-9a-fA-F:.]*$ ]]; }
NAT_ARGS=()
if [[ -n "${MINERVA_PUBLIC_IP:-}" ]]; then
  is_ip "$MINERVA_PUBLIC_IP" || fail "MINERVA_PUBLIC_IP must be an IPv4 or IPv6 address, not a hostname"
  NAT_ARGS=(-e "MINERVA_P2P_NAT=extip:$MINERVA_PUBLIC_IP")
  echo "advertising $MINERVA_PUBLIC_IP to peers (from MINERVA_PUBLIC_IP)"
else
  # The bootnodes are IPv4, so ask for the IPv4 address explicitly: dual-stack hosts answer
  # some of these services over IPv6 otherwise.
  PUBLIC_IP=
  for u in https://api.ipify.org https://ipv4.icanhazip.com https://ifconfig.me/ip https://icanhazip.com; do
    PUBLIC_IP=$(curl -4 -fsS --max-time 5 "$u" 2>/dev/null | tr -d '[:space:]') || PUBLIC_IP=
    is_ipv4 "$PUBLIC_IP" && break
    PUBLIC_IP=
  done
  if [[ -n "$PUBLIC_IP" ]]; then
    NAT_ARGS=(-e "MINERVA_P2P_NAT=extip:$PUBLIC_IP")
    echo "advertising $PUBLIC_IP to peers"
  else
    echo "public IPv4 address not detected; set MINERVA_PUBLIC_IP=... to advertise one. Leaving NAT discovery to the node"
  fi
fi

MINER_ARGS=()
if [[ -n "${MINERVA_MINER_ADDRESS:-}" ]]; then
  [[ "$MINERVA_MINER_ADDRESS" =~ ^0x[0-9a-fA-F]{40}$ ]] || fail "MINERVA_MINER_ADDRESS is not a 0x address"
  MINER_ARGS=(-e "MINERVA_MINER_ETHERBASE=$MINERVA_MINER_ADDRESS" -e "MINERVA_MINER_THREADS=${MINERVA_MINER_THREADS:-1}")
  echo "mining enabled, rewards to $MINERVA_MINER_ADDRESS"
fi

# Remember the options for the next run.
mkdir -p "$MINERVA_HOME"
{
  echo "# Written by install-node.sh; a re-run reads these unless the variable is passed again."
  for k in MINERVA_PUBLIC_IP MINERVA_SKIP_FIREWALL MINERVA_MINER_ADDRESS MINERVA_MINER_THREADS; do
    [[ -n "${!k:-}" ]] && echo "$k=${!k}"
  done
} > "$SETTINGS"
chmod 600 "$SETTINGS"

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
# A container under --restart still shows in docker ps while crash-looping, so inspect its state.
STATE=$(docker inspect -f '{{.State.Status}} {{.RestartCount}}' "$CONTAINER")
if [[ "$STATE" != "running 0" ]]; then
  docker logs --tail 40 "$CONTAINER" 2>&1
  fail "the node is not running cleanly (state: $STATE); the log above says why"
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
