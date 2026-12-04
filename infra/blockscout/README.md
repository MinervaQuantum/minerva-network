# Blockscout for the Minerva testnet

An independent, upstream explorer running next to the Minerva explorer (`apps/explorer`), so anyone
can cross-check what our own indexer shows. Served at <https://blockscout.minervachain.org>.

## Layout

| Piece | Where |
| --- | --- |
| Compose stack (Postgres x2, Redis, backend, frontend, stats, sig-provider, visualizer, internal nginx) | `docker-compose.yml`, runs from `/opt/minerva/blockscout` on the testnet host |
| Backend / frontend / stats settings | `envs/*.env` (no secrets) |
| Internal proxy, one origin for UI + API + websocket + `/stats-service` + `/visualizer-service` | `proxy/default.conf.template`, published on `127.0.0.1:18560` |
| Host nginx (TLS by certbot) | `../nginx/blockscout.minervachain.org.conf` |
| Secrets (`BLOCKSCOUT_DB_PASSWORD`, `BLOCKSCOUT_STATS_DB_PASSWORD`, `BLOCKSCOUT_SECRET_KEY_BASE`) | `/opt/minerva/secrets/blockscout.env`, mode 600, symlinked as `/opt/minerva/blockscout/.env` |

The backend joins the node's compose network (`minerva-testnet_default`) and reads the dedicated
archive node at `http://minerva-archive-node:8545` (service `minerva-archive-node` in
`../docker-compose.minerva-testnet.yml`: non-mining, `--gcmode archive`, `debug` namespace, RPC also on
`127.0.0.1:8547` of the host). The public node prunes old state, which broke historical balances,
contract-code fetching and traces.

## Images

The public `ghcr.io/blockscout/*` images stop at backend 9.0.2 and frontend v2.3.5 (releases after
that are promoted from a private registry). 9.0.2 cannot decode MinervaPQTxV1 (`v`, `r`, `s` are
`null`), so the current releases are built from source on the host:

```sh
cd ~/build
git clone --depth 1 --branch v12.1.0 https://github.com/blockscout/blockscout.git blockscout
git clone --depth 1 --branch v2.13.1 https://github.com/blockscout/frontend.git blockscout-frontend
(cd blockscout && docker build -f docker/Dockerfile --build-arg RELEASE_VERSION=12.1.0 \
   --build-arg CHAIN_TYPE=default -t minerva/blockscout-backend:12.1.0 .)
(cd blockscout-frontend && docker build -t minerva/blockscout-frontend:2.13.1 .)
```

Both builds take a few minutes on the 16-core host. Bump the tags in `docker-compose.yml`
(`BLOCKSCOUT_BACKEND_IMAGE`, `BLOCKSCOUT_FRONTEND_IMAGE`) when upgrading. No source patches are
applied: upstream v12.1.0 maps null signature fields to 0 and ignores the PQ-specific JSON fields.

## Operating

```sh
cd /opt/minerva/blockscout
sudo docker compose up -d            # .env -> the secrets file, so no --env-file is needed
sudo docker compose ps
sudo docker logs --tail 50 minerva-blockscout-backend-1
curl -s 127.0.0.1:18560/api/v2/stats
```

Notes:

- Internal transactions come from `debug_traceBlockByNumber` (callTracer) on the archive node.
  Trace-based PoW block rewards stay disabled (`INDEXER_DISABLE_BLOCK_REWARD_FETCHER=true`): geth-style
  nodes have no `trace_block`.
- Source verification runs in the local `smart-contract-verifier` container (the hosted
  eth-bytecode-db answered 504). `node scripts/explorer/verify-contracts-blockscout.mjs` submits the
  known contracts. The Minerva explorer keeps its own verification (`pnpm explorer:verify-contracts`).
- Initial sync of ~287k mostly empty blocks took about two minutes; the archive node itself synced
  from the public node in about three.
- Reset: `sudo docker compose down -v` in `/opt/minerva/blockscout` drops both databases and the
  backend's dets files, and the next `up -d` re-indexes from genesis.

## Going live on a new host name

1. DNS: `A`/`AAAA` record `blockscout.minervachain.org` -> the testnet host (DNS only, no proxy).
2. Host nginx: install `../nginx/blockscout.minervachain.org.conf` under `sites-available`,
   symlink into `sites-enabled`, `sudo nginx -t && sudo systemctl reload nginx`.
3. TLS: `sudo certbot --nginx -d blockscout.minervachain.org` (adds the 443 server block).
4. Check `https://blockscout.minervachain.org/api/v2/stats` and the home page.

## Mainnet host

The same stack runs on `minerva-mainnet-1` with the env files under `envs.minerva-mainnet/` (chain
77139, hostnames `blockscout-mainnet.minervachain.org` and `mainnet.minervachain.org`). The secrets
file `/opt/minerva/secrets/blockscout.env` there additionally sets `BLOCKSCOUT_ENV_DIR=envs.minerva-mainnet`
and `MINERVA_NODE_NETWORK=minerva-mainnet_default`, so `docker compose up -d` from
`/opt/minerva/blockscout` needs no other flags. Host nginx: `../nginx/blockscout-mainnet.minervachain.org.conf`
(certbot after DNS). The six images (`minerva/blockscout-backend:12.1.0`, `minerva/blockscout-frontend:2.13.1`,
stats, smart-contract-verifier, sig-provider, visualizer) were copied from the testnet host on 2026-12-04.
The frontend downloads `NEXT_PUBLIC_NETWORK_LOGO` / `NEXT_PUBLIC_NETWORK_ICON` at start and refuses to
start if they are unreachable; the mainnet env therefore points them at `https://minervachain.org/brand/`
instead of the (not yet resolving) mainnet host. Rehearsed on 2026-12-04 against the candidate genesis.
