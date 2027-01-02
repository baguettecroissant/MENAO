"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { TechnicalNote } from "@/components/pro/technical-note";
import { Button, ButtonLink, Card, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  askTechnicalNote,
  technicalNoteKey,
  type TechnicalNoteView,
} from "@/lib/artisan/technical-note";
import type { AnyRoute } from "@/lib/route";
import type { ScreenProps } from "./registry";

const t = fr.pro.note;
/** Une note se prépare en moins d'une minute : l'écran la redemande jusque-là. */
const POLL_MS = 3000;

/** Note technique du devis (F-470, ADR 0633) : pour l'artisan et son équipe, jamais pour le client. */
export function TechnicalNoteScreen({ params }: Pick<ScreenProps, "params">) {
  const id = params.id ?? "";
  const queryClient = useQueryClient();
  const [retrying, setRetrying] = useState(false);
  const {
    data: view,
    isError,
    refetch,
  } = useQuery({
    queryKey: technicalNoteKey(id),
    queryFn: () => askTechnicalNote(id, { action: "lire" }),
    // Le devis a pu changer depuis : la note se redemande à chaque ouverture.
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchInterval: (query) => (query.state.data?.status === "preparation" ? POLL_MS : false),
  });
  const keep = (next: TechnicalNoteView) => queryClient.setQueryData(technicalNoteKey(id), next);

  async function retry() {
    setRetrying(true);
    try {
      keep(await askTechnicalNote(id, { action: "lire", reessayer: true }));
    } catch {
      await refetch();
    }
    setRetrying(false);
  }

  return (
    <main className="mx-auto flex w-full max-w-app flex-1 flex-col gap-5 px-4 pt-5 pb-12 sm:px-6 sm:pt-8 lg:px-10 print:max-w-none print:gap-4 print:p-0">
      <Link
        href={`/pro/chantiers/${id}` as AnyRoute}
        className={`-ml-1 inline-flex min-h-11 items-center gap-2 self-start rounded-md px-1 font-semibold hover:text-primary-strong print:hidden ${focusRing}`}
      >
        <ArrowLeft aria-hidden="true" className="size-5" />
        {t.back}
      </Link>
      {view?.note ? (
        <TechnicalNote
          chantierId={id}
          view={view}
          note={view.note}
          onChange={keep}
          onRetry={retry}
          retrying={retrying}
        />
      ) : (
        <>
          <h1 className="text-[1.6875rem] leading-[1.12] sm:text-[2.125rem]">{t.title}</h1>
          <Card className="flex flex-col items-start gap-4">
            {view?.status === "sans_devis" ? (
              <>
                <p className="text-muted-foreground">{t.noQuote}</p>
                <ButtonLink
                  href={`/pro/chantiers/${id}` as AnyRoute}
                  variant="secondary"
                  block={false}
                >
                  {t.back}
                </ButtonLink>
              </>
            ) : isError || view?.status === "echec" ? (
              <>
                <p role="alert">{t.failed}</p>
                <Button type="button" block={false} onClick={retry} disabled={retrying}>
                  {t.retry}
                </Button>
              </>
            ) : (
              <p role="status" className="flex items-center gap-3">
                <LoaderCircle
                  aria-hidden="true"
                  className="size-5 shrink-0 animate-spin text-primary motion-reduce:animate-none"
                />
                {view ? t.preparing : t.loading}
              </p>
            )}
          </Card>
        </>
      )}
    </main>
  );
}
