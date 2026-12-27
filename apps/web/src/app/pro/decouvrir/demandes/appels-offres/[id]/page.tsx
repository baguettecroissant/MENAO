import { EXAMPLE_PLAN_TENDER_ID, exampleTenders } from "@menao/core";
import { MessagesSquare } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExampleBadge } from "@/components/pro/examples";
import { PlanWorkspace } from "@/components/pro/plan-workspace";
import { TenderEditor } from "@/components/pro/tender-editor";
import { TenderHeader } from "@/components/pro/tender-header";
import { ExampleTenderPlace } from "@/components/pro/tender-place";
import { buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { examplePlanDossier } from "@/lib/artisan/example-plan";
import { EXAMPLES_BASE, requireExampleViewer } from "@/lib/artisan/examples";
import { planStage } from "@/lib/artisan/plan-view";

const t = fr.pro.tenders;

export const metadata: Metadata = { title: `${t.title} — MENAO` };

/**
 * DPGF d'exemple (ADR 0365) : les postes de l'architecte, des prix repris de la bibliothèque et
 * d'anciens devis, des postes à chiffrer. Les prix se saisissent et les totaux suivent ; rien ne
 * s'enregistre ni ne s'exporte.
 */
export default async function ExampleTenderPage({
  params,
  searchParams,
}: PageProps<"/pro/decouvrir/demandes/appels-offres/[id]">) {
  const { id } = await params;
  await requireExampleViewer();
  if (id === EXAMPLE_PLAN_TENDER_ID) {
    const { etape, choix } = (await searchParams) as Record<string, string | undefined>;
    return <ExamplePlans step={etape} asked={choix} />;
  }
  const { tenders, lines } = exampleTenders();
  const [tender] = tenders;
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

/**
 * Dossier tiré de plans (F-420, ADR 0588) : les vrais écrans, sur un appartement fictif. Un
 * revêtement changé recalcule le DPGF ; rien ne s'enregistre, aucune IA n'est appelée.
 */
function ExamplePlans({ step, asked }: { step: string | undefined; asked: string | undefined }) {
  const { tender, choices, plan, lines } = examplePlanDossier(asked);
  const list = `${EXAMPLES_BASE}/demandes/appels-offres`;
  const base = `${list}/${tender.id}`;
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-4 px-4 py-4 sm:gap-6 sm:px-6 sm:py-10">
        <TenderHeader
          backHref={list}
          name={tender.name}
          clientName={tender.client_name}
          dueOn={tender.due_on}
          status={tender.status}
          sourceKind="plan"
          actions={
            <>
              {/* Téléphone : la bande du haut le dit déjà, et le retour garde sa ligne. */}
              <span className="max-sm:hidden">
                <ExampleBadge />
              </span>
              <Link
                href={`${base}/demander${choices ? `?choix=${choices}` : ""}` as Route}
                className={`${buttonClasses({ variant: "dark", block: false })} gap-2 max-sm:min-h-11 max-sm:px-4`}
              >
                <MessagesSquare aria-hidden="true" className="size-4" />
                {t.plan.chat.open}
              </Link>
            </>
          }
        />
        <ExampleTenderPlace base={list} choices={choices}>
          <PlanWorkspace
            tenderId={tender.id}
            base={base}
            keep={choices && `&choix=${choices}`}
            plan={plan}
            stage={planStage(plan, true, step ?? "releve")}
            // La démonstration commence par les plans : le DPGF se crée à la dernière étape.
            hasDpgf={false}
            missing={0}
            pageLabels={tender.plan_page_labels}
            dpgf={
              <TenderEditor
                key={choices}
                tenderId={tender.id}
                lines={lines}
                vatRateBp={1000}
                vatOptions={[2000, 1000, 550]}
                sourceKind="plan"
                example
              />
            }
          />
        </ExampleTenderPlace>
      </div>
    </main>
  );
}
