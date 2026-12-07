import { artisanStage } from "@menao/core";
import type { ReactNode } from "react";
import { fr } from "@/i18n/fr";
import type { ChantierListItem } from "./chantier-list";
import { ChantiersBrowser } from "./chantiers-browser";

const t = fr.pro.chantiers;

/**
 * Page « Chantiers » (F-18), lot 102 (F-246, ADR 0444) : grand titre et nombre de chantiers, filtres
 * par étape dans les couleurs de l'appli, recherche, puis les chantiers en cartes avec leur photo.
 * Même vue pour les vrais chantiers et les exemples.
 */
export function ChantiersView({
  rows,
  photos,
  money,
  base,
  example = false,
  notice,
  empty,
}: {
  rows: readonly ChantierListItem[];
  /** Ancienne prop (chiffres datés retirés au lot 102), gardée pour les appels existants. */
  now?: Date;
  /** Chantier → photo signée (lue après la liste). */
  photos?: Readonly<Record<string, string>>;
  /** Chantier → payé et total du devis signé, pour qui voit l'argent. */
  money?: Readonly<Record<string, { paidCents: number; totalCents: number }>>;
  base?: string;
  example?: boolean;
  /** Bandeau au-dessus de la liste (exemples). */
  notice?: ReactNode;
  /** État vide, à la place de la liste. */
  empty?: ReactNode;
}) {
  const ongoing = rows.filter((r) => artisanStage(r.status) === "travaux").length;
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
          <p className="text-[0.9375rem] text-label sm:text-base">
            {rows.length > 0 ? fr.proLive.chantiers.count(rows.length, ongoing) : t.subtitle}
          </p>
        </div>
        {notice}
        {empty ?? (
          <ChantiersBrowser
            rows={rows}
            photos={photos}
            money={money}
            base={base}
            example={example}
          />
        )}
      </div>
    </main>
  );
}
