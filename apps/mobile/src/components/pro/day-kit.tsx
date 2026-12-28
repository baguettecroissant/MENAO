import {
  levelProgress,
  monthAgainstPrevious,
  type MonitoredDocumentType,
  shortTitle,
} from "@menao/core";
import { router } from "expo-router";
import { Gift, ShieldAlert } from "lucide-react-native";
import { Image, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, ReduceMotion } from "react-native-reanimated";
import { LinearFill } from "@/components/client-space-kit";
import { MonthBars, STAGE_TONES } from "@/components/pro/live-kit";
import { TradeTools } from "@/components/trade-tools";
import { fr } from "@/i18n/fr";
import {
  formatCents,
  formatCentsWhole,
  formatDayAndTime,
  formatDayMonth,
  formatMonthName,
  formatTime,
} from "@/lib/format";
import type { GradeView } from "@/lib/grade";
import type { Dashboard, DayHero, DayItem } from "@/lib/pro-dashboard";
import { Tappable, useCountUp } from "@/ui";
import { theme } from "@/ui/theme";

/**
 * Accueil « ma journée » de l'artisan (lot 101, F-245, ADR 0443) : chantier du jour en photo,
 * frise de la journée, chiffre du mois en barres, alertes qui disent la cause, niveau expliqué.
 */

const t = fr.proLiveHome;
const { colors, font, spacing } = theme;
const cardShadow = "0 1px 3px rgba(17, 23, 40, 0.06)";

/** Titre de section avec un lien à droite (« Agenda », « Tout voir », « Argent »). */
export function LiveSectionHead({
  title,
  count,
  link,
}: {
  title: string;
  count?: number;
  link?: { label: string; onPress: () => void };
}) {
  return (
    <View style={styles.head}>
      <Text role="heading" style={styles.headTitle}>
        {title}
        {count !== undefined ? <Text style={styles.headCount}> {count}</Text> : null}
      </Text>
      {link ? (
        <Tappable role="link" hitSlop={8} onPress={link.onPress}>
          <Text style={styles.headLink}>{link.label}</Text>
        </Tappable>
      ) : null}
    </View>
  );
}

/** Voile sous le titre ; plus fort sur l'enduit clair des outils que sur une photo. */
const VEIL_PHOTO = [
  [0, "#0b1020", 0],
  [0.45, "#0b1020", 0.1],
  [1, "#0b1020", 0.78],
] as const;
const VEIL_TOOLS = [
  [0, "#0b1020", 0],
  [0.32, "#0b1020", 0.08],
  [0.58, "#0b1020", 0.56],
  [1, "#0b1020", 0.82],
] as const;

