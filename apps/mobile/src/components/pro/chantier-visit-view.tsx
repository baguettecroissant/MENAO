import {
  APPOINTMENT_DURATION_MINUTES,
  artisanStageIndex,
  canAmend,
  parisToday,
  quoteExpired,
  type ChantierRights,
  type ChantierStatus,
} from "@menao/core";
import { router } from "expo-router";
import {
  CalendarPlus,
  CalendarX,
  ClipboardCheck,
  Files,
  FilePen,
  Flag,
  House,
  Pencil,
  PenLine,
  Sparkles,
} from "lucide-react-native";
import { Alert, StyleSheet, Text, View } from "react-native";
import { AddToCalendar } from "@/components/chantier/add-to-calendar";
import { PhotoRow } from "@/components/chantier/photo-row";
import { ExampleLock } from "@/components/examples";
import {
  AmendmentLines,
  amendmentsSummary,
  useChantierAmendments,
} from "@/components/pro/amendment-kit";
import {
  CancelChantierLink,
  clientLine,
  expertiseLine,
  notesLine,
  questionsLine,
  reportLine,
  teamLine,
  ticketLine,
} from "@/components/pro/chantier-lines";
import {
  ChantierTop,
  QuietAction,
  StageBlock,
  clientNameOf,
  placeOf,
  type NextStep,
} from "@/components/pro/chantier-sheet";
import { useChantierTeam } from "@/components/pro/chantier-team-card";
import { FicheButton, FicheScreen, FicheTag, capitalize } from "@/components/pro/fiche-kit";
import { Fold, FoldGroup, FoldRow } from "@/components/pro/fold";
import { OnsitePaymentNotice, useOnsitePaymentUntil } from "@/components/pro/onsite-payment-notice";
import { PhotoRetry, useOpenPhotoOnce, usePhotoUpload } from "@/components/pro/photo-upload";
import { QuoteDraftChecks, QuoteDraftPoints } from "@/components/pro/quote-draft-card";
import { QuoteRemindButton, useQuoteReminders } from "@/components/pro/quote-remind-button";
import {
  RequestBrief,
  RequestDetails,
  RequestWords,
  requestHomeLine,
} from "@/components/pro/request-sheet";
import { SentQuoteBlock } from "@/components/pro/sent-quote-block";
import { SettlementButton } from "@/components/pro/settlement-sheet";
import { SheetCard } from "@/components/pro/sheet-kit";
import { DayLeaf } from "@/components/real-object";
import { useChantierQuestions } from "@/lib/chantier-questions";
import { fr } from "@/i18n/fr";
import { formatDay, formatDayRelative, formatTime } from "@/lib/format";
import { cancelVisit, type ArtisanChantier } from "@/lib/pro-chantiers";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proAppointment;
const st = fr.proSheet;
const live = fr.proLiveRequests;
const { colors, font, spacing } = theme;

/** Étapes où l'artisan ajoute des photos de la visite (F-270, record_visit_photo). */
const VISIT_PHOTO_STATUSES: readonly ChantierStatus[] = [
  "rdv_planifie",
  "devis_envoye",
  "devis_en_revision",
  "devis_signe",
  "acompte_paye",
];

/**
 * Fiche d'un chantier jusqu'à l'acompte (F-18, F-21, F-31), la même que sur le site au téléphone
 * (F-455, ADR 0616) : gros boutons, étapes et prochaine action, devis envoyé, rendez-vous et mots du
 * client, puis le reste en lignes qui s'ouvrent. Exemple (ADR 0184) : mêmes blocs, actions
 * inactives. Aucun lien vers le site (règle 10).
 */
