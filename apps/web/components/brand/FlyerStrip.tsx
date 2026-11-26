import Link from "next/link";
import { Flyer } from "@/components/brand/Art";

export interface FlyerItem {
  slug: string;
  alt: string;
  href?: string;
  label?: string;
}

/** A row of headline flyers from the brand set, each optionally linking onward. */
export function FlyerStrip({ items, eyebrow }: { items: FlyerItem[]; eyebrow?: string }) {
  return (
    <section className="wrap rule py-14">
      {eyebrow ? <h2 className="eyebrow mb-6">{eyebrow}</h2> : null}
      <ul className="grid gap-5 md:grid-cols-3">
        {items.map((item) => {
          const card = (
            <>
              <div className="aspect-video overflow-hidden">
                <Flyer slug={item.slug} alt={item.alt} className="transition-transform duration-700 ease-out group-hover:scale-[1.03]" />
              </div>
              {item.label ? <div className="px-5 py-3 font-display text-[15px]">{item.label}</div> : null}
            </>
          );
          return (
            <li key={item.slug} className="group overflow-hidden rounded-sm border border-line bg-surface">
              {item.href ? (
                <Link href={item.href} className="block">
                  {card}
                </Link>
              ) : (
                card
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
