import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { StatusBadge } from "@/components/ui";
import type { Guide } from "@/content/guides";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { readingMinutes } from "@/lib/site/guides";
import { frenchSpacing } from "@/lib/site/typography";
import etagere from "./assets/etagere.webp";
import { Book } from "./book";

const t = fr.guides;

/** Les guides rangés sur des étagères (ADR 0135) : quatre par planche sur grand écran, un sur téléphone. */
export function Library({
  guides,
  from = 0,
  ranks,
  eager = 0,
}: {
  guides: readonly Guide[];
  /** Rang du premier livre : la suite des toiles continue d'une étagère à l'autre. */
  from?: number;
  /** Rang de chaque livre, quand ils ne se suivent pas. */
  ranks?: readonly number[];
  /** Nombre de livres visibles dès l'ouverture de la page. */
  eager?: number;
}) {
  return (
    <ul
      className="bk-shelves"
      data-single={guides.length === 1 ? "" : undefined}
      data-three={guides.length === 3 ? "" : undefined}
      style={{ "--plank": `url(${etagere.src})` } as CSSProperties}
    >
      {guides.map((guide, i) => (
        <li key={guide.slug} className="bk-item" style={{ "--rank": i } as CSSProperties}>
          <Link href={`/guides/${guide.slug}` as AnyRoute} className="bk-link group">
            <span className="bk-stand">
              <Book guide={guide} rank={ranks?.[i] ?? from + i} priority={i < eager} />
            </span>
            <span className="bk-about">
              {guide.draft && <StatusBadge tone="warning">{t.draft}</StatusBadge>}
              <span className="text-[0.9375rem] leading-normal text-pretty text-label lg:text-[1.0625rem]">
                {frenchSpacing(guide.description)}
              </span>
              <span className="text-sm text-label/85">{t.minutes(readingMinutes(guide))}</span>
              <span className="inline-flex items-center gap-1.5 font-bold text-primary-strong">
                {t.read}
                <ArrowRight
                  aria-hidden="true"
                  className="size-4 transition-transform group-hover:translate-x-1"
                />
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
