import { EXAMPLE_PLAN_TENDER_ID } from "@menao/core";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExamplePlanChat } from "@/components/pro/example-plan-chat";
import { ExampleBadge } from "@/components/pro/examples";
import { ExampleTenderPlace } from "@/components/pro/tender-place";
import { fr } from "@/i18n/fr";
import { examplePlanDossier } from "@/lib/artisan/example-plan";
import { EXAMPLES_BASE, requireExampleViewer } from "@/lib/artisan/examples";
import type { AnyRoute } from "@/lib/route";

const c = fr.pro.tenders.plan.chat;

export const metadata: Metadata = { title: `${c.title} — MENAO` };

/**
 * « Demander à MENAO » sur le dossier d'exemple (F-420, ADR 0588) : des questions prêtes, des
 * réponses calculées par les fonctions du vrai chat, sans appel à l'IA.
 */
export default async function ExamplePlanChatPage({
  params,
  searchParams,
}: PageProps<"/pro/decouvrir/demandes/appels-offres/[id]/demander">) {
  const { id } = await params;
  await requireExampleViewer();
  if (id !== EXAMPLE_PLAN_TENDER_ID) notFound();
  const { choix } = (await searchParams) as Record<string, string | undefined>;
  const { tender, choices, plan } = examplePlanDossier(choix);
  const list = `${EXAMPLES_BASE}/demandes/appels-offres`;
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-4 px-4 pt-5 sm:px-6 sm:pt-8 xl:pb-6">
        <div className="flex flex-col gap-2">
          <Link
            href={`${list}/${id}${choices ? `?choix=${choices}` : ""}` as AnyRoute}
            className="self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            {c.back(tender.name)}
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[1.75rem] leading-[1.05] sm:text-[2.25rem]">{c.title}</h1>
            <ExampleBadge />
          </div>
        </div>
        <ExampleTenderPlace base={list} choices={choices}>
          <ExamplePlanChat tenderId={id} files={plan.files} traces={plan.traces} />
        </ExampleTenderPlace>
      </div>
    </main>
  );
}
