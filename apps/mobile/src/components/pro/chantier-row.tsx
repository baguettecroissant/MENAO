import {
  ARTISAN_STAGES,
  artisanStageIndex,
  chantierNext,
  isExampleId,
  type ChantierStatus,
} from "@menao/core";
import { CalendarDays, Clock } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ExampleBadge } from "@/components/examples";
import { FicheTag, TAG_TONES, type FicheTone } from "@/components/pro/fiche-kit";
import { STAGE_TONES, StageBars, StageTag, Thumb, stageOf } from "@/components/pro/live-kit";
import { fr } from "@/i18n/fr";
import { formatDayMonthShort, formatTime } from "@/lib/format";
import { prefetchChantier } from "@/lib/prefetch";
import type { ArtisanChantierRow } from "@/lib/pro-chantiers";
import { theme } from "@/ui/theme";

const t = fr.proChantiers;
const tl = fr.proLiveChantiers;
const { colors, font, spacing } = theme;

/**
 * Couleur de l'état, d'après les maquettes « Nette » (lot 3) et comme sur le site : bleu avant la
 * signature, orange quand l'acompte est attendu, vert pendant les travaux, gris une fois terminé.
 */
export function chantierTone(status: ChantierStatus): FicheTone {
  switch (status) {
    case "demande_envoyee":
    case "rdv_planifie":
    case "devis_envoye":
    case "devis_en_revision":
      return "primary";
    case "devis_signe":
      return "warning";
    case "en_litige":
      return "danger";
    case "cloture":
    case "annule":
    case "devis_refuse":
      return "neutral";
    default:
      return "success";
  }
}

/** Prochaine étape : rendez-vous ou démarrage daté, sinon un libellé court selon l'état. */
function nextStep(r: ArtisanChantierRow, status: ChantierStatus) {
  // Date à venir, devis à envoyer une fois la visite passée, ou l'attendu (@menao/core).
  const next = chantierNext({
    status,
    appointment_at: r.appointment_at,
    start_at: r.start_at,
    works_end_at: r.works_end_at,
  });
  if (next.kind === "devis_a_envoyer") return { text: t.quoteToSend, dated: false };
  if (!next.at) return { text: t.next[status], dated: false };
  if (next.kind === "travaux") {
    return { text: t.worksUntil(formatDayMonthShort(next.at)), dated: true };
  }
  const day = formatDayMonthShort(next.at);
  const time = formatTime(next.at);
  return {
    text: next.kind === "rdv" ? t.appointmentOn(day, time) : t.startOn(day, time),
    dated: true,
  };
}

/**
 * Chantier de l'artisan dans une liste, espace artisan « vivant » (lot 101, ADR 0443) : carte au
 * liseré de la couleur de l'étape, vignette (dernière photo du journal, sinon la tuile du métier),
 * étape en couleur et « Étape 4 sur 6 », titre, ville et client, frise compacte et prochaine
 * action. Hors des six étapes (annulé, refusé, litige) : la pastille d'état, sans frise.
 */
export function ChantierListRow({
  row: r,
  onPress,
}: {
  row: ArtisanChantierRow;
  onPress: () => void;
}) {
  const status = r.status as ChantierStatus;
  const stageIndex = artisanStageIndex(status);
  const stage = stageIndex === null ? null : ARTISAN_STAGES[stageIndex]!;
  const tone = chantierTone(status);
  const accent = stage ? STAGE_TONES[stage].fg : TAG_TONES[tone].fg;
  const client = [r.client_first_name, r.client_last_name].filter(Boolean).join(" ");
  const place = [r.ville_nom || r.code_postal, client].filter(Boolean).join(" · ");
  const next = nextStep(r, status);
  const NextIcon = next.dated ? CalendarDays : Clock;
  return (
    <Pressable
      role="link"
      aria-label={[
        stage && stageIndex !== null
          ? tl.rowSpoken(fr.proLive.stages[stage], stageOf(stageIndex))
          : t.status[status],
        r.title,
        place,
        next.text,
      ]
        .filter(Boolean)
        .join(", ")}
      onPressIn={() => prefetchChantier(r.chantier_id, r.title, place)}
      onPress={onPress}
      style={({ pressed }) => [styles.card, { borderLeftColor: accent }, pressed && styles.pressed]}
    >
      <Thumb url={r.photoUrl} code={r.trade_code} seed={r.chantier_id} radius={12} />
      <View style={styles.texts}>
        <View style={styles.top}>
          {stage ? (
            <StageTag stage={stage} status={status} />
          ) : (
            <FicheTag text={t.status[status]} tone={tone} dot />
          )}
          {stageIndex !== null ? <Text style={styles.step}>{stageOf(stageIndex)}</Text> : null}
        </View>
        <Text style={styles.title}>{r.title}</Text>
        {place ? (
          <Text style={styles.meta} numberOfLines={1}>
            {place}
          </Text>
        ) : null}
        {stageIndex !== null ? <StageBars index={stageIndex} style={styles.bars} /> : null}
        <View style={styles.next}>
          <NextIcon size={14} color={colors.label} />
          <Text style={styles.nextText}>{next.text}</Text>
        </View>
        {isExampleId(r.chantier_id) ? (
          <View style={styles.badge}>
            <ExampleBadge />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing(3),
    borderRadius: 18,
    borderWidth: 1,
    borderLeftWidth: 4,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing(3.5),
    boxShadow: "0 1px 3px rgba(17, 23, 40, 0.06)",
  },
  pressed: { backgroundColor: colors.background },
  texts: { flex: 1, minWidth: 0, gap: 4 },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(2),
  },
  step: { fontFamily: font.medium, fontSize: 12, color: colors["muted-foreground"] },
  title: { fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: colors.foreground },
  meta: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  bars: { marginTop: spacing(1) },
  badge: { marginTop: spacing(1), alignItems: "flex-start" },
  next: { flexDirection: "row", alignItems: "center", gap: 7, marginTop: 2 },
  nextText: { flexShrink: 1, fontFamily: font.semibold, fontSize: 13, color: colors.label },
});
