"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "@/lib/site";
import { cn } from "@/lib/cn";

export function NavBar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-line-soft bg-navy/85 backdrop-blur-sm">
      <div className="wrap flex h-16 items-center justify-between">
        <Link href="/" className="flex items-center" aria-label="Minerva, home">
          <img
            src="/brand/lockup/horizontal.png"
            alt="Minerva. Post-quantum, proof of work."
            width={1000}
            height={256}
            className="h-8 w-auto md:h-9"
            decoding="async"
          />
        </Link>

        <nav className="hidden items-center gap-8 md:flex" aria-label="Primary">
          {NAV.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "font-display text-[14px] tracking-[0.04em] transition-colors",
                  active ? "text-ink" : "text-ink-2 hover:text-ink",
                )}
                aria-current={active ? "page" : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          className="mono flex items-center gap-2 border border-line px-3 py-2 uppercase tracking-[0.16em] md:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Close" : "Menu"}
        </button>
      </div>

      {open ? (
        <nav id="mobile-nav" className="border-t border-line-soft bg-navy md:hidden" aria-label="Primary">
          <ul className="wrap flex flex-col py-2">
            {NAV.map((item) => (
              <li key={item.href} className="border-b border-line-soft last:border-b-0">
                <Link href={item.href} className="block py-4 font-display text-lg">
                  {item.label}
                </Link>
              </li>
            ))}
            <li className="border-t border-line-soft">
              <Link href="/media/" className="block py-4 font-display text-lg text-ink-2">
                Media
              </Link>
            </li>
          </ul>
        </nav>
      ) : null}
    </header>
  );
}
