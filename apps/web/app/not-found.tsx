import Link from "next/link";

export default function NotFound() {
  return (
    <section className="wrap flex min-h-[70svh] flex-col justify-center pt-24">
      <p className="eyebrow">404</p>
      <h1 className="mt-4 text-[clamp(32px,4.5vw,60px)]">Page not found</h1>
      <p className="mt-6 max-w-[48ch] text-ink-2">The address does not exist on this site.</p>
      <div className="mt-8 flex gap-3">
        <Link href="/" className="btn btn-solid">
          Home
        </Link>
        <Link href="/docs/" className="btn btn-outline">
          Documentation
        </Link>
      </div>
    </section>
  );
}