/** Carte du haut : photo du chantier du jour, sinon prochain rendez-vous ou demande pressée. */
export function DayHeroCard({ hero }: { hero: DayHero }) {
  const photo = hero.kind === "demande" ? hero.request.photoUrl : (hero.photoUrl ?? null);
  const code = hero.kind === "demande" ? hero.request.trade_code : hero.tradeCode;
  const title =
    hero.kind === "demande"
      ? (hero.request.summary && shortTitle(hero.request.summary)) || hero.request.trade_label
      : hero.title;
  const eyebrow =
    hero.kind === "chantier"
      ? t.heroChantier
      : hero.kind === "rdv"
        ? t.heroAppointment
        : t.heroRequest;
  let tag: { text: string; fg: string; bg: string } | null = null;
  let meta = "";
  if (hero.kind === "chantier") {
    meta = [hero.place, hero.client].filter(Boolean).join(" · ");
    if (hero.stage) {
      const tone = STAGE_TONES[hero.stage];
      const label = fr.proLive.stages[hero.stage];
      tag = {
        text: hero.workDay ? t.workDay(label, hero.workDay.index, hero.workDay.count) : label,
        fg: tone.fg,
        bg: colors.surface,
      };
    }
  } else if (hero.kind === "rdv") {
    const { day, time } = formatDayAndTime(hero.startsAt);
    meta = [hero.place, `${day} · ${time}`].filter(Boolean).join(" · ");
    const tone = hero.appointment === "visite" ? STAGE_TONES.visite : STAGE_TONES.signe;
    tag = { text: fr.proAgenda.kinds[hero.appointment], fg: tone.fg, bg: colors.surface };
  } else {
    meta = [hero.request.ville_nom, hero.request.client_first_name].filter(Boolean).join(" · ");
    if (hero.request.urgence) {
      tag = { text: fr.proRequests.urgent, fg: colors.danger, bg: colors.surface };
    }
  }
  const href =
    hero.kind === "demande"
      ? (`/opportunite/${hero.request.request_id}` as const)
      : (`/pro-chantier/${hero.chantierId}` as const);
  const progress =
    hero.kind === "chantier" && hero.workDay ? hero.workDay.index / hero.workDay.count : null;
  return (
    <Tappable
      role="link"
      aria-label={
        hero.kind === "demande" ? t.openRequest(title) : `${eyebrow}. ${t.openChantier(title)}`
      }
      onPress={() => router.push(href)}
      scaleTo={0.985}
      style={styles.hero}
    >
      {photo ? (
        <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        // Sans photo : les outils du métier (F-376).
        <TradeTools
          trade={code}
          seed={hero.kind === "demande" ? hero.request.request_id : hero.chantierId}
          show="cover"
          style={StyleSheet.absoluteFill}
        />
      )}
      <LinearFill stops={photo ? VEIL_PHOTO : VEIL_TOOLS} />
      <View style={styles.heroTop}>
        {tag ? (
          <View style={[styles.heroTag, { backgroundColor: tag.bg }]}>
            <View style={[styles.heroTagDot, { backgroundColor: tag.fg }]} />
            <Text style={[styles.heroTagText, { color: tag.fg }]}>{tag.text}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.heroBottom}>
        <Text style={styles.heroEyebrow}>{eyebrow}</Text>
        <Text style={styles.heroTitle} numberOfLines={2}>
          {title}
        </Text>
        {meta ? (
          <Text style={styles.heroMeta} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
        {progress !== null ? (
          <View style={styles.heroTrack}>
            <View style={[styles.heroFill, { width: `${Math.round(progress * 100)}%` }]} />
          </View>
        ) : null}
      </View>
    </Tappable>
  );
}

const DOT: Record<DayItem["kind"], string> = {
  visite: STAGE_TONES.visite.fg,
  demarrage: STAGE_TONES.signe.fg,
  chantier: STAGE_TONES.travaux.fg,
  creneau: colors["muted-foreground"],
  propose: colors.primary,
  occupe: colors["muted-foreground"],
};

/**
 * « Votre journée » : les éléments du jour dans l'ordre, l'élément commencé marqué « Maintenant »
 * (jamais le suivant, F-268). Le type (Visite, Démarrage, Chantier) précède le lieu : deux lignes
 * d'un même chantier ne se ressemblent plus. `onScene` : sans chantier du jour en photo au-dessus,
 * la journée arrive sur la baie de Nice ; son titre se lit alors dans la carte.
 */
export function DayTimeline({
  items,
  currentId,
  onScene,
}: {
  items: DayItem[];
  currentId: string | null;
  onScene: boolean;
}) {
  const head = (
    <LiveSectionHead
      title={t.dayTitle}
      link={{ label: t.agenda, onPress: () => router.push("/pro-agenda") }}
    />
  );
  return (
    <View style={styles.section}>
      {onScene ? null : head}
      <View style={styles.card}>
        {onScene ? head : null}
        {items.length === 0 ? (
          <Text style={styles.muted}>{t.emptyDay}</Text>
        ) : (
          items.map((item, i) => {
            const color = item.stage ? STAGE_TONES[item.stage].fg : DOT[item.kind];
            const now = item.id === currentId;
            const detail = [item.title ? t.kinds[item.kind] : null, item.place, item.client]
              .filter(Boolean)
              .join(" · ");
            const body = (
              <>
                <Text maxFontSizeMultiplier={1.1} style={styles.dayTime}>
                  {formatTime(item.start)}
                </Text>
                <View style={[styles.dayDot, { backgroundColor: color }]} />
                <View style={styles.dayText}>
                  <View style={styles.dayTitleRow}>
                    <Text style={styles.dayTitle} numberOfLines={1}>
                      {item.title || t.kinds[item.kind]}
                    </Text>
                    {now ? (
                      <View style={styles.nowPill}>
                        <Text style={styles.nowText}>{t.now}</Text>
                      </View>
                    ) : null}
                  </View>
                  {detail ? (
                    <Text style={styles.muted} numberOfLines={2}>
                      {detail}
                    </Text>
                  ) : null}
                </View>
              </>
            );
            return item.chantierId ? (
              <Tappable
                key={item.id}
                role="link"
                onPress={() => router.push(`/pro-chantier/${item.chantierId}`)}
                style={[styles.dayRow, i > 0 && styles.dayRowGap]}
              >
                {body}
              </Tappable>
            ) : (
              <View key={item.id} style={[styles.dayRow, i > 0 && styles.dayRowGap]}>
                {body}
              </View>
            );
          })
        )}
      </View>
    </View>
  );
}

/**
 * Chiffre du mois : montant qui défile à l'ouverture, barre face au mois précédent entier, barres
 * des derniers mois, puis à venir et à réclamer.
 */
export function MonthMoneyCard({
  data,
  upcomingCents,
  toCollectCents,
}: {
  data: Pick<Dashboard, "revenue" | "bars" | "previousMonthCents">;
  upcomingCents: number;
  toCollectCents: number;
}) {
  const shown = useCountUp(data.revenue.cents, 900);
  const current = data.bars.find((b) => b.current)?.month;
  const month = current ? formatMonthName(current) : "";
  const previousName = formatMonthName(data.revenue.previousMonth);
  const against = monthAgainstPrevious(data.revenue.cents, data.previousMonthCents);
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.cardLabel}>{t.moneyTitle(month)}</Text>
        <Tappable role="link" hitSlop={8} onPress={() => router.push("/pro/argent")}>
          <Text style={styles.headLink}>{t.money}</Text>
        </Tappable>
      </View>
      <Text style={styles.bigAmount} aria-label={formatCents(data.revenue.cents)}>
        {formatCents(shown)}
      </Text>
      {against ? (
        <View style={styles.againstBox}>
          <View style={styles.againstTrack}>
            <View style={[styles.againstFill, { width: `${Math.min(100, against.percent)}%` }]}>
              <LinearFill
                horizontal
                stops={[
                  [0, colors.primary],
                  [1, colors.success],
                ]}
              />
            </View>
          </View>
          <Text style={[styles.againstText, against.kind === "depasse" && styles.success]}>
            {against.kind === "depasse"
              ? t.against.depasse(previousName, formatCents(data.previousMonthCents))
              : t.against.en_cours(against.percent, previousName)}
          </Text>
        </View>
      ) : null}
      {data.bars.length > 1 ? <MonthBars bars={data.bars} /> : null}
      <View style={styles.split}>
        <View style={styles.splitCell}>
          <Text style={styles.muted}>{t.upcoming}</Text>
          <Text style={styles.midAmount}>{formatCentsWhole(upcomingCents)}</Text>
        </View>
        <View style={styles.splitCell}>
          <Text style={styles.muted}>{t.toCollect}</Text>
          <Text style={styles.midAmount}>{formatCentsWhole(toCollectCents)}</Text>
        </View>
      </View>
    </View>
  );
}

/** Alerte d'un document à renouveler : la cause, la date, le geste à faire. */
export function DocumentAlert({
  type,
  dateFin,
  daysLeft,
}: {
  type: MonitoredDocumentType;
  dateFin: string;
  daysLeft: number;
}) {
  const name = t.documentNames[type];
  const expired = daysLeft < 0;
  const insurance = type === "decennale" || type === "rc_pro";
  return (
    <View style={[styles.alert, expired && styles.alertDanger]}>
      <View style={styles.alertTitleRow}>
        <ShieldAlert size={18} color={expired ? colors.danger : "#ea580c"} />
        <Text style={[styles.alertTitle, expired && { color: colors.danger }]}>
          {t.documentAlert(name, daysLeft)}
        </Text>
      </View>
      <Text style={styles.alertText}>
        {t.documentAlertText(formatDayMonth(`${dateFin}T12:00:00Z`), expired)}
      </Text>
      <View style={styles.alertActions}>
        <Tappable
          role="button"
          onPress={() => router.push({ pathname: "/pro-document", params: { type } })}
          style={[styles.alertButton, expired && { backgroundColor: colors.danger }]}
        >
          <Text style={styles.alertButtonText}>{t.documentAction}</Text>
        </Tappable>
        {insurance ? (
          <Tappable
            role="link"
            hitSlop={8}
            onPress={() => router.push({ pathname: "/pro-assureur", params: { type } })}
          >
            <Text style={styles.alertLink}>{t.insurerMessage}</Text>
          </Tappable>
        ) : null}
      </View>
    </View>
  );
}

/** Niveau expliqué : niveau, points, palier suivant et sa récompense. */
export function LevelCard({ grade }: { grade: GradeView }) {
  const { current, next, progress } = levelProgress(grade.levels, grade.xp);
  const level = current?.level ?? 1;
  return (
    <Tappable
      role="link"
      onPress={() => router.push("/pro-grade")}
      scaleTo={0.985}
      style={styles.card}
    >
      <View style={styles.levelRow}>
        <View style={styles.levelBadge}>
          <LinearFill
            stops={[
              [0, "#fcd34d"],
              [1, "#f59e0b"],
            ]}
          />
          <Text style={styles.levelNumber}>{level}</Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.cardTitle}>{t.level(level, grade.xp)}</Text>
          <Text style={styles.muted}>
            {next ? t.toNext(next.xpMin - grade.xp, next.level) : t.maxLevel}
          </Text>
        </View>
      </View>
      <View style={styles.levelTrack}>
        <View style={[styles.levelFill, { width: `${Math.round(progress * 100)}%` }]} />
      </View>
      {next?.reward ? (
        <View style={styles.rewardRow}>
          <Gift size={16} color="#b45309" />
          <Text style={[styles.muted, styles.flex]}>{t.reward(next.level, next.reward)}</Text>
        </View>
      ) : null}
    </Tappable>
  );
}

