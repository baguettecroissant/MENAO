import {
  ARTISAN_CANCELLABLE_STATUSES,
  artisanStage,
  parisToday,
  quoteExpired,
  type ChantierRights,
  type ChantierStatus,
} from "@menao/core";
import { CalendarPlus, Clock } from "lucide-react";
import type { Route } from "next";
import type { ReactNode } from "react";
import { DayLeaf } from "@/components/objects/objects";
import {
  CancelChantierButton,
  CancelVisitButton,
  NotesBlock,
  RescheduleButton,
} from "@/app/pro/(espace)/chantiers/[id]/chantier-actions";
import { ReportProblemLink } from "@/components/chantier/chantier-parts";
import { Alert, ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AppointmentAgenda } from "@/lib/artisan/agenda";
import type { ChantierDetail } from "@/lib/artisan/chantiers";
import type { QuoteDraftCardState } from "@/lib/artisan/quote-auto-draft";
import { formatDay, formatDayLong, formatTime, parisInputValues } from "@/lib/format";
import { PhotoUpload } from "./chantier-journal-forms";
import { ChantierHeaderActions, StepperCard } from "./chantier-sheet";
import { PhotoStrip } from "./detail";
import { ExampleLock } from "./examples";
import { SettlementButton } from "./settlement-drawer";
import { StageTag } from "./live/live-kit";
import { ClientChantierCard } from "./clients/client-chantier-card";
import { ExpertiseButton } from "./expertise-button";
import { QuoteDraftCard, QuoteDraftChecks } from "./quote-draft-card";
import {
  RequestBrief,
  RequestClientCard,
  RequestClientWords,
  RequestDetails,
} from "./request-blocks";
import {
  NextStepCard,
  SheetChip,
  SheetColumns,
  SheetFirst,
  SheetHeader,
  SheetPage,
  SheetSection,
} from "./sheet";
import { OnsitePaymentNotice, OnsiteSignButton, OnsiteSignatureReturned } from "./onsite-signature";
import { SentQuoteBlock, type DepositPayment, type SentQuote } from "./sent-quote";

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
 * Vue d'un rendez-vous (F-18), maquette « Vue d'un rendez-vous », jusqu'à l'acompte : rendez-vous,
 * devis envoyé (F-21) et acompte (F-31). Exemple (ADR 0184) : mêmes blocs, actions inactives.
 */
