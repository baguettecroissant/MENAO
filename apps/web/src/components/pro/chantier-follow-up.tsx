import {
  invoiceElectronicMention,
  type InvoiceEReporting,
  balanceDeductionsCents,
  DEFAULT_CHANTIER_START_TIME,
  artisanStage,
  canDeclareFinished,
  isJournalOpen,
  paymentProgress,
  type ChantierRights,
  type ChantierPayments,
  type ChantierProfit,
  type ScheduleTrancheStatus,
  settleableKinds,
} from "@menao/core";
import type { Database } from "@menao/db";
import { CircleCheck, ShieldCheck } from "lucide-react";
import type { Route } from "next";
import type { ReactNode } from "react";
import {
  ChantierStartPanel,
  DeclareFinishedButton,
  EditChantierStartButton,
  NotesBlock,
  SignalLiftButton,
} from "@/app/pro/(espace)/chantiers/[id]/chantier-actions";
import {
  ChantierDocuments,
  PaymentSchedule,
  type ChantierDocument,
} from "@/components/chantier/chantier-dossier";
import { ReportProblemLink } from "@/components/chantier/chantier-parts";
import { ChantierStatusTag } from "@/components/chantier/chantier-status-tag";
import { NextIntervention } from "@/components/chantier/next-intervention";
import { Alert, ButtonLink, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AppointmentAgenda } from "@/lib/artisan/agenda";
import type { ChantierDetail } from "@/lib/artisan/chantiers";
import { chantierTag, nextIntervention } from "@/lib/chantier/view";
import {
  formatDateNumeric,
  formatDayFull,
  formatDayInline,
  formatTime,
  parisInputValues,
} from "@/lib/format";
import {
  ChantierExpensesCard,
  ChantierProfitCard,
  type ChantierExpenseItem,
} from "./chantier-profit";
import { ClientRatingForm } from "./client-rating-form";
import { LockedJournalActions, MessageComposer, PhotoUpload } from "./chantier-journal-forms";
import { PhotoStrip } from "./detail";
import {
  ChantierHeaderActions,
  ChantierMoneyCard,
  ChantierPillTabs,
  type ChantierTab,
  JournalTimelineCard,
  StepperCard,
} from "./chantier-sheet";
import { ExampleLock } from "./examples";
import { OnsitePaymentNotice } from "./onsite-signature";
import { PurchaseListRow } from "./purchase-list-drawer";
import { ReceptionButton, SettlementButton } from "./settlement-drawer";
import { SituationButton } from "./situation-drawer";
import {
  RequestBrief,
  RequestClientCard,
  RequestClientWords,
  RequestDetails,
} from "./request-blocks";
import { StageTag } from "./live/live-kit";
import { ClientChantierCard } from "./clients/client-chantier-card";
import { ReviewSection, type ChantierReview } from "./review-section";
import { NextStepCard, SheetColumns, SheetHeader, SheetPage } from "./sheet";

const t = fr.chantier;

/** Libellé d'une facture du dossier ; acompte d'avenant ou avoir de trop-perçu : son n° (F2). */
const invoiceTitle = (i: { kind: keyof typeof t.dossier.invoice; avenant?: unknown }) =>
  typeof i.avenant === "number"
    ? t.dossier.invoiceAmendment(t.dossier.invoice[i.kind], i.avenant)
    : t.dossier.invoice[i.kind];
const tf = fr.pro.followUp;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const FULL_RIGHTS: ChantierRights = {
  money: true,
  decisions: true,
  replyReviews: true,
  assign: true,
};

type Tables = Database["public"]["Tables"];

