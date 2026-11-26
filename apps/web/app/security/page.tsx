import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { AuthorizationPath } from "@/app/sections/AuthorizationPath";
import { EXACT_CLAIM, PROTOCOL } from "@/lib/site";
import { FlyerStrip } from "@/components/brand/FlyerStrip";

export const metadata: Metadata = {
  title: "Security",
  description:
    "Minerva security model: the account-control claim, ML-DSA-65 primitives, the authorization path from wallet to block validation, coverage and known gaps.",
};

export default function SecurityPage() {
  return (
    <>
      <PageHeader
        eyebrow="Security"
        title="Security model"
        lede={<span className="text-ink">“{EXACT_CLAIM}”</span>}
        art="quantum-signatures"
        artCaption="Post-quantum signatures"
      >
        <p className="max-w-[60ch] text-[15px] text-ink-2">
          This is an account-control claim, not a statement about every subsystem. It holds on the devnet
          and the public testnet for default account funds, where execution and key rotation require an
          ML-DSA-65 signature. Protocol and admin controls are a release gate: each must be a Minerva
          account or a stricter post-quantum policy before the claim covers it.
        </p>
      </PageHeader>

      <section className="wrap rule grid gap-10 py-12 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">Primitives</h2>
        </div>
        <dl className="lg:col-span-8">
          <div className="kv">
            <dt>Account signatures</dt>
            <dd>{PROTOCOL.algorithm}</dd>
          </div>
          <div className="kv">
            <dt>Verifier</dt>
            <dd>native precompile at {PROTOCOL.precompiles[0].address}, Cloudflare CIRCL implementation</dd>
          </div>
          <div className="kv">
            <dt>Signing context</dt>
            <dd>{PROTOCOL.signingContext} (constant, not signer-chosen)</dd>
          </div>
          <div className="kv">
            <dt>Key and signature size</dt>
            <dd>
              {PROTOCOL.publicKeyBytes} and {PROTOCOL.signatureBytes} bytes
            </dd>
          </div>
          <div className="kv">
            <dt>Fallback research</dt>
            <dd>SLH-DSA (FIPS 205) and SPHINCS-, research only</dd>
          </div>
          <div className="kv">
            <dt>Ordering</dt>
            <dd>Proof of Work; a separate security property from authorization</dd>
          </div>
        </dl>
      </section>

      <AuthorizationPath standalone />

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">Coverage</h2>
        </div>
        <div className="lg:col-span-8 grid gap-8 md:grid-cols-2">
          <div>
            <h3 className="font-display text-[18px]">Covered on devnet and testnet</h3>
            <ul className="mt-4 flex flex-col gap-2 text-[14px] text-ink-2">
              <li>Default account funds and execution</li>
              <li>Control Key rotation and rotated-out key rejection</li>
              <li>Device keys with scopes and consensus-level revocation</li>
              <li>Native-only transaction types, by consensus</li>
              <li>Faucet, relayer and miner addresses without any EOA key</li>
              <li>Release builds: reproducible, signed classically and with ML-DSA-65</li>
            </ul>
          </div>
          <div>
            <h3 className="font-display text-[18px]">Release gates and known gaps</h3>
            <ul className="mt-4 flex flex-col gap-2 text-[14px] text-ink-2">
              <li>Protocol and admin controls: no privileged production control exists yet; any future one must be PQ-controlled</li>
              <li>Bridge guardians are classical keys; the bridge is a separate gate</li>
              <li>Node identity and transport are classical; a PQ design exists, no code</li>
              <li>Policy-based recovery (guardians) is planned, not shipped</li>
              <li>No independent review; no multi-node verification</li>
            </ul>
          </div>
        </div>
      </section>

      <FlyerStrip
        items={[
          { slug: "quantum-authorization", alt: "Post-quantum signatures.", href: "/core-v1/#mldsa" },
          { slug: "runtime-security", alt: "Security beyond the wallet.", href: "#path" },
          { slug: "quantum-runtime", alt: "Quantum runtime", href: "/docs/threat-model/" },
        ]}
      />

      <section className="wrap rule grid gap-10 py-14 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <h2 className="eyebrow">Documentation</h2>
        </div>
        <ul className="lg:col-span-8 grid gap-4 md:grid-cols-2">
          {[
            { href: "/core-v1/", label: "Core v1 evidence", note: "status and scope per verification area" },
            { href: "/docs/threat-model/", label: "Threat model", note: "assets, adversary, what is not claimed" },
            { href: "/docs/coverage-matrix/", label: "Coverage matrix", note: "surface by surface" },
            { href: "/docs/admin-control-inventory/", label: "Admin control inventory", note: "every privileged surface and its signer mode" },
            { href: "/docs/release-process/", label: "Release process", note: "reproducible builds and dual signing" },
            { href: "/bridge/", label: "Bridge status and risk", note: "separate gate, classical guardians" },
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
