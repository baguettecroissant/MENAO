import {
  invoiceElectronicMention,
  type InvoiceEReporting,
  balanceDeductionsCents,
  DEFAULT_CHANTIER_START_TIME,
  artisanStage,
  canDeclareFinished,
  canShowcase,
  isJournalOpen,
  paymentProgress,
  type ChantierRights,
  type ChantierPayments,
  type ChantierProfit,
  type ScheduleTrancheStatus,
  settleableKinds,
} from "@menao/core";
import type { Database } from "@menao/db";
import {
  CircleCheck,
  ClipboardList,
  Files,
  NotebookPen,
  TriangleAlert,
  UserRound,
  Users,
  Wallet,
  Star,
} from "lucide-react";
import type { ReactNode } from "react";
import {
  ChantierStartPanel,
  DeclareFinishedButton,
  EditChantierStartButton,
  NotesForm,
  SignalLiftButton,
} from "@/app/pro/(espace)/chantiers/[id]/chantier-actions";
import type { ChantierDocument } from "@/components/chantier/chantier-dossier";
import { ChantierStatusTag } from "@/components/chantier/chantier-status-tag";
import { InterventionCalendar } from "@/components/chantier/next-intervention";
import { Alert, ButtonLink, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AppointmentAgenda } from "@/lib/artisan/agenda";
import type { ChantierDetail } from "@/lib/artisan/chantiers";
import { chantierTag, nextIntervention } from "@/lib/chantier/view";
import {
  formatDateNumeric,
  formatDayFull,
  formatDayMonth,
  formatDayNear,
  formatEuros,
  formatTime,
  parisInputValues,
} from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import {
  ChantierExpensesCard,
  ChantierProfitCard,
  type ChantierExpenseItem,
} from "./chantier-profit";
import { ClientRatingForm } from "./client-rating-form";
import { JournalComposer } from "./chantier-journal-forms";
import { PhotoStrip } from "./detail";
import {
  ChantierMoney,
  ChantierTop,
  clientNameOf,
  DocumentLines,
  JournalTimelineCard,
  PaidBar,
  placeOf,
  StageBlock,
  type NextStep,
} from "./chantier-sheet";
import { ExampleLock } from "./examples";
import { Fold, FoldGroup, FoldRow } from "./fold";
import { ChantierQuestionsFold } from "./chantier-questions-fold";
import { ChantierNotesFold } from "./notes/chantier-notes-fold";
import { OnsitePaymentNotice } from "./onsite-signature";
import { PurchaseListRow } from "./purchase-list-drawer";
import { ReceptionButton, SettlementButton } from "./settlement-drawer";
import { SituationButton } from "./situation-drawer";
import {
  RequestBrief,
  RequestContact,
  clientPhoto,
  RequestDetails,
  RequestWords,
  requestHomeLine,
} from "./request-blocks";
import { ClientChantierCard } from "./clients/client-chantier-card";
import { ReviewSection, type ChantierReview } from "./review-section";
import { ShowcaseFold } from "./showcase-fold";
import { SheetChip, SheetColumns, SheetPage, sheetCard } from "./sheet";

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
   * Rentabilité du chantier (F-301, ADR 0494) : onglet « Argent ». Null ou absent : formule Base
   * (ADR 0643), sans droit « argent », ou exemples.
   */
  profit?: ChantierProfit | null;
  /** Dépenses rattachées au chantier signé, dans toutes les formules ; null : rien à montrer. */
  expenses?: ChantierExpenseItem[] | null;
  /** Dernière photo du fil : vignette de la fiche. */
  coverUrl?: string | null;
  /** Jour de travaux en cours, « jour 3 sur 8 » (F-454). */
  workDay?: { index: number; count: number } | null;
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

/** Ligne ouverte à l'arrivée (`?onglet=` d'un lien ou d'un e-mail). */
export type ChantierLine = "argent" | "dossier" | null;

/**
 * Vue d'un chantier côté artisan après l'acompte (F-22), simplifiée (F-454, ADR 0616) : gros boutons
 * du terrain, étapes et prochaine action dans le bloc bleu, suivi du chantier, puis l'argent, les
 * documents, le client, la demande et les notes en lignes qui s'ouvrent. Exemple (ADR 0184) : mêmes
 * blocs, actions inactives (`base`).
 */
