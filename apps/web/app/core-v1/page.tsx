import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusChip } from "@/components/ui/StatusChip";
import { CORE_V1, NOT_CLAIMED, STATUS_MEANING, STATUS_ORDER } from "@/lib/evidence";
import { BUILD, TESTNET, WALLET } from "@/lib/site";

export const metadata: Metadata = {
  title: "Core v1 verification status",
  description:
    "Core v1, post-quantum account hardening: verification areas with status, test evidence, scope, reproduction steps and remaining work.",
};

const REPRO = [
  "cd network && pnpm install",
  "pnpm coregeth:build                # minerva-geth from clients/minerva-node/coregeth",
  "pnpm coregeth:test                 # Go suites incl. core, core/types, core/vm, core/txpool",
  "pnpm contracts:test                # Foundry: accounts, registries, scopes, migration reserve",
  "pnpm pq-native:acceptance          # documentation and configuration gate",
  "pnpm devnet:reset && pnpm devnet:start && pnpm node:doctor",
  "pnpm devnet:pq-native-raw-smoke && pnpm devnet:pq-rotation-smoke",
  "pnpm devnet:pq-device-key-smoke && pnpm devnet:migration-smoke && pnpm devnet:stop",
  "bash scripts/devnet/multinode-smoke.sh",
];

export default function CoreV1Page() {
  return (
    <>
      <PageHeader
        eyebrow="Core v1 · verification status"
        title="Post-quantum account hardening"
        lede="Verification areas with their status, the tests behind each status and the scope those tests cover. This is an engineering status page, not a certification."
        art="quantum-runtime"
        artCaption="Core v1"
      >
        <dl className="grid gap-x-10 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
          <Fact label="Tested version" value={BUILD.node} />
          <Fact label="Commit" value={`${BUILD.commit} · ${BUILD.date}`} />
          <Fact label="Last full run" value={`${BUILD.date}, devnet 77137 and testnet ${TESTNET.chainId}`} />
          <Fact label="Toolchain" value={`${BUILD.goToolchain}, Foundry, Node 22`} />
        </dl>
      </PageHeader>

      <section className="wrap rule py-12">
        <h2 className="eyebrow">Status labels</h2>
        <dl className="mt-6 grid gap-6 md:grid-cols-5">
          {STATUS_ORDER.map((status) => (
            <div key={status}>
              <dt>
                <StatusChip status={status} />
              </dt>
              <dd className="mt-3 text-[13px] text-ink-2">{STATUS_MEANING[status]}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="wrap rule py-12">
        <h2 className="eyebrow">Verification areas</h2>
        <div className="mt-8 flex flex-col">
          {CORE_V1.map((area) => (
            <article key={area.id} id={area.id} className="rule grid gap-6 py-10 lg:grid-cols-12 scroll-mt-24">
              <div className="lg:col-span-4">
                <h3 className="font-display text-[24px]">{area.area}</h3>
                <div className="mt-4">
                  <StatusChip status={area.status} />
                </div>
                <p className="mt-5 text-[14px] text-ink-2">{area.requirement}</p>
              </div>
              <div className="lg:col-span-8">
                <dl className="grid gap-6 md:grid-cols-2">
                  <div className="md:col-span-2">
                    <dt className="eyebrow">Evidence scope</dt>
                    <dd className="mt-2 text-[14px] text-ink-2">{area.scope}</dd>
                  </div>
                  <div>
                    <dt className="eyebrow">Evidence</dt>
                    <dd>
                      <ul className="mt-2 flex flex-col gap-2">
                        {area.evidence.map((item) => (
                          <li key={item} className="mono text-[13px] leading-relaxed text-ink">
                            {item}
                          </li>
                        ))}
                      </ul>
                    </dd>
                  </div>
                  <div>
                    <dt className="eyebrow">Reproduce</dt>
                    <dd>
                      <ul className="mt-2 flex flex-col gap-2">
                        {area.reproduce.map((item) => (
                          <li key={item} className="mono text-[13px] leading-relaxed text-ink-2">
                            {item}
                          </li>
                        ))}
                      </ul>
                    </dd>
                    {area.limitations.length ? (
                      <>
                        <dt className="eyebrow mt-6 text-warn">Remaining</dt>
                        <dd>
                          <ul className="mt-2 flex flex-col gap-2">
                            {area.limitations.map((item) => (
                              <li key={item} className="text-[13px] leading-relaxed text-ink-2">
                                {item}
                              </li>
                            ))}
                          </ul>
                        </dd>
                      </>
                    ) : null}
                  </div>
                </dl>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="wrap rule grid gap-10 py-12 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <h2 className="eyebrow">What this page does not claim</h2>
          <ul className="mt-6 flex flex-col gap-3">
            {NOT_CLAIMED.map((item) => (
              <li key={item} className="border-l-2 border-warn pl-4 text-[14px] text-ink-2">
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="lg:col-span-7">
          <h2 className="eyebrow">Reproduce the full run</h2>
          <pre className="panel mono mt-6 overflow-x-auto p-5 text-[13px] leading-relaxed">{REPRO.join("\n")}</pre>
          <p className="mt-4 text-[13px] text-ink-2">
            Go builds need the pinned toolchain ({BUILD.goToolchain}) and a C compiler for the vendored
            bindings. The wallet acceptance flows run from the wallet workspace against a devnet or the
            public testnet with the chain id set in the environment. Release artifacts:{" "}
            <a href={WALLET.downloads} className="link" rel="noreferrer noopener">
              Minerva Wallet {WALLET.version}
            </a>
            . Related:{" "}
            <Link href="/docs/coverage-matrix/" className="link">
              coverage matrix
            </Link>
            ,{" "}
            <Link href="/docs/threat-model/" className="link">
              threat model
            </Link>
            ,{" "}
            <Link href="/security/" className="link">
              security overview
            </Link>
            ,{" "}
            <Link href="/roadmap/" className="link">
              roadmap
            </Link>
            .
          </p>
        </div>
      </section>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="eyebrow">{label}</dt>
      <dd className="mono mt-2 text-[13px]">{value}</dd>
    </div>
  );
}
