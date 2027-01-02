"use client";

import {
  canShowcase,
  shortTitle,
  CLIENT_CANCELLABLE_STATUSES,
  clientChantierAction,
  clientChantierGauge,
  decennaleInsurer,
  journalSummary,
  parisToday,
  paymentProgress,
  reviewInvited,
  upcomingIntervention,
  type ChantierStatus,
} from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import { notFound, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import type { ScreenProps } from "@/components/app/screens";
import { ChantierActionBlock } from "@/components/chantier/chantier-action";
import { addressOf } from "@/components/chantier/chantier-card";
import {
  ChantierDocuments,
  DatedPaymentSchedule,
  PaymentSchedule,
  type ChantierDocument,
} from "@/components/chantier/chantier-dossier";
import { ChantierTabs, PersonCard, ReportProblemLink } from "@/components/chantier/chantier-parts";
import { ChantierStatusTag } from "@/components/chantier/chantier-status-tag";
import { JournalCard } from "@/components/chantier/journal-card";
import { NextIntervention } from "@/components/chantier/next-intervention";
import { ChantierGauge } from "@/components/objects/tape-gauge";
import { ChantierHead } from "@/components/client/space/chantier-head";
import { ChantierQuestion } from "@/components/client/space/chantier-question";
import { ShowcaseAsk } from "@/components/client/space/showcase-ask";
import { TradePill } from "@/components/client/space/parts";
import { tradeCover } from "@/components/client/space/trade-cover";
import { ConfirmLiftActions, ReceptionActions } from "@/components/chantier/reception-actions";
import { WarrantyCard } from "@/components/chantier/warranty-card";
import { PageLoading } from "@/components/page-loading";
import { AmendmentCard, SignedAmendmentCard } from "@/components/project/amendment-card";
import { ChantierPaymentsCard, hasDetailedPayments } from "@/components/pro/chantier-sheet";
import { PhotoStrip } from "@/components/pro/detail";
import { SheetColumns, SheetPage, sheetCard } from "@/components/pro/sheet";
import { CancelChantierButton } from "@/components/project/cancel-buttons";
import { RetentionPay } from "@/components/project/retention-pay";
import { RetentionReserve } from "@/components/project/retention-reserve";
import { ReviewInvite } from "@/components/review/review-invite";
import { Alert, ButtonLink, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { updateAuthorMap } from "@/lib/chantier/authors";
import { chantierTag } from "@/lib/chantier/view";
import { clientKey, clientQuery } from "@/lib/client/queries";
import type { ChantierView } from "@/lib/client/views";
import { formatDay, keepHyphens } from "@/lib/format";
import { rehirePath } from "@/lib/project/paths";
import { reportRetentionReserve } from "@/lib/project/reception-actions";
import type { AnyRoute } from "@/lib/route";
import { WAITING_INTERVAL_MS, WAITING_TRIES, useWaiting } from "@/lib/use-waiting";

const t = fr.chantier;
const cancellable: readonly ChantierStatus[] = CLIENT_CANCELLABLE_STATUSES;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const STARTED: readonly ChantierStatus[] = [
  "en_cours",
  "travaux_termines",
  "reserves_a_lever",
  "receptionne",
  "cloture",
];

/**
 * Vue d'un chantier côté client (F-12, maquette « Vue d'un chantier »), affichée par le
 * navigateur (navigation sans serveur, ADR 0417) : avancement, artisan, onglets « Suivi du
 * chantier » (journal, prochaine intervention) et « Dossier du chantier » (documents, échéancier).
 */
export function ChantierScreen({ params }: ScreenProps) {
  const id = params.id ?? "";
  const search = useSearchParams();
  const [now] = useState(() => new Date());
  const returnedFromPayment = search.get("paiement") === "termine";
  // PV ou avenant signé, pas encore enregistré (webhook, F-491).
  const signatureWaiting = (v: ChantierView | undefined): boolean =>
    v?.kind === "chantier" &&
    ((search.get("reception") === "signee" && v.c.status === "travaux_termines") ||
      (search.get("avenant") === "signe" && v.amendmentsToSign.length > 0));
  const queryClient = useQueryClient();
  const { data: view } = useQuery({
    ...clientQuery("chantier", id),
    // Retour de Stripe (F-268, point 80) : relu toutes les 3 s, une minute au plus, jusqu'à la
    // confirmation du paiement par le webhook ; le « merci » s'affiche alors sans recharger. De
    // même au retour d'une signature.
    refetchInterval: (query) => {
      const v = query.state.data;
      if (!v || v.kind !== "chantier") return false;
      const waiting =
        signatureWaiting(v) ||
        (returnedFromPayment &&
          (v.c.status === "receptionne" || v.c.start_payment_status === "en_cours"));
      return waiting && query.state.dataUpdateCount < WAITING_TRIES ? WAITING_INTERVAL_MS : false;
    },
  });
  // Pendant l'attente, ni signer ni refuser une seconde fois.
  const waiting = useWaiting(signatureWaiting(view));
  const journal = useMemo(
    () =>
      view?.kind === "chantier"
        ? journalSummary(
            view.updates.map((u) => ({
              id: u.id,
              kind: u.kind,
              message: u.message,
              storagePath: u.storage_path,
              createdAt: u.created_at,
            })),
          )
        : null,
    [view],
  );
  const photos = useMemo(
    () => new Map(Object.entries(view?.kind === "chantier" ? view.photoUrls : {})),
    [view],
  );
  if (!view) return <PageLoading />;
  if (view.kind === "absent" || !journal) notFound();

  const { c, quote, reception } = view;
  const tab = search.get("onglet") === "dossier" ? "dossier" : "suivi";
  const receptionReturned = search.get("reception") === "signee";
  const amendmentReturned = search.get("avenant") === "signe";
  const paiement = search.get("paiement");
  const status = c.status as ChantierStatus;
  const documents: ChantierDocument[] = [
    ...(quote?.numero
      ? [
          {
            href: `/devis/${quote.id}/pdf`,
            title: quote.status === "signe" ? t.dossier.signedQuote : t.dossier.quote,
            meta: t.dossier.meta(
              quote.numero,
              formatDay(quote.signed_at ?? quote.sent_at ?? c.created_at),
            ),
            kind: "devis" as const,
            signed: quote.status === "signe",
          },
        ]
      : []),
    // Avenants signés (lot 112 F1, ADR 0488), après le devis.
    ...view.signedAmendments.map((a) => ({
      href: `/devis/${a.quote_id}/avenants/${a.id}/pdf`,
      title: fr.clientAmendment.document(a.number ?? 0),
      meta: a.signed_at ? formatDay(a.signed_at) : "",
      kind: "devis" as const,
      signed: true,
    })),
    ...view.invoices.map((i) => ({
      href: `/factures/${i.id}/pdf`,
      title:
        typeof i.avenant === "number"
          ? t.dossier.invoiceAmendment(t.dossier.invoice[i.kind], i.avenant)
          : t.dossier.invoice[i.kind],
      meta: t.dossier.meta(i.numero, formatDay(i.issued_on)),
      kind: "facture" as const,
    })),
    ...(reception?.status === "signe" && reception.signed_at
      ? [
          {
            href: `/receptions/${reception.id}/pdf`,
            title: t.reception.pvDocument,
            meta: t.dossier.meta(reception.numero, formatDay(reception.signed_at)),
            kind: "pv" as const,
          },
        ]
      : []),
  ];
  const progress =
    quote?.status === "signe"
      ? paymentProgress(
          quote.total_ttc_cents,
          view.payments
            .filter((p) => p.quote_id === quote.id)
            .map((p) => ({ status: p.status, amountCents: p.amount_cents })),
        )
      : null;
  const balance = euros.format((view.money?.balanceCents ?? progress?.remainingCents ?? 0) / 100);
  // Même jauge en quatre étapes que la carte du chantier et que l'appli (ADR 0439).
  const step = clientChantierGauge(status);
  const action = clientChantierAction({
    status,
    quoteId: c.quote_id,
    quoteStatus: c.quote_status,
    quoteValidUntil: quote?.valid_until,
    depositCents: c.deposit_cents,
    depositStatus: c.deposit_status,
    balanceCents: c.balance_cents,
    balanceStatus: c.balance_status,
    startCents: c.start_payment_cents,
    startStatus: c.start_payment_status,
  });
  // Jours de travaux posés par l'artisan compris (F-268).
  const next = upcomingIntervention(
    { status, appointmentAt: c.appointment_at, startAt: c.start_at },
    now,
    view.workSlots,
  );
  const started = STARTED.includes(status);
  const empty = journal.photos.length === 0 && journal.messages.length === 0;
  // En couverture : la dernière photo du chantier, sinon la scène du métier.
  const cover = journal.photos.map((path) => photos.get(path)).find(Boolean) ?? null;
  const scene = tradeCover(view.tradeCode);

  const tag = (
    <ChantierStatusTag
      tag={chantierTag({
        status,
        startAt: c.start_at,
        finishedAt: c.finished_at,
        closedAt: c.closed_at,
        receivedAt: c.received_at,
        durationDays:
          quote?.status === "signe" && typeof quote.duration_days === "number"
            ? quote.duration_days
            : null,
      })}
    />
  );
  // Refonte « Nette » (ADR 0251) : en-tête (photo, titre, avancement), puis deux
  // colonnes (suivi ou dossier ; artisan et aide à droite), comme les fiches de l'artisan.
  return (
    <SheetPage>
      <ChantierHead
        chips={
          <>
            <TradePill code={view.tradeCode} label={c.trade_label} />
            {tag}
          </>
        }
        title={keepHyphens(shortTitle(c.title))}
        address={addressOf(c)}
        photo={cover ?? scene?.card ?? null}
      >
        {step !== null && <ChantierGauge status={status} />}
        {status === "cloture" && c.closed_at && (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-success" />
            {t.reception.closed(formatDay(c.closed_at))}
          </p>
        )}
      </ChantierHead>
      <SheetColumns
        main={
          <>
            {/* Ce qui attend une réponse d'abord, à côté de l'artisan (F-461). */}
            {action && (
              <ChantierActionBlock
                action={action}
                totalTtcCents={c.quote_total_ttc_cents}
                chantierId={id}
                startPercent={
                  c.quote_total_ttc_cents && c.start_payment_cents
                    ? Math.round((c.start_payment_cents * 100) / c.quote_total_ttc_cents)
                    : null
                }
              />
            )}
            {status === "travaux_termines" && !(receptionReturned && waiting) && (
              <ReceptionActions chantierId={id} artisanName={c.artisan_name} balance={balance} />
            )}
            {amendmentReturned && (
              <Alert tone={view.amendmentsToSign.length > 0 ? "info" : "success"}>
                {view.amendmentsToSign.length > 0
                  ? fr.clientAmendment.signedReturn
                  : fr.clientAmendment.signedDone}
              </Alert>
            )}
            {!(amendmentReturned && waiting) &&
              view.amendmentsToSign.map((a) => (
                <AmendmentCard
                  key={a.id}
                  view={a}
                  pdfHref={`/devis/${a.quote.id}/avenants/${a.id}/pdf`}
                  messageHref={`/mon-espace/messages/${id}`}
                />
              ))}
            {view.amendmentsMoney.map((a) => (
              <SignedAmendmentCard key={a.id} view={a} canPayOnline />
            ))}
            {(status === "en_litige" || view.openTicketId) && (
              <Alert tone="info">
                {status === "en_litige" ? fr.dispute.ongoing : fr.dispute.pending}
                {view.openTicketId && (
                  <>
                    {" "}
                    <TextLink href={`/signalements/${view.openTicketId}` as AnyRoute}>
                      {fr.dispute.follow}
                    </TextLink>
                  </>
                )}
              </Alert>
            )}
            {status === "travaux_termines" && receptionReturned && (
              <Alert tone="info">{t.reception.processing}</Alert>
            )}
            {status === "reserves_a_lever" && reception?.reserves && (
              <section
                aria-labelledby="reserves-title"
                className={`${sheetCard} border-warning/40`}
              >
                <h2 id="reserves-title" className="text-lg">
                  {t.reception.yourReserves}
                </h2>
                <p className="text-sm whitespace-pre-line">{reception.reserves}</p>
                <p className="text-xs text-muted-foreground">{t.reception.reservesNext}</p>
              </section>
            )}
            {status === "reserves_a_lever" && reception?.lift_signaled_at && (
              <Alert tone="info">
                {t.reception.liftSignaled(c.artisan_name, formatDay(reception.lift_signaled_at))}
                {reception.lift_message && (
                  <span className="mt-1 block whitespace-pre-line italic">
                    « {reception.lift_message} »
                  </span>
                )}
              </Alert>
            )}
            {status === "reserves_a_lever" && (
              <ConfirmLiftActions chantierId={id} balance={balance} />
            )}
            {status === "receptionne" && paiement === "termine" && (
              <Alert tone="info">{t.reception.balanceProcessing}</Alert>
            )}
            {/* Retour de Stripe (paiement du démarrage ou du solde), F-268 point 80 : un merci dès que
          le paiement est confirmé, sinon « confirmation en cours ». */}
            {status !== "receptionne" &&
              paiement === "termine" &&
              (status === "cloture" || c.start_payment_status === "paye" ? (
                <Alert tone="success">{t.reception.paymentThanks}</Alert>
              ) : (
                <Alert tone="info">{t.reception.balanceProcessing}</Alert>
              ))}
            {status === "receptionne" && paiement !== "termine" && c.received_at && (
              <Alert tone="success">{t.reception.received(formatDay(c.received_at))}</Alert>
            )}
            {canShowcase(status) && <ShowcaseAsk chantierId={id} artisan={c.artisan_name} />}
            <ChantierQuestion chantierId={id} status={status} artisan={c.artisan_name} />
            <ChantierTabs base={`/mon-espace/chantiers/${id}`} active={tab} />
            {tab === "suivi" ? (
              <>
                {view.visitPhotoUrls.length > 0 && (
                  <section aria-labelledby="photos-visite" className={sheetCard}>
                    <h2 id="photos-visite" className="text-lg">
                      {t.visitPhotos}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                      {t.visitPhotosBy(c.artisan_name)}
                    </p>
                    <PhotoStrip urls={view.visitPhotoUrls} altFor={t.visitPhotoAlt} />
                  </section>
                )}
                <JournalCard
                  summary={journal}
                  photoUrls={photos}
                  author={c.artisan_name}
                  authors={updateAuthorMap(view.updateAuthors)}
                  intro={empty && !started ? t.journal.clientIntro(c.artisan_name) : undefined}
                  emptyText={
                    started
                      ? t.journal.clientEmpty(c.artisan_name)
                      : t.journal.clientWaiting(c.artisan_name)
                  }
                  now={now}
                />
                {next && (
                  <NextIntervention
                    chantierId={id}
                    next={next}
                    title={c.title}
                    location={addressOf(c)}
                    artisanName={c.artisan_name}
                    clientName={null}
                  />
                )}
              </>
            ) : (
              <>
                {/* Lot 107 : l'échéancier daté d'abord, les documents ensuite (maquette). */}
                {/* Avenants ou situations (F-297) : les paiements ligne par ligne, vrai solde. */}
                {hasDetailedPayments(view.money) && view.money ? (
                  <>
                    <ChantierPaymentsCard money={view.money} />
                    {/* Retenue réclamée (F-308) : payée par carte depuis l'espace. */}
                    <RetentionPay chantierId={c.chantier_id} retention={view.retention} />
                    {/* Retenue de garantie (lot 114) : réserve possible tant qu'elle n'est pas payée. */}
                    <RetentionReserve
                      report={reportRetentionReserve.bind(null, c.chantier_id)}
                      retention={view.retention}
                      company={c.artisan_name}
                      onReported={() =>
                        void queryClient.invalidateQueries({ queryKey: clientKey("chantier", id) })
                      }
                    />
                  </>
                ) : view.schedule.length > 0 ? (
                  <DatedPaymentSchedule
                    tranches={view.schedule}
                    totalTtcCents={quote?.total_ttc_cents ?? null}
                    startAt={c.start_at}
                    awaitingLift={status === "reserves_a_lever"}
                  />
                ) : (
                  <PaymentSchedule progress={progress} />
                )}
                <ChantierDocuments documents={documents} />
                {c.received_at && (
                  <WarrantyCard
                    receivedOn={parisToday(new Date(c.received_at))}
                    insurer={decennaleInsurer(quote?.decennale)}
                    attestationHref={
                      view.decennaleAttestation
                        ? `/mon-espace/chantiers/${c.chantier_id}/attestation-decennale`
                        : null
                    }
                  />
                )}
                {/* « Votre projet » une seule fois, dans le dossier (lot 107). */}
                {c.description && (
                  <section aria-labelledby="projet" className={sheetCard}>
                    <h2 id="projet" className="text-lg">
                      {t.yourProject}
                    </h2>
                    <p className="text-sm leading-relaxed whitespace-pre-line text-label">
                      {c.description}
                    </p>
                  </section>
                )}
              </>
            )}
          </>
        }
        aside={
          <>
            <section className={sheetCard}>
              <PersonCard
                label={t.yourArtisan}
                name={c.artisan_name}
                detail={c.trade_label}
                verified
                photoUrl={view.artisanAvatarUrl}
                phone={c.artisan_phone}
                messageHref={`/mon-espace/messages/${id}`}
              />
            </section>
            {reviewInvited(status, view.reviewed) && (
              <ReviewInvite chantierId={id} artisanName={c.artisan_name} />
            )}
            {status === "cloture" && (
              <ButtonLink
                href={rehirePath(c.artisan_id, id, c.artisan_name) as AnyRoute}
                variant="outline"
                className="self-start"
              >
                {fr.myChantiers.rehire(c.artisan_name)}
              </ButtonLink>
            )}
            <section className={sheetCard}>
              <ReportProblemLink href={`/mon-espace/chantiers/${id}/signaler`} />
              {cancellable.includes(status) && (
                <CancelChantierButton chantierId={id} artisanName={c.artisan_name} />
              )}
            </section>
          </>
        }
      />
    </SheetPage>
  );
}
