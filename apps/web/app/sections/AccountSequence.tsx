"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { gsap, ScrollTrigger } from "@/lib/gsap";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { cn } from "@/lib/cn";
import { Art } from "@/components/brand/Art";

function Backdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <Art name="key-rotation" sizes="100vw" className="opacity-[0.22]" />
      <div className="absolute inset-0" style={{ background: "linear-gradient(90deg, rgba(6,7,26,0.96) 0%, rgba(6,7,26,0.55) 45%, rgba(6,7,26,0.2) 70%, rgba(6,7,26,0.9) 100%), linear-gradient(180deg, rgba(6,7,26,1) 0%, rgba(6,7,26,0) 20%, rgba(6,7,26,0) 80%, rgba(6,7,26,1) 100%)" }} />
    </div>
  );
}

const ADDRESS = "0x7D3488118952dD7A7d087Ff7845151fd3C1A5829";

const STAGES = [
  {
    index: "01",
    name: "Authorize",
    title: "Transaction authorization",
    body: "The node reads the account's control record (key commitment, algorithm, policy version) from the Account Control Registry and verifies the ML-DSA-65 signature against it before gas is charged. A transaction that fails this check is invalid in the pool and in a block.",
  },
  {
    index: "02",
    name: "Rotate",
    title: "Control Key rotation",
    body: "rotatePQKey is signed by the current key and writes the new key commitment and an incremented policy version to the registry. The change is effective from the block that includes it. The address does not change; the previous key is rejected from that block on.",
  },
  {
    index: "03",
    name: "Recover",
    title: "Recovery",
    body: "Recovery is a rotation performed with a key restored from the Recovery Kit: a new key commitment, a new policy version, the same address. Policy-based recovery with guardians is specified and not yet implemented.",
  },
] as const;

const hidden = { opacity: 0, visibility: "hidden" as const };

