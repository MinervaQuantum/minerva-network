import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { MAINNET, PROTOCOL, TESTNET, WALLET } from "@/lib/site";
import { FlyerStrip } from "@/components/brand/FlyerStrip";

export const metadata: Metadata = {
  title: "Build",
  description:
    "Developer documentation: TypeScript SDK, account creation, the MinervaPQTxV1 transaction format, system contract addresses, EVM compatibility notes.",
};

const SAMPLE = `import {
  createMinervaClient,
  createPQAccount,
  getMrvBalance,
  sendPQTransaction,
} from "@minervaquantum/sdk";

const client = createMinervaClient({ networkName: "testnet" });

// A new ML-DSA-65 account. Its address exists before any contract does.
const account = createPQAccount();
const balance = await getMrvBalance(client, account.address);

// policyVersion is resolved from the chain before signing, so a rotated-out
// key is refused here, not after submission.
const txHash = await sendPQTransaction(client, {
  nonce: await client.getTransactionCount(account.address),
  gasTipCap: 1_000_000_000n,
  gasFeeCap: 2_000_000_000n,
  gas: 21_000n,
  to: "0x000000000000000000000000000000000000dEaD",
  value: 1_000_000_000_000_000_000n,
  pqPublicKey: account.publicKey,
  pqPrivateKey: account.privateKey,
});`;

export default function BuildPage() {
  return (
    <>
      <PageHeader
        eyebrow="Build"
        title="Build on Minerva"
        lede="Standard EVM execution at Shanghai rules with 0x addresses. The difference is the sender: every transaction comes from a post-quantum smart account, and the SDK constructs and signs it."
        art="smart-contracts"
        artCaption="Smart contracts"
      />

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="font-display text-[28px]">SDK</h2>
          <p className="mt-4 text-[14px] text-ink-2">
            @minervaquantum/sdk exposes network metadata, JSON-RPC helpers, balances, account status reads and
            native transaction helpers. It holds no keys and no service secrets.
          </p>
          <ul className="mt-6 flex flex-col gap-2">
            <li>
              <Link href="/docs/sdk/" className="link arrow text-[15px]">
                @minervaquantum/sdk reference
              </Link>
            </li>
            <li>
              <Link href="/docs/pq-native-tx/" className="link arrow text-[15px]">
                @minervaquantum/pq-native-tx: encoder, signer, release signing
              </Link>
            </li>
          </ul>
        </div>
        <div className="lg:col-span-8">
          <pre className="panel mono overflow-x-auto p-5 text-[13px] leading-relaxed">{SAMPLE}</pre>
        </div>
      </section>

      <FlyerStrip
        items={[
          { slug: "developer-tools", alt: "Build what comes next.", href: "/docs/sdk/" },
          { slug: "programmable-foundations", alt: "Programmable foundations.", href: "/docs/pq-native-transaction-layer/" },
          { slug: "smart-contracts", alt: "Smart contracts", href: "/docs/architecture/" },
        ]}
      />

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="font-display text-[28px]">Protocol constants</h2>
        </div>
        <dl className="lg:col-span-8">
          <div className="kv">
            <dt>Transaction type</dt>
            <dd>{PROTOCOL.txType} (MinervaPQTxV1)</dd>
          </div>
          <div className="kv">
            <dt>Signing context</dt>
            <dd>{PROTOCOL.signingContext}</dd>
          </div>
          {PROTOCOL.precompiles.map((p) => (
            <div key={p.address} className="kv">
              <dt>{p.name}</dt>
              <dd>{p.address}</dd>
            </div>
          ))}
          {PROTOCOL.systemContracts.map((c) => (
            <div key={c.address} className="kv">
              <dt>{c.name}</dt>
              <dd>{c.address}</dd>
            </div>
          ))}
          <div className="kv">
            <dt>Mainnet RPC</dt>
            <dd>
              {MAINNET.rpc} · chain {MAINNET.chainId}
            </dd>
          </div>
          <div className="kv">
            <dt>Testnet RPC</dt>
            <dd>
              {TESTNET.rpc} · chain {TESTNET.chainId}
            </dd>
          </div>
        </dl>
      </section>

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="font-display text-[28px]">Compatibility notes</h2>
          <p className="mt-4 text-[14px] text-ink-2">
            Decisions are documented and fixed; a future change ships as a named fork, never a silent
            edit.
          </p>
        </div>
        <ul className="lg:col-span-8 grid gap-4 md:grid-cols-2">
          {[
            ["EVM", PROTOCOL.evm],
            ["Senders", "Every sender is a Minerva account. ecrecover still exists for contract logic, but no EOA can send a transaction; use ERC-1271 (isValidSignature) to verify account signatures."],
            ["Permits and signers", "Flows that assume an ECDSA signer (permit, EIP-712 with ecrecover against the account) do not apply to Minerva accounts. Design around contract signatures."],
            ["Gas", "A native transaction is about 5.4 KB before calldata; ML-DSA verification currently costs a flat 250,000 gas placeholder."],
            ["RPC", "Standard eth_* methods plus the minerva namespace: sendRawPQTransaction, getAccountControl, getDeviceKey, networkInfo, getSmartAccountDeploymentState, getAccountSecurityMode, getAccountReadiness, getMiningStatus, getDifficulty, getHashrate and getNetworkSecurityStatus."],
            ["Decoding", "Dispatch on the first byte: 0x4D goes to the Minerva decoder. Never hand a Minerva envelope to a generic Ethereum parser."],
          ].map(([title, body]) => (
            <li key={title} className="panel p-5">
              <h3 className="font-display text-[16px]">{title}</h3>
              <p className="mt-2 text-[13px] text-ink-2">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="font-display text-[28px]">Wallet integration</h2>
        </div>
        <div className="lg:col-span-8 text-[15px] text-ink-2">
          <p>
            Minerva Wallet {WALLET.version} (mobile, browser extension, desktop) injects an EIP-1193
            provider with the Minerva chain and routes eth_sendTransaction through the account's
            post-quantum path. Integrate the existing wallet and SDK rather than a generic EVM wallet
            flow; a classical wallet cannot produce a valid Minerva signature.
          </p>
          <ul className="mt-6 flex flex-col gap-2">
            <li>
              <a href={WALLET.downloads} className="link arrow" rel="noreferrer noopener">
                Download Minerva Wallet {WALLET.version}
              </a>
            </li>
            <li>
              <Link href="/accounts/" className="link arrow">
                The account model and Security Center
              </Link>
            </li>
            <li>
              <Link href="/docs/run-devnet/" className="link arrow">
                Run a local devnet for development
              </Link>
            </li>
          </ul>
        </div>
      </section>
    </>
  );
}
