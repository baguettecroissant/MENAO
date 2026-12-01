"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { DemoTraining } from "@/components/commercial/demo-training";
import { TrainingSimulator } from "@/components/commercial/training-simulator";
import { ListPanel, ListRow } from "@/components/list-kit";
import { PageLoading } from "@/components/page-loading";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { commercialQuery } from "@/lib/commercial/queries";
import { formatDayTime } from "@/lib/format";

const t = fr.commercialTraining;

/**
 * Simulateur d'entraînement (F-74, ADR 0224), rangé dans le guide terrain, affiché par le
 * navigateur (ADR 0418) : un artisan joué par l'IA, puis la note d'un coach ; en bas, les
 * dernières séances du commercial (notes seulement). Code à part : le simulateur est lourd.
 */
export function TrainingScreen() {
  const { data } = useQuery(commercialQuery("entrainement"));
  if (!data) return <PageLoading />;

  const Simulator = data.kind === "ok" && data.demo ? DemoTraining : TrainingSimulator;
  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href="/commercial/guide"
          className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
        <div className="flex flex-col gap-2">
          <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
            {t.title}
          </h1>
          <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">{t.intro}</p>
        </div>
        {data.kind === "missing" ? (
          <Alert tone="info">{fr.commercialSpace.missing}</Alert>
        ) : data.kind === "suspended" ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : (
          // Refonte « Nette » (lot 51) : l'échange à gauche ; les artisans et les séances passées
          // à droite. Démo (ADR 0344) : un échange d'exemple déjà noté, sans appel à l'IA.
          <Simulator
            aside={
              data.sessions.length > 0 ? (
                <ListPanel label={t.history.title}>
                  {data.sessions.map((s) => (
                    <ListRow
                      key={s.id}
                      title={t.history.row(t.personas[s.persona]?.label ?? s.persona, s.score)}
                      detail={formatDayTime(s.created_at)}
                    />
                  ))}
                </ListPanel>
              ) : null
            }
          />
        )}
      </div>
    </main>
  );
}