function Panel({ state }: { state?: "authorize" | "rotate" | "recover" | "final" }) {
  // Static panel used by the non-pinned layout; `state` selects which rows are shown.
  const s = state ?? "authorize";
  return (
    <div className="panel p-6 md:p-8">
      <p className="eyebrow">Minerva account</p>
      <p className="mono mt-2 break-all text-[15px] text-ink">{ADDRESS}</p>
      <dl className="mt-6">
        <div className="kv">
          <dt>Current Control Key</dt>
          <dd>
            {s === "authorize" ? "Key A · policy v0" : s === "rotate" ? "Key B · policy v1" : "Key C · policy v2"}
          </dd>
        </div>
        <div className="kv">
          <dt>Account policy</dt>
          <dd>Native-only · device keys: none</dd>
        </div>
        <div className="kv">
          <dt>Transaction nonce</dt>
          <dd>{s === "authorize" ? "8" : s === "rotate" ? "9" : "10"}</dd>
        </div>
        <div className="kv">
          <dt>Network</dt>
          <dd>Minerva Testnet · 77138</dd>
        </div>
      </dl>
      <ul className="mono mt-6 flex flex-col gap-2 text-[13px]">
        {s === "authorize" ? <li className="text-ok">Transaction #8: signature verified against policy v0</li> : null}
        {s === "rotate" ? (
          <>
            <li className="text-warn">Rotation to Key B: requested, awaiting confirmation</li>
            <li className="text-ok">Rotation effective at block 12,418 · policy v1</li>
            <li className="text-ink-2">Key A: invalid for every policy version</li>
          </>
        ) : null}
        {s === "recover" || s === "final" ? (
          <>
            <li className="text-ok">Recovery Kit restores signing · Key C · policy v2</li>
            <li className="text-ink-2">Key B: rotated out</li>
          </>
        ) : null}
      </ul>
    </div>
  );
}

function Conclusion() {
  return (
    <div>
      <p className="text-[clamp(28px,3.4vw,44px)]">
        Same address, new Control Key.
      </p>
      <p className="mt-5 max-w-[50ch] text-[15px] text-ink-2">
        Rotation changes which key may authorize the account. Funds, contract state and the
        address itself are unaffected.
      </p>
      <p className="mono mt-6 max-w-[60ch] text-[13px] text-ink-2">
        Sample data. The rule shown, a rotated-out key rejected once the new policy version is in
        force, is implemented in the node and verified on the devnet;{" "}
        <Link href="/core-v1/" className="link">
          see Core v1
        </Link>{" "}
        for the test names and their scope.
      </p>
    </div>
  );
}

function StaticSequence() {
  return (
    <div className="flex flex-col gap-16">
      {STAGES.map((stage, i) => (
        <div key={stage.name} className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="eyebrow">
              {stage.index} · {stage.name}
            </p>
            <h3 className="mt-4 text-[clamp(26px,3vw,36px)]">{stage.title}</h3>
            <p className="mt-4 max-w-[46ch] text-ink-2">{stage.body}</p>
          </div>
          <div className="lg:col-span-7">
            <Panel state={(["authorize", "rotate", "recover"] as const)[i]} />
          </div>
        </div>
      ))}
      <Conclusion />
    </div>
  );
}

function PinnedSequence() {
  const sectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = sectionRef.current;
    if (!root) return;
    const ctx = gsap.context(() => {
      const q = gsap.utils.selector(root);
      const stage = (i: number) => q(`[data-stage="${i}"]`);
      const tl = gsap.timeline({
        defaults: { ease: "power2.out", duration: 0.6 },
        scrollTrigger: {
          trigger: root,
          start: "top top",
          end: "+=340%",
          pin: true,
          scrub: 0.6,
          anticipatePin: 1,
        },
      });
      // 01 Authorize
      tl.to(q("[data-ev='tx']"), { autoAlpha: 1, x: 0 }, 0.4)
        .to(q("[data-nonce='0']"), { autoAlpha: 0, duration: 0.2 }, 1.0)
        .to(q("[data-nonce='1']"), { autoAlpha: 1, duration: 0.2 }, 1.1)
        // 02 Rotate
        .to(stage(0), { autoAlpha: 0, y: -24, duration: 0.35 }, 2.4)
        .to(q("[data-ev='tx']"), { autoAlpha: 0, duration: 0.35 }, 2.4)
        .to(stage(1), { autoAlpha: 1, y: 0 }, 2.85)
        .to(q("[data-ev='rot-pending']"), { autoAlpha: 1, x: 0 }, 3.3)
        .to(q("[data-key='a']"), { autoAlpha: 0, duration: 0.2 }, 3.2)
        .to(q("[data-key='b-pending']"), { autoAlpha: 1 }, 3.4)
        .to(q("[data-ev='rot-pending']"), { autoAlpha: 0 }, 4.3)
        .to(q("[data-key='b-pending']"), { autoAlpha: 0, duration: 0.2 }, 4.3)
        .to(q("[data-key='b']"), { autoAlpha: 1, duration: 0.3 }, 4.5)
        .to(q("[data-ev='rot-effective']"), { autoAlpha: 1, x: 0 }, 4.5)
        .to(q("[data-ev='old-invalid']"), { autoAlpha: 1, x: 0 }, 5.3)
        // 03 Recover
        .to(stage(1), { autoAlpha: 0, y: -24, duration: 0.35 }, 6.3)
        .to(q("[data-ev='rot-effective'], [data-ev='old-invalid']"), { autoAlpha: 0, duration: 0.35 }, 6.3)
        .to(stage(2), { autoAlpha: 1, y: 0 }, 6.75)
        .to(q("[data-ev='recovery']"), { autoAlpha: 1, x: 0 }, 7.2)
        .to(q("[data-key='b']"), { autoAlpha: 0, duration: 0.2 }, 7.2)
        .to(q("[data-key='c']"), { autoAlpha: 1, duration: 0.3 }, 7.4)
        .to(q("[data-nonce='1']"), { autoAlpha: 0, duration: 0.2 }, 7.4)
        .to(q("[data-nonce='2']"), { autoAlpha: 1, duration: 0.2 }, 7.5)
        .to(q("[data-ev='b-out']"), { autoAlpha: 1, x: 0 }, 7.9)
        // Conclusion
        .to(stage(2), { autoAlpha: 0, y: -24, duration: 0.35 }, 8.8)
        .to(q("[data-final]"), { autoAlpha: 1, y: 0 }, 9.25)
        .to({}, { duration: 1.2 }, 9.7);
    }, root);
    ScrollTrigger.refresh();
    return () => ctx.revert();
  }, []);

  return (
    <div ref={sectionRef} className="relative min-h-screen">
      <Backdrop />
      <div className="wrap relative grid h-screen items-center gap-10 lg:grid-cols-12">
        <div className="relative lg:col-span-5">
          {STAGES.map((stage, i) => (
            <div
              key={stage.name}
              data-stage={i}
              className={cn("lg:absolute lg:inset-x-0 lg:top-1/2 lg:-translate-y-1/2", i > 0 && "will-change-transform")}
              style={i === 0 ? undefined : { ...hidden, transform: "translateY(24px)" }}
            >
              <p className="eyebrow">
                {stage.index} · {stage.name}
              </p>
              <h3 className="mt-4 text-[clamp(26px,3vw,40px)]">{stage.title}</h3>
              <p className="mt-5 max-w-[44ch] text-ink-2">{stage.body}</p>
            </div>
          ))}
          <div data-final className="lg:absolute lg:inset-x-0 lg:top-1/2 lg:-translate-y-1/2" style={{ ...hidden, transform: "translateY(24px)" }}>
            <Conclusion />
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="panel p-6 md:p-8">
            <p className="eyebrow">Minerva account</p>
            <p className="mono mt-2 break-all text-[15px] text-ink">{ADDRESS}</p>
            <dl className="mt-6">
              <div className="kv">
                <dt>Current Control Key</dt>
                <dd className="relative">
                  <span data-key="a">Key A · policy v0</span>
                  <span data-key="b-pending" className="absolute right-0 top-0 text-warn" style={hidden}>
                    Key A · policy v0 → Key B pending
                  </span>
                  <span data-key="b" className="absolute right-0 top-0" style={hidden}>
                    Key B · policy v1
                  </span>
                  <span data-key="c" className="absolute right-0 top-0" style={hidden}>
                    Key C · policy v2
                  </span>
                </dd>
              </div>
              <div className="kv">
                <dt>Account policy</dt>
                <dd>Native-only · device keys: none</dd>
              </div>
              <div className="kv">
                <dt>Transaction nonce</dt>
                <dd className="relative">
                  <span data-nonce="0">7</span>
                  <span data-nonce="1" className="absolute right-0 top-0" style={hidden}>
                    8
                  </span>
                  <span data-nonce="2" className="absolute right-0 top-0" style={hidden}>
                    9
                  </span>
                </dd>
              </div>
              <div className="kv">
                <dt>Network</dt>
                <dd>Minerva Testnet · 77138</dd>
              </div>
            </dl>
            <ul className="mono relative mt-6 h-16 text-[13px]">
              <li data-ev="tx" className="absolute left-0 top-0 text-ok" style={{ ...hidden, transform: "translateX(-16px)" }}>
                Transaction #8 → signature verified against policy v0
              </li>
              <li data-ev="rot-pending" className="absolute left-0 top-0 text-warn" style={{ ...hidden, transform: "translateX(-16px)" }}>
                Rotation → Key B requested · awaiting confirmation
              </li>
              <li data-ev="rot-effective" className="absolute left-0 top-0 text-ok" style={{ ...hidden, transform: "translateX(-16px)" }}>
                Rotation effective at block 12,418 · policy v1
              </li>
              <li data-ev="old-invalid" className="absolute left-0 top-7 text-ink-2" style={{ ...hidden, transform: "translateX(-16px)" }}>
                Key A: invalid for every policy version
              </li>
              <li data-ev="recovery" className="absolute left-0 top-0 text-ok" style={{ ...hidden, transform: "translateX(-16px)" }}>
                Recovery Kit restores signing → Key C · policy v2
              </li>
              <li data-ev="b-out" className="absolute left-0 top-7 text-ink-2" style={{ ...hidden, transform: "translateX(-16px)" }}>
                Key B: rotated out
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AccountSequence() {
  const reduced = useReducedMotion();
  const [wide, setWide] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    setWide(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setWide(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const pinned = wide && !reduced;

  return (
    <section id="account" aria-labelledby="account-heading">
      <div className="wrap pt-24 md:pt-32">
        <p className="eyebrow">Account model</p>
        <h2 id="account-heading" className="mt-4 max-w-[28ch] text-[clamp(28px,3.4vw,44px)]">
          Key rotation without changing the address
        </h2>
        <p className="mt-5 max-w-[62ch] text-[15px] text-ink-2">
          A Minerva account is a contract at a CREATE2-derived address. The key that may authorize it
          is recorded on-chain and can be replaced; consensus enforces the current record.
        </p>
      </div>
      {pinned ? (
        <PinnedSequence />
      ) : (
        <div className="relative">
          <Backdrop />
          <div className="wrap section relative">
            <StaticSequence />
          </div>
        </div>
      )}
    </section>
  );
}
