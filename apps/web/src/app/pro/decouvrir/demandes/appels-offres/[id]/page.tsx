import { exampleTenders } from "@menao/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExampleBadge } from "@/components/pro/examples";
import { TenderEditor } from "@/components/pro/tender-editor";
import { TenderHeader } from "@/components/pro/tender-header";
import { fr } from "@/i18n/fr";
import { EXAMPLES_BASE, requireExampleViewer } from "@/lib/artisan/examples";

const t = fr.pro.tenders;

export const metadata: Metadata = { title: `${t.title} — MENAO` };

/**
 * DPGF d'exemple (ADR 0365) : les postes de l'architecte, des prix repris de la bibliothèque et
 * d'anciens devis, des postes à chiffrer. Les prix se saisissent et les totaux suivent ; rien ne
 * s'enregistre ni ne s'exporte.
 */
export default async function ExampleTenderPage({
  params,
}: PageProps<"/pro/decouvrir/demandes/appels-offres/[id]">) {
  const { id } = await params;
  await requireExampleViewer();
  const { tenders, lines } = exampleTenders();
  const tender = tenders[0];
  if (!tender || tender.id !== id) notFound();
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <TenderHeader
          backHref={`${EXAMPLES_BASE}/demandes/appels-offres`}
          name={tender.name}
          clientName={tender.client_name}
          dueOn={tender.due_on}
          status={tender.status}
          sourceKind="xlsx"
          actions={<ExampleBadge />}
        />
        <TenderEditor
          tenderId={tender.id}
          lines={lines}
          vatRateBp={1000}
          vatOptions={[2000, 1000, 550]}
          sourceKind="xlsx"
          example
        />
      </div>
    </main>
  );
}
