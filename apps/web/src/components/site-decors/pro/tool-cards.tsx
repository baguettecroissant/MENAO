import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Headline } from "@/components/pro-landing/headline";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { PRO_FEATURES, type ProFeatureSlug } from "@/lib/site/pro-features";
import { frenchSpacing } from "@/lib/site/typography";
import "./pro.css";
import { FEATURE_SHOTS } from "./shots";

const f = fr.pro.landing.featurePages;

/** Les outils de MENAO en photo, vers leur page (maillage, ADR 0267). */
export function ToolCards({
  id,
  title,
  exclude,
  className = "pt-20 lg:pt-36",
}: {
  id: string;
  title: string;
  exclude?: ProFeatureSlug;
  className?: string;
}) {
  const items = PRO_FEATURES.filter((item) => item.slug !== exclude);
  return (
    <section aria-labelledby={id} className={className}>
      <div className="sd-wrap">
        <Headline id={id} title={title} />
      </div>
      <ul className="tc-list" data-count={items.length}>
        {items.map((item) => {
          const text = f.pages[item.slug];
          return (
            <li key={item.slug}>
              <Link href={`/pro/${item.slug}` as AnyRoute} className="tc-card group">
                <span className="tc-photo">
                  {/* eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13) */}
                  <img
                    src={FEATURE_SHOTS[item.slug].card.src}
                    alt=""
                    width={880}
                    height={1100}
                    loading="lazy"
                    decoding="async"
                  />
                </span>
                <b>{frenchSpacing(text.eyebrow)}</b>
                <span className="text-pretty text-label">{frenchSpacing(text.title)}</span>
                <span className="tc-more">
                  {f.discover}
                  <ArrowRight
                    aria-hidden="true"
                    className="size-4 transition-transform group-hover:translate-x-0.5"
                  />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
