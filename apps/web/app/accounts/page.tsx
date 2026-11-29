import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { SecurityCenter } from "@/app/sections/SecurityCenter";
import { PROTOCOL } from "@/lib/site";
import { FlyerStrip } from "@/components/brand/FlyerStrip";

export const metadata: Metadata = {
  title: "Accounts",
  description:
    "Minerva accounts: CREATE2-derived addresses, ML-DSA-65 Control Keys recorded on-chain, policy versions, scoped device keys, and the Recovery Kit.",
};

const LIFECYCLE = [
  {
    step: "Create",
    body: "An account address is derived with CREATE2 from the factory, the initial ML-DSA-65 key and a salt. It can receive funds before any contract exists, and it can deploy itself with its own first transaction.",
  },
  {
    step: "Authorize",
    body: "Every native transaction carries the account, the public key, the algorithm, the policy version and a signature over a hash that binds chain id, nonce and the whole envelope. The node verifies it against the account's control record before gas is charged.",
  },
  {
    step: "Rotate",
    body: "rotatePQKey, signed by the current key, writes the new key commitment and increments the policy version in the Account Control Registry. From that block the previous key is rejected on the native path at every policy version.",
  },
  {
    step: "Delegate",
    body: "Device keys are enrolled with scopes: allowed targets or any, a value limit per window, an expiry, and protected targets no scope can include. Consensus admits a device key only for zero-value self-calls; the account contract enforces the scope.",
  },
  {
    step: "Recover",
    body: "Today recovery means restoring the encrypted ML-DSA key from the Recovery Kit and rotating. Policy-based recovery (guardians) would end in the same registry write; it is planned, not shipped.",
  },
];

export default function AccountsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Accounts"
        title="Minerva accounts"
        lede="Every account is a contract at a CREATE2-derived address, controlled by an ML-DSA-65 key that is recorded on-chain and can be rotated. There are no externally owned accounts."
        art="smart-accounts"
        artCaption="Smart accounts"
      />

      <section id="lifecycle" className="pale scroll-mt-24">
        <div className="wrap section">
          <h2 className="eyebrow">Account lifecycle</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-5">
            {LIFECYCLE.map((item, i) => (
              <li key={item.step} className="relative">
                <div className="flex items-center gap-3">
                  <span className="mono flex h-8 w-8 items-center justify-center border border-pale-ink-2 text-[12px]">{i + 1}</span>
                  {i < LIFECYCLE.length - 1 ? <span className="hidden h-px flex-1 bg-pale-line md:block" aria-hidden="true" /> : null}
                </div>
                <h3 className="mt-5 font-display text-[20px]">{item.step}</h3>
                <p className="mt-3 text-[14px] leading-relaxed text-pale-ink-2">{item.body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-12 max-w-[70ch] border-t border-pale-line pt-6 text-[14px] text-pale-ink-2">
            The diagram follows the implemented model. The steps marked as planned are design targets
            and are labeled as such on the{" "}
            <Link href="/core-v1/" className="link">
              Core v1 page
            </Link>
            .
          </p>
        </div>
      </section>

      <FlyerStrip
        eyebrow="Overview graphics"
        items={[
          { slug: "account-design", alt: "Familiar addresses. Smarter accounts.", href: "#lifecycle" },
          { slug: "key-renewal", alt: "New keys. Same address.", href: "/#account" },
          { slug: "account-recovery", alt: "Recovery by design.", href: "#security-center" },
        ]}
      />

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">Native transaction</h2>
          <p className="mt-4 text-[14px] text-ink-2">
            MinervaPQTxV1 is the only transaction type a Minerva network accepts. Legacy Ethereum types are
            invalid by consensus, so no ECDSA path exists for any account.
          </p>
        </div>
        <dl className="lg:col-span-8">
          <div className="kv">
            <dt>Type byte</dt>
            <dd>{PROTOCOL.txType}</dd>
          </div>
          <div className="kv">
            <dt>Fields</dt>
            <dd>chainId, nonce, fees, gas, account, factorySalt, to, value, data, accessList, pqAlgorithm, pqPublicKey, policyVersion, pqSignature</dd>
          </div>
          <div className="kv">
            <dt>Signing context</dt>
            <dd>{PROTOCOL.signingContext}</dd>
          </div>
          <div className="kv">
            <dt>Account context</dt>
            <dd>{PROTOCOL.accountContext} (executePQ, rotatePQKey, isValidSignature)</dd>
          </div>
          <div className="kv">
            <dt>Authorizing key in-contract</dt>
            <dd>MINERVA_TX_CONTEXT precompile at {PROTOCOL.precompiles[1].address}</dd>
          </div>
          <div className="kv">
            <dt>Control record</dt>
            <dd>AccountControlRegistry at {PROTOCOL.systemContracts[3].address}: commitment, algorithm, policyVersion</dd>
          </div>
        </dl>
      </section>

      <SecurityCenter standalone />

      <section className="wrap rule py-14">
        <h2 className="eyebrow">Documentation</h2>
        <ul className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            { href: "/docs/pq-native-transaction-layer/", label: "PQ-native transaction layer", note: "sender rule, node responsibilities, device keys" },
            { href: "/docs/architecture/", label: "Architecture overview", note: "node, precompile, contracts, services" },
            { href: "/docs/sdk/", label: "@minervaquantum/sdk", note: "create accounts and send native transactions" },
          ].map((item) => (
            <li key={item.href} className="panel p-5">
              <Link href={item.href} className="font-display text-[17px] arrow">
                {item.label}
              </Link>
              <p className="mt-1 text-[13px] text-ink-2">{item.note}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
