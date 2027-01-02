import {
  ARTISAN_CANCELLABLE_STATUSES,
  artisanStage,
  parisToday,
  quoteExpired,
  type ChantierRights,
  type ChantierStatus,
} from "@menao/core";
import {
  CalendarPlus,
  ClipboardCheck,
  Files,
  Home,
  Sparkles,
  TriangleAlert,
  UserRound,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";
import { DayLeaf } from "@/components/objects/objects";
import {
  CancelChantierButton,
  CancelVisitButton,
  NotesForm,
  RescheduleButton,
} from "@/app/pro/(espace)/chantiers/[id]/chantier-actions";
import { Alert, ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AppointmentAgenda } from "@/lib/artisan/agenda";
import type { ChantierDetail } from "@/lib/artisan/chantiers";
import type { QuoteDraftCardState } from "@/lib/artisan/quote-auto-draft";
import { formatDay, formatDayNearTitle, formatTime, parisInputValues } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { PhotoUpload } from "./chantier-journal-forms";
import { ChantierTop, clientNameOf, placeOf, StageBlock, type NextStep } from "./chantier-sheet";
import { ClientChantierCard } from "./clients/client-chantier-card";
import { PhotoStrip } from "./detail";
import { ExampleLock } from "./examples";
import { ExpertiseButton } from "./expertise-button";
import { Fold, FoldGroup, FoldRow } from "./fold";
import { ChantierQuestionsFold } from "./chantier-questions-fold";
import { ChantierNotesFold } from "./notes/chantier-notes-fold";
import { OnsitePaymentNotice, OnsiteSignButton, OnsiteSignatureReturned } from "./onsite-signature";
import { QuoteDraftCard, QuoteDraftCheckList } from "./quote-draft-card";
import {
  RequestBrief,
  RequestContact,
  clientPhoto,
  RequestDetails,
  RequestWords,
  requestHomeLine,
} from "./request-blocks";
import { QuoteRemindButton } from "./quote-remind-button";
import { SentQuoteBlock, type DepositPayment, type SentQuote } from "./sent-quote";
import { SettlementButton } from "./settlement-drawer";
import { SheetChip, SheetColumns, SheetPage, sheetCard } from "./sheet";

/** Étapes où l'artisan ajoute des photos de la visite (F-270, record_visit_photo). */
const VISIT_PHOTO_STATUSES: readonly ChantierStatus[] = [
  "rdv_planifie",
  "devis_envoye",
  "devis_en_revision",
  "devis_signe",
  "acompte_paye",
];
const t = fr.pro.appointment;
const cancellable: readonly ChantierStatus[] = ARTISAN_CANCELLABLE_STATUSES;
const FULL_RIGHTS: ChantierRights = {
  money: true,
  decisions: true,
  replyReviews: true,
  assign: true,
};

/**
 * Fiche d'un chantier jusqu'à l'acompte (F-18, F-21, F-31), simplifiée (F-454, ADR 0616) : gros
 * boutons, étapes et prochaine action, rendez-vous, devis et mots du client, puis le reste en lignes
 * qui s'ouvrent. Exemple (ADR 0184) : mêmes blocs, actions inactives.
 */
export function ChantierAppointmentView({
  c,
  photoUrls,
  trades,
  hasDraft,
  draftCard = null,
  sentQuote,
  remindedAt,
  now = new Date(),
  deposit,
  invoice,
  minDate,
  agenda,
  base = "/pro",
  example = false,
  tradeCode = null,
  rights = FULL_RIGHTS,
  amendments = null,
  amendmentSigned = false,
  team = null,
  visitPhotoUrls = [],
  visitUpcoming = false,
  onsitePaymentUntil = null,
}: {
  c: ChantierDetail;
  photoUrls: string[];
  /** Photos de la visite, visibles du client (F-270, ADR 0466). */
  visitPhotoUrls?: string[];
  /** Visite encore à venir (F-270) : l'artisan peut l'annuler après l'envoi du devis. */
  visitUpcoming?: boolean;
  trades: readonly { code: string; label: string }[];
  hasDraft: boolean;
  /** Brouillon préparé dès l'acceptation (F-235, maquette du lot 94). */
  draftCard?: QuoteDraftCardState | null;
  sentQuote: SentQuote | null;
  /** Dernière relance de ce devis (F-454) ; absent : « Relancer » n'est pas proposé. */
  remindedAt?: string | null | undefined;
  now?: Date;
  /** Devis signé sur place : fin du délai sans paiement (L221-10, ADR 0484). */
  onsitePaymentUntil?: string | null;
  deposit: DepositPayment | null;
  invoice: { id: string; numero: string } | null;
  minDate: string;
  agenda?: AppointmentAgenda;
  base?: string;
  example?: boolean;
  /** Ce que la place dans l'équipe permet (ADR 0241) ; tout par défaut (patron, exemples). */
  rights?: ChantierRights;
  /** Métier demandé : outils de la vignette sans photo. */
  tradeCode?: string | null;
  /** « Avenants » (lot 112 F1) ; `count` pour le résumé de la ligne. */
  amendments?: { summary: string | null; block: ReactNode } | null;
  /** Retour d'un avenant signé sur place : la ligne est ouverte. */
  amendmentSigned?: boolean;
  /** « Équipe sur ce chantier » pour le patron ou le chef. */
  team?: { names: string; form: ReactNode } | null;
}) {
  const status = c.chantier.status;
  // F-19 : devis à créer après le rendez-vous, ou à modifier si le client l'a demandé.
  const awaitingQuote =
    rights.money && (status === "rdv_planifie" || status === "devis_en_revision");
  const canCancel = rights.decisions && cancellable.includes(status);
  const appointment = c.appointment?.status === "planifie" ? c.appointment : null;
  const planned = status === "rdv_planifie" && appointment !== null;
  const active = status !== "annule" && status !== "cloture" && status !== "devis_refuse";
  // Photos de la visite (F-270) : du rendez-vous jusqu'à l'acompte, comme record_visit_photo.
  const visitPhotosOpen =
    c.appointment !== null &&
    c.appointment.status !== "annule" &&
    VISIT_PHOTO_STATUSES.includes(status);

  // Chantier d'un client du carnet (F-285, ADR 0480) : ni demande, ni messagerie, ni expertise
  // MENAO ; la ligne du client porte le lien du devis.
  const mine = c.origin === "client";
  const st = fr.pro.sheet;
  const clientFirstName = c.client.first_name ?? fr.pro.followUp.yourClientFallback;
  const stage = artisanStage(status);
  const homeLine = requestHomeLine(c);
  // Brouillon préparé par MENAO (F-235) : sa carte remplace la prochaine étape tant qu'il attend
  // d'être relu. Devis déjà commencé : « Reprendre le devis » passe devant, rien n'est à préparer.
  const draftShown =
    draftCard !== null &&
    status === "rdv_planifie" &&
    !(draftCard.kind === "ready" && draftCard.settled) &&
    !(hasDraft && draftCard.kind !== "ready");
  const checks = draftCard?.kind === "ready" && status === "rdv_planifie" ? draftCard.checks : [];
  // Rien pour un devis expiré : la carte « Devis expiré » (F-236) dit quoi faire.
  const step: NextStep | null = draftShown
    ? null
    : awaitingQuote
      ? {
          title:
            status === "devis_en_revision"
              ? st.next.quoteRevision(clientFirstName)
              : mine
                ? st.next.clientQuote
                : st.next.quote,
          text:
            status === "devis_en_revision"
              ? st.next.quoteRevisionText
              : mine
                ? st.next.clientQuoteText(clientFirstName)
                : st.next.quoteText(clientFirstName),
          action: (
            <ButtonLink
              href={`${base}/chantiers/${c.chantier.id}/devis` as AnyRoute}
              size="lg"
              block
            >
              {status === "devis_en_revision"
                ? fr.pro.quote.sent.edit
                : hasDraft
                  ? fr.pro.quote.resume
                  : fr.pro.quote.create}
            </ButtonLink>
          ),
        }
      : rights.money &&
          status === "devis_envoye" &&
          !(sentQuote && quoteExpired(sentQuote, parisToday()))
        ? {
            title: st.next.quoteWaiting(clientFirstName),
            text: st.next.quoteWaitingText,
            // Signature sur place, sur le téléphone de l'artisan (lot 111 D, ADR 0484).
            action:
              sentQuote && !example ? (
                <>
                  <QuoteRemindButton
                    quoteId={sentQuote.id}
                    sentAt={sentQuote.sent_at}
                    remindedAt={remindedAt}
                    now={now}
                    size="lg"
                    primary
                    block
                  />
                  <OnsiteSignButton quoteId={sentQuote.id} />
                  <OnsiteSignatureReturned />
                </>
              ) : undefined,
          }
        : rights.money && status === "devis_signe"
          ? {
              title: onsitePaymentUntil
                ? st.next.depositOnsiteWait(clientFirstName)
                : st.next.depositWaiting(clientFirstName),
              text: st.next.depositWaitingText,
              action: (
                <>
                  <OnsitePaymentNotice until={onsitePaymentUntil} />
                  <ExampleLock locked={example} note>
                    <SettlementButton
                      chantierId={c.chantier.id}
                      kind="acompte"
                      clientName={clientFirstName}
                      variant="primary"
                    />
                  </ExampleLock>
                </>
              ),
            }
          : null;

  return (
    <SheetPage>
      <ChantierTop
        c={c}
        base={base}
        // La première photo envoyée par le client (lot 102, ADR 0444).
        picture={photoUrls[0] ?? null}
        tradeCode={tradeCode}
        photo={visitPhotosOpen ? "visit_photo" : null}
        example={example}
        chips={
          <>
            {mine && <SheetChip tone="primary">{fr.pro.clients.chip}</SheetChip>}
            {/* Dans les étapes, le bloc bleu dit déjà où en est le chantier. */}
            {!stage && (
              <SheetChip tone={status === "annule" ? "neutral" : "primary"} dot>
                {fr.pro.chantiers.status[status]}
              </SheetChip>
            )}
          </>
        }
      />
      {status === "annule" && (
        <Alert tone="info">
          {t.cancelled(formatDay(c.chantier.cancelled_at ?? c.chantier.created_at))}
        </Alert>
      )}
      <StageBlock stage={stage} status={status} step={step} />
      <SheetColumns
        lines
        main={
          <>
            {draftShown && (
              <QuoteDraftCard
                state={draftCard}
                requestId={c.id}
                chantierId={c.chantier.id}
                clientFirstName={clientFirstName}
                refresh={{ kind: "chantier", id: c.chantier.id }}
                base={base}
                example={example}
              />
            )}
            {rights.money && sentQuote && (
              <ExampleLock locked={example}>
                <SentQuoteBlock
                  quote={sentQuote}
                  deposit={deposit}
                  invoice={invoice}
                  chantierId={example ? null : c.chantier.id}
                  // Chantier MENAO : ouverture dans l'espace du particulier (F-306). Chantier
                  // « client » : elle est déjà dans la ligne du client.
                  opening={!mine && c.liens?.quote_id === sentQuote.id ? c.liens : null}
                />
              </ExampleLock>
            )}
            {(appointment || visitPhotosOpen) && (
              <section aria-labelledby="rendez-vous" className={`${sheetCard} gap-4.5`}>
                {appointment && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                    <DayLeaf iso={appointment.starts_at} className="w-14 shrink-0" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <h2
                        id="rendez-vous"
                        className="font-sans text-base font-normal tracking-normal text-muted-foreground"
                      >
                        {t.title}
                      </h2>
                      <p className="text-lg leading-snug font-semibold">
                        {formatDayNearTitle(appointment.starts_at)} ·{" "}
                        {formatTime(appointment.starts_at)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                      {rights.decisions && planned && (
                        <ExampleLock locked={example}>
                          <RescheduleButton
                            chantierId={c.chantier.id}
                            minDate={minDate}
                            {...parisInputValues(appointment.starts_at)}
                            agenda={agenda}
                          />
                        </ExampleLock>
                      )}
                      {planned && (
                        <ExampleLock locked={example}>
                          <a
                            href={`/agenda/${c.chantier.id}`}
                            className="inline-flex min-h-10 items-center gap-2 rounded-md font-semibold text-primary-strong hover:underline focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                          >
                            <CalendarPlus aria-hidden="true" className="size-4" />
                            {t.addToCalendar}
                          </a>
                        </ExampleLock>
                      )}
                      {rights.decisions && visitUpcoming && status !== "rdv_planifie" && (
                        <ExampleLock locked={example}>
                          <CancelVisitButton chantierId={c.chantier.id} />
                        </ExampleLock>
                      )}
                    </div>
                  </div>
                )}
                {visitPhotosOpen && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 first:border-0 first:pt-0">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <h3 id={appointment ? undefined : "rendez-vous"} className="font-semibold">
                        {t.visitPhotos}
                      </h3>
                      <p className="text-sm text-muted-foreground">{t.visitPhotosHint}</p>
                    </div>
                    <ExampleLock locked={example}>
                      <PhotoUpload
                        chantierId={c.chantier.id}
                        label={t.addVisitPhotos}
                        purpose="visit_photo"
                      />
                    </ExampleLock>
                    <div className="basis-full empty:hidden">
                      <PhotoStrip urls={visitPhotoUrls} altFor={t.visitPhotoAlt} />
                    </div>
                  </div>
                )}
              </section>
            )}
            {!mine && (
              <section aria-labelledby="mots-du-client" className={sheetCard}>
                <h2
                  id="mots-du-client"
                  className="font-sans text-base font-normal tracking-normal text-muted-foreground"
                >
                  {st.writes(c.client.first_name)}
                </h2>
                <RequestWords detail={c} photoUrls={photoUrls} />
              </section>
            )}
          </>
        }
        aside={
          <FoldGroup>
            {/* Client du carnet, devis envoyé : le lien à lui transmettre est là, ligne ouverte. */}
            <Fold
              icon={UserRound}
              visual={clientPhoto(c)}
              title={clientNameOf(c)}
              detail={placeOf(c)}
              open={mine && status === "devis_envoye"}
            >
              {mine ? (
                <ClientChantierCard c={c} example={example} />
              ) : (
                <RequestContact detail={c} person={false} />
              )}
            </Fold>
            {!mine && c.artisan_brief && (
              <Fold icon={Sparkles} title={st.briefTitle} detail={c.artisan_brief} brief>
                <RequestBrief detail={c} />
              </Fold>
            )}
            {checks.length > 0 && (
              <Fold
                icon={ClipboardCheck}
                title={fr.pro.quoteDraft.checksTitle}
                detail={checks.join(", ")}
                brief
              >
                <QuoteDraftCheckList checks={checks} />
              </Fold>
            )}
            {!mine && (
              <Fold icon={Home} title={st.home.title} detail={homeLine ?? st.homeEmpty} brief>
                <RequestDetails detail={c} full />
              </Fold>
            )}
            {amendments && (
              <Fold
                icon={Files}
                title={fr.pro.amendment.blockTitle}
                detail={amendments.summary}
                open={amendmentSigned}
              >
                {amendments.block}
              </Fold>
            )}
            {team && (
              <Fold icon={Users} title={fr.pro.chantierTeam.title} detail={team.names} brief>
                {team.form}
              </Fold>
            )}
            {!example && <ChantierQuestionsFold chantierId={c.chantier.id} />}
            <ChantierNotesFold
              link={{
                kind: "chantier",
                id: c.chantier.id,
                title: c.chantier.title,
                detail: [c.client.first_name, c.client.last_name].filter(Boolean).join(" ") || null,
              }}
              visitNotes={c.appointment?.notes?.trim() || null}
              visitForm={
                c.appointment && (
                  <NotesForm chantierId={c.chantier.id} notes={c.appointment.notes} />
                )
              }
              example={example}
            />
            {rights.decisions && active && !mine && (
              <ExampleLock locked={example}>
                <ExpertiseButton requestId={c.id} trades={trades} variant="row" />
              </ExampleLock>
            )}
            {status !== "annule" && !mine && (
              <ExampleLock locked={example}>
                <FoldRow
                  href={`/pro/chantiers/${c.chantier.id}/signaler`}
                  icon={TriangleAlert}
                  title={st.lines.report}
                />
              </ExampleLock>
            )}
          </FoldGroup>
        }
      />
      {canCancel && (
        <ExampleLock locked={example} note>
          <CancelChantierButton chantierId={c.chantier.id} />
        </ExampleLock>
      )}
    </SheetPage>
  );
}
