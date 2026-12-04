import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DOCS, getDoc, renderDoc } from "@/lib/docs";
import { BUILD } from "@/lib/site";

export function generateStaticParams() {
  return DOCS.map((doc) => ({ slug: doc.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const doc = getDoc(slug);
  if (!doc) return {};
  return { title: doc.title, description: doc.summary };
}

export default async function DocPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entry = getDoc(slug);
  if (!entry) notFound();
  const doc = renderDoc(entry);
  return (
    <article className="wrap pt-36 pb-24 md:pt-44">
      <p className="eyebrow">
        <Link href="/docs/" className="link">
          Documentation
        </Link>{" "}
        · {entry.group}
      </p>
      <h1 className="mt-5 max-w-[22ch] text-[clamp(32px,4.5vw,56px)]">{doc.title}</h1>
      <p className="mono mt-4 text-[13px] text-ink-2">
        {entry.file} · commit {BUILD.commit} · {BUILD.date}
      </p>
      <div className="doc mt-12 max-w-[78ch]" dangerouslySetInnerHTML={{ __html: doc.html }} />
    </article>
  );
}
