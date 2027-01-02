"use client";

import {
  depositAboveAdvice,
  parisToday,
  quoteExpired,
  scheduleWithRetention,
  trancheAmount,
} from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { Eye, MessageCircle, ShieldCheck } from "lucide-react";
import { notFound, useSearchParams } from "next/navigation";
import type { ScreenProps } from "@/components/app/screens";
import { PageLoading } from "@/components/page-loading";
import { ScheduleBar } from "@/components/pro/payment-schedule";
import { QuotePaper } from "@/components/pro/quote-paper";
import { SheetChip, SheetHeader, SheetPage, SheetRow, sheetCard } from "@/components/pro/sheet";
import { QuoteOpened } from "@/components/project/quote-opened";
import { QuoteResponse, RevisionButton } from "@/components/project/quote-response";
import { Alert, ButtonLink, TextLink, buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { clientQuery } from "@/lib/client/queries";
import type { QuoteView } from "@/lib/client/views";
import { formatDay } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { WAITING_INTERVAL_MS, WAITING_TRIES, useWaiting } from "@/lib/use-waiting";

const t = fr.clientQuote;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const tone = {
  brouillon: "neutral",
  envoye: "primary",
  signe: "success",
  refuse: "danger",
  revision_demandee: "warning",
  remplace: "neutral",
} as const;

/**
 * Devis reçu par le client (F-21), affiché par le navigateur (navigation sans serveur,
 * ADR 0417) : contenu figé à l'envoi, PDF, puis signature, demande de modification ou refus.
 */
export function QuoteScreen({ params }: ScreenProps) {
  const id = params.id ?? "";
  const search = useSearchParams();
  const signature = search.get("signature");
  const paiement = search.get("paiement");
  // Retour de signature ou de paiement, pas encore enregistré (webhook).
  const pendingReturn = (v: QuoteView | undefined): boolean => {
    if (v?.kind !== "quote") return false;
    if (v.quote.status === "envoye") return signature === "terminee";
    return (
      v.quote.status === "signe" &&
      paiement === "termine" &&
      v.deposit?.status !== "paye" &&
      v.deposit?.status !== "en_cours"
    );
  };
  const { data: view } = useQuery({
    ...clientQuery("devis", id),
    // Relu toutes les 3 s, une minute au plus, comme la fiche du chantier (F-268, F-491).
    refetchInterval: (query) =>
      pendingReturn(query.state.data) && query.state.dataUpdateCount < WAITING_TRIES
        ? WAITING_INTERVAL_MS
        : false,
  });
  // Pendant l'attente, ni signer, ni modifier, ni refuser, ni payer une seconde fois.
  const waiting = useWaiting(pendingReturn(view));
  if (!view) return <PageLoading />;
  if (view.kind === "absent") notFound();

  const { quote, data, deposit, invoice } = view;
  const artisan = data.issuer.tradeName ?? data.issuer.name;
  // Conseil au client (ADR 0158) : acompte de plus de 30 %.
  const advisedDeposit = depositAboveAdvice(data.schedule);
  const hasDeposit = trancheAmount(data.schedule, "signature") > 0;
  // Devis expiré (F-491) : il ne se signe plus, une nouvelle version se demande.
  const expired = !waiting && quoteExpired(quote, parisToday());
  const toAnswer = quote.status === "envoye" && !waiting;
  const actions = (
    <>
      {quote.status === "signe" &&
        !waiting &&
        trancheAmount(data.schedule, "signature") > 0 &&
        deposit?.status !== "paye" &&
        deposit?.status !== "en_cours" && (
          <ButtonLink href={`/mon-espace/devis/${id}/acompte` as AnyRoute} size="lg" block>
            {t.payDeposit(euros.format(trancheAmount(data.schedule, "signature") / 100))}
          </ButtonLink>
        )}
      {toAnswer && (
        <div className="flex flex-col gap-3">
          {!expired && (
            <ButtonLink href={`/mon-espace/devis/${id}/signature` as AnyRoute} size="lg" block>
              {t.sign}
            </ButtonLink>
          )}
          <QuoteResponse quoteId={id} expired={expired} />
        </div>
      )}
      {artisan && (
        <TextLink
          href={`/mon-espace/messages/${quote.chantier_id}` as AnyRoute}
          className="inline-flex items-center gap-1.5 self-center text-sm"
        >
          <MessageCircle aria-hidden="true" className="size-4" />
          {t.ask(artisan)}
        </TextLink>
      )}
    </>
  );
  // Refonte « Nette » (ADR 0251) : en-tête à grand titre, le devis à gauche, le total, l'échéancier
  // et les boutons à droite (dessous sur téléphone).
  return (
    <SheetPage>
      {/* Suivi d'ouverture pour l'artisan (F-306) : rien de visible ici. */}
      <QuoteOpened quoteId={id} />
      <SheetHeader
        backHref="/mon-espace"
        backLabel={t.back}
        chips={
          <>
            <SheetChip tone={expired ? "warning" : tone[quote.status]} dot>
              {expired ? t.expired.chip : t.statuses[quote.status]}
            </SheetChip>
            {quote.status === "envoye" && !expired && quote.valid_until && (
              <SheetChip tone="neutral">{t.validUntil(formatDay(quote.valid_until))}</SheetChip>
            )}
          </>
        }
        title={artisan ? t.title(artisan) : t.titleFallback}
      />
      <div className="grid items-start gap-6 pb-10 max-lg:pb-28 lg:grid-cols-[minmax(0,1fr)_18rem] xl:grid-cols-[minmax(0,1fr)_22rem] 3xl:grid-cols-[minmax(0,1fr)_28rem]">
        <div className="flex min-w-0 flex-col gap-5">
          {quote.status === "envoye" && signature === "terminee" && (
            <Alert tone="info">{t.signatureReturned}</Alert>
          )}
          {toAnswer && expired && quote.valid_until && (
            <Alert tone="info">{t.expired.notice(formatDay(quote.valid_until))}</Alert>
          )}
          {quote.status === "signe" && quote.signed_at && (
            <Alert tone="success">{t.signedNotice(formatDay(quote.signed_at))}</Alert>
          )}
          {deposit?.status === "paye" && deposit.paid_at ? (
            <Alert tone="success">
              {t.depositPaid(euros.format(deposit.amount_cents / 100), formatDay(deposit.paid_at))}{" "}
              {invoice && (
                <a
                  href={`/factures/${invoice.id}/pdf`}
                  target="_blank"
                  rel="noopener"
                  className="font-medium underline-offset-2 hover:underline"
                >
                  {t.depositInvoice(invoice.numero)}
                </a>
              )}
            </Alert>
          ) : deposit?.status === "en_cours" ? (
            <Alert tone="info">{t.depositInProgress}</Alert>
          ) : (
            quote.status === "signe" &&
            paiement === "termine" && <Alert tone="info">{t.paymentReturned}</Alert>
          )}
          {quote.status === "revision_demandee" && (
            <Alert tone="info">
              {t.revisionNotice} {quote.client_message}
            </Alert>
          )}
          {quote.status === "refuse" && <Alert tone="info">{t.refusedNotice}</Alert>}
          {quote.status === "remplace" && (
            <Alert tone="info">
              {t.replacedNotice}{" "}
              {view.newerId && (
                <TextLink href={`/mon-espace/devis/${view.newerId}` as AnyRoute}>
                  {t.seeNewVersion}
                </TextLink>
              )}
            </Alert>
          )}
          {advisedDeposit !== null &&
            (quote.status === "envoye" ||
              (quote.status === "signe" &&
                deposit?.status !== "paye" &&
                deposit?.status !== "en_cours")) && (
              <Alert tone="info">{t.depositAdvice(advisedDeposit)}</Alert>
            )}
          {quote.status === "envoye" && data.schedule.length > 0 && !hasDeposit && (
            <section className="flex flex-col gap-2 rounded-card bg-success-soft p-4 sm:p-5">
              <span className="self-start rounded-pill bg-success px-2.5 py-1 text-xs font-semibold text-surface">
                {t.noDeposit.chip}
              </span>
              <h2 className="text-lg font-bold">{t.noDeposit.title}</h2>
              <p className="text-sm text-label">
                {t.noDeposit.text(euros.format(data.totals.totalTtcCents / 100))}
              </p>
              <p className="text-[0.8125rem] text-muted-foreground">{t.noDeposit.next}</p>
            </section>
          )}
          <QuotePaper
            model={view.model}
            label={t.document}
            clipped={false}
            logoUrl={view.logoUrl}
            stamp={quote.status === "signe" ? t.statuses.signe : null}
          />
          <a
            href={`/devis/${id}/pdf`}
            target="_blank"
            rel="noopener"
            className={`${buttonClasses({ variant: "outline", block: false })} self-start`}
          >
            <Eye aria-hidden="true" className="size-4" />
            {quote.status === "signe" ? t.downloadSigned : t.viewPdf}
            <span className="sr-only"> {t.newTab}</span>
          </a>
          {/* Attestation décennale vérifiée, consultable dès le devis (F-270, ADR 0466).
              TODO(legal): intitulé exact à faire valider (mention de l'assurance sur le devis). */}
          {view.decennaleAttestation && (
            <a
              href={`/mon-espace/chantiers/${quote.chantier_id}/attestation-decennale`}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-1.5 self-start text-sm font-medium text-primary-strong underline-offset-2 hover:underline"
            >
              <ShieldCheck aria-hidden="true" className="size-4" />
              {t.decennaleAttestation}
              <span className="sr-only"> {t.newTab}</span>
            </a>
          )}
        </div>
        <aside className="flex flex-col gap-4 lg:sticky lg:top-8">
          <section aria-labelledby="total-devis" className={sheetCard}>
            <div className="flex flex-col gap-1">
              <h2 id="total-devis" className="font-sans text-sm font-semibold text-label">
                {t.totalTtc}
              </h2>
              <span className="font-display text-[2.25rem] leading-none font-bold tracking-[-0.03em] tabular-nums">
                {euros.format(data.totals.totalTtcCents / 100)}
              </span>
            </div>
            <dl>
              <SheetRow label={t.totalHt}>{euros.format(data.totals.totalHtCents / 100)}</SheetRow>
              <SheetRow label={t.totalTva}>
                {euros.format(data.totals.totalTvaCents / 100)}
              </SheetRow>
            </dl>
            {data.schedule.length > 0 && (
              <div className="flex flex-col gap-2 rounded-xl bg-background p-3.5">
                <span className="text-[0.8125rem] font-bold tracking-[0.04em] text-muted-foreground uppercase">
                  {t.toPay}
                </span>
                <ScheduleBar tranches={data.schedule} height="h-2.5" />
                {scheduleWithRetention(
                  data.schedule,
                  data.retention?.mode === "retenue" ? data.retention.amountCents : 0,
                ).map((tranche) => (
                  <div
                    key={`${tranche.trigger}-${tranche.percent}`}
                    className="flex justify-between gap-3 text-sm"
                  >
                    <span className="text-label">
                      {tranche.trigger === "retenue"
                        ? t.trancheRetention
                        : tranche.trigger === "signature"
                          ? t.trancheSignature(tranche.percent)
                          : tranche.trigger === "demarrage"
                            ? t.trancheDemarrage(tranche.percent)
                            : t.trancheReception}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {euros.format(tranche.amountCents / 100)}
                    </span>
                  </div>
                ))}
                {data.retention?.mode === "caution" && (
                  <p className="text-[0.8125rem] text-muted-foreground">{t.retentionCaution}</p>
                )}
              </div>
            )}
            {actions}
          </section>
        </aside>
      </div>
      {/* Téléphone : le total et la signature restent sous la main pendant la lecture (F-461). */}
      {toAnswer && (
        <div
          data-dock=""
          className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 border-t border-border bg-surface/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur lg:hidden"
        >
          <span className="flex min-w-0 flex-col">
            <span className="text-xs text-muted-foreground">{t.totalTtc}</span>
            <b className="font-display text-xl leading-tight tabular-nums">
              {euros.format(data.totals.totalTtcCents / 100)}
            </b>
          </span>
          {expired ? (
            <div className="flex-1">
              <RevisionButton target={{ quoteId: id }} expired />
            </div>
          ) : (
            <ButtonLink
              href={`/mon-espace/devis/${id}/signature` as AnyRoute}
              size="lg"
              className="flex-1"
            >
              {t.sign}
            </ButtonLink>
          )}
        </div>
      )}
    </SheetPage>
  );
}