/** Données du suivi d'un chantier, lues en base (ou exemples, ADR 0184). */
export type FollowUpData = {
  quote: Pick<
    Tables["quotes"]["Row"],
    "id" | "status" | "numero" | "sent_at" | "signed_at" | "total_ttc_cents" | "start_date"
  > | null;
  payments: Pick<
    Tables["payments"]["Row"],
    "quote_id" | "kind" | "status" | "amount_cents" | "paid_at"
  >[];
  invoices: (Pick<Tables["invoices"]["Row"], "id" | "numero" | "kind" | "issued_on"> &
    // Lot 111 C2b : situations et avoirs, déduits du solde.
    Partial<Pick<Tables["invoices"]["Row"], "total_ttc_cents" | "credited_invoice_id">> & {
      /** N° de l'avenant (acompte d'avenant, avoir de trop-perçu ; lot 112 F2). */
      avenant?: unknown;
    })[];
  /** Avenants signés (lot 112 F1, ADR 0488) : documents du dossier ; patron seulement (RLS). */
  signedAmendments?: Pick<
    Tables["quote_amendments"]["Row"],
    "id" | "quote_id" | "number" | "signed_at"
  >[];
  /** Paiement au démarrage prévu par le devis signé (F-146). */
  startTrancheCents?: number;
  /** Échéancier du devis signé, tranche par tranche (lot 102, ADR 0444). */
  schedule?: ScheduleTrancheStatus[];
  /** Argent du chantier lu en base (chantier_money_summary, F-297) : avenants et situations. */
  money?: ChantierPayments | null;
  /**
   * Rentabilité du chantier et dépenses rattachées (F-301, ADR 0494) : onglet « Argent ». Null ou
   * absent : sans droit « argent », ou exemples.
   */
  profit?: (ChantierProfit & { expenses: ChantierExpenseItem[] }) | null;
  /** Dernière photo du fil, en bandeau de la fiche (lot 102). */
  coverUrl?: string | null;
  updates: Pick<
    Tables["chantier_updates"]["Row"],
    "id" | "kind" | "message" | "storage_path" | "created_at"
  >[];
  finishedAt: string | null;
  reception: Pick<
    Tables["receptions"]["Row"],
    "id" | "numero" | "status" | "reserves" | "signed_at" | "lift_signaled_at"
  > | null;
  receivedAt: string | null;
  review: ChantierReview | null;
  openTicketId: string | null;
  conversation: { last_at: string | null; unread: number; closed: boolean } | null;
  clientRating: Pick<
    Tables["client_ratings"]["Row"],
    "welcome" | "clarity" | "payment" | "created_at"
  > | null;
  ratingsVisible: boolean;
  /** Photos du journal et du projet : chemin → adresse affichable. */
  journalPhotoUrls: Map<string, string>;
  projectPhotoUrls: Map<string, string>;
  /** F-44 : avertissements de la date de démarrage (absence, hors horaires, conflit). */
  agenda?: AppointmentAgenda;
  /** Auteur des entrées des collègues (ADR 0243). */
  updateAuthors?: Record<string, string>;
  /**
   * Photos des réserves prises par le client, visibles dès la fin des travaux, même avant la
   * signature du PV (F-270, ADR 0466).
   */
  reservePhotoUrls?: string[];
};

/**
 * Vue d'un chantier côté artisan après l'acompte (F-22, maquettes « Vue d'un chantier ») :
 * confirmation de la date de démarrage, journal (photos, messages) pendant les travaux,
 * « Déclarer le chantier terminé », dossier (documents, échéancier, client). Exemple (ADR 0184) :
 * mêmes blocs, actions inactives, onglets vers les pages d'exemples (`base`).
 */
