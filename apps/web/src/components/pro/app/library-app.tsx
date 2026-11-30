"use client";

import { use, type ComponentProps } from "react";
import { LibraryView } from "@/components/pro/library-view";
import { MenaoLibraryStart } from "@/components/pro/menao-library-start";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import type { LibraryPageView } from "@/lib/artisan/library-page-view";
import { refreshLibraryPageView } from "@/lib/artisan/library-page-view-actions";
import { useSeededQuery } from "@/lib/query/use-seeded-query";

const LIBRARY_KEY = [...PRO_KEY, "bibliotheque"] as const;

type Banners = Pick<
  ComponentProps<typeof LibraryView>,
  "added" | "addedTrades" | "imported" | "undone" | "invoiceDone"
>;

/**
 * Bibliothèque d'ouvrages en mode appli (F-213, ADR 0412) : déjà ouverte, elle s'affiche aussitôt
 * depuis le cache, puis prend les données fraîches ; onglets, métiers et recherche sans aller-retour
 * au serveur. Au retour d'un import, d'une hausse ou des prix des factures (`fresh`), on attend les
 * données fraîches : le message annonce un changement que l'ancienne liste ne montrerait pas.
 */
export function LibraryApp({
  seed,
  fresh,
  view,
  query,
  metier,
  banners,
}: {
  seed: Promise<LibraryPageView>;
  fresh: boolean;
  view: "ouvrages" | "fournitures";
  query: string;
  metier: string | null;
  banners: Banners;
}) {
  const cached = useSeededQuery({
    queryKey: LIBRARY_KEY,
    seed,
    queryFn: refreshLibraryPageView,
  });
  const data = fresh ? use(seed) : cached;

  if (data.kind === "start") {
    return (
      <main className="flex-1">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pt-5 pb-10 sm:px-6">
          <MenaoLibraryStart
            trades={data.trades}
            devisCount={data.devisCount}
            hourPriceCents={data.hourPriceCents}
            coef={data.coef}
          />
        </div>
      </main>
    );
  }
  return (
    <LibraryView
      library={data.library}
      view={view}
      query={query}
      metier={metier}
      labels={data.labels}
      raise={data.raise}
      invoicePrices={data.invoicePrices}
      {...banners}
    />
  );
}
