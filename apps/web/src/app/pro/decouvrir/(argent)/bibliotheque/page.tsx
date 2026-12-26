import { EXAMPLE_CATALOGUE, exampleLibrary } from "@menao/core";
import type { Metadata } from "next";
import { LibraryView } from "@/components/pro/library-view";
import { fr } from "@/i18n/fr";
import { EXAMPLES_BASE, requireExampleViewer } from "@/lib/artisan/examples";
import { pricedLibrary } from "@/lib/artisan/library";

export const metadata: Metadata = { title: `${fr.pro.library.title} — MENAO` };

/**
 * Bibliothèque d'exemple (ADR 0364) : un extrait de la bibliothèque MENAO (F-378), six ouvrages de
 * l'artisan avec leur marge (dont un à perte), les fournitures et leurs prix d'achat (dont un
 * ancien), les réglages de chiffrage. Recherche, prix et onglets fonctionnent ; rien ne s'enregistre.
 */
export default async function ExampleLibraryPage({
  searchParams,
}: PageProps<"/pro/decouvrir/bibliotheque">) {
  const { vue, q } = await searchParams;
  await requireExampleViewer();
  const example = exampleLibrary();
  return (
    <LibraryView
      library={{
        onboarded: true,
        seededCount: null,
        ...pricedLibrary(example.settings, example.supplies, example.works, example.components),
      }}
      view={vue === "fournitures" || vue === "ouvrages" ? vue : "menao"}
      query={typeof q === "string" ? q.slice(0, 100) : ""}
      metier={null}
      trades={[
        {
          code: EXAMPLE_CATALOGUE.trade,
          label: fr.pro.library.catalogue.exampleTrade,
          works: EXAMPLE_CATALOGUE.works.length,
          mine: true,
        },
      ]}
      sample={EXAMPLE_CATALOGUE}
      base={EXAMPLES_BASE}
      example
    />
  );
}
