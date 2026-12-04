import type { Metadata } from "next";
import { renderMarkdownFile } from "@/lib/docs";
import { BUILD, WALLET } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: "Minerva Wallet privacy policy: what the apps store on the device, what they send to the network, and what they never collect.",
};

export default function PrivacyPage() {
  const doc = renderMarkdownFile("wallet/docs/PRIVACY.md");
  return (
    <article className="wrap pt-36 pb-24 md:pt-44">
      <p className="eyebrow">Minerva Wallet {WALLET.version} · privacy</p>
      <h1 className="mt-5 max-w-[22ch] text-[clamp(32px,4.5vw,56px)]">{doc.title || "Privacy policy"}</h1>
      <p className="mono mt-4 text-[13px] text-ink-2">
        wallet/docs/PRIVACY.md · commit {BUILD.commit} · {BUILD.date}
      </p>
      <div className="doc mt-12 max-w-[78ch]" dangerouslySetInnerHTML={{ __html: doc.html }} />
    </article>
  );
}