export function ChantierVisitView({
  data,
  rights,
  example,
  justSent,
  openPhoto,
  unread,
  onChanged,
}: {
  data: ArtisanChantier;
  rights: ChantierRights;
  example: boolean;
  /** Devis tout juste envoyé. */
  justSent: boolean;
  /** « Photo de chantier » du (+) : la prise de vue s'ouvre d'emblée (F-268). */
  openPhoto: boolean;
  unread: number;
  onChanged: () => void | Promise<void>;
}) {
  const c = data.detail;
  const id = c.chantier.id;
  const status = c.chantier.status;
  const quote = data.sentQuote;
  const client = c.client.first_name ?? fr.proFollowUp.yourClientFallback;
  // Chantier d'un client du carnet (F-285, ADR 0480) : ni demande, ni messagerie, ni expertise.
  const mine = c.origin === "client";
  const appointment = c.appointment?.status === "planifie" ? c.appointment : null;
  const planned = status === "rdv_planifie" && appointment !== null;
  // F-19 : devis à créer après le rendez-vous, ou à modifier si le client l'a demandé.
  const awaitingQuote =
    rights.money && (status === "rdv_planifie" || status === "devis_en_revision");
  const active = status !== "annule" && status !== "cloture" && status !== "devis_refuse";
  const visitPhotosOpen =
    c.appointment !== null &&
    c.appointment.status !== "annule" &&
    VISIT_PHOTO_STATUSES.includes(status);

  // Devis signé sur place : 7 jours sans paiement (lot 111 D), pour le texte de l'étape.
  const onsiteUntil = useOnsitePaymentUntil(id);
  const reminders = useQuoteReminders();
  const amendments = useChantierAmendments(id, rights.decisions && !example);
  const [team, setTeam] = useChantierTeam(id, rights.assign && !example);
  const questions = useChantierQuestions(id, !example);
  const upload = usePhotoUpload({
    chantierId: id,
    onAdded: () => void onChanged(),
    target: { purpose: "visit_photo", chantierId: id },
    addedText: t.visitPhotosAdded,
    toasts: true,
  });
  useOpenPhotoOnce(openPhoto && visitPhotosOpen && !example, upload.add);
  const lockedNotice = () => toast.info(fr.proExamples.locked);

  // Brouillon préparé par MENAO (F-235) : il remplace la prochaine étape tant qu'il attend d'être
  // relu. Devis déjà commencé : « Reprendre le devis » passe devant, rien n'est à préparer.
  const draft = rights.money && status === "rdv_planifie" ? (data.draftCard ?? null) : null;
  const draftShown =
    draft !== null &&
    !(draft.kind === "ready" && draft.settled) &&
    !(data.hasDraft && draft.kind !== "ready");
  const checks = draft?.kind === "ready" ? draft.checks : [];
  const editQuote = () => router.push(`/pro-chantier/${id}/devis`);

  const step = ((): NextStep | null => {
    if (draft && draftShown) {
      return draft.kind === "ready"
        ? {
            title: fr.proQuoteDraft.readyTitle,
            action: (
              <FicheButton
                label={fr.proQuoteDraft.review}
                icon={FilePen}
                tall
                onPress={editQuote}
              />
            ),
          }
        : {
            title: st.next.preparing,
            text: st.next.preparingText,
            action: (
              <FicheButton label={fr.proQuote.create} variant="secondary" onPress={editQuote} />
            ),
          };
    }
    if (awaitingQuote) {
      const revision = status === "devis_en_revision";
      return {
        title: revision
          ? st.next.quoteRevision(capitalize(client))
          : mine
            ? st.next.clientQuote
            : st.next.quote,
        text: revision
          ? st.next.quoteRevisionText
          : mine
            ? st.next.clientQuoteText(capitalize(client))
            : st.next.quoteText(capitalize(client)),
        action: (
          <FicheButton
            label={
              revision ? fr.proQuote.edit : data.hasDraft ? fr.proQuote.resume : fr.proQuote.create
            }
            icon={FilePen}
            tall
            onPress={editQuote}
          />
        ),
      };
    }
    // Rien pour un devis expiré : sa carte (F-236) dit quoi faire.
    if (
      rights.money &&
      status === "devis_envoye" &&
      !(quote && quoteExpired(quote, parisToday()))
    ) {
      return {
        title: st.next.quoteWaiting(client),
        text: st.next.quoteWaitingText,
        action:
          quote && !example ? (
            <>
              <QuoteRemindButton
                quoteId={quote.id}
                sentAt={quote.sent_at}
                remindedAt={reminders?.[quote.id]}
                primary
                tall
              />
              {/* Signature sur place, sur ce téléphone (lot 111 D, ADR 0484). */}
              <FicheButton
                label={fr.proOnsiteSignature.open}
                icon={PenLine}
                variant="secondary"
                onPress={() =>
                  router.push({
                    pathname: "/pro-signature-sur-place",
                    params: { devis: quote.id },
                  })
                }
              />
            </>
          ) : undefined,
      };
    }
    if (rights.money && status === "devis_signe") {
      return {
        title: onsiteUntil ? st.next.depositOnsiteWait(client) : st.next.depositWaiting(client),
        text: st.next.depositWaitingText,
        action: (
          <ExampleLock locked={example} note>
            {example ? null : <OnsitePaymentNotice chantierId={id} />}
            {/* Acompte reçu hors MENAO (chèque, virement…) : noté ici (lot 111 C1). */}
            <SettlementButton
              chantierId={id}
              kind="acompte"
              clientName={client}
              variant="primary"
              onDone={() => void onChanged()}
            />
          </ExampleLock>
        ),
      };
    }
    return null;
  })();

  const confirmCancelVisit = () =>
    Alert.alert(t.cancelVisitTitle, t.cancelVisitText, [
      { text: t.cancelVisitKeep, style: "cancel" },
      {
        text: t.cancelVisitConfirm,
        style: "destructive",
        onPress: () =>
          void cancelVisit(id).then(async (error) => {
            if (error) {
              toast.error(error);
              return;
            }
            toast.success(t.visitCancelled);
            await onChanged();
          }),
      },
    ]);

  return (
    <FicheScreen onRefresh={async () => onChanged()}>
      <ChantierTop
        c={c}
        unread={unread}
        photo={
          visitPhotosOpen
            ? {
                busy: upload.progress !== null,
                onPress: example ? lockedNotice : () => void upload.add(),
              }
            : null
        }
        chips={
          mine || artisanStageIndex(status) === null ? (
            <>
              {mine ? <FicheTag text={fr.proClients.chip} tone="primary" /> : null}
              {/* Dans les étapes, le bloc bleu dit déjà où en est le chantier. */}
              {artisanStageIndex(status) === null ? (
                <FicheTag text={fr.proChantiers.status[status]} tone="neutral" />
              ) : null}
            </>
          ) : undefined
        }
      />
      {justSent && status === "devis_envoye" ? (
        <Notice tone="success">{fr.proQuote.send.sent}</Notice>
      ) : null}
      {status === "annule" ? (
        <Notice tone="info">
          {t.cancelled(formatDay(c.chantier.cancelled_at ?? c.chantier.created_at))}
        </Notice>
      ) : null}
      <StageBlock status={status} step={step}>
        {draft?.kind === "ready" && draftShown ? (
          <QuoteDraftPoints summary={draft.summary} />
        ) : null}
      </StageBlock>

      {rights.money && quote ? (
        <SentQuoteBlock
          quote={quote}
          deposit={data.deposit}
          invoice={data.depositInvoice}
          chantierId={example ? null : id}
          // Chantier MENAO : ouverture dans l'espace du particulier (F-306). Chantier « client » :
          // elle est déjà dans la ligne du client.
          opening={!mine && c.liens?.quote_id === quote.id ? c.liens : null}
        />
      ) : null}

      {appointment || visitPhotosOpen ? (
        <SheetCard>
          {appointment ? (
            <View style={styles.visit}>
              <DayLeaf iso={appointment.starts_at} width={56} />
              <View style={styles.flex}>
                <Text style={styles.muted}>{st.appointment}</Text>
                <Text role="heading" aria-level={2} style={styles.when}>
                  {`${capitalize(formatDayRelative(appointment.starts_at))} · ${formatTime(appointment.starts_at)}`}
                </Text>
              </View>
            </View>
          ) : null}
          {appointment && planned ? (
            <ExampleLock locked={example}>
              <View style={styles.gestures}>
                {rights.decisions ? (
                  <QuietAction
                    icon={Pencil}
                    label={t.reschedule}
                    onPress={() =>
                      router.push({
                        pathname: "/pro-chantier/[id]/rendez-vous",
                        params: { id, starts: appointment.starts_at },
                      })
                    }
                  />
                ) : null}
                <AddToCalendar
                  uid={`${id}-rendez_vous`}
                  event={{
                    start: new Date(appointment.starts_at),
                    durationMinutes: APPOINTMENT_DURATION_MINUTES,
                    summary: fr.chantier.next.summary(c.chantier.title),
                    location: placeOf(c) || null,
                    description: fr.chantier.next.description(null, clientNameOf(c)),
                  }}
                  trigger={(open) => (
                    <QuietAction
                      icon={CalendarPlus}
                      label={fr.chantier.next.addToCalendar}
                      onPress={open}
                    />
                  )}
                />
              </View>
            </ExampleLock>
          ) : null}
          {/* Visite encore à venir après l'envoi du devis (F-270) : l'artisan peut l'annuler. */}
          {rights.decisions && data.visitUpcoming && !planned && !example ? (
            <View style={styles.gestures}>
              <QuietAction
                icon={CalendarX}
                label={t.cancelVisit}
                tone="danger"
                onPress={confirmCancelVisit}
              />
            </View>
          ) : null}
          {/* Photos de la visite, visibles du client (F-270, ADR 0466). */}
          {visitPhotosOpen ? (
            <View style={[styles.photos, appointment && styles.separator]}>
              <PhotoRow title={t.visitPhotos} urls={data.visitPhotoUrls ?? []} />
              <ExampleLock locked={example}>
                <FicheButton
                  label={t.addVisitPhotos}
                  variant="secondary"
                  loading={upload.progress !== null}
                  onPress={() => void upload.add()}
                />
              </ExampleLock>
              <PhotoRetry left={upload.left} retry={upload.retry} />
              <Text style={styles.small}>{t.visitPhotosHint}</Text>
            </View>
          ) : null}
        </SheetCard>
      ) : null}

      {mine ? null : (
        <SheetCard>
          <Text role="heading" aria-level={2} style={styles.muted}>
            {live.writes(c.client.first_name)}
          </Text>
          <RequestWords detail={c} photoUrls={data.photoUrls} />
        </SheetCard>
      )}

      <FoldGroup>
        {clientLine(c, example)}
        {!mine && c.artisan_brief ? (
          <Fold key="resume" icon={Sparkles} title={live.briefTitle} detail={c.artisan_brief} brief>
            <RequestBrief text={c.artisan_brief} />
          </Fold>
        ) : null}
        {checks.length > 0 ? (
          <Fold
            key="verifier"
            icon={ClipboardCheck}
            title={st.checksTitle}
            detail={checks.join(", ")}
            brief
          >
            <QuoteDraftChecks checks={checks} />
          </Fold>
        ) : null}
        {mine ? null : (
          <Fold
            key="logement"
            icon={House}
            title={live.homeTitle}
            detail={requestHomeLine(c) ?? live.homeEmpty}
            brief
          >
            <RequestDetails detail={c} full />
          </Fold>
        )}
        {rights.decisions && !example && (canAmend(status) || amendments.length > 0) ? (
          <Fold
            key="avenants"
            icon={Files}
            title={st.lines.amendmentsOnly}
            detail={amendmentsSummary(amendments)}
          >
            <AmendmentLines chantierId={id} status={status} list={amendments} />
          </Fold>
        ) : null}
        {teamLine(id, team, setTeam)}
        {questionsLine(questions)}
        {notesLine(c, example)}
        {!rights.money && !example && active ? ticketLine(id) : null}
        {rights.decisions && active && !mine ? expertiseLine(c, example) : null}
        {/* Demande acceptée devenue chantier : « Client injoignable » se signale d'ici, après
            3 essais depuis MENAO sur 48 heures (lot 117, ADR 0501). */}
        {rights.decisions && !mine ? (
          <ExampleLock key="demande" locked={example}>
            <FoldRow
              icon={Flag}
              title={fr.proRequestReport.open}
              href={`/opportunite/${c.id}/signaler`}
            />
          </ExampleLock>
        ) : null}
        {status !== "annule" && !mine ? reportLine(id, example) : null}
      </FoldGroup>
      <CancelChantierLink chantierId={id} status={status} rights={rights} example={example} />
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  visit: { flexDirection: "row", alignItems: "center", gap: spacing(4) },
  muted: {
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
  when: { fontFamily: font.semibold, fontSize: 18, lineHeight: 24, color: colors.foreground },
  gestures: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing(6) },
  photos: { gap: spacing(2.5) },
  separator: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing(4) },
  small: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
});
