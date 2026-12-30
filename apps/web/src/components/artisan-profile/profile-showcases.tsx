"use client";

import type { PublicShowcase } from "@menao/core";
import { MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { ShowcaseImage } from "@/components/objects/before-after";
import { fr } from "@/i18n/fr";
import { fetchPublicShowcases } from "@/lib/chantier/showcase";

const t = fr.showcase;
/** Au départ ; le reste s'ouvre d'un toucher. */
const FIRST = 4;

/**
 * « Avant et après » sur la fiche (F-490, ADR 0651) : des chantiers finis, montrés avec l'accord du
 * client. Lus à l'ouverture et non gardés dans la page : un client qui les retire ne les voit plus.
 */
export function ProfileShowcases({
  artisanId,
  own = false,
  heading = "fp-heading",
  className = "fp-section",
}: {
  artisanId: string;
  /** Aperçu de sa propre fiche. */
  own?: boolean;
  heading?: string;
  className?: string;
}) {
  const [items, setItems] = useState<PublicShowcase[]>([]);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let kept = true;
    void fetchPublicShowcases(artisanId, own).then((list) => {
      if (kept) setItems(list);
    });
    return () => {
      kept = false;
    };
  }, [artisanId, own]);
  if (items.length === 0) return null;
  const shown = all ? items : items.slice(0, FIRST);
  return (
    <section aria-label={t.publicTitle} className={className}>
      <h2 className={heading}>{t.publicTitle}</h2>
      <ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2 [&>li:first-child:nth-last-child(odd)]:col-span-full">
        {shown.map((item) => (
          <li key={item.id} className="flex min-w-0 flex-col gap-3">
            <ShowcaseImage before={item.before} after={item.after} title={item.title} />
            <div className="flex flex-col gap-1">
              <h3 className="font-sans text-[1.0625rem] leading-snug font-semibold text-pretty">
                {item.title}
              </h3>
              {item.city && (
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <MapPin aria-hidden="true" className="size-4 shrink-0" />
                  {item.city}
                </p>
              )}
              {item.body && <p className="text-pretty text-label">{item.body}</p>}
            </div>
          </li>
        ))}
      </ul>
      {items.length > shown.length && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="min-h-touch justify-self-start font-semibold text-primary-strong hover:underline"
        >
          {t.showAll(items.length)}
        </button>
      )}
      <p className="text-sm text-muted-foreground">{t.publicRule}</p>
    </section>
  );
}
