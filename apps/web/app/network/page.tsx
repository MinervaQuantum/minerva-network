import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { NetworkStats } from "@/components/network/NetworkStats";
import { DEVNET, MAINNET, PROTOCOL, TESTNET, WALLET, shortHex } from "@/lib/site";
import { ArtPanel } from "@/components/brand/Art";
import { CoinLoop } from "@/components/brand/CoinLoop";
import { SpecSheet } from "@/app/sections/SpecSheet";

export const metadata: Metadata = {
  title: "Network",
  description:
    "Minerva mainnet 77139 and testnet 77138: node setup, mining setup, genesis hashes, bootnodes, public RPC and relayer endpoints, live chain statistics.",
};

export default function NetworkPage() {
  return (
    <>
      <PageHeader
        eyebrow="Network"
        title="Network"
        lede="Mainnet, chain id 77139, live since 4 December 2026 with two operator nodes serving as bootnodes; genesis file, genesis hash and enodes are published. The public testnet (chain 77138) stays up for development. This page covers node setup, mining setup and the public endpoints."
        art="proof-work"
        artCaption="Proof of work"
      />

      <section className="wrap rule py-12">
        <NetworkStats />
      </section>

      <SpecSheet />

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">Networks</h2>
        </div>
        <dl className="lg:col-span-8">
          <div className="kv">
            <dt>{DEVNET.profile}</dt>
            <dd>chain {DEVNET.chainId} · local</dd>
          </div>
          <div className="kv">
            <dt>{TESTNET.profile}</dt>
            <dd>
              chain {TESTNET.chainId} · relaunched {TESTNET.relaunchedOn}
            </dd>
          </div>
          <div className="kv">
            <dt>{MAINNET.profile}</dt>
            <dd>
              chain {MAINNET.chainId} · launched {MAINNET.launchedOn} · {MAINNET.operatorNodes} operator nodes
            </dd>
          </div>
        </dl>
      </section>

      <section id="run" className="wrap rule grid gap-10 py-14 lg:grid-cols-12 scroll-mt-24">
        <div className="lg:col-span-4">
          <h2 className="font-display text-[28px]">Node setup</h2>
          <p className="mt-4 text-[14px] text-ink-2">
            Mainnet, chain {MAINNET.chainId}. Initialise from the published genesis, connect to the bootnodes,
            verify block 0 against the published hash, confirm a peer, then enable mining. The node refuses a
            genesis whose hash differs from the pinned one. The testnet (chain {TESTNET.chainId}) uses the same
            steps with the files at {TESTNET.site}.
          </p>
        </div>
        <div className="lg:col-span-8">
          <dl>
            <div className="kv">
              <dt>Genesis hash</dt>
              <dd>{MAINNET.genesisHash}</dd>
            </div>
            <div className="kv">
              <dt>Genesis file</dt>
              <dd>
                <a href={MAINNET.genesisFile} className="link" rel="noreferrer noopener">
                  {MAINNET.genesisFile}
                </a>
              </dd>
            </div>
            <div className="kv">
              <dt>Bootnodes</dt>
              <dd className="break-all">
                {MAINNET.bootnodes[0]}
                <br />
                {MAINNET.bootnodes[1]}
              </dd>
            </div>
            <div className="kv">
              <dt>Public RPC</dt>
              <dd>{MAINNET.rpc} (POST, rate limited)</dd>
            </div>
            <div className="kv">
              <dt>Explorer</dt>
              <dd>
                <a href={MAINNET.explorer} className="link" rel="noreferrer noopener">
                  {MAINNET.explorer}
                </a>
              </dd>
              <dt>Blockscout (independent)</dt>
              <dd>
                <a href={MAINNET.blockscout} className="link" rel="noreferrer noopener">
                  {MAINNET.blockscout}
                </a>
              </dd>
              <dt>Relayer · indexer · bridge</dt>
              <dd className="break-all">
                {MAINNET.relayer} · {MAINNET.indexer} · {MAINNET.bridge}
              </dd>
              <dt>Genesis allocations</dt>
              <dd>
                {MAINNET.genesisAlloc.map(([addr, name, what]) => `${name} (${addr}): ${what}`).join(" · ")}; every other account started at zero
              </dd>
            </div>
            <div className="kv">
              <dt>Testnet (chain {TESTNET.chainId})</dt>
              <dd className="break-all">
                genesis {shortHex(TESTNET.genesisHash, 10, 8)} · {TESTNET.rpc} · faucet {TESTNET.faucet} · {TESTNET.explorer}
              </dd>
            </div>
            <div className="kv">
              <dt>Testnet test assets</dt>
              <dd>
                {TESTNET.testAssets.token.symbol} (ERC-20) {TESTNET.testAssets.token.address} · {TESTNET.testAssets.collectible.symbol} (ERC-721){" "}
                {TESTNET.testAssets.collectible.address}; deployed from the treasury account with a MinervaPQTxV1 contract creation
              </dd>
            </div>
          </dl>
          <pre className="panel mono mt-8 overflow-x-auto p-5 text-[13px] leading-relaxed">{`# build the node image from the repository (or use the release binary)
docker build -f infra/Dockerfile.node -t minerva/minerva-geth:local .

# bare metal: initialise the data directory from the published genesis, then start
minerva-geth --datadir ~/minerva init genesis.json
minerva-geth --datadir ~/minerva --networkid ${MAINNET.chainId} \\
  --bootnodes "${MAINNET.bootnodes.join(",")}" \\
  --http --http.addr 127.0.0.1 --http.api eth,net,web3,minerva

# check the node against the published facts
minerva-geth genesis-hash genesis.json     # must print ${shortHex(MAINNET.genesisHash, 10, 8)}
minerva-geth doctor --rpc http://127.0.0.1:8545`}</pre>
          <ul className="mt-6 flex flex-col gap-2">
            <li>
              <Link href="/docs/mainnet-config/" className="link arrow text-[15px]">
                Mainnet configuration and join instructions
              </Link>
            </li>
            <li>
              <Link href="/docs/testnet-config/" className="link arrow text-[15px]">
                Testnet configuration and join instructions
              </Link>
            </li>
            <li>
              <Link href="/docs/testnet-launch/" className="link arrow text-[15px]">
                Launch runbook: image, compose file, preflight, doctor
              </Link>
            </li>
            <li>
              <Link href="/docs/release-process/" className="link arrow text-[15px]">
                Verify a release: reproducible builds, SSH and ML-DSA-65 signatures
              </Link>
            </li>
          </ul>
        </div>
      </section>

      <section id="mine" className="wrap rule grid gap-10 py-14 lg:grid-cols-12 scroll-mt-24">
        <div className="lg:col-span-4">
          <h2 className="font-display text-[28px]">Mining setup</h2>
          <p className="mt-4 text-[14px] text-ink-2">
            Ethash Proof of Work. The reward address must be a Minerva account; rewards and the miner
            share of base fees are credited to its balance.
          </p>
          <div className="mt-8 flex items-center gap-5">
            <CoinLoop size={160} />
            <p className="mono text-[13px] text-ink-2">
              MRV, the native coin: 1 MRV per block in the first era, halving every 10,500,000 blocks.
            </p>
          </div>
        </div>
        <div className="lg:col-span-8">
          <dl>
            <div className="kv">
              <dt>Emission</dt>
              <dd>{PROTOCOL.emission}</dd>
            </div>
            <div className="kv">
              <dt>Genesis difficulty</dt>
              <dd>{MAINNET.genesisDifficulty} on mainnet ({TESTNET.genesisDifficulty} on the testnet), sized for CPU miners at roughly 15 s per block; adjusts with the network</dd>
            </div>
            <div className="kv">
              <dt>Reward address</dt>
              <dd>a Minerva account address (for example one created in Minerva Wallet {WALLET.version})</dd>
            </div>
          </dl>
          <pre className="panel mono mt-8 overflow-x-auto p-5 text-[13px] leading-relaxed">{`minerva-geth --datadir ~/minerva --networkid ${MAINNET.chainId} \\
  --bootnodes "<bootnode enodes, see above>" \\
  --mine --miner.threads 4 --miner.etherbase 0xYOUR_MINERVA_ACCOUNT

# rewards go to a Minerva account; only its ML-DSA-65 key can spend them.`}</pre>
          <div className="mt-8">
            <ArtPanel name="open-mining" caption="Open mining" aspect="aspect-[21/9]" />
          </div>
          <ul className="mt-6 flex flex-col gap-2">
            <li>
              <Link href="/docs/supply-statement/" className="link arrow text-[15px]">
                Supply statement: schedule, fee split, allocations
              </Link>
            </li>
            <li>
              <a href={WALLET.downloads} className="link arrow text-[15px]" rel="noreferrer noopener">
                Create a reward account with Minerva Wallet {WALLET.version}
              </a>
            </li>
          </ul>
        </div>
      </section>

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">Operational notes</h2>
        </div>
        <ul className="lg:col-span-8 grid gap-4 md:grid-cols-2">
          {[
            ["Two operator nodes", `The mainnet runs on two operator nodes in different data centres, both serving as bootnodes, since ${MAINNET.launchedOn}. Independently run bootnodes are welcome and will be listed. The testnet has a single operator node.`],
            ["Launch history", `Mainnet genesis of ${MAINNET.launchedOn}, hash ${shortHex(MAINNET.genesisHash, 10, 8)}; the testnet was relaunched on ${TESTNET.relaunchedOn} from a genesis built with metadata-free contract bytecode.`],
            ["Rate limits", "The public RPC accepts POST only and is rate limited per address; run your own node for sustained reads."],
            ["Reporting", "Figures on this page come from the mainnet RPC with a timestamp. Estimates are labeled as estimates."],
          ].map(([title, body]) => (
            <li key={title} className="panel p-5">
              <h3 className="font-display text-[16px]">{title}</h3>
              <p className="mt-2 text-[13px] text-ink-2">{body}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
