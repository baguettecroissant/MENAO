"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, CircleCheck } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { notFound, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { ScreenProps } from "@/components/app/screens";
import { PersonCard } from "@/components/chantier/chantier-parts";
import { ClientSteps } from "@/components/chantier/client-steps";
import { ReportProblem } from "@/components/dispute/report-problem";
import { PageLoading } from "@/components/page-loading";
import { ReviewForm } from "@/components/review/review-form";
import { ButtonLink, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { clientQuery } from "@/lib/client/queries";

const t = fr.review;
// Confettis décoratifs de l'écran de remerciement (maquette « Merci pour votre évaluation »).
const CONFETTI = [
  "top-3 left-[12%] bg-primary rotate-12",
  "top-8 left-[30%] bg-warning -rotate-6",
  "top-2 left-[55%] bg-success rotate-45",
  "top-10 left-[72%] bg-primary -rotate-12",
  "top-4 left-[88%] bg-warning rotate-6",
  "top-16 left-[20%] bg-success -rotate-45",
  "top-14 left-[82%] bg-primary rotate-12",
];

/**
 * Avis du client (F-28, maquettes « Comment s'est passée votre expérience ? » et « Merci pour
 * votre évaluation »), affiché par le navigateur (ADR 0417) : possible dès le PV de réception
 * signé, un avis par chantier. Un renvoi lu avant l'ouverture est relu avant d'être suivi.
 */
export function ReviewScreen({ params }: ScreenProps) {
  const id = params.id ?? "";
  const chantierHref = `/mon-espace/chantiers/${id}` as Route;
  const [openedAt] = useState(() => Date.now());
  const {
    data: view,
    dataUpdatedAt,
    refetch,
  } = useQuery({
    ...clientQuery("avis", id),
    refetchOnWindowFocus: false,
  });
  const oldRedirect = view?.kind === "redirect" && dataUpdatedAt < openedAt;
  useEffect(() => {
    if (oldRedirect) void refetch();
  }, [oldRedirect, refetch]);
  const to = view?.kind === "redirect" && !oldRedirect ? view.to : null;
  useEffect(() => {
    if (to) window.history.replaceState(null, "", to);
  }, [to]);
  if (!view || view.kind === "redirect") return <PageLoading />;
  if (view.kind === "absent") notFound();

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href={chantierHref}
          className="inline-flex items-center gap-1.5 self-start rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
        {/* Refonte « Nette » (ADR 0256) : mêmes étapes que la réception. */}
        <ClientSteps
          label={fr.reception.stepsLabel}
          steps={[
            { label: fr.reception.steps.pv, state: "done" },
            { label: fr.reception.steps.solde, state: view.closed ? "done" : "todo" },
            { label: fr.reception.steps.avis, state: "current" },
          ]}
        />

        {view.reviewed ? (
          <section className="relative flex flex-col items-center gap-4 overflow-hidden rounded-card border border-border bg-surface px-6 pt-14 pb-8 text-center shadow-card">
            {CONFETTI.map((position) => (
              <span
                key={position}
                aria-hidden="true"
                className={`absolute h-2.5 w-1.5 rounded-[2px] ${position}`}
              />
            ))}
            <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Check aria-hidden="true" className="size-6" strokeWidth={2.5} />
            </span>
            <h1 className="text-xl font-medium tracking-tight">{t.thanksTitle}</h1>
            <p className="max-w-md text-sm text-muted-foreground">{t.thanksText}</p>
            <ButtonLink href={chantierHref} size="lg" className="mt-2 w-full sm:w-auto">
              {t.back}
            </ButtonLink>
            <TextLink
              href={`/recherche/${view.projectId}/artisans/${view.artisanId}` as Route}
              className="text-sm"
            >
              {t.seeProfile(view.artisanName)}
            </TextLink>
          </section>
        ) : (
          <>
            <div className="flex flex-col items-center gap-3 text-center">
              <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <CircleCheck aria-hidden="true" className="size-6" />
              </span>
              <h1 className="max-w-xl text-[1.75rem] leading-[1.1] font-medium tracking-tight sm:text-[2.25rem]">
                {t.title(view.artisanName)}
              </h1>
              <p className="max-w-lg text-[0.9375rem] text-label">{t.intro}</p>
            </div>
            <ReviewForm
              chantierId={id}
              artisanName={view.artisanName}
              artisanCard={
                <PersonCard
                  label={t.yourArtisan}
                  name={view.artisanName}
                  detail={view.tradeLabel}
                  verified
                  photoUrl={view.artisanAvatarUrl}
                />
              }
            />
          </>
        )}
      </div>
    </main>
  );
}

/** « Signaler un problème lié au chantier » côté client (F-42) ; signalement ouvert : son suivi. */
export function ReportScreen({ params }: ScreenProps) {
  const id = params.id ?? "";
  const router = useRouter();
  const { data: view } = useQuery({
    ...clientQuery("signalement", id),
    refetchOnWindowFocus: false,
  });
  const ticketId = view?.kind === "open" ? view.ticketId : null;
  // Suivi du signalement : hors de l'espace client, la page vient du serveur.
  useEffect(() => {
    if (ticketId) router.replace(`/signalements/${ticketId}` as Route);
  }, [router, ticketId]);
  if (!view || view.kind === "open") return <PageLoading />;
  if (view.kind === "absent") notFound();
  return (
    <ReportProblem
      chantierId={id}
      chantierHref={`/mon-espace/chantiers/${id}`}
      title={view.title}
      status={view.status}
    />
  );
}
