"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV, WALLET } from "@/lib/site";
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

        <nav className="hidden items-center gap-4 lg:flex xl:gap-6" aria-label="Primary">
          {NAV.map((item) => {
            const external = item.href.startsWith("http");
            const active = !external && (pathname === item.href || pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "font-display text-[14px] tracking-[0.04em] transition-colors",
                  active ? "text-ink" : "text-ink-2 hover:text-ink",
                )}
                aria-current={active ? "page" : undefined}
                rel={external ? "noreferrer noopener" : undefined}
                target={external ? "_blank" : undefined}
              >
                {item.label}
                {external ? (
                  <span aria-hidden="true" className="ml-1 text-[11px] text-ink-3">
                    ↗
                  </span>
                ) : null}
                {external ? <span className="sr-only"> (opens in a new tab)</span> : null}
              </Link>
            );
          })}
          <a href={WALLET.downloads} className="btn btn-solid px-4! py-2! text-[13px]" rel="noreferrer noopener">
            Wallet
          </a>
        </nav>

        <button
          type="button"
          className="mono flex items-center gap-2 border border-line px-3 py-2 uppercase tracking-[0.16em] lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? "Close" : "Menu"}
        </button>
      </div>

      {open ? (
        <nav id="mobile-nav" className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-line-soft bg-navy lg:hidden" aria-label="Primary">
          <ul className="wrap flex flex-col py-2">
            {NAV.map((item) => {
              const external = item.href.startsWith("http");
              return (
                <li key={item.href} className="border-b border-line-soft last:border-b-0">
                  <Link
                    href={item.href}
                    className="block py-4 font-display text-lg"
                    rel={external ? "noreferrer noopener" : undefined}
                    target={external ? "_blank" : undefined}
                  >
                    {item.label}
                    {external ? (
                      <span aria-hidden="true" className="ml-1 text-[13px] text-ink-3">
                        ↗
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
            <li className="border-t border-line-soft py-4">
              <a href={WALLET.downloads} className="btn btn-solid arrow" rel="noreferrer noopener">
                Get the wallet {WALLET.version}
              </a>
            </li>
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
