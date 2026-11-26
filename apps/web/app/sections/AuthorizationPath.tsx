"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { gsap, ScrollTrigger } from "@/lib/gsap";
import { BrandIcon } from "@/components/brand/Art";

const ICONS = [12, 3, 11, 7, 5];

const STAGES = [
  { name: "Wallet / SDK", detail: "Builds a MinervaPQTxV1 envelope and signs its hash with the account's ML-DSA-65 key under the constant context." },
  { name: "Transaction", detail: "Type 0x4D. Carries the account, the public key, the algorithm, the policy version and the signature; about 5.4 KB." },
  { name: "Node validation", detail: "Signature verified, account binding checked, control record read from the registry. Admission to the pool only if all three hold." },
  { name: "Block validation", detail: "The same checks run when a block is imported. A block carrying an invalid native transaction is invalid itself." },
  { name: "Account execution", detail: "The account contract executes with the authorizing key available through MINERVA_TX_CONTEXT, so device-key scopes are enforced in-contract." },
];

export function AuthorizationPath({ standalone = false }: { standalone?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const items = gsap.utils.toArray<HTMLElement>("[data-path-stage]", root);
      items.forEach((item) => {
        ScrollTrigger.create({
          trigger: item,
          start: "top 78%",
          toggleClass: { targets: item, className: "is-active" },
          once: true,
        });
      });
      const fails = gsap.utils.toArray<HTMLElement>("[data-fail-stage]", root);
      fails.forEach((item) => {
        ScrollTrigger.create({
          trigger: item,
          start: "top 82%",
          toggleClass: { targets: item, className: "is-active" },
          once: true,
        });
      });
    });
    mm.add("(prefers-reduced-motion: reduce)", () => {
      gsap.utils.toArray<HTMLElement>("[data-path-stage], [data-fail-stage]", root).forEach((el) => el.classList.add("is-active"));
    });
    return () => mm.revert();
  }, []);

  return (
    <section ref={ref} id="path" className="pale" aria-labelledby="path-heading">
      <style>{`
        [data-path-stage], [data-fail-stage] { opacity: .38; transition: opacity 500ms cubic-bezier(.22,1,.36,1), border-color 500ms; }
        [data-path-stage].is-active, [data-fail-stage].is-active { opacity: 1; }
        [data-path-stage].is-active .path-num { background: #06071a; color: #e1e5fb; }
        [data-fail-stage].is-active .path-num { background: #b2873a; color: #ffffff; }
        @media (prefers-reduced-motion: reduce) { [data-path-stage], [data-fail-stage] { opacity: 1; } }
      `}</style>
      <div className="wrap section">
        {!standalone ? (
          <>
            <p className="eyebrow">Consensus</p>
            <h2 id="path-heading" className="mt-4 max-w-[28ch] text-[clamp(28px,3.4vw,44px)]">
              Authorization is enforced at block validation
            </h2>
          </>
        ) : (
          <h2 id="path-heading" className="eyebrow">
            The full authorization path
          </h2>
        )}
        <p className="mt-6 max-w-[62ch] text-[17px] text-pale-ink-2">
          The signature check is a consensus rule, not a wallet or RPC feature. It runs at pool
          admission and again when a block is imported, so a miner cannot include an unauthorized
          transaction by bypassing the pool.
        </p>

        <ol className="mt-14 grid gap-6 md:grid-cols-5 md:gap-0">
          {STAGES.map((stage, i) => (
            <li key={stage.name} data-path-stage className="relative md:pr-8">
              <span className="mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-navy">
                <BrandIcon n={ICONS[i]} size={56} />
              </span>
              <div className="flex items-center gap-3">
                <span className="path-num mono flex h-8 w-8 items-center justify-center border border-pale-ink-2 text-[12px] transition-colors">
                  {i + 1}
                </span>
                {i < STAGES.length - 1 ? <span className="hidden h-px flex-1 bg-pale-line md:block" aria-hidden="true" /> : null}
              </div>
              <h3 className="mt-5 font-display text-[19px]">{stage.name}</h3>
              <p className="mt-3 text-[14px] leading-relaxed text-pale-ink-2">{stage.detail}</p>
            </li>
          ))}
        </ol>

        <div className="mt-20 grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="eyebrow">Adversarial case</p>
            <ol className="mt-6 flex flex-col gap-4">
              {["Invalid authorization", "Direct block-inclusion attempt", "Expected result: block rejected"].map((step, i) => (
                <li key={step} data-fail-stage className="flex items-start gap-4">
                  <span className="path-num mono mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center border border-pale-ink-2 text-[11px] transition-colors">
                    {i + 1}
                  </span>
                  <span className="font-display text-[17px]">{step}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="grid gap-8 lg:col-span-7 lg:grid-cols-2">
            <div>
              <h3 className="eyebrow">Required behaviour</h3>
              <p className="mt-4 text-[15px] leading-relaxed text-pale-ink-2">
                After the native-only activation, a block is invalid if it contains any transaction that
                is not type 0x4D, or a native transaction whose signature, account binding or control
                record fails. Validation is a consensus rule in chain configuration; no node setting
                relaxes it.
              </p>
            </div>
            <div>
              <h3 className="eyebrow">Evidence</h3>
              <p className="mt-4 text-[15px] leading-relaxed text-pale-ink-2">
                Unit tests cover the shared precheck (rotated-out keys, wrong chain, wrong account
                binding, ECDSA signers) and pool admission for legacy types; live devnet and testnet
                nodes refuse non-native submissions. A dedicated block-import test for the
                invalid-authorization case is still pending, which is why{" "}
                <Link href="/core-v1/#block-validation" className="link">
                  block validation
                </Link>{" "}
                is listed as implemented rather than tested.
              </p>
            </div>
          </div>
        </div>

        <p className="mt-16 max-w-[70ch] border-t border-pale-line pt-6 text-[14px] text-pale-ink-2">
          FIPS 204 specifies ML-DSA. Using a standardised algorithm does not by itself show that the
          transaction, recovery and block-validation integration is correct; the tests listed on the
          Core v1 page are the evidence, within their stated scope.{" "}
          <a href="https://csrc.nist.gov/pubs/fips/204/final" className="link" rel="noreferrer noopener">
            NIST FIPS 204
          </a>
        </p>
      </div>
    </section>
  );
}
