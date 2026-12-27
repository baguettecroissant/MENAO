import {
  exampleHouseBuilding,
  exampleHouseDpgf,
  exampleHouseLines,
  exampleHouseTender,
  examplePlanLines,
  examplePlanTender,
  exampleTenders,
} from "@menao/core";
import type { Metadata } from "next";
import { RequestsTabs } from "@/components/pro/requests-tabs";
import { TenderList } from "@/components/pro/tender-list";
import { fr } from "@/i18n/fr";
import { exampleProgress } from "@/lib/artisan/example-plan";
import { EXAMPLES_BASE, requireExampleViewer } from "@/lib/artisan/examples";

const t = fr.pro.tenders;

export const metadata: Metadata = { title: `${t.title} — MENAO` };

/**
 * Appels d'offres d'exemple (ADR 0365) : un appartement et une maison tirés de plans (ADR 0588 et
 * 0603), le DPGF de la maison à contrôler, un DPGF reçu en Excel et deux dossiers rendus. Le dépôt n'est pas proposé ici : rien n'est envoyé ni lu.
 */
export default async function ExampleTendersPage() {
  await requireExampleViewer();
  const { tenders, lines } = exampleTenders();
  // Les dossiers tirés de plans (F-420, F-436), puis ceux reçus en Excel : tous s'ouvrent, et
  // montrent leur avancement et leur total comme en vrai (lot 103, ADR 0445).
  const [excel, ...others] = tenders;
  const house = exampleHouseDpgf();
  const open = [
    { ...examplePlanTender(), progress: exampleProgress(examplePlanLines()) },
    {
      ...exampleHouseTender(),
      progress: exampleProgress(exampleHouseLines(exampleHouseBuilding(""))),
    },
    { ...house.tender, progress: exampleProgress(house.lines) },
    ...(excel ? [{ ...excel, progress: exampleProgress(lines) }] : []),
  ];
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">
            {fr.pro.onboarding.requests.title}
          </h1>
          <p className="text-[0.9375rem] text-label sm:text-base">{t.subtitle}</p>
        </div>
        <RequestsTabs current="appels" base={EXAMPLES_BASE} />
        <TenderList
          tenders={[...open, ...others]}
          base={EXAMPLES_BASE}
          example
          openable={open.map((tender) => tender.id)}
        />
      </div>
    </main>
  );
}
