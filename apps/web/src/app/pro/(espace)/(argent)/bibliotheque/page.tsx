import type { Metadata } from "next";
import { LibraryApp } from "@/components/pro/app/library-app";
import { fr } from "@/i18n/fr";
import { loadLibraryPageView } from "@/lib/artisan/library-page-view";
import { requireTeamPermission } from "@/lib/artisan/space";

const t = fr.pro.library;

/** Paramètres posés par les actions qui changent la bibliothèque (import, hausse, suppression…). */
const AFTER_ACTION = ["menao", "importe", "annule", "factures", "hausse", "supprime", "depart"];

export const metadata: Metadata = { title: `${t.title} — MENAO` };

/**
 * Bibliothèque d'ouvrages et marge (F-141, ADR 0293), onglet d'Argent : ouvrages (prix, coût,
 * marge en euros et en taux de marque), fournitures, réglages de chiffrage. Remplie avec les
 * anciens devis à la première ouverture. Patron et chef d'équipe seulement. Mode appli
 * (ADR 0412) : la page n'attend pas la bibliothèque, envoyée ensuite au cache du navigateur.
 */
export default async function LibraryPage({ searchParams }: PageProps<"/pro/bibliotheque">) {
  const params = await searchParams;
  const { vue, q, metier, menao, metiers, importe, maj, factures, ajouts, annule } = params;
  const { supabase, artisanId } = await requireTeamPermission("money");
  const count = (value: unknown, max: number) =>
    typeof value === "string" && new RegExp(`^\\d{1,${max}}$`).test(value) ? Number(value) : null;
  const added = count(menao, 4);
  const importedCount = count(importe, 5);
  const undone = count(annule, 5);
  const facturesCount = count(factures, 3);
  return (
    <LibraryApp
      seed={loadLibraryPageView(supabase, artisanId)}
      // Retour d'une action qui change la bibliothèque : on attend les données fraîches.
      fresh={AFTER_ACTION.some((name) => params[name] !== undefined)}
      view={vue === "fournitures" ? "fournitures" : "ouvrages"}
      query={typeof q === "string" ? q.slice(0, 100) : ""}
      metier={typeof metier === "string" ? metier : null}
      banners={{
        added,
        addedTrades: count(metiers, 2) ?? 0,
        imported:
          importedCount === null ? null : { added: importedCount, updated: count(maj, 5) ?? 0 },
        undone,
        invoiceDone:
          facturesCount === null ? null : { updated: facturesCount, added: count(ajouts, 3) ?? 0 },
      }}
    />
  );
}