/** Dernier avis sans réponse, avec sa note dans un anneau. */
export function ReviewCard({ review }: { review: NonNullable<Dashboard["latestReview"]> }) {
  return (
    <View style={[styles.card, styles.reviewRow]}>
      <View style={styles.reviewScore} aria-label={t.reviewScore(review.score)}>
        <Text style={styles.reviewScoreText}>{review.score}</Text>
      </View>
      <View style={styles.flex}>
        <Text style={styles.cardTitle}>{t.review(review.authorName)}</Text>
        {review.comment ? (
          <Text style={styles.reviewText} numberOfLines={3}>
            « {review.comment} »
          </Text>
        ) : null}
        <Tappable role="link" hitSlop={8} onPress={() => router.push("/pro-avis")}>
          <Text style={styles.headLink}>{t.respond}</Text>
        </Tappable>
      </View>
    </View>
  );
}

/** Apparition en cascade des blocs de l'accueil. */
export function Cascade({ index, children }: { index: number; children: React.ReactNode }) {
  return (
    <Animated.View
      entering={FadeInDown.delay(60 * index)
        .duration(320)
        .reduceMotion(ReduceMotion.System)}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: spacing(3) },
  head: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing(3),
  },
  headTitle: {
    flexShrink: 1,
    fontFamily: font.display,
    fontSize: 21,
    letterSpacing: -0.5,
    color: colors.foreground,
  },
  headCount: { color: colors["muted-foreground"], fontFamily: font.display },
  headLink: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  card: {
    gap: spacing(3),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing(4.5),
    boxShadow: cardShadow,
  },
  cardLabel: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  cardTitle: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  muted: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  success: { color: colors.success },
  hero: {
    height: 236,
    overflow: "hidden",
    borderRadius: 24,
    backgroundColor: colors.foreground,
    justifyContent: "space-between",
    boxShadow: "0 10px 30px rgba(17, 23, 40, 0.18)",
  },
  heroTop: { flexDirection: "row", padding: spacing(3.5) },
  heroTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  heroTagDot: { width: 7, height: 7, borderRadius: 4 },
  heroTagText: { fontFamily: font.semibold, fontSize: 12 },
  heroBottom: { gap: 4, padding: spacing(4.5) },
  heroEyebrow: { fontFamily: font.medium, fontSize: 13, color: "rgba(255,255,255,0.85)" },
  heroTitle: {
    fontFamily: font.display,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: -0.6,
    color: "#ffffff",
  },
  heroMeta: { fontFamily: font.medium, fontSize: 14, color: "rgba(255,255,255,0.92)" },
  heroTrack: {
    marginTop: spacing(2),
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.3)",
    overflow: "hidden",
  },
  heroFill: { height: 4, borderRadius: 2, backgroundColor: "#ffffff" },
  dayRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing(3) },
  dayRowGap: { marginTop: spacing(3.5) },
  dayTime: {
    width: 48,
    fontFamily: font.semibold,
    fontSize: 14,
    lineHeight: 22,
    color: colors["muted-foreground"],
  },
  dayDot: { width: 12, height: 12, borderRadius: 6, marginTop: 5 },
  dayText: { flex: 1, gap: 2 },
  dayTitleRow: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  dayTitle: {
    flexShrink: 1,
    fontFamily: font.bold,
    fontSize: 15,
    lineHeight: 22,
    color: colors.foreground,
  },
  nowPill: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    backgroundColor: STAGE_TONES.travaux.bg,
  },
  nowText: { fontFamily: font.semibold, fontSize: 12, color: STAGE_TONES.travaux.fg },
  bigAmount: {
    fontFamily: font.display,
    fontSize: 38,
    letterSpacing: -1.2,
    color: colors.foreground,
    fontVariant: ["tabular-nums"],
  },
  againstBox: { gap: spacing(2) },
  againstTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors["primary-soft"],
    overflow: "hidden",
  },
  againstFill: { height: 6, borderRadius: 3, overflow: "hidden" },
  againstText: { fontFamily: font.semibold, fontSize: 13, color: colors["muted-foreground"] },
  split: {
    flexDirection: "row",
    gap: spacing(4),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing(3),
  },
  splitCell: { flex: 1, gap: 2 },
  midAmount: { fontFamily: font.display, fontSize: 22, color: colors.foreground },
  alert: {
    gap: spacing(2.5),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#fed7aa",
    backgroundColor: "#fff7ed",
    padding: spacing(4.5),
  },
  alertDanger: { borderColor: "#fecaca", backgroundColor: colors["danger-soft"] },
  alertTitleRow: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  alertTitle: { flex: 1, fontFamily: font.bold, fontSize: 16, color: "#c2410c" },
  alertText: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  alertActions: { flexDirection: "row", alignItems: "center", gap: spacing(4) },
  alertButton: {
    borderRadius: 999,
    paddingHorizontal: spacing(4.5),
    paddingVertical: spacing(2.5),
    backgroundColor: "#ea580c",
  },
  alertButtonText: { fontFamily: font.semibold, fontSize: 14, color: "#ffffff" },
  alertLink: { fontFamily: font.semibold, fontSize: 14, color: colors.label },
  levelRow: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  levelBadge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  levelNumber: { fontFamily: font.display, fontSize: 24, color: "#ffffff" },
  levelTrack: { height: 6, borderRadius: 3, backgroundColor: "#fdf0c8", overflow: "hidden" },
  levelFill: { height: 6, borderRadius: 3, backgroundColor: "#f59e0b" },
  rewardRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing(2) },
  reviewRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing(3) },
  reviewScore: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 4,
    borderColor: colors.success,
    alignItems: "center",
    justifyContent: "center",
  },
  reviewScoreText: { fontFamily: font.bold, fontSize: 15, color: colors.success },
  reviewText: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
});
