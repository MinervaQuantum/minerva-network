import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { DOCS, DOC_GROUPS } from "@/lib/docs";
import { BUILD } from "@/lib/site";
import { BrandIcon } from "@/components/brand/Art";

const GROUP_ICONS: Record<string, number> = { Network: 5, Protocol: 11, Build: 7, Security: 10, Bridge: 1, Releases: 9 };

export const metadata: Metadata = {
  title: "Documentation",
  description: "Versioned documentation published from the Minerva repository: network, protocol, SDK, security, bridge and releases.",
};

export default function DocsIndex() {
  return (
    <>
      <PageHeader
        eyebrow={`Documentation · commit ${BUILD.commit} · ${BUILD.date}`}
        title="Documentation"
        lede="Rendered from the repository at build time; the text matches the code at the stated commit. Documents that describe planned behaviour say so."
        art="minerva-explorer"
        artCaption="Oculus"
      />
      <section className="wrap rule py-12">
        {DOC_GROUPS.map((group) => (
          <div key={group} className="rule grid gap-6 py-10 lg:grid-cols-12">
            <div className="flex items-start gap-4 lg:col-span-3">
              <BrandIcon n={GROUP_ICONS[group]} size={48} />
              <h2 className="eyebrow pt-4">{group}</h2>
            </div>
            <ul className="grid gap-4 md:grid-cols-2 lg:col-span-9">
              {DOCS.filter((d) => d.group === group).map((doc) => (
                <li key={doc.slug} className="panel p-5">
                  <Link href={`/docs/${doc.slug}/`} className="font-display text-[17px] arrow">
                    {doc.title}
                  </Link>
                  <p className="mt-2 text-[13px] text-ink-2">{doc.summary}</p>
                </li>
              ))}
              {group === "Releases" ? (
                <li className="panel p-5">
                  <Link href="/privacy/" className="font-display text-[17px] arrow">
                    Minerva Wallet privacy policy
                  </Link>
                  <p className="mt-2 text-[13px] text-ink-2">What the wallet apps store, send and never collect.</p>
                </li>
              ) : null}
            </ul>
          </div>
        ))}
      </section>
    </>
  );
}
