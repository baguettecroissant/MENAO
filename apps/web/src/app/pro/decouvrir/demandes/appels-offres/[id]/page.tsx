import {
  EXAMPLE_HOUSE_DPGF_ID,
  EXAMPLE_HOUSE_TENDER_ID,
  EXAMPLE_PLAN_TENDER_ID,
  exampleHouseDpgf,
  exampleHouseMeasures,
  exampleTenders,
} from "@menao/core";
import { FileSpreadsheet, MessagesSquare } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExampleBadge } from "@/components/pro/examples";
import { PlanWorkspace } from "@/components/pro/plan-workspace";
import { TenderEditor } from "@/components/pro/tender-editor";
import { TenderHeader } from "@/components/pro/tender-header";
import { ExampleTenderPlace } from "@/components/pro/tender-place";
import { buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { exampleHouseDossier, examplePlanDossier } from "@/lib/artisan/example-plan";
import { EXAMPLES_BASE, requireExampleViewer } from "@/lib/artisan/examples";
import { planStage } from "@/lib/artisan/plan-view";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.tenders;
const LIST = `${EXAMPLES_BASE}/demandes/appels-offres`;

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
  if (id === EXAMPLE_PLAN_TENDER_ID || id === EXAMPLE_HOUSE_TENDER_ID) {
    const { etape, choix } = (await searchParams) as Record<string, string | undefined>;
    return <ExamplePlans house={id === EXAMPLE_HOUSE_TENDER_ID} step={etape} asked={choix} />;
  }
  // DPGF de l'architecte de la maison (F-436) : contrôlé sur ses plans, comme un vrai.
  const house = id === EXAMPLE_HOUSE_DPGF_ID ? exampleHouseDpgf() : null;
  const received = exampleTenders();
  const { tender, lines } = house ?? { tender: received.tenders[0], lines: received.lines };
  if (!tender || tender.id !== id) notFound();
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <TenderHeader
          backHref={LIST}
          name={tender.name}
          clientName={tender.client_name}
          dueOn={tender.due_on}
          status={tender.status}
          sourceKind="xlsx"
          actions={<ExampleBadge />}
        />
        <ExampleTenderPlace base={LIST} choices="">
          <TenderEditor
            tenderId={tender.id}
            lines={lines}
            vatRateBp={house ? 2000 : 1000}
            vatOptions={[2000, 1000, 550]}
            sourceKind="xlsx"
            control={
              house
                ? {
                    plans: {
                      ...exampleHouseMeasures(),
                      id: EXAMPLE_HOUSE_TENDER_ID,
                      read: true,
                    },
                    project: tender.name,
                    company: "",
                  }
                : undefined
            }
            example
          />
        </ExampleTenderPlace>
      </div>
    </main>
  );
}

/**
 * Dossier tiré de plans : les vrais écrans, sur un appartement (F-420, ADR 0588) ou une maison
 * (F-436, ADR 0603) fictifs. Un revêtement ou une mesure du bâtiment changés recalculent le DPGF ;
 * rien ne s'enregistre, aucune IA n'est appelée.
 */
function ExamplePlans({
  house,
  step,
  asked,
}: {
  house: boolean;
  step: string | undefined;
  asked: string | undefined;
}) {
  const { tender, choices, plan, lines } = house
    ? exampleHouseDossier(asked)
    : examplePlanDossier(asked);
  const base = `${LIST}/${tender.id}`;
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-4 px-4 py-4 sm:gap-6 sm:px-6 sm:py-10">
        <TenderHeader
          backHref={LIST}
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
              {/* La discussion d'exemple porte sur l'appartement. */}
              {!house && (
                <Link
                  href={`${base}/demander${choices ? `?choix=${choices}` : ""}` as AnyRoute}
                  className={`${buttonClasses({ variant: "dark", block: false })} gap-2 max-sm:min-h-11 max-sm:px-4`}
                >
                  <MessagesSquare aria-hidden="true" className="size-4" />
                  {t.plan.chat.open}
                </Link>
              )}
            </>
          }
        />
        {house && (
          <Link
            href={`${LIST}/${EXAMPLE_HOUSE_DPGF_ID}#controle` as AnyRoute}
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary-strong underline-offset-2 hover:underline"
          >
            <FileSpreadsheet aria-hidden="true" className="size-4 shrink-0" />
            {t.control.plansOf(exampleHouseDpgf().tender.name)}
          </Link>
        )}
        <ExampleTenderPlace base={LIST} choices={choices}>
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
                // Une maison neuve est à 20 %, une rénovation à 10 %.
                vatRateBp={house ? 2000 : 1000}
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
