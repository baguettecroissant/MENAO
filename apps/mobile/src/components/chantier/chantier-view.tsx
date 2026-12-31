import {
  CLIENT_CANCELLABLE_STATUSES,
  clientChantierGauge,
  parisToday,
  paymentProgress,
  reviewInvited,
  upcomingIntervention,
  type ChantierStatus,
} from "@menao/core";
import { router } from "expo-router";
import { CalendarDays, CircleCheck, CircleX, ShieldAlert } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { actionOf, addressOf, rehire, tagOf } from "./chantier-card";
import { ChantierQuestion } from "./chantier-question";
import { ClientAmendments } from "./client-amendments";
import { ArtisanCard, ClientMoneyCard, ClientNextStep, DescriptionCard } from "./client-fiche";
import { ClientRetentionCard } from "./client-retention";
import { DocumentsCard } from "./dossier";
import { PhotoRow } from "./photo-row";
import { ReceptionBlocks } from "./reception-blocks";
import { WarrantyCard } from "./warranty-card";
import { ShowcaseAsk } from "./showcase-ask";
import { ClientGauge } from "@/components/client-space-kit";
import { JournalTimeline } from "@/components/journal-timeline";
import { ChantierBanner } from "@/components/pro/chantier-live";
import {
  CardHeading,
  FicheButton,
  FicheCard,
  FicheLink,
  FicheScreen,
  FicheTag,
} from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import type { ChantierDetail } from "@/lib/chantiers";
import { clientRetention } from "@/lib/retention-view";
import { tradeCover } from "@/lib/trade-cover";
import { formatDateNumeric, formatDayAndTime, formatDayMonthShort } from "@/lib/format";
import { Body, LinkText, Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.chantier;
/** Annulation possible par le client : avant tout devis signé (F-12). */
const CANCELLABLE: readonly ChantierStatus[] = CLIENT_CANCELLABLE_STATUSES;
const { colors, font, spacing } = theme;
const STARTED: readonly ChantierStatus[] = [
  "en_cours",
  "travaux_termines",
  "reserves_a_lever",
  "receptionne",
  "cloture",
];
/** Réception validée : le reste à payer n'est plus « après la réception ». */
const RECEIVED: readonly ChantierStatus[] = ["receptionne", "cloture"];

/**
 * Fiche d'un chantier côté client (F-12), refonte « Nette » (lot 6, maquette
 * « ClientChantierApp ») : en tête, la photo du projet ou les outils du métier, l'état, l'adresse et
 * le titre (F-376), puis le prochain rendez-vous, la jauge en 4 étapes (comme la carte, F-239),
 * « Prochaine étape » (action attendue avec son bouton, prochaine intervention, ou réception),
 * carte de l'artisan (« Appeler », « Message »), fil du suivi en grandes photos, « Argent du
 * chantier » (toujours calculé), description, documents et garanties, puis avis, signalement et
 * annulation.
 * Retenue de garantie (lot 114, F-308) : réclamée, elle se paie depuis une carte en tête ; sinon
 * la réserve se signale sous « Argent du chantier ».
 * `retour` : fin de la signature du PV ou d'un paiement (solde, retenue) ; `onChanged` recharge le
 * chantier après une action (et au geste « tirer pour actualiser »).
 */
export function ChantierView({
  detail,
  retour,
  onChanged,
}: {
  detail: ChantierDetail;
  retour?: string;
  onChanged: () => void | Promise<void>;
}) {
  const { c } = detail;
  // En couverture, comme sur le site : la dernière photo du chantier, sinon la scène du métier.
  const cover =
    detail.journal.photos.map((path) => detail.photoUrlByPath[path]).find(Boolean) ?? null;
  const scene = tradeCover(c.trade_label)?.wide ?? null;
  const status = c.status as ChantierStatus;
  // Même jauge en quatre étapes que la carte du chantier (accueil, onglet « Chantiers »).
  const step = clientChantierGauge(status);
  const action = actionOf(c, detail.quoteValidUntil);
  // Jours de travaux posés par l'artisan compris (F-268) : « sur place demain dès 8 h ».
  const next = upcomingIntervention(
    { status, appointmentAt: c.appointment_at, startAt: c.start_at },
    new Date(),
    detail.workSlots,
  );
  // Une action attendue prend la carte « Prochaine étape » : le rendez-vous reste en ligne.
  const nextLine =
    action && next
      ? (() => {
          const { day, time } = formatDayAndTime(next.startsAt);
          return next.kind === "rendez_vous"
            ? t.next.appointmentOn(day, time)
            : next.kind === "travaux"
              ? t.next.workOn(day, time)
              : t.next.startOn(day, time);
        })()
      : null;
  const progress =
    c.quote_total_ttc_cents !== null && c.quote_status === "signe"
      ? paymentProgress(c.quote_total_ttc_cents, detail.payments)
      : null;
  const address = addressOf(c);
  const started =
    status === "en_cours" && c.start_at ? t.fiche.started(formatDayMonthShort(c.start_at)) : null;
  const tag = tagOf(c);
  const retention = clientRetention(detail.retention);
  const retentionCard = retention ? (
    <ClientRetentionCard
      chantierId={c.chantier_id}
      retention={retention}
      company={c.artisan_name}
      processing={retour === "retenue"}
      onPaid={() => {
        // Relue jusqu'à l'enregistrement du paiement (webhook), comme le solde.
        router.setParams({ retour: "retenue" });
        void onChanged();
      }}
      onChanged={onChanged}
    />
  ) : null;

  return (
    // Le bandeau défile avec la fiche et passe sous la barre d'état, comme chez l'artisan.
    <FicheScreen band={<View />} underStatusBar lightStatus onRefresh={async () => onChanged()}>
      <ChantierBanner
        photoUrl={cover ?? (scene ? null : detail.coverUrl)}
        scene={scene}
        trade={c.trade_label}
        seed={c.chantier_id}
        meta={[c.trade_label, address].filter(Boolean).join(" · ")}
        title={c.title}
        tags={<FicheTag text={tag.text} tone={tag.tone} dot />}
        onMessage={null}
        onCall={null}
        onRoute={null}
      />
      {status === "cloture" && c.closed_at ? (
        <View style={styles.row}>
          <CircleCheck size={16} color={colors.success} />
          <Text style={styles.meta}>{t.reception.closed(formatDateNumeric(c.closed_at))}</Text>
        </View>
      ) : null}

      {(nextLine ?? started) ? (
        <View style={styles.row}>
          <CalendarDays size={16} color={colors["primary-strong"]} />
          <Text style={styles.next}>{nextLine ?? started}</Text>
        </View>
      ) : null}
      {step !== null ? (
        <FicheCard padding={4} gap={0}>
          <ClientGauge step={step} />
        </FicheCard>
      ) : null}

      <ClientNextStep
        status={status}
        action={action}
        next={next}
        totalTtcCents={c.quote_total_ttc_cents}
        chantierId={c.chantier_id}
        artisan={c.artisan_name}
        calendar={{ title: c.title, location: address }}
      />
      {/* Retenue réclamée par l'artisan : à payer, en tête comme les autres paiements. */}
      {retention?.claimed ? retentionCard : null}
      {/* Avenant proposé par l'artisan (F-295) : lire, signer ou refuser. */}
      <ClientAmendments
        chantierId={c.chantier_id}
        status={status}
        artisan={c.artisan_name}
        retour={retour}
      />
      <ReceptionBlocks
        detail={detail}
        retour={retour}
        balanceCents={c.balance_cents ?? progress?.remainingCents ?? 0}
        onChanged={onChanged}
      />
      {reviewInvited(status, detail.reviewed) ? (
        <FicheCard gap={3}>
          <CardHeading title={t.reviewInvite.title(c.artisan_name)} size={17} />
          <Body muted>{t.reviewInvite.text(c.artisan_name)}</Body>
          <FicheButton
            tall
            label={t.reviewInvite.cta(c.artisan_name)}
            onPress={() => router.push(`/chantier/${c.chantier_id}/avis`)}
          />
        </FicheCard>
      ) : null}
      {status === "en_litige" || detail.openTicketId ? (
        <View style={styles.dispute}>
          <Notice tone="info">
            {status === "en_litige" ? fr.dispute.ongoing : fr.dispute.pending}
          </Notice>
          {detail.openTicketId ? (
            <LinkText
              label={fr.dispute.follow}
              onPress={() => router.push(`/signalement/${detail.openTicketId}`)}
            />
          ) : null}
        </View>
      ) : null}

      <ShowcaseAsk chantierId={c.chantier_id} status={status} artisan={c.artisan_name} />

      {/* L'assistante de l'artisan répond sur les travaux (F-488), s'il l'a allumée. */}
      <ChantierQuestion chantierId={c.chantier_id} status={status} artisan={c.artisan_name} />

      <ArtisanCard
        name={c.artisan_name}
        trade={c.trade_label}
        photoUrl={detail.avatarUrl}
        phone={c.artisan_phone}
        insured={detail.insurer !== null}
        onMessage={() => router.push(`/conversation/${c.chantier_id}`)}
      />

      {/* Photos prises par l'artisan pendant la visite (F-270, ADR 0466). */}
      {(detail.visitPhotos ?? []).length > 0 ? (
        <FicheCard padding={5} gap={2}>
          <PhotoRow title={t.visitPhotos} urls={detail.visitPhotos ?? []} />
          <Body muted>{t.visitPhotosBy(c.artisan_name)}</Body>
        </FicheCard>
      ) : null}

      <FicheCard padding={5} gap={3}>
        <CardHeading title={t.journal.title} />
        {detail.timeline.length === 0 ? (
          <Body muted>
            {STARTED.includes(status)
              ? t.journal.clientEmpty(c.artisan_name)
              : t.journal.clientWaiting(c.artisan_name)}
          </Body>
        ) : (
          <JournalTimeline
            large
            days={detail.timeline}
            photoUrlByPath={detail.photoUrlByPath}
            // Entrée d'un membre de l'équipe de l'artisan (ADR 0243) : son nom ; sinon l'artisan.
            authorOf={(day) =>
              day.messages.map((m) => detail.journalAuthors[m.id]).find(Boolean) ?? null
            }
          />
        )}
      </FicheCard>

      <ClientMoneyCard
        money={detail.money ?? null}
        totalTtcCents={c.quote_total_ttc_cents}
        progress={progress}
        tranches={detail.tranches}
        beforeReception={!RECEIVED.includes(status)}
      />
      {retention && !retention.claimed ? retentionCard : null}
      {c.description ? <DescriptionCard text={c.description} /> : null}
      <DocumentsCard documents={detail.documents} />
      {c.received_at ? (
        <WarrantyCard
          receivedOn={parisToday(new Date(c.received_at))}
          insurer={detail.insurer}
          attestationChantierId={detail.decennaleAttestation ? c.chantier_id : null}
        />
      ) : null}

      {status === "cloture" ? (
        <FicheButton
          label={t.rehire(c.artisan_name)}
          variant="secondary"
          onPress={() => rehire(c)}
        />
      ) : null}
      <View style={styles.footerLinks}>
        <FicheLink
          icon={ShieldAlert}
          tone="danger"
          label={t.report}
          onPress={() => router.push(`/chantier/${c.chantier_id}/signaler`)}
        />
        {CANCELLABLE.includes(status) ? (
          <FicheLink
            icon={CircleX}
            tone="danger"
            label={fr.clientCancel.chantier.open}
            onPress={() =>
              router.push({
                pathname: "/chantier/[id]/annuler",
                params: { id: c.chantier_id, artisan: c.artisan_name },
              })
            }
          />
        ) : null}
      </View>
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing(1.5) },
  meta: {
    flexShrink: 1,
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  next: { flexShrink: 1, fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  dispute: { gap: spacing(2) },
  footerLinks: { gap: spacing(1), paddingTop: spacing(1) },
});
