import {
  CHANTIER_MESSAGE_MAX_LENGTH,
  LIFT_MESSAGE_MAX_LENGTH,
  artisanStage,
  canDeclareFinished,
  isJournalOpen,
  worksUnderway,
  type ChantierRights,
  type JournalDay,
} from "@menao/core";
import { chantierMessageSchema, liftMessageSchema } from "@menao/validation";
import { router } from "expo-router";
import {
  CalendarCheck,
  CalendarDays,
  Camera,
  Check,
  CircleCheck,
  Flag,
  Hourglass,
  Layers,
  Mic,
  Receipt,
  ShieldAlert,
  Wrench,
} from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { z } from "zod";
import { BottomSheet } from "@/components/bottom-sheet";
import { DocumentsCard } from "@/components/chantier/dossier";
import { chantierTag } from "@/components/chantier/parts";
import { PhotoRow } from "@/components/chantier/photo-row";
import { ExampleLock } from "@/components/examples";
import { JournalTimeline } from "@/components/journal-timeline";
import { AmendmentsCard } from "@/components/pro/amendment-kit";
import { ChantierTeamCard } from "@/components/pro/chantier-team-card";
import { ChantierFrame, MoneyCard, NotesCard, PlanningCard } from "@/components/pro/chantier-fiche";
import { ChantierProfitCard } from "@/components/pro/chantier-profit-card";
import { StageNextCard } from "@/components/pro/chantier-live";
import { DictationButton } from "@/components/dictation-button";
import { ClientChantierCard } from "@/components/pro/client-chantier-card";
import { ClientRatingForm } from "@/components/pro/client-rating-form";
import {
  CardHeading,
  FicheButton,
  FicheCard,
  FicheLink,
  FicheTag,
  PillTabs,
  capitalize,
} from "@/components/pro/fiche-kit";
import { PhotoUpload, PhotoUploadStatus, usePhotoUpload } from "@/components/pro/photo-upload";
import { RequestBlocks } from "@/components/pro/request-blocks";
import { ReviewCard } from "@/components/pro/review-card";
import { ReceptionButton, SettlementButton } from "@/components/pro/settlement-sheet";
import { StartDateForm } from "@/components/pro/start-date-form";
import { OnsitePaymentNotice } from "@/components/pro/onsite-payment-notice";
import { fr } from "@/i18n/fr";
import { formatCents, formatDateNumeric, formatDayAndTime, formatDayMonth } from "@/lib/format";
import { loadConversationPreview } from "@/lib/messages";
import {
  addChantierMessage,
  declareChantierFinished,
  signalReservesLifted,
  type ArtisanChantier,
  type ArtisanFollowUp,
} from "@/lib/pro-chantiers";
import { useFocusData } from "@/lib/use-focus-data";
import { Body, Button, LinkText, Notice, TextField, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proFollowUp;
const tf = fr.proChantierFiche;
const { colors, font, radius, spacing } = theme;
const FULL_RIGHTS: ChantierRights = {
  money: true,
  decisions: true,
  replyReviews: true,
  assign: true,
};

type Tab = "suivi" | "dossier";

/**
 * Fiche d'un chantier côté artisan après l'acompte (F-22), refonte « Nette » (F-92) : frise des
 * étapes et « Prochaine étape » avec l'action du moment (confirmer la date de démarrage, déclarer
 * le chantier terminé, signaler la levée des réserves…), avis du client et réponse publique
 * (F-28), note de l'artisan sur son client (F-23), puis les onglets Suivi (fil chronologique,
 * photos et messages, argent, planning, équipe, notes privées), Dossier (documents, demande
 * d'origine, client). La conversation (F-40) s'ouvre par « Message » en haut, avec les non-lus,
 * comme sur le site (ADR 0446). Aucun lien vers le site (règle 10).
 */
export function FollowUpView({
  data,
  followUp: f,
  confirmed,
  onChanged,
  example = false,
  rights = FULL_RIGHTS,
  openPhoto = false,
}: {
  data: ArtisanChantier;
  followUp: ArtisanFollowUp;
  /** Date de démarrage tout juste confirmée. */
  confirmed: boolean;
  /** Ouverte par « Photo de chantier » du (+) : la prise de vue s'ouvre d'emblée (F-268). */
  openPhoto?: boolean;
  onChanged: () => void | Promise<void>;
  /** Exemple (ADR 0184) : on navigue (conversation, onglets), les actions sont inactives. */
  example?: boolean;
  /** Ce que la place dans l'équipe permet (ADR 0241) ; tout par défaut (patron, exemples). */
  rights?: ChantierRights;
}) {
  const [tab, setTab] = useState<Tab>("suivi");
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
  const start = startAt ? formatDayAndTime(startAt) : null;
  const showConfirmed = (confirmed || justConfirmed) && status === "planifie" && start;
  const [conversation] = useFocusData(useCallback(() => loadConversationPreview(id), [id]));
  const quoteDocument = f.documents.find((d) => d.kind === "devis") ?? null;
  const quoteId = quoteDocument?.id ?? null;
  // Couleur de l'étape en cours (lot 101) pour la carte « Prochaine étape ».
  const stage = artisanStage(status);
  // Photo et note du fil, toujours à portée de pouce en bas de l'écran (lot 101).
  const upload = usePhotoUpload({ chantierId: id, onAdded: onChanged });
  // « Photo de chantier » du (+) : un seul geste, la prise de vue s'ouvre une fois (P2-38).
  const photoOpened = useRef(false);
  useEffect(() => {
    if (!openPhoto || photoOpened.current || !open || example) return;
    photoOpened.current = true;
    router.setParams({ photo: undefined });
    void upload.add();
  }, [openPhoto, open, example, upload]);
  const [composer, setComposer] = useState<"closed" | "write" | "dictate">("closed");
  const [sent, setSent] = useState(false);
  const actionBar =
    open && tab === "suivi" ? (
      <ExampleLock locked={example}>
        {/* « Photo » garde sa largeur : « Donner des nouvelles » prend le reste, sans coupure. */}
        <View style={styles.row}>
          <FicheButton
            label={fr.proLiveChantiers.photo}
            icon={Camera}
            variant="dark"
            loading={upload.progress !== null}
            onPress={upload.add}
          />
          <FicheButton
            label={fr.proLiveChantiers.dictate}
            variant="secondary"
            icon={Mic}
            grow
            onPress={() => {
              setComposer("dictate");
              setSent(false);
            }}
          />
        </View>
      </ExampleLock>
    ) : undefined;

  // « J'ai reçu le règlement » (lot 111 C1) : démarrage pendant les travaux, solde à la réception.
  const startDue =
    (f.startCents ?? 0) > 0 &&
    !f.startPaidAt &&
    (status === "en_cours" || status === "travaux_termines" || status === "reserves_a_lever");
  const balanceDue = status === "receptionne" && (f.progress?.remainingCents ?? 0) > 0;
  const settle =
    rights.money && !example && (startDue || balanceDue) ? (
      <SettlementButton
        chantierId={id}
        kind={balanceDue ? "solde" : "demarrage"}
        amountCents={balanceDue ? (f.progress?.remainingCents ?? null) : (f.startCents ?? null)}
        clientName={capitalize(client)}
        variant={balanceDue ? "primary" : "secondary"}
        onDone={() => void onChanged()}
      />
    ) : null;

  const nextStep = (() => {
    switch (status) {
      case "acompte_paye":
        return rights.decisions ? (
          <StageNextCard
            stage={stage}
            icon={CalendarCheck}
            title={tf.next.startTitle}
            text={tf.next.startText(capitalize(client))}
          >
            {example ? (
              <ExampleLock locked note>
                {null}
              </ExampleLock>
            ) : (
              <StartDateForm
                chantierId={id}
                quoteStart={f.quote?.startDate ?? null}
                onConfirmed={() => {
                  setJustConfirmed(true);
                  onChanged();
                }}
              />
            )}
          </StageNextCard>
        ) : null;
      case "planifie":
        return start ? (
          <StageNextCard
            stage={stage}
            icon={CalendarDays}
            title={fr.chantier.next.startOn(start.day, start.time)}
            text={fr.chantier.journal.artisanLocked}
          />
        ) : null;
      case "en_cours":
        // Jours de travaux encore à venir (F-268, P2-37) : « Travaux en cours jusqu'au … », la
        // fin reste déclarable par un lien discret ; le dernier jour, la carte invite à déclarer.
        if (f.worksEndAt && worksUnderway(f.worksEndAt, new Date())) {
          return (
            <StageNextCard
              stage={stage}
              icon={Wrench}
              title={t.worksTitle(formatDayMonth(f.worksEndAt))}
              text={t.worksText}
            >
              {rights.decisions && !declared ? (
                <ExampleLock locked={example}>
                  <LinkText label={t.finishEarly} onPress={() => setFinishOpen(true)} />
                </ExampleLock>
              ) : null}
              {settle}
            </StageNextCard>
          );
        }
        return canDeclareFinished(status) ? (
          <StageNextCard
            stage={stage}
            icon={Flag}
            title={tf.next.finishTitle}
            text={tf.next.finishText(
              capitalize(client),
              rights.money && f.progress ? formatCents(f.progress.remainingCents) : null,
            )}
          >
            {rights.decisions && !declared ? (
              <ExampleLock locked={example} note>
                <FicheButton
                  label={t.finish}
                  icon={Check}
                  tall
                  onPress={() => setFinishOpen(true)}
                />
              </ExampleLock>
            ) : null}
            {settle}
          </StageNextCard>
        ) : null;
      case "travaux_termines":
        return (
          <StageNextCard
            stage={stage}
            icon={Hourglass}
            title={mine ? fr.proSettlement.reception.next(client) : tf.next.receptionTitle}
            text={mine ? fr.proSettlement.reception.nextText : t.awaitingReception(client)}
          >
            {mine && rights.decisions && !example ? (
              <ReceptionButton
                chantierId={id}
                clientName={capitalize(client)}
                onDone={() => void onChanged()}
              />
            ) : null}
            {settle}
            {/* Photos des réserves visibles avant la signature du PV (F-270, ADR 0466). */}
            <PhotoRow title={t.reservePhotos} urls={f.receptionPhotos.reserve} />
          </StageNextCard>
        );
      case "reserves_a_lever":
        return (
          <StageNextCard
            stage={stage}
            icon={Wrench}
            title={t.reservesTitle(client)}
            text={t.reservesNext}
          >
            {f.reception?.reserves ? (
              <Text style={styles.reserves}>{f.reception.reserves}</Text>
            ) : null}
            <PhotoRow title={t.reservePhotos} urls={f.receptionPhotos.reserve} />
            <PhotoRow title={t.liftPhotos} urls={f.receptionPhotos.levee} />
            {rights.decisions && !example ? (
              <PhotoUpload
                chantierId={id}
                label={t.addLiftPhotos}
                variant="link"
                target={{ purpose: "reception_photo", chantierId: id, phase: "levee" }}
                addedText={t.liftPhotosAdded}
                onAdded={onChanged}
              />
            ) : null}
            {f.reception?.liftSignaledAt ? (
              <>
                <Notice tone="info">
                  {t.liftSignaled(client, formatDateNumeric(f.reception.liftSignaledAt))}
                </Notice>
                {/* Levée déjà signalée (F-268, P2-47) : une relance par message, plus le bouton. */}
                <LinkText
                  label={t.liftRemind(capitalize(client))}
                  onPress={() => router.push(`/conversation/${id}`)}
                />
              </>
            ) : rights.decisions && !example ? (
              mine ? (
                <ReceptionButton
                  chantierId={id}
                  clientName={capitalize(client)}
                  lift
                  onDone={() => void onChanged()}
                />
              ) : (
                <LiftPanel chantierId={id} client={client} onDone={onChanged} />
              )
            ) : null}
            {settle}
          </StageNextCard>
        );
      case "receptionne":
        return (
          <StageNextCard
            stage={stage}
            icon={CircleCheck}
            title={tf.next.receivedTitle}
            text={
              rights.money && f.receivedAt
                ? t.received(
                    client,
                    formatDateNumeric(f.receivedAt),
                    formatCents(f.progress?.remainingCents ?? 0),
                  )
                : null
            }
          >
            {settle}
          </StageNextCard>
        );
      case "cloture":
        return (
          <StageNextCard
            over
            stage={stage}
            icon={CircleCheck}
            title={tf.next.closedTitle}
            text={
              rights.money && f.balancePaidAt && f.balanceCents !== null
                ? t.closed(formatDateNumeric(f.balancePaidAt), formatCents(f.balanceCents))
                : null
            }
          />
        );
      case "en_litige":
        return (
          <StageNextCard
            over
            stage={stage}
            icon={ShieldAlert}
            title={tf.next.disputeTitle}
            text={fr.dispute.ongoing}
          >
            {f.openTicketId ? (
              <LinkText
                label={fr.dispute.follow}
                onPress={() => router.push(`/signalement/${f.openTicketId}`)}
              />
            ) : null}
          </StageNextCard>
        );
      default:
        return null;
    }
  })();

  return (
    <ChantierFrame
      detail={c}
      tags={
        <>
          {/* Même pastille que la vue du client et que le site (« Démarrage prévu le … »). */}
          <FicheTag
            {...chantierTag({
              status,
              startAt,
              finishedAt: f.finishedAt,
              closedAt: status === "cloture" ? f.balancePaidAt : null,
              receivedAt: f.receivedAt,
            })}
          />
          {rights.money && f.depositPaid ? (
            <FicheTag text={fr.chantier.depositReceived} tone="success" dot />
          ) : null}
        </>
      }
      // Photo fixe (F-268, point 100) : celle de la demande, sinon la première du suivi ; elle ne
      // change plus à chaque photo ajoutée au journal.
      photoUrl={f.coverUrl ?? data.photoUrls[0] ?? f.photoUrls.at(-1) ?? null}
      reference={quoteDocument?.numero ?? null}
      unread={conversation?.unread ?? 0}
      nextStep={nextStep}
      footer={actionBar}
      // Tirer pour actualiser relit toute la fiche, étape comprise (F-263).
      onRefresh={async () => onChanged()}
    >
      {showConfirmed ? (
        <View style={styles.group}>
          <Notice tone="success">
            {`${t.confirmedTitle}. ${t.confirmed(start.day, start.time, client)}`}
          </Notice>
          <LinkText label={t.dashboard} onPress={() => router.navigate("/pro")} />
        </View>
      ) : null}
      {status !== "en_litige" && f.openTicketId ? (
        <View style={styles.group}>
          <Notice tone="info">{fr.dispute.pending}</Notice>
          <LinkText
            label={fr.dispute.follow}
            onPress={() => router.push(`/signalement/${f.openTicketId}`)}
          />
        </View>
      ) : null}
      {f.review ? (
        <ReviewCard
          review={f.review}
          heading={t.reviewTitle(client)}
          onReplied={onChanged}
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
          <ClientRatingForm
            chantierId={id}
            clientName={client}
            visibleToNetwork={f.ratingsVisible}
            onRated={onChanged}
          />
        )
      ) : null}

      <PillTabs
        label={tf.tabs.label}
        options={[
          { value: "suivi", label: tf.tabs.suivi },
          { value: "dossier", label: tf.tabs.dossier },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "suivi" ? (
        <>
          <JournalTimelineCard
            chantierId={id}
            client={client}
            open={open}
            upload={upload}
            composer={composer}
            sent={sent}
            onComposerClosed={() => setComposer("closed")}
            onSent={() => {
              setComposer("closed");
              setSent(true);
              onChanged();
            }}
            days={f.timeline}
            photoUrlByPath={f.photoUrlByPath}
            authors={f.journalAuthors}
          />
          {/* Devis signé sur place : 7 jours sans paiement (lot 111 D, ADR 0484). */}
          {rights.money && f.quote && !example ? <OnsitePaymentNotice chantierId={id} /> : null}
          {rights.money && f.quote ? (
            <MoneyCard
              totalCents={f.quote.totalTtcCents}
              progress={f.progress}
              deposit={data.deposit}
              depositInvoiceId={data.depositInvoice?.id ?? null}
              startInvoiceId={data.startInvoice?.id ?? null}
              quoteId={quoteId}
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
              chantierId={c.chantier.id}
              example={example}
            />
          ) : null}
          {/* Rentabilité du chantier (lot 115 B, F-301, ADR 0494) : patron seul. */}
          {rights.money && f.quote && !example ? <ChantierProfitCard chantierId={id} /> : null}
          {/* Facture de situation (lot 111 C2b, ADR 0483) : pendant les travaux. */}
          {rights.money &&
          f.quote &&
          !example &&
          (status === "planifie" || status === "en_cours" || status === "travaux_termines") ? (
            <FicheButton
              label={fr.proSituation.open}
              icon={Layers}
              variant="secondary"
              onPress={() => router.push({ pathname: "/pro-situation", params: { chantier: id } })}
            />
          ) : null}
          {/* Avenants (F-295) : patron, ou chef d'équipe pour ses brouillons. */}
          {rights.decisions && !example ? <AmendmentsCard chantierId={id} status={status} /> : null}
          <PlanningCard
            startAt={startAt}
            onEdit={
              rights.decisions && status === "planifie" && startAt && !example
                ? () =>
                    router.push({
                      pathname: "/pro-chantier/[id]/demarrage",
                      params: { id, debut: startAt },
                    })
                : null
            }
          />
          {/* Chef d'équipe ou ouvrier : ticket envoyé au patron, sans aucun montant (F-302, ADR 0495). */}
          {!rights.money && !example && status !== "cloture" && status !== "annule" ? (
            <FicheButton
              label={fr.proTicket.title}
              variant="secondary"
              icon={Receipt}
              onPress={() => router.push({ pathname: "/pro-ticket", params: { chantier: id } })}
            />
          ) : null}
          {rights.assign && !example ? <ChantierTeamCard chantierId={id} /> : null}
          {c.appointment ? (
            <NotesCard chantierId={id} notes={c.appointment.notes} example={example} />
          ) : null}
        </>
      ) : (
        <>
          {rights.money ? (
            <ExampleLock locked={example}>
              <DocumentsCard documents={f.documents} />
            </ExampleLock>
          ) : null}
          {mine ? (
            <ClientChantierCard c={c} example={example} />
          ) : (
            <RequestBlocks
              detail={c}
              photoUrls={data.photoUrls}
              variant="rendez-vous"
              contactActions={false}
            />
          )}
        </>
      )}
      {example || mine ? null : (
        <FicheLink
          icon={Flag}
          label={fr.chantier.report}
          onPress={() => router.push(`/chantier/${id}/signaler`)}
        />
      )}
      <BottomSheet
        visible={finishOpen}
        onClose={() => setFinishOpen(false)}
        title={t.finishTitle}
        closeLabel={fr.chantier.next.close}
      >
        <FinishPanel
          chantierId={id}
          client={client}
          onPhoto={() => void onChanged()}
          onDone={() => {
            setDeclared(true);
            setFinishOpen(false);
            toast.success(t.finishDone(capitalize(client)));
            void onChanged();
          }}
        />
      </BottomSheet>
    </ChantierFrame>
  );
}

/**
 * « Suivi du chantier » : fil chronologique par jour, le plus récent en tête, avec auteur, textes
 * et photos. « Photo » et « Dicter une note » sont dans la barre du bas (lot 101) : ici l'état de
 * l'envoi d'une photo et la note en cours d'écriture.
 */
function JournalTimelineCard({
  chantierId,
  client,
  open,
  upload,
  composer,
  sent,
  onComposerClosed,
  onSent,
  days,
  photoUrlByPath,
  authors,
}: {
  chantierId: string;
  client: string;
  open: boolean;
  upload: ReturnType<typeof usePhotoUpload>;
  composer: "closed" | "write" | "dictate";
  sent: boolean;
  onComposerClosed: () => void;
  onSent: () => void;
  days: JournalDay[];
  photoUrlByPath: Readonly<Record<string, string>>;
  authors: Readonly<Record<string, string>>;
}) {
  return (
    <FicheCard padding={4.5}>
      <CardHeading
        title={fr.chantier.journal.title}
        right={<Text style={styles.meta}>{tf.clientSees(capitalize(client))}</Text>}
      />
      {open ? (
        <View style={styles.group}>
          <PhotoUploadStatus progress={upload.progress} notice={upload.notice} />
          {sent ? <Notice tone="success">{t.messageSent}</Notice> : null}
          {composer !== "closed" ? (
            <MessageForm
              chantierId={chantierId}
              dictate={composer === "dictate"}
              onCancel={onComposerClosed}
              onDone={onSent}
            />
          ) : null}
        </View>
      ) : null}
      {days.length === 0 ? (
        <Body muted>
          {open ? fr.chantier.journal.artisanIntro(client) : fr.chantier.journal.artisanLocked}
        </Body>
      ) : (
        <JournalTimeline
          days={days}
          photoUrlByPath={photoUrlByPath}
          authorOf={(day) =>
            day.messages.map((m) => authors[m.id]).find(Boolean) ??
            (day.messages.length > 0 ? tf.you : null)
          }
        />
      )}
    </FicheCard>
  );
}

/** F-22 « Ajouter un message » au journal, visible par le client. */
function MessageForm({
  chantierId,
  dictate,
  onDone,
  onCancel,
}: {
  chantierId: string;
  /** « Dicter une note » (lot 101) : l'écoute démarre dès l'ouverture. */
  dictate: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [pending, setPending] = useState(false);

  async function submit() {
    const parsed = chantierMessageSchema.safeParse({ message });
    if (!parsed.success) {
      setError(z.flattenError(parsed.error).fieldErrors.message?.[0]);
      return;
    }
    setError(undefined);
    setPending(true);
    const failed = await addChantierMessage(chantierId, parsed.data.message);
    setPending(false);
    if (failed) return setError(failed);
    setMessage("");
    onDone();
  }

  return (
    <View style={styles.group}>
      <TextField
        label={t.messageLabel}
        value={message}
        onChangeText={(value) => {
          setMessage(value);
          setError(undefined);
        }}
        maxLength={CHANTIER_MESSAGE_MAX_LENGTH}
        multiline
        autoFocus={!dictate}
        error={error}
      />
      <DictationButton
        autoStart={dictate}
        onText={(text) =>
          setMessage((current) =>
            (current ? `${current} ${text}` : text).slice(0, CHANTIER_MESSAGE_MAX_LENGTH),
          )
        }
        onError={(failure) => setError(failure ?? undefined)}
      />
      <Button label={t.messageSubmit} onPress={submit} loading={pending} />
      <Button label={t.messageCancel} variant="ghost" onPress={onCancel} />
    </View>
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
function LiftPanel({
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

  if (!open) {
    return <FicheButton label={t.signalLift} icon={Check} tall onPress={() => setOpen(true)} />;
  }
  return (
    <View style={styles.panel}>
      <Text role="heading" style={styles.panelTitle}>
        {t.liftTitle}
      </Text>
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
      <Button label={t.back} variant="ghost" onPress={() => setOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing(2.5) },
  row: { flexDirection: "row", gap: spacing(2.5) },
  meta: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  reserves: {
    overflow: "hidden",
    borderRadius: radius.input,
    backgroundColor: colors.surface,
    padding: spacing(3),
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.foreground,
  },
  panel: {
    gap: spacing(3),
    borderRadius: radius.input,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    padding: spacing(4),
  },
  panelTitle: { fontFamily: font.medium, fontSize: 16, color: colors["primary-strong"] },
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
