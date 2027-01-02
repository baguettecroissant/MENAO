"use client";

import { settingsHref } from "@/lib/artisan/settings-paths";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, FileCheck2, User, Wrench } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ReportProblem } from "@/components/dispute/report-problem";
import { PageLoading } from "@/components/page-loading";
import { DetailBlock } from "@/components/pro/detail";
import { QuoteHeader } from "@/components/pro/quote-header";
import { QuotePaper } from "@/components/pro/quote-paper";
import { QuoteSendForm } from "@/components/pro/quote-send-form";
import { Alert, ButtonLink, Card, TextLink, buttonClasses } from "@/components/ui";
import { useProSpace } from "@/components/pro/app/space-context";
import { fr } from "@/i18n/fr";
import { ficheKey, ficheQuery } from "@/lib/artisan/fiche-queries";
import type { FicheViews } from "@/lib/artisan/fiche-views";
import { MONEY_KEY } from "@/lib/artisan/money-data";
import { formatPhone } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { Gone } from "../gone";
import type { ScreenProps } from "./registry";

const t = fr.pro.quote;

/**
 * Étapes du devis après l'éditeur (aperçu, envoi) et signalement d'un problème, affichés par le
 * navigateur (navigation sans serveur, lot C, ADR 0416). Le chantier avancé ou le brouillon vide
 * renvoient ailleurs, comme les pages du serveur.
 */

/**
 * Étape du devis : la fiche en cache, ou l'écran où aller à la place (redirection de la page).
 * Un renvoi lu avant l'ouverture (brouillon pas encore créé…) est relu avant d'être suivi.
 */
function useQuoteStep<K extends "devis-apercu" | "devis-envoi">(kind: K, id: string) {
  const queryClient = useQueryClient();
  const [openedAt] = useState(() => Date.now());
  const { data, dataUpdatedAt, refetch } = useQuery({
    ...ficheQuery(queryClient, kind, id),
    // Formulaire de saisie (envoi) : jamais relu sous les doigts de l'artisan.
    refetchOnWindowFocus: kind === "devis-apercu",
  });
  const oldRedirect = data?.kind === "redirect" && dataUpdatedAt < openedAt;
  useEffect(() => {
    if (oldRedirect) void refetch();
  }, [oldRedirect, refetch]);
  const to = data?.kind === "redirect" && !oldRedirect ? data.to : null;
  useEffect(() => {
    if (to) window.history.replaceState(null, "", to);
  }, [to]);
  type Shown = Exclude<FicheViews[K], { kind: "redirect" }>;
  return data?.kind === "redirect" ? undefined : (data as Shown | undefined);
}

/**
 * Aperçu du devis (F-19 « Générer le devis », F-20), maquette « Aperçu du devis » : miniature et
 * PDF du brouillon enregistré. Numéro, validité, dates et échéancier sont fixés à l'envoi (F-21).
 */