export function ArtisanFollowUpView({
  c,
  data,
  tab,
  startConfirmed,
  today,
  now,
  base = "/pro",
  example = false,
  rights = FULL_RIGHTS,
  teamCard = null,
  onsitePaymentUntil = null,
  ereporting = null,
}: {
  c: ChantierDetail;
  /** Déclaration des ventes aux particuliers (lot 121) : mention sous chaque facture du dossier. */
  ereporting?: InvoiceEReporting | null;
  data: FollowUpData;
  /** Devis signé sur place : fin du délai sans paiement (L221-10, ADR 0484). */
  onsitePaymentUntil?: string | null;
  tab: ChantierTab;
  startConfirmed: boolean;
  today: string;
  now: Date;
  base?: string;
  example?: boolean;
  /** Ce que la place dans l'équipe permet (ADR 0241) ; tout par défaut (patron, exemples). */
  rights?: ChantierRights;
  /** « Équipe sur ce chantier » pour le patron ou le chef. */
  teamCard?: ReactNode;
}) {
  const id = c.chantier.id;
  const status = c.chantier.status;
  const startAt = c.chantier.start_at;
  const { quote, payments, invoices, reception, review, conversation, clientRating } = data;
  const mentionOf = (invoice: { id: string; issued_on: string }) => {
    const m = example ? null : invoiceElectronicMention(ereporting, invoice, today);
    if (!m) return null;
    if (m.source === "ereporting") return fr.pro.invoices.ereporting[m.state];
    const label = fr.pro.invoices.einvoiceSend.states[m.state] ?? null;
    return label && m.note ? fr.pro.invoices.einvoiceSend.withNote(label, m.note) : label;
  };
  // Chantier d'un client du carnet (F-285, ADR 0480) : ni messagerie ni signalement MENAO.
  const mine = c.origin === "client";
  const clientName =
    [c.client.first_name, c.client.last_name].filter(Boolean).join(" ") || tf.yourClientFallback;
  const clientFirstName = c.client.first_name ?? tf.yourClientFallback;
  const depositPaid = payments.some((p) => p.kind === "acompte" && p.status === "paye");
  const balancePayment = payments.find((p) => p.kind === "solde" && p.status === "paye") ?? null;
  const documents: ChantierDocument[] = [
    ...(quote?.numero
      ? [
          {
            href: `/devis/${quote.id}/pdf`,
            title: quote.status === "signe" ? t.dossier.signedQuote : t.dossier.quote,
            meta: t.dossier.meta(
              quote.numero,
              formatDateNumeric(quote.signed_at ?? quote.sent_at ?? c.chantier.created_at),
            ),
          },
        ]
      : []),
    // Avenants signés (lot 112 F1, ADR 0488), après le devis, comme chez le particulier.
    ...(data.signedAmendments ?? []).map((a) => ({
      href: `/devis/${a.quote_id}/avenants/${a.id}/pdf`,
      title: fr.clientAmendment.document(a.number ?? 0),
      meta: a.signed_at ? formatDateNumeric(a.signed_at) : "",
    })),
    ...invoices.map((i) => ({
      href: `/factures/${i.id}/pdf`,
      title: invoiceTitle(i),
      meta: [t.dossier.meta(i.numero, formatDateNumeric(i.issued_on)), mentionOf(i)]
        .filter(Boolean)
        .join(" · "),
    })),
    ...(reception?.status === "signe" && reception.signed_at
      ? [
          {
            href: `/receptions/${reception.id}/pdf`,
            title: t.reception.pvDocument,
            meta: t.dossier.meta(reception.numero, formatDateNumeric(reception.signed_at)),
          },
        ]
      : []),
  ];
  const progress =
    quote?.status === "signe"
      ? paymentProgress(
          quote.total_ttc_cents,
          payments
            // Acompte d'un avenant (lot 112 F2) : hors de l'échéancier du devis.
            .filter((p) => p.quote_id === quote.id && p.kind !== "acompte_avenant")
            .map((p) => ({ status: p.status, amountCents: p.amount_cents })),
        )
      : null;
  // Solde restant (réceptionné) : lu en base (app.quote_balance, F-297), avenants compris ; à
  // défaut (exemples), total du devis − paiements reçus − situations et avoirs (lot 111 C2b).
  const money = data.money ?? null;
  // Onglet « Argent » (F-301) : avec le droit « argent » et la rentabilité lue ; sinon « Suivi ».
  const profit = rights.money && !example ? (data.profit ?? null) : null;
  const shownTab: ChantierTab = tab === "argent" && !profit ? "suivi" : tab;
  const balanceCents = money
    ? money.balanceCents
    : Math.max(
        0,
        (progress?.remainingCents ?? 0) -
          balanceDeductionsCents(
            // Avoir de trop-perçu (lot 112 F2) : rendu au client, il ne réduit pas le solde.
            invoices
              .filter((i) => !(i.kind === "avoir" && typeof i.avenant === "number"))
              .map((i) => ({
                id: i.id,
                kind: i.kind,
                totalTtcCents: i.total_ttc_cents ?? 0,
                creditedInvoiceId: i.credited_invoice_id ?? null,
              })),
          ),
      );
  const stage = artisanStage(status);
  const open = isJournalOpen(status);
  const next = nextIntervention({ status, appointmentAt: null, startAt });
  const quoteStart = quote?.start_date ?? null;
  const address = c.adresse ?? ([c.code_postal, c.ville_nom].filter(Boolean).join(" ") || null);

  const deposit = payments.find((p) => p.kind === "acompte" && p.quote_id === quote?.id) ?? null;
  const startPayment =
    payments.find(
      (p) => p.kind === "demarrage" && p.quote_id === quote?.id && p.status === "paye",
    ) ?? null;
  const st = fr.pro.sheet;
  // « J'ai reçu le règlement » (lot 111 C1) : l'étape due selon l'état du chantier.
  const settleKind = settleableKinds(status).find((kind) =>
    kind === "demarrage"
      ? (data.startTrancheCents ?? 0) > 0 && startPayment === null
      : kind === "solde"
        ? balancePayment === null && balanceCents > 0
        : false,
  );
  // Facture de situation (lot 111 C2b, ADR 0483) : pendant les travaux, avant la réception.
  const situation =
    rights.money &&
    quote?.status === "signe" &&
    (status === "planifie" || status === "en_cours" || status === "travaux_termines");
  const settle =
    rights.money && (settleKind || situation) ? (
      <>
        <OnsitePaymentNotice until={onsitePaymentUntil} />
        <ExampleLock locked={example} note>
          {settleKind && (
            <SettlementButton
              chantierId={id}
              kind={settleKind}
              amountCents={settleKind === "solde" ? balanceCents : (data.startTrancheCents ?? null)}
              clientName={clientName}
            />
          )}
          {situation && <SituationButton chantierId={id} />}
        </ExampleLock>
      </>
    ) : null;
  // Carte « Prochaine étape » (ADR 0246) : ce qu'il faut faire maintenant, avec le bouton qui le fait.
  const nextStep =
    rights.decisions && canDeclareFinished(status) ? (
      <NextStepCard
        title={st.next.finish}
        text={
          rights.money && progress
            ? st.next.finishTextBalance(
                clientFirstName,
                euros.format((money ? money.balanceCents : progress.remainingCents) / 100),
              )
            : st.next.finishText(clientFirstName)
        }
        object="casque"
        action={
          <ExampleLock locked={example} note>
            <DeclareFinishedButton chantierId={id} clientName={clientFirstName} />
          </ExampleLock>
        }
      />
    ) : rights.decisions && status === "reserves_a_lever" ? (
      <NextStepCard
        title={st.next.reserves}
        text={st.next.reservesText(clientFirstName)}
        object="planchette"
        action={
          <ExampleLock locked={example} note>
            {mine ? (
              <ReceptionButton chantierId={id} clientName={clientFirstName} lift />
            ) : (
              <SignalLiftButton chantierId={id} clientName={clientFirstName} />
            )}
          </ExampleLock>
        }
      />
    ) : status === "travaux_termines" && mine && rights.decisions ? (
      <NextStepCard
        title={fr.pro.reception.next(clientFirstName)}
        text={fr.pro.reception.nextText}
        object="cles"
        action={
          <ExampleLock locked={example} note>
            <ReceptionButton chantierId={id} clientName={clientFirstName} />
          </ExampleLock>
        }
      />
    ) : status === "travaux_termines" ? (
      <NextStepCard
        title={st.next.reception(clientFirstName)}
        text={tf.awaitingReception(clientFirstName)}
        object="cles"
      />
    ) : status === "receptionne" && settleKind === "solde" ? (
      <NextStepCard
        title={fr.pro.settlement.nextBalance(clientFirstName)}
        text={fr.pro.settlement.nextBalanceText}
        object="terminal"
        action={settle}
      />
    ) : rights.decisions && status === "acompte_paye" ? (
      <NextStepCard title={st.next.start} text={st.next.startText} object="ephemeride" />
    ) : null;

  return (
    <SheetPage>
      <SheetHeader
        backHref={`${base}/chantiers`}
        backLabel={fr.pro.appointment.back}
        cover={data.coverUrl ?? null}
        chips={
          <>
            {stage && <StageTag stage={stage} status={status} onImage={Boolean(data.coverUrl)} />}
            {/* En travaux ou acompte reçu, l'étape suffit ; sinon l'état dit la date (démarrage, réception…). */}
            {!(stage && (status === "en_cours" || status === "acompte_paye")) && (
              <ChantierStatusTag
                tag={chantierTag({
                  status,
                  startAt,
                  finishedAt: data.finishedAt,
                  closedAt: status === "cloture" ? (balancePayment?.paid_at ?? null) : null,
                  receivedAt: data.receivedAt,
                })}
              />
            )}
            {rights.money && depositPaid && (
              <span className="inline-flex items-center gap-1 rounded-chip bg-success-soft px-2.5 py-1 text-xs font-bold text-success">
                <ShieldCheck aria-hidden="true" className="size-3.5" />
                {t.depositReceived}
              </span>
            )}
          </>
        }
        title={c.chantier.title}
        meta={[c.client.first_name, [c.code_postal, c.ville_nom].filter(Boolean).join(" ")]
          .filter(Boolean)
          .join(" · ")}
        aside={
          <ChantierHeaderActions
            messageHref={mine ? null : `${base}/messages/${id}`}
            phone={c.client.phone}
            requestId={mine ? null : c.id}
            unread={conversation?.unread ?? 0}
          />
        }
      />
      {(status === "en_litige" || data.openTicketId) && (
        <Alert tone="info">
          {status === "en_litige" ? fr.dispute.ongoing : fr.dispute.pending}
          {data.openTicketId && (
            <>
              {" "}
              <TextLink href={`/signalements/${data.openTicketId}` as Route}>
                {fr.dispute.follow}
              </TextLink>
            </>
          )}
        </Alert>
      )}
      {stage && <StepperCard stage={stage} />}
      {nextStep}
      <div className="pb-6 lg:pb-0">
        <SheetColumns
          main={
            <>
              {status === "reserves_a_lever" && reception?.reserves && (
                <section
                  aria-labelledby="reserves-title"
                  className="flex flex-col gap-2 rounded-card border border-warning/40 bg-surface p-5 shadow-card"
                >
                  <h2 id="reserves-title" className="text-lg">
                    {tf.reservesTitle(clientFirstName)}
                  </h2>
                  <p className="text-sm whitespace-pre-line">{reception.reserves}</p>
                  <p className="text-xs text-muted-foreground">{tf.reservesNext}</p>
                </section>
              )}
              {(status === "travaux_termines" || status === "reserves_a_lever") &&
                (data.reservePhotoUrls ?? []).length > 0 && (
                  <section
                    aria-labelledby="photos-reserves"
                    className="flex flex-col gap-2 rounded-card bg-surface p-5 shadow-card"
                  >
                    <h2 id="photos-reserves" className="text-lg">
                      {tf.reservePhotos}
                    </h2>
                    <PhotoStrip urls={data.reservePhotoUrls ?? []} altFor={tf.reservePhotoAlt} />
                  </section>
                )}
              {status === "reserves_a_lever" && reception?.lift_signaled_at && (
                <Alert tone="info">
                  {tf.liftSignaled(clientFirstName, formatDateNumeric(reception.lift_signaled_at))}
                </Alert>
              )}
              {rights.money && status === "receptionne" && data.receivedAt && (
                <Alert tone="success">
                  {tf.received(
                    clientFirstName,
                    formatDateNumeric(data.receivedAt),
                    euros.format(balanceCents / 100),
                  )}
                </Alert>
              )}
              {rights.money && status === "cloture" && balancePayment?.paid_at && (
                <Alert tone="success">
                  {tf.closed(
                    formatDateNumeric(balancePayment.paid_at),
                    euros.format(balancePayment.amount_cents / 100),
                  )}
                </Alert>
              )}
              {review ? (
                <ReviewSection
                  review={review}
                  chantierId={id}
                  heading={tf.reviewTitle(clientFirstName)}
                  canReply={rights.replyReviews}
                />
              ) : (
                status === "cloture" && (
                  <Alert tone="info">{tf.reviewPending(clientFirstName)}</Alert>
                )
              )}
              {rights.decisions &&
                !mine &&
                status === "cloture" &&
                (clientRating ? (
                  <Alert tone="info">
                    {fr.pro.clientRating.done(
                      formatDateNumeric(clientRating.created_at),
                      clientRating.welcome,
                      clientRating.clarity,
                      clientRating.payment,
                    )}
                  </Alert>
                ) : (
                  <ClientRatingForm
                    chantierId={id}
                    clientName={clientFirstName}
                    visibleToNetwork={data.ratingsVisible}
                  />
                ))}
              <ChantierPillTabs
                base={`${base}/chantiers/${id}`}
                active={shownTab}
                money={profit !== null}
              />
              {shownTab === "argent" && profit ? (
                <>
                  <ChantierProfitCard profit={profit} />
                  <PurchaseListRow
                    href={`/pro/chantiers/${id}/fournitures`}
                    hint={fr.pro.purchases.fromQuote}
                    className="rounded-card border border-border bg-surface px-5 py-4 shadow-card sm:px-[1.375rem]"
                  />
                  <ChantierExpensesCard chantierId={id} expenses={profit.expenses} />
                </>
              ) : shownTab === "suivi" ? (
                <>
                  <JournalTimelineCard
                    updates={data.updates.map((u) => ({
                      id: u.id,
                      kind: u.kind,
                      message: u.message,
                      storagePath: u.storage_path,
                      createdAt: u.created_at,
                    }))}
                    photoUrls={data.journalPhotoUrls}
                    authors={data.updateAuthors}
                    intro={open ? t.journal.artisanIntro(clientFirstName) : t.journal.artisanLocked}
                    photoAction={
                      open ? (
                        <ExampleLock locked={example}>
                          <PhotoUpload chantierId={id} />
                        </ExampleLock>
                      ) : undefined
                    }
                    messageAction={
                      <ExampleLock locked={example}>
                        {open ? <MessageComposer chantierId={id} /> : <LockedJournalActions />}
                      </ExampleLock>
                    }
                    now={now}
                  />
                  {next && (
                    <NextIntervention
                      chantierId={id}
                      next={next}
                      title={c.chantier.title}
                      location={address}
                      artisanName={null}
                      clientName={clientName}
                    >
                      {rights.decisions && status === "planifie" && startAt && (
                        <ExampleLock locked={example}>
                          <EditChantierStartButton
                            chantierId={id}
                            minDate={today}
                            {...parisInputValues(startAt)}
                            agenda={data.agenda}
                          />
                        </ExampleLock>
                      )}
                    </NextIntervention>
                  )}
                </>
              ) : (
                <>
                  {rights.money && (
                    <>
                      <ExampleLock locked={example}>
                        <ChantierDocuments documents={documents} />
                      </ExampleLock>
                      <PaymentSchedule progress={progress} />
                    </>
                  )}
                  <RequestBrief detail={c} />
                  <RequestClientWords
                    detail={c}
                    title={fr.pro.appointment.reminder}
                    photoUrls={c.photos.flatMap((path) => {
                      const url = data.projectPhotoUrls.get(path);
                      return url ? [url] : [];
                    })}
                  />
                  <RequestDetails detail={c} />
                </>
              )}
            </>
          }
          aside={
            <>
              {rights.money && quote?.status === "signe" && progress && (
                <ChantierMoneyCard
                  totalCents={quote.total_ttc_cents}
                  signed
                  paidCents={progress.paidCents}
                  deposit={
                    deposit ? { amountCents: deposit.amount_cents, paidAt: deposit.paid_at } : null
                  }
                  start={
                    (data.startTrancheCents ?? 0) > 0
                      ? {
                          amountCents: data.startTrancheCents ?? 0,
                          paidAt: startPayment?.paid_at ?? null,
                          due: ["en_cours", "travaux_termines", "reserves_a_lever"].includes(
                            status,
                          ),
                        }
                      : null
                  }
                  balance={{
                    amountCents: balancePayment?.amount_cents ?? balanceCents,
                    paid: balancePayment !== null,
                  }}
                  quoteHref={quote.numero ? `/devis/${quote.id}/pdf` : null}
                  schedule={data.schedule}
                  money={money}
                  settle={status === "receptionne" ? null : settle}
                  links={invoices.map((i) => ({
                    href: `/factures/${i.id}/pdf`,
                    label: invoiceTitle(i),
                  }))}
                />
              )}
              {mine ? (
                <ClientChantierCard c={c} example={example} />
              ) : (
                <RequestClientCard detail={c} callInHeader />
              )}
              {teamCard}
              {c.appointment && (
                <ExampleLock locked={example}>
                  <NotesBlock chantierId={id} notes={c.appointment.notes} />
                </ExampleLock>
              )}
              {!mine && (
                <ExampleLock locked={example}>
                  <ReportProblemLink href={`/pro/chantiers/${id}/signaler`} />
                </ExampleLock>
              )}
            </>
          }
        />
      </div>

      {rights.decisions && status === "acompte_paye" && (
        <div className="sticky bottom-0 z-20 order-last -mx-4 sm:-mx-6 lg:mx-0">
          <ExampleLock locked={example} note>
            <ChantierStartPanel
              chantierId={id}
              minDate={today}
              date={quoteStart && quoteStart >= today ? quoteStart : undefined}
              time={DEFAULT_CHANTIER_START_TIME}
              hint={quoteStart ? tf.quoteStart(formatDayInline(quoteStart)) : undefined}
              agenda={data.agenda}
            />
          </ExampleLock>
        </div>
      )}
      {status === "planifie" && startConfirmed && startAt && (
        <div className="sticky bottom-0 z-20 order-last -mx-4 border-t border-border bg-surface px-4 pt-5 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-raised sm:-mx-6 sm:px-6 lg:mx-0 lg:rounded-card lg:border">
          <div role="status" className="mx-auto flex max-w-3xl flex-col gap-3">
            <p className="flex items-center gap-2 font-medium text-success">
              <CircleCheck aria-hidden="true" className="size-5" />
              {tf.confirmedTitle}
            </p>
            <p className="text-sm">
              {tf.confirmed(formatDayFull(startAt), formatTime(startAt), clientFirstName)}
            </p>
            <ButtonLink href="/pro/tableau-de-bord" size="lg" block>
              {tf.dashboard}
            </ButtonLink>
          </div>
        </div>
      )}
    </SheetPage>
  );
}
