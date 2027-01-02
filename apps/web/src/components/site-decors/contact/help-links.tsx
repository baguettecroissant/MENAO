import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { AnyRoute } from "@/lib/route";
import { frenchSpacing } from "@/lib/site/typography";

/** Raccourcis à filets : la ligne entière mène à la bonne page. */
export function HelpLinks({
  items,
}: {
  items: readonly { href: string; title: string; text: string; link: string }[];
}) {
  return (
    <ul className="border-b border-foreground/14">
      {items.map((item) => (
        <li key={item.href} className="border-t border-foreground/14">
          <Link
            href={item.href as AnyRoute}
            className="group grid gap-1.5 rounded-sm py-5 focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none lg:gap-2 lg:py-7"
          >
            <span className="font-display text-xl leading-tight font-bold tracking-[-0.02em] lg:text-2xl">
              {frenchSpacing(item.title)}
            </span>
            <span className="text-[1.0625rem] leading-relaxed text-pretty text-label">
              {frenchSpacing(item.text)}
            </span>
            <span className="mt-1 inline-flex items-center gap-2 font-semibold text-primary-strong group-hover:underline">
              {item.link}
              <ArrowRight
                aria-hidden="true"
                className="size-4 transition-transform group-hover:translate-x-1"
              />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
