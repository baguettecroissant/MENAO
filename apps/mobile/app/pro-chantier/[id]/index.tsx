import {
  ARTISAN_CANCELLABLE_STATUSES,
  artisanStage,
  canAmend,
  chantierRights,
  type ChantierStatus,
  isExampleId,
} from "@menao/core";
import { router, useLocalSearchParams } from "expo-router";
import {
  CalendarDays,
  CalendarX,
  CircleCheck,
  CircleHelp,
  CircleX,
  FilePen,
  Flag,
  Hourglass,
  PenLine,
  Receipt,
} from "lucide-react-native";
import { useCallback } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { PhotoRow } from "@/components/chantier/photo-row";
import { AmendmentButton, AmendmentsCard } from "@/components/pro/amendment-kit";
import { ExampleLock } from "@/components/examples";
import { ChantierFrame, NotesCard } from "@/components/pro/chantier-fiche";
import { StageNextCard } from "@/components/pro/chantier-live";
import { OnsitePaymentNotice, useOnsitePaymentUntil } from "@/components/pro/onsite-payment-notice";
import { SettlementButton } from "@/components/pro/settlement-sheet";
import { ChantierTeamCard } from "@/components/pro/chantier-team-card";
import { ClientChantierCard } from "@/components/pro/client-chantier-card";
import {
  FicheButton,
  FicheLink,
  FicheScreen,
  FicheSkeleton,
  FicheTag,
} from "@/components/pro/fiche-kit";
import { FollowUpView } from "@/components/pro/follow-up-view";
import { PhotoUpload } from "@/components/pro/photo-upload";
import { QuoteDraftCard } from "@/components/pro/quote-draft-card";
import { RequestBlocks } from "@/components/pro/request-blocks";
import { SentQuoteBlock } from "@/components/pro/sent-quote-block";
import { fr } from "@/i18n/fr";
import { formatDay, formatDayAndTime } from "@/lib/format";
import { loadConversationPreview } from "@/lib/messages";
import { cancelVisit, chantierScreenKey, loadArtisanChantierScreen } from "@/lib/pro-chantiers";
import { readScreenPreview } from "@/lib/screen-cache";
import { useTeamPosition } from "@/lib/team";
import { useFocusData } from "@/lib/use-focus-data";
import { LinkText, Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proAppointment;
const tf = fr.proChantierFiche;
const { spacing } = theme;
const CANCELLABLE: readonly ChantierStatus[] = ARTISAN_CANCELLABLE_STATUSES;
/** Étapes où l'artisan ajoute des photos de la visite (F-270, record_visit_photo). */
const VISIT_PHOTO_STATUSES: readonly ChantierStatus[] = [
  "rdv_planifie",
  "devis_envoye",
  "devis_en_revision",
  "devis_signe",
  "acompte_paye",
];

/**
 * Fiche d'un chantier côté artisan (F-18), refonte « Nette » (F-92). Avant l'acompte : frise des
 * étapes, « Prochaine étape » (rendez-vous et devis à préparer ou à modifier, devis envoyé ou
 * signé), date du rendez-vous modifiable, équipe, dernier devis envoyé, client et demande
 * d'origine, notes privées, « Ce chantier a besoin d'une expertise », annulation et signalement.
 * Après l'acompte : suivi du chantier (F-22, `FollowUpView`). Aucun lien vers le site (règle 10).
 */
export default function ArtisanChantierScreen() {
  const { id, envoye, demarrage, photo } = useLocalSearchParams<{
    id: string;
    envoye?: string;
    demarrage?: string;
    /** « Photo de chantier » du (+) : la prise de vue s'ouvre aussitôt (F-268). */
    photo?: string;
  }>();
  const load = useCallback(() => loadArtisanChantierScreen(id), [id]);
  const [loaded, reload] = useFocusData(load, undefined, chantierScreenKey(id));
  // Non-lus sur « Message » en haut de la fiche, avant l'acompte comme après (ADR 0446).
  const [conversation] = useFocusData(useCallback(() => loadConversationPreview(id), [id]));
  // Devis signé sur place : 7 jours sans paiement (lot 111 D), pour le texte de l'étape.
  const onsiteUntil = useOnsitePaymentUntil(id);
  // Place dans l'équipe (ADR 0241) : argent, décisions et attribution selon les droits.
  const rights = chantierRights(useTeamPosition() ?? "patron");

  if (loaded === undefined) {
    return <FicheSkeleton title={tf.title} preview={readScreenPreview(chantierScreenKey(id))} />;
  }
  if (loaded === null) {
    return (
      <FicheScreen title={tf.title} onRefresh={reload}>
        <Notice tone="error">{fr.proChantiers.notFound}</Notice>
      </FicheScreen>
    );
  }
  if (loaded.followUp) {
    return (
      <FollowUpView
        data={loaded.chantier}
        followUp={loaded.followUp}
        confirmed={demarrage === "confirme"}
        openPhoto={photo === "1"}
        onChanged={reload}
        example={isExampleId(id)}
        rights={rights}
      />
    );
  }

  const data = loaded.chantier;
  const c = data.detail;
  const status = c.chantier.status;
  const client = c.client.first_name ?? fr.proFollowUp.yourClientFallback;
  // Chantier d'un client du carnet (F-285, ADR 0480) : ni demande, ni messagerie, ni expertise.
  const mine = c.origin === "client";
  const appointment = c.appointment?.status === "planifie" ? c.appointment : null;
  const planned = status === "rdv_planifie" && appointment !== null;
  const awaitingQuote =
    rights.money && (status === "rdv_planifie" || status === "devis_en_revision");
  // « Ce chantier a besoin d'une expertise » tant que le chantier est actif, comme sur le site.
  const active = status !== "annule" && status !== "cloture" && status !== "devis_refuse";

  const quoteLabel =
    status === "devis_en_revision"
      ? fr.proQuote.edit
      : data.hasDraft
        ? fr.proQuote.resume
        : data.autoDraftReady
          ? fr.proQuoteDraft.review
          : fr.proQuote.create;
  const cancellable = rights.decisions && CANCELLABLE.includes(status);
  // Exemple (ADR 0184) : on navigue (devis, conversation), les actions sont inactives.
  const example = isExampleId(id);

  const quoteButton = awaitingQuote ? (
    <FicheButton
      label={quoteLabel}
      icon={FilePen}
      tall
      onPress={() => router.push(`/pro-chantier/${id}/devis`)}
    />
  ) : null;
  const reschedule =
    rights.decisions && planned && !example ? (
      <LinkText
        label={t.rescheduleTitle}
        onPress={() =>
          router.push({
            pathname: "/pro-chantier/[id]/rendez-vous",
            params: { id, starts: appointment.starts_at },
          })
        }
      />
    ) : null;

  // Couleur de l'étape en cours (lot 101) pour la carte « Prochaine étape ».
  const stage = artisanStage(status);
  const nextStep = (() => {
    switch (status) {
      case "rdv_planifie": {
        const when = appointment ? formatDayAndTime(appointment.starts_at) : null;
        return (
          <StageNextCard
            stage={stage}
            icon={when ? CalendarDays : FilePen}
            title={
              when
                ? fr.chantier.next.appointmentOn(when.day, when.time)
                : mine
                  ? fr.proClients.next.quoteTitle
                  : tf.next.quoteTitle
            }
            text={mine ? fr.proClients.next.quoteText(client) : tf.next.appointmentText}
          >
            {quoteButton}
            {reschedule}
          </StageNextCard>
        );
      }
      case "devis_en_revision":
        return (
          <StageNextCard
            stage={stage}
            icon={FilePen}
            title={fr.chantier.clientStatus.devis_en_revision}
            text={tf.next.revisionText}
          >
            {quoteButton}
          </StageNextCard>
        );
      case "devis_envoye":
        return (
          <StageNextCard
            stage={stage}
            icon={Hourglass}
            title={tf.next.sentTitle}
            text={tf.next.sentText(client)}
          >
            {/* Signature sur place, sur ce téléphone (lot 111 D, ADR 0484). */}
            {rights.money && data.sentQuote && !example ? (
              <FicheButton
                label={fr.proOnsiteSignature.open}
                icon={PenLine}
                variant="secondary"
                onPress={() =>
                  router.push({
                    pathname: "/pro-signature-sur-place",
                    params: { devis: data.sentQuote!.id },
                  })
                }
              />
            ) : null}
          </StageNextCard>
        );
      case "devis_signe":
        return (
          <StageNextCard
            stage={stage}
            icon={CircleCheck}
            title={tf.next.signedTitle}
            text={onsiteUntil ? tf.next.signedOnsiteText(client) : tf.next.signedText(client)}
          >
            {rights.money && !example ? <OnsitePaymentNotice chantierId={id} /> : null}
            {/* Acompte reçu hors MENAO (chèque, virement…) : noté ici (lot 111 C1). */}
            {rights.money && !example ? (
              <SettlementButton
                chantierId={id}
                kind="acompte"
                clientName={client}
                onDone={() => void reload()}
              />
            ) : null}
            {/* Avenant au devis signé (F-295) : patron, ou chef d'équipe pour un brouillon. */}
            {rights.decisions && !example && canAmend(status) ? (
              <AmendmentButton chantierId={id} />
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
          {mine ? <FicheTag text={fr.proClients.chip} tone="primary" /> : null}
          <FicheTag
            text={fr.proChantiers.status[status]}
            tone={status === "annule" || status === "devis_refuse" ? "neutral" : "primary"}
            dot={status !== "annule" && status !== "devis_refuse"}
          />
        </>
      }
      photoUrl={data.photoUrls[0] ?? null}
      reference={data.sentQuote?.numero ?? null}
      unread={conversation?.unread ?? 0}
      nextStep={nextStep}
      onRefresh={reload}
    >
      {envoye === "1" && status === "devis_envoye" ? (
        <Notice tone="success">{fr.proQuote.send.sent}</Notice>
      ) : null}
      {status === "annule" ? (
        <Notice tone="info">
          {t.cancelled(formatDay(c.chantier.cancelled_at ?? c.chantier.created_at))}
        </Notice>
      ) : null}

      {/* Brouillon préparé par MENAO dès l'acceptation (F-235, ADR 0433). */}
      {rights.money && status === "rdv_planifie" && !example ? (
        <QuoteDraftCard requestId={c.id} chantierId={id} action={data.hasDraft} />
      ) : null}
      {/* Chef d'équipe ou ouvrier : ticket envoyé au patron, sans aucun montant (F-302, ADR 0495). */}
      {!rights.money && !example && active ? (
        <FicheButton
          label={fr.proTicket.title}
          variant="secondary"
          icon={Receipt}
          onPress={() => router.push({ pathname: "/pro-ticket", params: { chantier: id } })}
        />
      ) : null}
      {rights.assign && !example ? <ChantierTeamCard chantierId={id} /> : null}
      {rights.money && data.sentQuote ? (
        <ExampleLock locked={example}>
          <SentQuoteBlock
            quote={data.sentQuote}
            deposit={data.deposit}
            invoice={data.depositInvoice}
            // Chantier MENAO : ouverture dans l'espace du particulier (F-306). Chantier
            // « client » : elle est déjà sur la carte « Mon client ».
            opening={!mine && c.liens?.quote_id === data.sentQuote.id ? c.liens : null}
          />
        </ExampleLock>
      ) : null}
      {rights.decisions && !example && status === "devis_signe" ? (
        <AmendmentsCard chantierId={id} status={status} action={false} />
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
      {c.appointment ? (
        <NotesCard chantierId={id} notes={c.appointment.notes} example={example} />
      ) : null}
      {/* Photos de la visite, visibles du client (F-270, ADR 0466). */}
      {c.appointment &&
      c.appointment.status !== "annule" &&
      VISIT_PHOTO_STATUSES.includes(status) ? (
        <View style={styles.visit}>
          <PhotoRow title={t.visitPhotos} urls={data.visitPhotoUrls ?? []} />
          {!example ? (
            <PhotoUpload
              chantierId={id}
              label={t.addVisitPhotos}
              hint={t.visitPhotosHint}
              target={{ purpose: "visit_photo", chantierId: id }}
              addedText={t.visitPhotosAdded}
              onAdded={() => void reload()}
            />
          ) : null}
        </View>
      ) : null}

      <View style={styles.links}>
        {rights.decisions && active && !mine ? (
          <ExampleLock locked={example}>
            <FicheLink
              icon={CircleHelp}
              label={fr.proExpertise.open}
              onPress={() => router.push(`/opportunite/${c.id}/expertise`)}
            />
          </ExampleLock>
        ) : null}
        {/* Demande acceptée devenue chantier : « Client injoignable » se signale d'ici, après
            3 essais depuis MENAO sur 48 heures (lot 117, ADR 0501). */}
        {rights.decisions && !mine ? (
          <ExampleLock locked={example}>
            <FicheLink
              icon={Flag}
              label={fr.proRequestReport.open}
              onPress={() => router.push(`/opportunite/${c.id}/signaler`)}
            />
          </ExampleLock>
        ) : null}
        {status !== "annule" && !example && !mine ? (
          <FicheLink
            icon={Flag}
            label={fr.chantier.report}
            onPress={() => router.push(`/chantier/${id}/signaler`)}
          />
        ) : null}
        {/* Visite encore à venir après l'envoi du devis (F-270) : l'artisan peut l'annuler. */}
        {rights.decisions && data.visitUpcoming && status !== "rdv_planifie" && !example ? (
          <FicheLink
            icon={CalendarX}
            label={t.cancelVisit}
            tone="danger"
            onPress={() =>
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
                      await reload();
                    }),
                },
              ])
            }
          />
        ) : null}
        {cancellable ? (
          <ExampleLock locked={example} note>
            <FicheLink
              icon={CircleX}
              label={t.cancel}
              tone="danger"
              onPress={() => router.push(`/pro-chantier/${id}/annuler`)}
            />
          </ExampleLock>
        ) : null}
      </View>
    </ChantierFrame>
  );
}

const styles = StyleSheet.create({
  links: { gap: spacing(2) },
  visit: { gap: spacing(2) },
});