export function ArtisanFollowUpView({
  c,
  data,
  line = null,
  startConfirmed,
  today,
  now,
  tradeCode = null,
  base = "/pro",
  example = false,
  rights = FULL_RIGHTS,
  amendments = null,
  team = null,
  onsitePaymentUntil = null,
  ereporting = null,
}: {
  c: ChantierDetail;
  /** Déclaration des ventes aux particuliers (lot 121) : mention sous chaque facture du dossier. */
  ereporting?: InvoiceEReporting | null;
  data: FollowUpData;
  /** Devis signé sur place : fin du délai sans paiement (L221-10, ADR 0484). */
  onsitePaymentUntil?: string | null;
  line?: ChantierLine;
  startConfirmed: boolean;
  today: string;
  now: Date;
  /** Métier demandé : outils de la vignette sans photo. */
  tradeCode?: string | null;
  base?: string;
  example?: boolean;
  /** Ce que la place dans l'équipe permet (ADR 0241) ; tout par défaut (patron, exemples). */
  rights?: ChantierRights;
  /** « Avenants » (lot 112 F1), avec les devis et factures ; `count` pour le résumé. */
  amendments?: { summary: string | null; block: ReactNode } | null;
  /** « Équipe sur ce chantier » pour le patron ou le chef. */
  team?: { names: string; form: ReactNode } | null;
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
  const clientName = clientNameOf(c);
  const clientFirstName = c.client.first_name ?? tf.yourClientFallback;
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
  // Rentabilité (F-301) : avec le droit « argent ».
  const profit = rights.money && !example ? (data.profit ?? null) : null;
  const expenses = rights.money && !example ? (data.expenses ?? null) : null;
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
  const projectPhotos = c.photos.flatMap((path) => {
    const url = data.projectPhotoUrls.get(path);
    return url ? [url] : [];
  });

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
  // Tranche du démarrage due et pas encore reçue : la ligne « Argent » s'ouvre et le dit.
  const startDue =
    rights.money &&
    settleKind === "demarrage" &&
    ["en_cours", "travaux_termines", "reserves_a_lever"].includes(status);
  // La date de démarrage reste à fixer (même règle que la liste : chantierTask, @menao/core).
  const toStart =
    rights.decisions && (status === "acompte_paye" || (status === "planifie" && !startAt));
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
  // Ce qu'il faut faire maintenant, avec le bouton qui le fait.
  const step: NextStep | null =
    rights.decisions && canDeclareFinished(status)
      ? {
          title: st.next.finish,
          text:
            rights.money && progress
              ? st.next.finishTextBalance(
                  clientFirstName,
                  euros.format((money ? money.balanceCents : progress.remainingCents) / 100),
                )
              : st.next.finishText(clientFirstName),
          action: (
            <ExampleLock locked={example} note>
              <DeclareFinishedButton chantierId={id} clientName={clientFirstName} />
            </ExampleLock>
          ),
        }
      : rights.decisions && status === "reserves_a_lever"
        ? {
            title: st.next.reserves,
            text: st.next.reservesText(clientFirstName),
            action: (
              <ExampleLock locked={example} note>
                {mine ? (
                  <ReceptionButton chantierId={id} clientName={clientFirstName} lift />
                ) : (
                  <SignalLiftButton chantierId={id} clientName={clientFirstName} />
                )}
              </ExampleLock>
            ),
          }
        : status === "travaux_termines" && mine && rights.decisions
          ? {
              title: fr.pro.reception.next(clientFirstName),
              text: fr.pro.reception.nextText,
              action: (
                <ExampleLock locked={example} note>
                  <ReceptionButton chantierId={id} clientName={clientFirstName} />
                </ExampleLock>
              ),
            }
          : status === "travaux_termines"
            ? {
                title: st.next.reception(clientFirstName),
                text: tf.awaitingReception(clientFirstName),
              }
            : status === "receptionne" && settleKind === "solde"
              ? {
                  title: fr.pro.settlement.nextBalance(clientFirstName),
                  text: fr.pro.settlement.nextBalanceText,
                  action: settle,
                }
              : toStart
                ? { title: st.next.start, text: st.next.startText }
                : next
                  ? {
                      title: t.next.startOn(
                        formatDayNear(next.startsAt),
                        formatTime(next.startsAt),
                      ),
                      action: (
                        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <InterventionCalendar
                            chantierId={id}
                            next={next}
                            title={c.chantier.title}
                            location={placeOf(c) || null}
                            artisanName={null}
                            clientName={clientName}
                          />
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
                        </span>
                      ),
                    }
                  : null;
  const paidCents = money ? money.collectedCents : (progress?.paidCents ?? 0);
  const totalCents = money ? money.totalCents : (quote?.total_ttc_cents ?? 0);
  const documentsLine = [
    quote?.numero ? (quote.status === "signe" ? t.dossier.signedQuote : t.dossier.quote) : null,
    invoices.length === 1 && invoices[0]
      ? invoiceTitle(invoices[0])
      : invoices.length > 0
        ? st.lines.invoices(invoices.length)
        : null,
    amendments?.summary,
  ]
    .filter(Boolean)
    .join(" · ");
  const homeLine = requestHomeLine(c);

  return (
    <SheetPage>
      <ChantierTop
        c={c}
        base={base}
        picture={data.coverUrl ?? projectPhotos[0] ?? null}
        tradeCode={tradeCode}
        unread={conversation?.unread ?? 0}
        photo={open ? "chantier_photo" : null}
        example={example}
        chips={
          <>
            {mine && <SheetChip tone="primary">{fr.pro.clients.chip}</SheetChip>}
            {/* En travaux, acompte reçu ou date fixée : le bloc bleu le dit déjà. */}
            {!["en_cours", "acompte_paye", "planifie"].includes(status) && (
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
          </>
        }
      />
      {(status === "en_litige" || data.openTicketId) && (
        <Alert tone="info">
          {status === "en_litige" ? fr.dispute.ongoing : fr.dispute.pending}
          {data.openTicketId && (
            <>
              {" "}
              <TextLink href={`/signalements/${data.openTicketId}` as AnyRoute}>
                {fr.dispute.follow}
              </TextLink>
            </>
          )}
        </Alert>
      )}
      {status === "planifie" && startConfirmed && startAt && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-card bg-success-soft p-4.5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
        >
          <span className="flex flex-col gap-1">
            <span className="flex items-center gap-2 font-semibold text-success">
              <CircleCheck aria-hidden="true" className="size-5" />
              {tf.confirmedTitle}
            </span>
            <span>
              {tf.confirmed(formatDayFull(startAt), formatTime(startAt), clientFirstName)}
            </span>
          </span>
          <ButtonLink
            href="/pro/tableau-de-bord"
            variant="outline"
            block={false}
            className="shrink-0"
          >
            {tf.dashboard}
          </ButtonLink>
        </div>
      )}
      <StageBlock stage={stage} status={status} workDay={data.workDay} step={step}>
        {toStart && (
          <ExampleLock locked={example} note>
            <ChantierStartPanel
              chantierId={id}
              minDate={today}
              date={quoteStart && quoteStart >= today ? quoteStart : undefined}
              time={DEFAULT_CHANTIER_START_TIME}
              hint={quoteStart ? tf.quoteStart(formatDayNear(quoteStart)) : undefined}
              agenda={data.agenda}
            />
          </ExampleLock>
        )}
      </StageBlock>
      <SheetColumns
        lines
        main={
          <>
            {status === "reserves_a_lever" && reception?.reserves && (
              <section
                aria-labelledby="reserves-title"
                className="flex flex-col gap-2 rounded-card border border-warning/40 bg-surface p-4.5 shadow-card sm:p-6"
              >
                <h2 id="reserves-title" className="text-lg">
                  {tf.reservesTitle(clientFirstName)}
                </h2>
                <p className="whitespace-pre-line">{reception.reserves}</p>
                <p className="text-sm text-muted-foreground">{tf.reservesNext}</p>
              </section>
            )}
            {(status === "travaux_termines" || status === "reserves_a_lever") &&
              (data.reservePhotoUrls ?? []).length > 0 && (
                <section aria-labelledby="photos-reserves" className={sheetCard}>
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
              status === "cloture" && <Alert tone="info">{tf.reviewPending(clientFirstName)}</Alert>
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
                <FoldGroup>
                  <Fold
                    icon={Star}
                    title={fr.pro.clientRating.title(clientFirstName)}
                    detail={fr.pro.clientRating.intro}
                  >
                    <ClientRatingForm
                      chantierId={id}
                      clientName={clientFirstName}
                      visibleToNetwork={data.ratingsVisible}
                    />
                  </Fold>
                </FoldGroup>
              ))}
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
              seen={open && !mine ? st.newsSeen(clientFirstName) : undefined}
              intro={
                status === "acompte_paye" || status === "planifie"
                  ? t.journal.artisanLocked
                  : undefined
              }
              composer={
                open ? (
                  <ExampleLock locked={example}>
                    <JournalComposer chantierId={id} />
                  </ExampleLock>
                ) : undefined
              }
              now={now}
            />
          </>
        }
        aside={
          <FoldGroup>
            {rights.money && quote?.status === "signe" && progress && (
              <Fold
                id="argent"
                icon={Wallet}
                title={st.lines.money}
                detail={
                  <>
                    {st.lines.moneyOf(formatEuros(paidCents), formatEuros(totalCents))}
                    {/* Signé chez le client : le délai de 7 jours passe avant l'encaissement. */}
                    {settle !== null && onsitePaymentUntil !== null ? (
                      <span className="font-medium text-warning">
                        {" "}
                        · {st.lines.onsiteWait(formatDayMonth(onsitePaymentUntil))}
                      </span>
                    ) : (
                      startDue && (
                        <span className="font-medium text-warning"> · {st.lines.startDue}</span>
                      )
                    )}
                  </>
                }
                trailing={<PaidBar paidCents={paidCents} totalCents={totalCents} />}
                open={
                  line === "argent" || startDue || (settle !== null && onsitePaymentUntil !== null)
                }
              >
                <ChantierMoney
                  totalCents={quote.total_ttc_cents}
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
                  schedule={data.schedule}
                  money={money}
                  settle={status === "receptionne" && settleKind === "solde" ? null : settle}
                />
                {profit && <ChantierProfitCard profit={profit} />}
                {expenses && (
                  <>
                    <PurchaseListRow
                      href={`/pro/chantiers/${id}/fournitures`}
                      hint={fr.pro.purchases.fromQuote}
                      className="rounded-2xl border border-border px-4 py-3.5"
                    />
                    <ChantierExpensesCard chantierId={id} expenses={expenses} />
                  </>
                )}
              </Fold>
            )}
            {!example && (
              <FoldRow
                href={`/pro/chantiers/${id}/note`}
                icon={NotebookPen}
                title={fr.pro.note.title}
                detail={fr.pro.note.row}
              />
            )}
            {(rights.money || amendments) && (
              <Fold
                id="dossier"
                icon={Files}
                title={st.lines.documents}
                detail={documentsLine || st.lines.noDocuments}
                open={line === "dossier"}
              >
                {rights.money && (
                  <ExampleLock locked={example}>
                    <DocumentLines documents={documents} />
                  </ExampleLock>
                )}
                {amendments?.block}
              </Fold>
            )}
            <Fold icon={UserRound} visual={clientPhoto(c)} title={clientName} detail={placeOf(c)}>
              {mine ? (
                <ClientChantierCard c={c} example={example} />
              ) : (
                <RequestContact detail={c} person={false} />
              )}
            </Fold>
            {!mine && (
              <Fold
                icon={ClipboardList}
                title={st.lines.request}
                detail={homeLine ?? c.trade}
                brief
              >
                <RequestBrief detail={c} />
                <RequestWords detail={c} photoUrls={projectPhotos} />
                <RequestDetails detail={c} full />
              </Fold>
            )}
            {team && (
              <Fold icon={Users} title={fr.pro.chantierTeam.title} detail={team.names} brief>
                {team.form}
              </Fold>
            )}
            {!example && rights.money && canShowcase(status) && (
              <ShowcaseFold
                chantierId={id}
                chantierTitle={c.chantier.title}
                client={c.client.first_name}
                declares={mine}
              />
            )}
            {!example && <ChantierQuestionsFold chantierId={id} />}
            <ChantierNotesFold
              link={{
                kind: "chantier",
                id: id,
                title: c.chantier.title,
                detail: [c.client.first_name, c.client.last_name].filter(Boolean).join(" ") || null,
              }}
              visitNotes={c.appointment?.notes?.trim() || null}
              visitForm={c.appointment && <NotesForm chantierId={id} notes={c.appointment.notes} />}
              example={example}
            />
            {!mine && (
              <ExampleLock locked={example}>
                <FoldRow
                  href={`/pro/chantiers/${id}/signaler`}
                  icon={TriangleAlert}
                  title={st.lines.report}
                />
              </ExampleLock>
            )}
          </FoldGroup>
        }
      />
    </SheetPage>
  );
}