export function ChantierAppointmentView({
  c,
  photoUrls,
  trades,
  hasDraft,
  draftCard = null,
  sentQuote,
  deposit,
  invoice,
  minDate,
  agenda,
  base = "/pro",
  example = false,
  rights = FULL_RIGHTS,
  teamCard = null,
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
  /** « Équipe sur ce chantier » pour le patron ou le chef. */
  teamCard?: ReactNode;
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
  // MENAO ; la carte « Mon client » porte le lien du devis.
  const mine = c.origin === "client";
  const st = fr.pro.sheet;
  const clientFirstName = c.client.first_name ?? fr.pro.followUp.yourClientFallback;
  const stage = artisanStage(status);
  // Bandeau photo : la première photo du projet envoyée par le client (lot 102, ADR 0444).
  const cover = photoUrls[0] ?? null;
  const quoteLink = awaitingQuote && (
    <ButtonLink href={`${base}/chantiers/${c.chantier.id}/devis` as Route} size="lg" block>
      {status === "devis_en_revision"
        ? fr.pro.quote.sent.edit
        : hasDraft
          ? fr.pro.quote.resume
          : fr.pro.quote.create}
    </ButtonLink>
  );
  // Brouillon préparé par MENAO (F-235) : sa carte remplace « Prochaine étape » tant qu'il attend
  // d'être relu. Devis déjà commencé : « Reprendre le devis » passe devant, rien n'est à préparer.
  const draftShown =
    draftCard !== null &&
    status === "rdv_planifie" &&
    !(draftCard.kind === "ready" && draftCard.settled) &&
    !(hasDraft && draftCard.kind !== "ready");
  // Carte « Prochaine étape » (ADR 0246) selon l'état du chantier avant l'acompte ; rien pour un devis
  // expiré : la carte « Devis expiré » (F-236) dit quoi faire.
  const nextStep = draftShown ? null : awaitingQuote ? (
    <NextStepCard
      title={
        status === "devis_en_revision"
          ? st.next.quoteRevision(clientFirstName)
          : mine
            ? st.next.clientQuote
            : st.next.quote
      }
      text={
        status === "devis_en_revision"
          ? st.next.quoteRevisionText
          : mine
            ? st.next.clientQuoteText(clientFirstName)
            : st.next.quoteText(clientFirstName)
      }
      object="signature"
      action={quoteLink}
    />
  ) : rights.money &&
    status === "devis_envoye" &&
    !(sentQuote && quoteExpired(sentQuote, parisToday())) ? (
    <NextStepCard
      title={st.next.quoteWaiting(clientFirstName)}
      text={st.next.quoteWaitingText}
      object="signature"
      // Signature sur place, sur le téléphone de l'artisan (lot 111 D, ADR 0484).
      action={
        sentQuote && !example ? (
          <>
            <OnsiteSignButton quoteId={sentQuote.id} />
            <OnsiteSignatureReturned />
          </>
        ) : undefined
      }
    />
  ) : rights.money && status === "devis_signe" ? (
    <NextStepCard
      title={
        onsitePaymentUntil
          ? st.next.depositOnsiteWait(clientFirstName)
          : st.next.depositWaiting(clientFirstName)
      }
      text={st.next.depositWaitingText}
      object="terminal"
      action={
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
      }
    />
  ) : null;

  return (
    <SheetPage>
      <SheetHeader
        backHref={`${base}/chantiers`}
        backLabel={t.back}
        cover={cover}
        chips={
          <>
            {mine && <SheetChip tone="primary">{fr.pro.clients.chip}</SheetChip>}
            {stage && <StageTag stage={stage} onImage={cover !== null} />}
            {/* L'étape remplace l'état (« Étape 3 sur 6 · Signé ») ; l'état reste hors des étapes. */}
            {!stage && (
              <SheetChip tone={status === "annule" ? "neutral" : "primary"} dot>
                {fr.pro.chantiers.status[status]}
              </SheetChip>
            )}
          </>
        }
        title={c.chantier.title}
        meta={[c.client.first_name, [c.code_postal, c.ville_nom].filter(Boolean).join(" ")]
          .filter(Boolean)
          .join(" · ")}
        aside={
          <ChantierHeaderActions
            messageHref={mine ? null : `${base}/messages/${c.chantier.id}`}
            phone={c.client.phone}
            requestId={mine ? null : c.id}
          />
        }
      />
      {status === "annule" && (
        <Alert tone="info">
          {t.cancelled(formatDay(c.chantier.cancelled_at ?? c.chantier.created_at))}
        </Alert>
      )}
      {stage && <StepperCard stage={stage} />}
      {nextStep}
      <div className="pb-6 lg:pb-0">
        <SheetColumns
          main={
            <>
              {rights.money && sentQuote && (
                <ExampleLock locked={example}>
                  <SentQuoteBlock
                    quote={sentQuote}
                    deposit={deposit}
                    invoice={invoice}
                    chantierId={example ? null : c.chantier.id}
                    // Chantier MENAO : ouverture dans l'espace du particulier (F-306). Chantier
                    // « client » : elle est déjà sur la carte « Mon client ».
                    opening={!mine && c.liens?.quote_id === sentQuote.id ? c.liens : null}
                  />
                </ExampleLock>
              )}
              {!mine && (
                <>
                  <RequestBrief detail={c} />
                  <RequestClientWords detail={c} photoUrls={photoUrls} title={t.reminder} />
                </>
              )}
              {draftCard && status === "rdv_planifie" && <QuoteDraftChecks state={draftCard} />}
              {!mine && <RequestDetails detail={c} />}
            </>
          }
          aside={
            <>
              {draftShown && (
                <SheetFirst>
                  <QuoteDraftCard
                    state={draftCard}
                    requestId={c.id}
                    chantierId={c.chantier.id}
                    clientFirstName={clientFirstName}
                    refresh={{ kind: "chantier", id: c.chantier.id }}
                    base={base}
                    example={example}
                  />
                </SheetFirst>
              )}
              {appointment && (
                <SheetSection
                  id="rendez-vous"
                  title={t.title}
                  action={
                    rights.decisions &&
                    planned && (
                      <ExampleLock locked={example}>
                        <RescheduleButton
                          chantierId={c.chantier.id}
                          minDate={minDate}
                          {...parisInputValues(appointment.starts_at)}
                          agenda={agenda}
                          tone="dark"
                        />
                      </ExampleLock>
                    )
                  }
                >
                  <div className="flex items-center gap-3">
                    <DayLeaf iso={appointment.starts_at} className="w-12" />
                    <span className="flex flex-col">
                      <span className="font-semibold">{formatDayLong(appointment.starts_at)}</span>
                      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Clock aria-hidden="true" className="size-3.5" />
                        <span>{formatTime(appointment.starts_at)}</span>
                      </span>
                    </span>
                  </div>
                  {planned && (
                    <ExampleLock locked={example}>
                      <a
                        href={`/agenda/${c.chantier.id}`}
                        className="inline-flex items-center gap-2 self-start text-sm font-semibold text-primary-strong hover:underline"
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
                </SheetSection>
              )}
              {mine ? (
                <ClientChantierCard c={c} example={example} />
              ) : (
                <RequestClientCard detail={c} callInHeader />
              )}
              {teamCard}
              {visitPhotosOpen && (
                <SheetSection id="photos-visite" title={t.visitPhotos}>
                  <p className="text-sm text-muted-foreground">{t.visitPhotosHint}</p>
                  <PhotoStrip urls={visitPhotoUrls} altFor={t.visitPhotoAlt} />
                  <ExampleLock locked={example}>
                    <PhotoUpload
                      chantierId={c.chantier.id}
                      label={t.addVisitPhotos}
                      purpose="visit_photo"
                    />
                  </ExampleLock>
                </SheetSection>
              )}
              {c.appointment && (
                <ExampleLock locked={example}>
                  <NotesBlock chantierId={c.chantier.id} notes={c.appointment.notes} />
                </ExampleLock>
              )}
              {rights.decisions && active && !mine && (
                <ExampleLock locked={example}>
                  <ExpertiseButton requestId={c.id} trades={trades} variant="card" />
                </ExampleLock>
              )}
              {status !== "annule" && !mine && (
                <ExampleLock locked={example}>
                  <ReportProblemLink href={`/pro/chantiers/${c.chantier.id}/signaler`} />
                </ExampleLock>
              )}
              {canCancel && (
                <ExampleLock locked={example} note>
                  <CancelChantierButton chantierId={c.chantier.id} />
                </ExampleLock>
              )}
            </>
          }
        />
      </div>
    </SheetPage>
  );
}