export function QuotePreviewScreen({ params }: ScreenProps) {
  const id = params.id ?? "";
  const view = useQuoteStep("devis-apercu", id);
  if (!view) return <PageLoading />;
  if (view.kind === "absent") return <Gone kind="devis" />;
  const editorHref = `/pro/chantiers/${id}/devis`;
  const next = (
    <>
      <ButtonLink
        href={`/pro/chantiers/${id}/devis/envoi` as AnyRoute}
        className="!min-h-[3.125rem] !rounded-pill"
      >
        {t.preview.toSend}
      </ButtonLink>
      <p className="text-center text-xs text-muted-foreground">{t.preview.savedNote}</p>
    </>
  );
  // Refonte « Nette » (lot 46, ADR 0315) : le papier en grand à gauche, le récapitulatif et la
  // suite à droite.
  return (
    <main className="flex flex-1 flex-col">
      <QuoteHeader
        backHref={editorHref}
        backLabel={t.preview.back}
        {...view.header}
        step="apercu"
        chantierId={id}
        wide
      />
      <div className="mx-auto grid w-full max-w-app items-start gap-6 px-4 py-6 pb-10 sm:px-6 xl:grid-cols-[minmax(0,1fr)_22.5rem] lg:px-10">
        <div className="flex justify-center rounded-card bg-[linear-gradient(160deg,#f4f1ea,#e6e1d4)] p-4 sm:p-8">
          <QuotePaper model={view.model} label={t.preview.miniature} logoUrl={view.logoUrl} />
        </div>
        {/* Téléphone et tablette : le récapitulatif et la suite d'abord, le document dessous. */}
        <div className="flex flex-col gap-4 max-xl:order-first xl:sticky xl:top-6">
          <Card className="flex flex-col gap-3">
            <span className="flex size-12 items-center justify-center rounded-full bg-success-soft text-success">
              <FileCheck2 aria-hidden="true" className="size-6" />
            </span>
            <h2 className="font-display text-[1.375rem] font-bold tracking-tight">
              {t.preview.ready}
            </h2>
            <p className="text-[0.90625rem] leading-[1.45] text-label">
              {t.preview.check(view.clientFirstName)}
            </p>
            <dl className="flex flex-col text-[0.90625rem]">
              {view.recap.map(([label, value]) => (
                <div
                  key={label}
                  className="flex justify-between gap-3 border-t border-border py-2.5"
                >
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <a
              href={`/devis/${view.draftId}/pdf`}
              target="_blank"
              rel="noopener"
              className={`${buttonClasses({ variant: "secondary" })} !rounded-pill`}
            >
              <Eye aria-hidden="true" className="size-4" />
              {t.preview.viewPdf}
              <span className="sr-only">{t.preview.newTab}</span>
            </a>
          </Card>
          <div className="flex flex-col gap-2 max-xl:hidden">{next}</div>
        </div>
      </div>
      {/* Téléphone et tablette : la suite reste sous le pouce, comme à l'étape des lignes et de l'envoi. */}
      <div
        data-dock=""
        className="sticky bottom-0 z-20 flex flex-col gap-1.5 border-t border-border bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:px-6 xl:hidden"
      >
        {next}
      </div>
    </main>
  );
}

/**
 * « Envoi du devis » (F-21), maquettes « Envoi du devis » : échéancier, dates des travaux et
 * rattachement au chantier, puis envoi (numéro attribué et devis figé par la base).
 */
export function QuoteSendScreen({ params }: ScreenProps) {
  const { software } = useProSpace();
  const id = params.id ?? "";
  const queryClient = useQueryClient();
  const view = useQuoteStep("devis-envoi", id);
  // En quittant l'envoi (devis envoyé ou non) : étapes du devis relues à la prochaine ouverture,
  // chantier et listes de l'argent relus aussi (statut changé par l'envoi).
  useEffect(
    () => () => {
      queryClient.removeQueries({ queryKey: ficheKey("devis-apercu", id) });
      queryClient.removeQueries({ queryKey: ficheKey("devis-envoi", id) });
      void queryClient.invalidateQueries({ queryKey: ficheKey("chantier", id) });
      void queryClient.invalidateQueries({ queryKey: ficheKey("devis-editeur", id) });
      void queryClient.invalidateQueries({ queryKey: MONEY_KEY });
    },
    [id, queryClient],
  );
  if (!view) return <PageLoading />;
  if (view.kind === "absent") return <Gone kind="devis" />;
  const { client, chantier } = view;
  return (
    <main className="flex flex-1 flex-col">
      <QuoteHeader
        backHref={`/pro/chantiers/${id}/devis`}
        backLabel={t.preview.back}
        {...view.header}
        step="envoi"
        chantierId={id}
      />
      {!view.insured && (
        <div className="mx-auto w-full max-w-3xl px-4 pt-6 sm:px-6">
          <Alert tone={software ? "info" : "error"}>
            {software ? t.send.insuranceFirst : t.send.insuranceMissing}{" "}
            <TextLink href={settingsHref("documents")}>
              {software ? t.send.insuranceAdd : t.send.insuranceLink}
            </TextLink>
          </Alert>
        </div>
      )}
      <QuoteSendForm
        quoteId={view.quoteId}
        totalTtcCents={view.totalTtcCents}
        defaultDeposit={view.defaultDeposit}
        defaultStart={view.defaultStart}
        minStartDate={view.minStartDate}
        validityDays={view.validityDays}
        today={view.today}
        previousDates={view.previousDates}
        margin={view.margin}
        retention={view.retention}
      >
        <DetailBlock icon={<User />} title={t.send.client}>
          <div className="flex flex-col gap-0.5 text-sm">
            {client.name && <p className="font-medium">{client.name}</p>}
            {client.email && <p>{client.email}</p>}
            {client.phone && <p>{formatPhone(client.phone)}</p>}
          </div>
          <p className="text-xs text-primary-strong">
            {!client.mine
              ? t.send.clientNotice
              : client.email
                ? t.send.clientLinkNotice
                : t.send.clientLinkNoEmail}
          </p>
        </DetailBlock>
        <DetailBlock icon={<Wrench />} title={t.send.chantier}>
          <p className="text-sm font-medium">{chantier.title}</p>
          {chantier.summary && <p className="text-sm text-muted-foreground">{chantier.summary}</p>}
        </DetailBlock>
      </QuoteSendForm>
    </main>
  );
}

/** « Signaler un problème lié au chantier » côté artisan (F-42) ; litige ouvert : son suivi. */
export function ReportScreen({ params }: ScreenProps) {
  const id = params.id ?? "";
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: view } = useQuery({
    ...ficheQuery(queryClient, "signalement", id),
    refetchOnWindowFocus: false,
  });
  const ticketId = view?.kind === "open" ? view.ticketId : null;
  // Suivi du litige : hors de l'espace pro, la page vient du serveur.
  useEffect(() => {
    if (ticketId) router.replace(`/signalements/${ticketId}` as AnyRoute);
  }, [router, ticketId]);
  if (!view || view.kind === "open") return <PageLoading />;
  if (view.kind === "absent") return <Gone kind="chantier" />;
  return (
    <ReportProblem
      chantierId={id}
      chantierHref={`/pro/chantiers/${id}`}
      title={view.title}
      status={view.status}
    />
  );
}
