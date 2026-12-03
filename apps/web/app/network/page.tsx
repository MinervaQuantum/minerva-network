import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { NetworkStats } from "@/components/network/NetworkStats";
import { DEVNET, MAINNET, PROTOCOL, TESTNET, WALLET, shortHex } from "@/lib/site";
import { ArtPanel } from "@/components/brand/Art";
import { CoinLoop } from "@/components/brand/CoinLoop";

export const metadata: Metadata = {
  title: "Network",
  description:
    "Minerva testnet 77138: node setup, mining setup, genesis hash, bootnode, public RPC, faucet and relayer endpoints, live chain statistics.",
};

export default function NetworkPage() {
  return (
    <>
      <PageHeader
        eyebrow="Network"
        title="Network"
        lede="Public testnet, chain id 77138. One operator node serves as bootnode; genesis file, genesis hash and enode are published. This page covers node setup, mining setup and the public endpoints."
        art="proof-work"
        artCaption="Proof of work"
      />

      <section className="wrap rule py-12">
        <NetworkStats />
      </section>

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
            <dt>minerva-mainnet</dt>
            <dd>chain {MAINNET.chainId} · {MAINNET.status}</dd>
          </div>
        </dl>
      </section>

      <section id="run" className="wrap rule grid gap-10 py-14 lg:grid-cols-12 scroll-mt-24">
        <div className="lg:col-span-4">
          <h2 className="font-display text-[28px]">Node setup</h2>
          <p className="mt-4 text-[14px] text-ink-2">
            Initialise from the published genesis, connect to the bootnode, verify block 0 against the
            published hash, confirm a peer, then enable mining. The node refuses a genesis whose hash
            differs from the pinned one.
          </p>
        </div>
        <div className="lg:col-span-8">
          <dl>
            <div className="kv">
              <dt>Genesis hash</dt>
              <dd>{TESTNET.genesisHash}</dd>
            </div>
            <div className="kv">
              <dt>Genesis file</dt>
              <dd>
                <a href={TESTNET.genesisFile} className="link" rel="noreferrer noopener">
                  {TESTNET.genesisFile}
                </a>
              </dd>
            </div>
            <div className="kv">
              <dt>Bootnode</dt>
              <dd>{TESTNET.bootnode}</dd>
            </div>
            <div className="kv">
              <dt>Public RPC</dt>
              <dd>{TESTNET.rpc} (POST, rate limited)</dd>
            </div>
            <div className="kv">
              <dt>Explorer</dt>
              <dd>
                <a href={TESTNET.explorer} className="link" rel="noreferrer noopener">
                  {TESTNET.explorer}
                </a>
              </dd>
              <dt>Blockscout (independent)</dt>
              <dd>
                <a href={TESTNET.blockscout} className="link" rel="noreferrer noopener">
                  {TESTNET.blockscout}
                </a>
              </dd>
              <dt>Faucet · relayer · indexer</dt>
              <dd>
                {TESTNET.faucet} · {TESTNET.relayer} · {TESTNET.indexer}
              </dd>
            </div>
            <div className="kv">
              <dt>Test assets</dt>
              <dd>
                {TESTNET.testAssets.token.symbol} (ERC-20) {TESTNET.testAssets.token.address} · {TESTNET.testAssets.collectible.symbol} (ERC-721){" "}
                {TESTNET.testAssets.collectible.address}; deployed from the treasury account with a MinervaPQTxV1 contract creation
              </dd>
            </div>
          </dl>
          <pre className="panel mono mt-8 overflow-x-auto p-5 text-[12.5px] leading-relaxed">{`# build the node image from the repository (or use the release binary)
docker build -f infra/Dockerfile.node -t minerva/minerva-geth:local .

# bare metal: initialise the data directory from the published genesis, then start
minerva-geth --datadir ~/minerva init genesis.json
minerva-geth --datadir ~/minerva --networkid ${TESTNET.chainId} \\
  --bootnodes "${TESTNET.bootnode}" \\
  --http --http.addr 127.0.0.1 --http.api eth,net,web3,minerva

# check the node against the published facts
minerva-geth genesis-hash genesis.json     # must print ${shortHex(TESTNET.genesisHash, 10, 8)}
minerva-geth doctor --rpc http://127.0.0.1:8545`}</pre>
          <ul className="mt-6 flex flex-col gap-2">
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
            <p className="mono text-[12px] text-ink-2">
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
              <dd>{TESTNET.genesisDifficulty}, sized for a 4-thread CPU miner at roughly 15 s per block; adjusts with the network</dd>
            </div>
            <div className="kv">
              <dt>Reward address</dt>
              <dd>a Minerva account address (for example one created in Minerva Wallet {WALLET.version})</dd>
            </div>
          </dl>
          <pre className="panel mono mt-8 overflow-x-auto p-5 text-[12.5px] leading-relaxed">{`minerva-geth --datadir ~/minerva --networkid ${TESTNET.chainId} \\
  --bootnodes "<bootnode enode>" \\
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
            ["One operator node", "The public testnet currently has a single operator node that also serves as bootnode. A second, independently run bootnode is open work."],
            ["Relaunch history", `Relaunched on ${TESTNET.relaunchedOn} from a genesis built with metadata-free contract bytecode; the previous chain is archived, not served.`],
            ["Rate limits", "The public RPC accepts POST only and is rate limited per address; run your own node for sustained reads."],
            ["Reporting", "Figures on this page come from the testnet RPC with a timestamp. Estimates are labeled as estimates."],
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
