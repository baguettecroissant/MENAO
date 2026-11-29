import { ArrowLeft } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { ObjectionCoach } from "@/components/commercial/coach/objection-coach";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { getCommercialSpace } from "@/lib/commercial/space";

const t = fr.commercialCoach.objection;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

/** Réponse express à une objection (F-198, lot 87, ADR 0398). */
export default async function CommercialObjectionPage() {
  const space = await getCommercialSpace("/commercial/objection");
  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href={"/commercial/journee" as Route}
          className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
        <div className="flex flex-col gap-2">
          <h1 className="text-[1.625rem] leading-tight font-bold tracking-tight sm:text-[2rem]">
            {t.title}
          </h1>
          <p className="text-[0.9375rem] text-label">{t.intro}</p>
        </div>
        {space.active ? (
          <ObjectionCoach />
        ) : (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        )}
      </div>
    </main>
  );
}
