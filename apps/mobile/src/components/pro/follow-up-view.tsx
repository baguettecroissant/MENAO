import {
  APPOINTMENT_DURATION_MINUTES,
  LIFT_MESSAGE_MAX_LENGTH,
  canAmend,
  canDeclareFinished,
  canShowcase,
  isJournalOpen,
  settleableKinds,
  type ChantierRights,
} from "@menao/core";
import { liftMessageSchema } from "@menao/validation";
import { router } from "expo-router";
import {
  CalendarDays,
  CalendarPlus,
  Check,
  ClipboardList,
  Files,
  Layers,
  NotebookPen,
  Pencil,
  Star,
  Wallet,
} from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { z } from "zod";
import { BottomSheet } from "@/components/bottom-sheet";
import { AddToCalendar } from "@/components/chantier/add-to-calendar";
import { documentInfo } from "@/components/chantier/dossier";
import { chantierTag } from "@/components/chantier/parts";
import { PhotoRow } from "@/components/chantier/photo-row";
import { ExampleLock } from "@/components/examples";
import {
  AmendmentLines,
  amendmentsSummary,
  useChantierAmendments,
} from "@/components/pro/amendment-kit";
import {
  clientLine,
  notesLine,
  questionsLine,
  reportLine,
  teamLine,
  ticketLine,
} from "@/components/pro/chantier-lines";
import { ChantierMoney, DocumentLines } from "@/components/pro/chantier-money";
import { ChantierProfitCard } from "@/components/pro/chantier-profit-card";
import {
  ChantierTop,
  JournalCard,
  NewsComposer,
  QuietAction,
  StageBlock,
  clientNameOf,
  placeOf,
  type NextStep,
} from "@/components/pro/chantier-sheet";
import { useChantierTeam } from "@/components/pro/chantier-team-card";
import { ClientRatingForm } from "@/components/pro/client-rating-form";
import { FicheButton, FicheScreen, FicheTag, capitalize } from "@/components/pro/fiche-kit";
import { Fold, FoldGroup, FoldRow } from "@/components/pro/fold";
import { OnsitePaymentNotice, useOnsitePaymentUntil } from "@/components/pro/onsite-payment-notice";
import {
  PhotoRetry,
  PhotoUpload,
  useOpenPhotoOnce,
  usePhotoUpload,
} from "@/components/pro/photo-upload";
import {
  RequestBrief,
  RequestDetails,
  RequestWords,
  requestHomeLine,
} from "@/components/pro/request-sheet";
import { ReviewCard } from "@/components/pro/review-card";
import { ReceptionButton, SettlementButton } from "@/components/pro/settlement-sheet";
import { SheetCard } from "@/components/pro/sheet-kit";
import { showcaseLine } from "@/components/pro/showcase-line";
import { StartDateForm } from "@/components/pro/start-date-form";
import { useChantierQuestions } from "@/lib/chantier-questions";
import { fr } from "@/i18n/fr";
import {
  formatCents,
  formatDateNumeric,
  formatDayAndTime,
  formatDayMonth,
  formatDayNear,
  formatEuros,
  formatTime,
} from "@/lib/format";
import { useShowcaseBox } from "@/lib/showcase";
import {
  declareChantierFinished,
  signalReservesLifted,
  type ArtisanChantier,
  type ArtisanFollowUp,
} from "@/lib/pro-chantiers";
import { Body, Button, LinkText, Notice, TextField, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proFollowUp;
const st = fr.proSheet;
const { colors, font, radius, spacing } = theme;

/** Le bloc bleu dit déjà ces états : pas de pastille en plus. */
const STAGE_SAYS: readonly string[] = ["en_cours", "acompte_paye", "planifie"];
/** Facture de situation (lot 111 C2b, ADR 0483) : pendant les travaux, avant la réception. */
const SITUATION_STATUSES: readonly string[] = ["planifie", "en_cours", "travaux_termines"];

/**
 * Fiche d'un chantier après l'acompte (F-22), la même que sur le site au téléphone (F-455,
 * ADR 0616) : gros boutons, étapes et prochaine action dans le bloc bleu, nouvelles à écrire ou à
 * dicter et fil du suivi, avis du client et note de l'artisan (F-28, F-23), puis l'argent, les
 * documents, le client, la demande et les notes en lignes qui s'ouvrent. Aucun lien vers le site
 * (règle 10).
 */
export function FollowUpView({
  data,
  followUp: f,
  confirmed,
  onChanged,
  example,
  rights,
  openPhoto,
  unread,
}: {
  data: ArtisanChantier;
  followUp: ArtisanFollowUp;
  /** Date de démarrage tout juste confirmée. */
  confirmed: boolean;
  /** Ouverte par « Photo de chantier » du (+) : la prise de vue s'ouvre d'emblée (F-268). */
  openPhoto: boolean;
  onChanged: () => void | Promise<void>;
  /** Exemple (ADR 0184) : mêmes blocs, actions inactives. */
  example: boolean;
  /** Ce que la place dans l'équipe permet (ADR 0241). */
  rights: ChantierRights;
  /** Messages non lus de la conversation du chantier. */
  unread: number;
}) {
  const [justConfirmed, setJustConfirmed] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  // Fin déclarée : le bouton disparaît aussitôt, sans attendre la fiche relue (F-263, point 93).
  const [declared, setDeclared] = useState(false);
  const c = data.detail;
  // Chantier d'un client du carnet (F-285, ADR 0480) : ni messagerie ni signalement MENAO.
  const mine = c.origin === "client";
  const id = c.chantier.id;
  const status = c.chantier.status;
  const startAt = c.chantier.start_at;
  const client = c.client.first_name ?? t.yourClientFallback;
  const open = isJournalOpen(status);
  const changed = () => void onChanged();

  const onsiteUntil = useOnsitePaymentUntil(id);
  const amendments = useChantierAmendments(id, rights.decisions && !example);
  const [team, setTeam] = useChantierTeam(id, rights.assign && !example);
  const questions = useChantierQuestions(id, !example);
  const [showcase, reloadShowcase] = useShowcaseBox(
    id,
    !example && rights.money && canShowcase(status),
  );
  const upload = usePhotoUpload({ chantierId: id, onAdded: changed, toasts: true });
  useOpenPhotoOnce(openPhoto && open && !example, upload.add);
  const photo = {
    busy: upload.progress !== null,
    onPress: example ? () => toast.info(fr.proExamples.locked) : () => void upload.add(),
  };

  // « J'ai reçu le règlement » (lot 111 C1) : l'étape due selon l'état du chantier.
  const balanceCents = f.progress?.remainingCents ?? 0;
  const settleKind = settleableKinds(status).find((kind) =>
    kind === "demarrage"
      ? (f.startCents ?? 0) > 0 && !f.startPaidAt
      : kind === "solde" && !f.balancePaidAt && balanceCents > 0,
  );
  // Tranche du démarrage due et pas encore reçue : la ligne « Argent » s'ouvre et le dit.
  const startDue = rights.money && settleKind === "demarrage";
  const balanceStep = rights.money && settleKind === "solde";
  const situation = rights.money && f.quote !== null && SITUATION_STATUSES.includes(status);
  const onsiteWait = rights.money && !example && Boolean(onsiteUntil);
  // La date de démarrage reste à fixer (même règle que la liste : chantierTask, @menao/core).
  const toStart =
    rights.decisions && (status === "acompte_paye" || (status === "planifie" && !startAt));

  // Ce qu'il faut faire maintenant, avec le bouton qui le fait.
  const step = ((): NextStep | null => {
    if (rights.decisions && canDeclareFinished(status) && !declared) {
      return {
        title: st.next.finish,
        text:
          rights.money && f.progress
            ? st.next.finishTextBalance(client, formatEuros(balanceCents))
            : st.next.finishText(client),
        action: (
          <ExampleLock locked={example} note>
            <FicheButton label={t.finish} tall onPress={() => setFinishOpen(true)} />
          </ExampleLock>
        ),
      };
    }
    if (rights.decisions && status === "reserves_a_lever") {
      // Levée déjà signalée (F-268, P2-47) : une relance par message, plus le bouton.
      if (f.reception?.liftSignaledAt && !mine) {
        return {
          title: t.liftSignaled(client, formatDateNumeric(f.reception.liftSignaledAt)),
          action: (
            <FicheButton
              label={t.liftRemind(client)}
              variant="secondary"
              onPress={() => router.push(`/conversation/${id}`)}
            />
          ),
        };
      }
      return {
        title: st.next.reserves,
        text: st.next.reservesText(client),
        action: (
          <ExampleLock locked={example} note>
            {mine ? (
              <ReceptionButton
                chantierId={id}
                clientName={capitalize(client)}
                lift
                onDone={changed}
              />
            ) : (
              <LiftButton chantierId={id} client={client} onDone={changed} />
            )}
          </ExampleLock>
        ),
      };
    }
    if (status === "travaux_termines") {
      return mine && rights.decisions
        ? {
            title: fr.proSettlement.reception.next(client),
            text: fr.proSettlement.reception.nextText,
            action: (
              <ExampleLock locked={example} note>
                <ReceptionButton chantierId={id} clientName={capitalize(client)} onDone={changed} />
              </ExampleLock>
            ),
          }
        : { title: st.next.reception(client), text: t.awaitingReception(client) };
    }
    if (balanceStep) {
      return {
        title: fr.proSettlement.nextBalance(client),
        text: fr.proSettlement.nextBalanceText,
        action: (
          <ExampleLock locked={example} note>
            {onsiteWait ? <OnsitePaymentNotice chantierId={id} /> : null}
            <SettlementButton
              chantierId={id}
              kind="solde"
              amountCents={balanceCents}
              clientName={capitalize(client)}
              variant="primary"
              onDone={changed}
            />
          </ExampleLock>
        ),
      };
    }
    if (toStart) return { title: st.next.start, text: st.next.startText };
    if (status === "planifie" && startAt) {
      return {
        title: fr.chantier.next.startOn(formatDayNear(startAt), formatTime(startAt)),
        action: (
          <ExampleLock locked={example}>
            <View style={styles.gestures}>
              <AddToCalendar
                uid={`${id}-demarrage`}
                event={{
                  start: new Date(startAt),
                  durationMinutes: APPOINTMENT_DURATION_MINUTES,
                  summary: fr.chantier.next.startSummary(c.chantier.title),
                  location: placeOf(c) || null,
                  description: fr.chantier.next.description(null, clientNameOf(c)),
                }}
                trigger={(show) => (
                  <QuietAction
                    icon={CalendarPlus}
                    label={fr.chantier.next.addToCalendar}
                    onPress={show}
                  />
                )}
              />
              {rights.decisions ? (
                <QuietAction
                  icon={Pencil}
                  label={t.edit}
                  onPress={() =>
                    router.push({
                      pathname: "/pro-chantier/[id]/demarrage",
                      params: { id, debut: startAt },
                    })
                  }
                />
              ) : null}
            </View>
          </ExampleLock>
        ),
      };
    }
    return null;
  })();

  const paidCents = f.money ? f.money.collectedCents : (f.progress?.paidCents ?? 0);
  const totalCents = f.money ? f.money.totalCents : (f.quote?.totalTtcCents ?? 0);
  const invoices = f.documents.filter(
    (d) => d.kind !== "devis" && d.kind !== "avenant" && d.kind !== "pv",
  );
  const quoteDocument = f.documents.find((d) => d.kind === "devis");
  const documentsLine = [
    rights.money && quoteDocument ? documentInfo(quoteDocument).title : null,
    !rights.money || invoices.length === 0
      ? null
      : invoices.length === 1 && invoices[0]
        ? documentInfo(invoices[0]).title
        : st.lines.invoices(invoices.length),
    amendmentsSummary(amendments),
  ]
    .filter(Boolean)
    .join(" · ");
  const start = startAt ? formatDayAndTime(startAt) : null;
  const showConfirmed = (confirmed || justConfirmed) && status === "planifie" && start;
  const hasAmendments = rights.decisions && !example && (canAmend(status) || amendments.length > 0);

  return (
    // Tirer pour actualiser relit toute la fiche, étape comprise (F-263).
    <FicheScreen onRefresh={async () => onChanged()}>
      <ChantierTop
        c={c}
        unread={unread}
        photo={open ? photo : null}
        chips={
          mine || !STAGE_SAYS.includes(status) ? (
            <>
              {mine ? <FicheTag text={fr.proClients.chip} tone="primary" /> : null}
              {STAGE_SAYS.includes(status) ? null : (
                <FicheTag
                  {...chantierTag({
                    status,
                    startAt,
                    finishedAt: f.finishedAt,
                    closedAt: status === "cloture" ? f.balancePaidAt : null,
                    receivedAt: f.receivedAt,
                  })}
                />
              )}
            </>
          ) : undefined
        }
      />
      {status === "en_litige" || f.openTicketId ? (
        <View style={styles.group}>
          <Notice tone="info">
            {status === "en_litige" ? fr.dispute.ongoing : fr.dispute.pending}
          </Notice>
          {f.openTicketId ? (
            <LinkText
              label={fr.dispute.follow}
              onPress={() => router.push(`/signalement/${f.openTicketId}`)}
            />
          ) : null}
        </View>
      ) : null}
      {showConfirmed ? (
        <View style={styles.group}>
          <Notice tone="success">
            {`${t.confirmedTitle}. ${t.confirmed(start.day, start.time, client)}`}
          </Notice>
          <LinkText label={t.dashboard} onPress={() => router.navigate("/pro")} />
        </View>
      ) : null}

      <StageBlock status={status} workDay={status === "en_cours" ? f.workDay : null} step={step}>
        {toStart ? (
          example ? (
            <ExampleLock locked note>
              {null}
            </ExampleLock>
          ) : (
            <StartDateForm
              chantierId={id}
              quoteStart={f.quote?.startDate ?? null}
              onConfirmed={() => {
                setJustConfirmed(true);
                changed();
              }}
            />
          )
        ) : null}
      </StageBlock>

      {status === "reserves_a_lever" &&
      (f.reception?.reserves ||
        f.receptionPhotos.reserve.length > 0 ||
        f.receptionPhotos.levee.length > 0) ? (
        <SheetCard style={styles.reserves}>
          <Text role="heading" aria-level={2} style={styles.cardTitle}>
            {t.reservesTitle(client)}
          </Text>
          {f.reception?.reserves ? <Body>{f.reception.reserves}</Body> : null}
          <PhotoRow title={t.reservePhotos} urls={f.receptionPhotos.reserve} />
          <PhotoRow title={t.liftPhotos} urls={f.receptionPhotos.levee} />
          <Body muted>{t.reservesNext}</Body>
          {rights.decisions && !example ? (
            <PhotoUpload
              chantierId={id}
              label={t.addLiftPhotos}
              variant="link"
              target={{ purpose: "reception_photo", chantierId: id, phase: "levee" }}
              addedText={t.liftPhotosAdded}
              onAdded={changed}
            />
          ) : null}
        </SheetCard>
      ) : null}
      {/* Photos des réserves visibles avant la signature du PV (F-270, ADR 0466). */}
      {status === "travaux_termines" && f.receptionPhotos.reserve.length > 0 ? (
        <SheetCard>
          <PhotoRow title={t.reservePhotos} urls={f.receptionPhotos.reserve} />
        </SheetCard>
      ) : null}
      {rights.money && status === "receptionne" && f.receivedAt ? (
        <Notice tone="success">
          {t.received(client, formatDateNumeric(f.receivedAt), formatCents(balanceCents))}
        </Notice>
      ) : null}
      {rights.money && status === "cloture" && f.balancePaidAt && f.balanceCents !== null ? (
        <Notice tone="success">
          {t.closed(formatDateNumeric(f.balancePaidAt), formatCents(f.balanceCents))}
        </Notice>
      ) : null}
      {f.review ? (
        <ReviewCard
          review={f.review}
          heading={t.reviewTitle(client)}
          onReplied={changed}
          canReply={rights.replyReviews}
        />
      ) : status === "cloture" ? (
        <Notice tone="info">{t.reviewPending(client)}</Notice>
      ) : null}
      {rights.decisions && status === "cloture" && !mine ? (
        f.clientRating ? (
          <Notice tone="info">
            {fr.proClientRating.done(
              formatDateNumeric(f.clientRating.created_at),
              f.clientRating.welcome,
              f.clientRating.clarity,
              f.clientRating.payment,
            )}
          </Notice>
        ) : (
          <FoldGroup>
            <Fold
              icon={Star}
              title={fr.proClientRating.title(client)}
              detail={fr.proClientRating.intro}
            >
              <ClientRatingForm
                chantierId={id}
                visibleToNetwork={f.ratingsVisible}
                onRated={changed}
              />
            </Fold>
          </FoldGroup>
        )
      ) : null}

      <JournalCard
        days={f.timeline}
        photoUrlByPath={f.photoUrlByPath}
        authors={f.journalAuthors}
        seen={open && !mine ? st.newsSeen(client) : null}
        intro={
          status === "acompte_paye" || status === "planifie"
            ? fr.chantier.journal.artisanLocked
            : null
        }
        progress={upload.progress ? t.uploading(upload.progress.done, upload.progress.total) : null}
        composer={
          open ? (
            <ExampleLock locked={example}>
              <NewsComposer chantierId={id} photo={photo} onSent={changed} />
              <PhotoRetry left={upload.left} retry={upload.retry} />
            </ExampleLock>
          ) : null
        }
      />

      <FoldGroup>
        {rights.money && f.quote ? (
          <Fold
            key="argent"
            icon={Wallet}
            title={st.lines.money}
            detail={st.lines.moneyOf(formatEuros(paidCents), formatEuros(totalCents))}
            alert={
              onsiteWait && onsiteUntil
                ? st.lines.onsiteWait(formatDayMonth(onsiteUntil))
                : startDue
                  ? st.lines.startDue
                  : null
            }
            open={startDue || onsiteWait}
          >
            <ChantierMoney
              totalCents={f.quote.totalTtcCents}
              progress={f.progress}
              deposit={data.deposit}
              balance={
                f.balancePaidAt && f.balanceCents !== null
                  ? { paidAt: f.balancePaidAt, cents: f.balanceCents }
                  : null
              }
              start={
                (f.startCents ?? 0) > 0
                  ? { cents: f.startCents ?? 0, paidAt: f.startPaidAt ?? null }
                  : null
              }
              schedule={f.schedule}
              status={status}
              money={f.money ?? null}
              chantierId={id}
            />
            {/* Devis signé sur place : 7 jours sans paiement (lot 111 D, ADR 0484). */}
            {onsiteWait && !balanceStep ? <OnsitePaymentNotice chantierId={id} /> : null}
            {startDue || situation ? (
              <ExampleLock locked={example} note>
                <View style={styles.group}>
                  {startDue ? (
                    <SettlementButton
                      chantierId={id}
                      kind="demarrage"
                      amountCents={f.startCents ?? null}
                      clientName={capitalize(client)}
                      onDone={changed}
                    />
                  ) : null}
                  {situation ? (
                    <FicheButton
                      label={fr.proSituation.open}
                      icon={Layers}
                      variant="secondary"
                      onPress={() =>
                        router.push({ pathname: "/pro-situation", params: { chantier: id } })
                      }
                    />
                  ) : null}
                </View>
              </ExampleLock>
            ) : null}
            {/* Rentabilité du chantier (lot 115 B, F-301, ADR 0494) : patron seul, dès Premium. */}
            {example ? null : <ChantierProfitCard chantierId={id} signed={f.quote !== null} />}
          </Fold>
        ) : null}
        {rights.money || hasAmendments ? (
          <Fold
            key="documents"
            icon={Files}
            title={rights.money ? st.lines.documents : st.lines.amendmentsOnly}
            detail={documentsLine || (rights.money ? st.lines.noDocuments : null)}
          >
            {rights.money ? (
              <ExampleLock locked={example}>
                {/* Un avenant a sa ligne dessous, avec son PDF : il ne se lit pas deux fois. */}
                <DocumentLines
                  documents={f.documents.filter(
                    (d) => d.kind !== "avenant" || !amendments.some((a) => a.id === d.id),
                  )}
                />
              </ExampleLock>
            ) : null}
            {hasAmendments ? (
              <AmendmentLines chantierId={id} status={status} list={amendments} />
            ) : null}
          </Fold>
        ) : null}
        {example ? null : (
          <FoldRow
            key="note-technique"
            icon={NotebookPen}
            title={fr.proNote.title}
            detail={fr.proNote.row}
            href={`/pro-chantier/${id}/note`}
          />
        )}
        {clientLine(c, example)}
        {mine ? null : (
          <Fold
            key="demande"
            icon={ClipboardList}
            title={st.lines.request}
            detail={requestHomeLine(c) ?? c.trade}
            brief
          >
            {c.artisan_brief ? <RequestBrief text={c.artisan_brief} /> : null}
            <RequestWords detail={c} photoUrls={data.photoUrls} />
            <RequestDetails detail={c} full />
          </Fold>
        )}
        {start && status !== "cloture" ? (
          <FoldRow
            key="planning"
            icon={CalendarDays}
            title={st.lines.planning}
            detail={st.lines.startOn(start.day, start.time)}
            href={{ pathname: "/pro-agenda", params: { vue: "chantiers" } }}
          />
        ) : null}
        {teamLine(id, team, setTeam)}
        {showcaseLine(
          { id, title: c.chantier.title, client: c.client.first_name, declares: mine },
          showcase,
          reloadShowcase,
        )}
        {questionsLine(questions)}
        {notesLine(c, example)}
        {/* Chef d'équipe ou ouvrier : ticket envoyé au patron, sans aucun montant (F-302). */}
        {!rights.money && !example && status !== "cloture" ? ticketLine(id) : null}
        {mine ? null : reportLine(id, example)}
      </FoldGroup>

      <BottomSheet
        visible={finishOpen}
        onClose={() => setFinishOpen(false)}
        title={t.finishTitle}
        closeLabel={fr.chantier.next.close}
      >
        <FinishPanel
          chantierId={id}
          client={client}
          onPhoto={changed}
          onDone={() => {
            setDeclared(true);
            setFinishOpen(false);
            toast.success(t.finishDone(capitalize(client)));
            changed();
          }}
        />
      </BottomSheet>
    </FicheScreen>
  );
}

/**
 * F-22 « Déclarer le chantier terminé », dans la feuille « Ce chantier est-il terminé ? »
 * (maquette « Chantier en cours ») : rappel des photos, puis confirmation.
 */
function FinishPanel({
  chantierId,
  client,
  onPhoto,
  onDone,
}: {
  chantierId: string;
  client: string;
  /** Photo ajoutée : la fiche se relit, la feuille reste ouverte. */
  onPhoto: () => void;
  onDone: () => void;
}) {
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function confirm() {
    setFailure(null);
    setPending(true);
    const failed = await declareChantierFinished(chantierId);
    setPending(false);
    if (failed) return setFailure(failed);
    onDone();
  }

  return (
    <>
      <Body muted>{t.finishIntro(client)}</Body>
      <Text style={styles.important}>
        <Text style={styles.importantLabel}>{t.finishImportant}</Text> {t.finishReminder}
      </Text>
      <PhotoUpload chantierId={chantierId} label={t.addPhotos} variant="link" onAdded={onPhoto} />
      {failure ? <Notice tone="error">{failure}</Notice> : null}
      <Button label={t.finish} onPress={confirm} loading={pending} />
    </>
  );
}

/** F-26 « Signaler la levée des réserves », avec un message facultatif pour le client. */
function LiftButton({
  chantierId,
  client,
  onDone,
}: {
  chantierId: string;
  client: string;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [pending, setPending] = useState(false);

  async function submit() {
    const parsed = liftMessageSchema.safeParse({ message });
    if (!parsed.success) {
      setError(z.flattenError(parsed.error).fieldErrors.message?.[0]);
      return;
    }
    setError(undefined);
    setPending(true);
    const failed = await signalReservesLifted(chantierId, parsed.data.message);
    setPending(false);
    if (failed) return setError(failed);
    setOpen(false);
    onDone();
  }

  return (
    <>
      <FicheButton label={t.signalLift} icon={Check} tall onPress={() => setOpen(true)} />
      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={t.liftTitle}
        closeLabel={fr.chantier.next.close}
      >
        <Body muted>{t.liftText(client)}</Body>
        <TextField
          label={t.liftMessage}
          value={message}
          onChangeText={(value) => {
            setMessage(value);
            setError(undefined);
          }}
          maxLength={LIFT_MESSAGE_MAX_LENGTH}
          multiline
          error={error}
        />
        <Button label={t.liftSubmit} onPress={submit} loading={pending} immediate />
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing(2.5) },
  gestures: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: spacing(6),
  },
  reserves: { borderColor: colors.warning },
  cardTitle: {
    fontFamily: font.display,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.6,
    color: colors.foreground,
  },
  important: {
    overflow: "hidden",
    borderRadius: radius.input,
    backgroundColor: colors["primary-softer"],
    padding: spacing(3),
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["primary-strong"],
  },
  importantLabel: { fontFamily: font.medium },
});
