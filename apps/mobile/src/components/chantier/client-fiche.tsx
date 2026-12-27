import {
  APPOINTMENT_DURATION_MINUTES,
  type ChantierStatus,
  type ClientChantierAction,
  remainingTranches,
  type NextIntervention,
  type ScheduleTrancheStatus,
  type ChantierPayments,
} from "@menao/core";
import { router } from "expo-router";
import { MessageCircle, Phone } from "lucide-react-native";
import { useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { AddToCalendar } from "./add-to-calendar";
import { Avatar } from "@/components/avatar";
import {
  CardHeading,
  FicheButton,
  FicheCard,
  FicheRow,
  FicheTag,
  NextStepCard,
} from "@/components/pro/fiche-kit";
import { DayLeaf, RealObject, TODO_OBJECTS } from "@/components/real-object";
import { fr } from "@/i18n/fr";
import { paymentLineDetail, paymentLineLabel } from "@/lib/chantier-payments";
import { formatCents, formatDayAndTime, formatSignedCents } from "@/lib/format";
import { hasDetailedPayments } from "@/lib/retention-view";
import { Body } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.chantier;
const { colors, font, radius, spacing } = theme;

/**
 * Briques de la fiche d'un chantier côté particulier, refonte « Nette » (lot 6, maquette
 * « ClientChantierApp ») : carte « Prochaine étape », carte de l'artisan et
 * « Argent du chantier ». Cartes et boutons repris des fiches de l'artisan (fiche-kit).
 */

/**
 * « Prochaine étape » : action attendue du client (devis à signer, acompte ou solde à payer, avec
 * son bouton), sinon la prochaine intervention (à ajouter au calendrier), sinon pendant les
 * travaux, ce qui viendra ensuite. Rien dans les autres cas (la réception a ses propres blocs).
 */
export function ClientNextStep({
  status,
  action,
  next,
  totalTtcCents,
  chantierId,
  artisan,
  calendar,
}: {
  status: ChantierStatus;
  action: ClientChantierAction | null;
  next: NextIntervention | null;
  totalTtcCents: number | null;
  chantierId: string;
  artisan: string;
  calendar: { title: string; location: string | null };
}) {
  if (action) {
    const start = action.kind === "payer_demarrage";
    const sign = action.kind === "signer_devis";
    const percent =
      start && totalTtcCents && totalTtcCents > 0
        ? Math.round((action.amountCents * 100) / totalTtcCents)
        : null;
    const text = start
      ? percent !== null && fr.startPayment.action(percent)
      : sign
        ? t.action.signText
        : action.kind === "payer_solde"
          ? t.action.payBalanceText
          : t.action.payText;
    const open = () => {
      if (start) router.push(`/chantier/${chantierId}/demarrage`);
      else if (action.kind === "payer_solde") router.push(`/chantier/${chantierId}/solde`);
      else if (sign) router.push(`/devis/${action.quoteId}`);
      else router.push(`/devis/${action.quoteId}/acompte`);
    };
    return (
      // L'objet de l'action (terminal, devis et stylo) l'illustre, comme sur le site (F-444).
      <View style={styles.action}>
        <View style={styles.actionHead}>
          <RealObject name={TODO_OBJECTS[action.kind]} width={64} height={64} />
          <View style={styles.actionTexts}>
            {start ? <Text style={styles.startChip}>{fr.startPayment.chip}</Text> : null}
            <Text role="heading" style={styles.actionTitle}>
              {start ? fr.startPayment.title : sign ? t.action.signTitle : t.action.payTitle}
            </Text>
            {text ? <Text style={styles.actionText}>{text}</Text> : null}
            {sign ? null : <Text style={styles.amount}>{formatCents(action.amountCents)}</Text>}
          </View>
        </View>
        {!start && totalTtcCents !== null ? (
          <FicheRow label={t.dossier.total} value={formatCents(totalTtcCents)} />
        ) : null}
        <FicheButton
          tall
          label={
            start
              ? fr.startPayment.submit(formatCents(action.amountCents))
              : sign
                ? t.action.sign
                : t.action.pay
          }
          onPress={open}
        />
      </View>
    );
  }
  if (next) {
    const { day, time } = formatDayAndTime(next.startsAt);
    return (
      <View style={styles.next}>
        <View style={styles.actionHead}>
          <DayLeaf iso={next.startsAt} width={60} />
          <View style={styles.actionTexts}>
            <Text style={styles.actionText}>{fr.proChantierFiche.nextStep}</Text>
            <Text role="heading" style={styles.actionTitle}>
              {next.kind === "rendez_vous"
                ? t.next.appointmentOn(day, time)
                : t.next.startOn(day, time)}
            </Text>
          </View>
        </View>
        <AddToCalendar
          uid={`${chantierId}-${next.kind}`}
          event={{
            start: new Date(next.startsAt),
            durationMinutes: APPOINTMENT_DURATION_MINUTES,
            summary:
              next.kind === "demarrage"
                ? t.next.startSummary(calendar.title)
                : t.next.summary(calendar.title),
            location: calendar.location,
            description: t.next.description(artisan),
          }}
        />
      </View>
    );
  }
  if (status === "en_cours") {
    return <NextStepCard title={t.fiche.works.title(artisan)} text={t.fiche.works.text} />;
  }
  return null;
}

/**
 * Carte de l'artisan : photo, nom, métier, pastille de vérification (« Assuré et vérifié » quand
 * l'assureur décennal figure sur le devis), puis « Appeler » (numéro communiqué) et « Message ».
 */
export function ArtisanCard({
  name,
  trade,
  photoUrl,
  phone,
  insured,
  onMessage,
}: {
  name: string;
  trade: string | null;
  photoUrl: string | null;
  phone: string | null;
  insured: boolean;
  onMessage: () => void;
}) {
  return (
    <FicheCard padding={4.5} gap={3.5}>
      <View style={styles.artisan} accessible aria-label={t.fiche.artisanLabel(name, trade)}>
        <Avatar url={photoUrl} name={name} size={52} />
        <View style={styles.artisanText}>
          <Text style={styles.artisanName} numberOfLines={2}>
            {name}
          </Text>
          {trade ? <Text style={styles.meta}>{trade}</Text> : null}
          <FicheTag
            text={insured ? t.fiche.insuredVerified : t.fiche.verified}
            tone="success"
            dot
          />
        </View>
      </View>
      <View style={styles.buttons}>
        {phone ? (
          <FicheButton
            label={t.call}
            variant="secondary"
            icon={Phone}
            grow
            onPress={() => Linking.openURL(`tel:${phone}`)}
          />
        ) : null}
        <FicheButton label={fr.messages.button} icon={MessageCircle} grow onPress={onMessage} />
      </View>
    </FicheCard>
  );
}

/**
 * « Argent du chantier » : devis signé, déjà payé, puis ce qui reste à payer tranche par tranche
 * (démarrage, solde), toujours recalculé à partir des paiements (règle 5 : solde = total −
 * acomptes, F-262). Sans devis signé, le texte habituel de l'échéancier. Retenue de garantie
 * (lot 114) : sa ligne à part, avec sa date de libération, sa réserve ou sa demande.
 */
export function ClientMoneyCard({
  money = null,
  totalTtcCents,
  progress,
  tranches,
  beforeReception,
}: {
  /** Argent du chantier lu en base (F-297) : avec des avenants ou des situations, il fait foi. */
  money?: ChantierPayments | null;
  totalTtcCents: number | null;
  progress: { paidCents: number; remainingCents: number } | null;
  /** Échéancier du devis signé, chaque tranche reçue ou non. */
  tranches: readonly ScheduleTrancheStatus[];
  /** Réception pas encore validée : le solde est « après la réception ». */
  beforeReception: boolean;
}) {
  const m = t.fiche.money;
  if (hasDetailedPayments(money)) {
    const tp = fr.proChantierPayments;
    return (
      <FicheCard padding={5} gap={2.5}>
        <CardHeading title={m.title} size={17} />
        <View>
          <FicheRow label={m.signedQuote} value={formatCents(money.quoteTotalCents)} />
          {money.amendmentCount > 0 ? (
            <>
              <FicheRow
                label={tp.amendmentsSigned}
                value={formatSignedCents(money.amendmentsTotalCents)}
              />
              <FicheRow label={tp.chantierTotal} value={formatCents(money.totalCents)} />
            </>
          ) : null}
          {money.collectedCents > 0 ? (
            <FicheRow
              label={m.alreadyPaid}
              value={formatCents(money.collectedCents)}
              tone="success"
            />
          ) : null}
          {money.lines
            .filter((l) => l.state !== "paye" && (l.amountCents > 0 || l.kind === "solde"))
            .map((l) => (
              <FicheRow
                key={l.key}
                label={
                  l.kind === "solde"
                    ? beforeReception
                      ? m.balanceAfter
                      : m.balance
                    : l.kind === "demarrage"
                      ? m.atStart
                      : paymentLineLabel(l)
                }
                value={formatCents(l.amountCents)}
                detail={l.kind === "retenue" ? paymentLineDetail(l, undefined, "client") : null}
              />
            ))}
        </View>
      </FicheCard>
    );
  }
  const paid = tranches.filter((tr) => tr.paidAt !== null);
  // Seul l'acompte est payé : « Acompte payé » ; sinon « Déjà payé ».
  const onlyDeposit = paid.length === 1 && paid[0]?.trigger === "signature";
  const due =
    progress && totalTtcCents !== null
      ? remainingTranches(tranches, totalTtcCents, progress.paidCents)
      : [];
  return (
    <FicheCard padding={5} gap={2.5}>
      <CardHeading title={m.title} size={17} />
      {progress && totalTtcCents !== null ? (
        <View>
          <FicheRow label={m.signedQuote} value={formatCents(totalTtcCents)} />
          {progress.paidCents > 0 ? (
            <FicheRow
              label={onlyDeposit ? m.depositPaid : m.alreadyPaid}
              value={formatCents(progress.paidCents)}
              tone="success"
            />
          ) : null}
          {due.length > 0
            ? due.map((d) => (
                <FicheRow
                  key={d.trigger}
                  label={
                    d.trigger === "demarrage"
                      ? m.atStart
                      : d.trigger === "reception" && beforeReception
                        ? m.balanceAfter
                        : m.balance
                  }
                  value={formatCents(d.amountCents)}
                />
              ))
            : progress.remainingCents > 0 && (
                <FicheRow label={m.remaining} value={formatCents(progress.remainingCents)} />
              )}
        </View>
      ) : (
        <Body muted>{t.dossier.noSchedule}</Body>
      )}
    </FicheCard>
  );
}

/** « Votre description » : la demande du client, repliée à quatre lignes (F-376). */
export function DescriptionCard({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const r = fr.review;
  return (
    <FicheCard padding={5} gap={2.5}>
      <CardHeading title={r.yourText} size={17} />
      <Text style={styles.description} numberOfLines={open ? undefined : 4}>
        {text}
      </Text>
      {text.length > 180 ? (
        <Pressable role="button" hitSlop={8} onPress={() => setOpen(!open)}>
          <Text style={styles.link}>{open ? r.less : r.more}</Text>
        </Pressable>
      ) : null}
    </FicheCard>
  );
}

const styles = StyleSheet.create({
  description: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.label },
  link: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  action: {
    gap: spacing(4),
    padding: spacing(4),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: "rgba(72, 105, 246, 0.45)",
    backgroundColor: colors.surface,
    boxShadow: "0 2px 4px rgba(17, 23, 40, 0.04), 0 10px 24px rgba(17, 23, 40, 0.08)",
  },
  next: {
    gap: spacing(4),
    padding: spacing(4),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  actionHead: { flexDirection: "row", alignItems: "center", gap: spacing(4) },
  actionTexts: { flex: 1, minWidth: 0, gap: spacing(1) },
  actionTitle: { fontFamily: font.display, fontSize: 18, lineHeight: 23, color: colors.foreground },
  actionText: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  startChip: {
    alignSelf: "flex-start",
    overflow: "hidden",
    marginBottom: spacing(0.5),
    borderRadius: 999,
    backgroundColor: colors["primary-soft"],
    paddingHorizontal: spacing(2.5),
    paddingVertical: spacing(1),
    fontFamily: font.semibold,
    fontSize: 12,
    color: colors["primary-strong"],
  },
  amount: {
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.5,
    color: colors.foreground,
  },
  artisan: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  artisanText: { flex: 1, minWidth: 0, gap: 3 },
  artisanName: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  meta: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  buttons: { flexDirection: "row", gap: spacing(2) },
});
