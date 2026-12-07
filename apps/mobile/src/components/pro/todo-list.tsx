import type { TodoItem } from "@menao/core";
import { router, type Href } from "expo-router";
import {
  ArrowRight,
  CalendarCheck,
  ChevronRight,
  Clock,
  FileClock,
  FilePen,
  Gift,
  Inbox,
  PartyPopper,
  Star,
  Wallet,
  type LucideIcon,
} from "lucide-react-native";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, ReduceMotion, ZoomIn } from "react-native-reanimated";
import { fr } from "@/i18n/fr";
import { formatDayAndTime } from "@/lib/format";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proDashboard;
const { colors, font, radius, spacing } = theme;

type Tone = "danger" | "warning" | "primary";
type Line = {
  key: string;
  icon: LucideIcon;
  tone: Tone;
  title: string;
  detail: string;
  /** Court texte à droite : temps restant, ou l'action (« Répondre »). */
  accessory: string;
  /** Lecture complète du texte de droite pour VoiceOver (« 5 heures pour répondre »). */
  accessoryLabel?: string;
  /** Petite horloge devant le temps restant. */
  clock?: boolean;
  urgent?: boolean;
  href: Href;
};

const PALETTE: Record<Tone, { bg: string; fg: string }> = {
  danger: { bg: colors["danger-soft"], fg: colors.danger },
  warning: { bg: colors["warning-soft"], fg: colors.warning },
  primary: { bg: colors["primary-soft"], fg: colors["primary-strong"] },
};

/** Ligne affichée pour chaque élément de `artisanTodo` (@menao/core). */
export function line(item: TodoItem): Line {
  switch (item.kind) {
    case "demande":
      return {
        key: `demande-${item.id}`,
        icon: Inbox,
        tone: item.urgent ? "danger" : "primary",
        title: t.todo.demande,
        detail: [item.title, item.place].filter(Boolean).join(" · "),
        accessory: t.todo.hoursLeft(item.hoursLeft),
        accessoryLabel: t.todo.hoursLeftLabel(item.hoursLeft),
        clock: true,
        urgent: item.urgent,
        href: `/opportunite/${item.id}`,
      };
    case "rdv": {
      const { time } = formatDayAndTime(item.at);
      return {
        key: `rdv-${item.appointment}-${item.chantierId}`,
        icon: CalendarCheck,
        tone: "primary",
        title: item.appointment === "visite" ? t.todo.visite(time) : t.todo.demarrage(time),
        detail: [item.title, item.place].filter(Boolean).join(" · "),
        accessory: t.todo.today,
        href: `/pro-chantier/${item.chantierId}`,
      };
    }
    case "devis":
      return {
        key: `devis-${item.chantierId}`,
        icon: FilePen,
        tone: "primary",
        title: t.todo.devis,
        detail: [item.title, item.place].filter(Boolean).join(" · "),
        accessory: t.todo.devisAction,
        href: `/pro-chantier/${item.chantierId}/devis`,
      };
    case "documents":
      return {
        key: "documents",
        icon: FileClock,
        tone: "warning",
        title: t.todo.documents,
        detail: item.types.map((type) => fr.proDossier.documents[type]).join(", "),
        accessory: t.todo.renew,
        href:
          item.types.length === 1
            ? { pathname: "/pro-document", params: { type: item.types[0] } }
            : "/pro-documents",
      };
    case "urssaf":
      return {
        key: "urssaf",
        icon: FileClock,
        tone: "warning",
        title: t.todo.urssaf,
        detail: t.todo.urssafHint,
        accessory: t.todo.add,
        href: { pathname: "/pro-document", params: { type: "urssaf" } },
      };
    case "paiements":
      return {
        key: "paiements",
        icon: Wallet,
        tone: "warning",
        title: t.todo.paiements,
        detail: t.todo.paiementsHint,
        accessory: t.todo.activate,
        href: "/pro-paiements",
      };
    case "avis":
      return {
        key: "avis",
        icon: Star,
        tone: "primary",
        title: t.todo.avis(item.count),
        detail: t.todo.avisHint,
        accessory: t.todo.respond,
        href: "/pro-avis",
      };
    case "cadeau":
      return {
        key: "cadeau",
        icon: Gift,
        tone: "primary",
        title: t.todo.cadeau,
        detail: t.todo.cadeauHint,
        accessory: t.todo.choose,
        href: "/pro-cadeau",
      };
  }
}

/**
 * « À faire maintenant » (ADR 0130) : une liste par urgence, chaque ligne mène à l'action ; quand
 * il ne reste rien, « Tout est à jour » apparaît avec une petite animation.
 */
export function TodoList({ items }: { items: TodoItem[] }) {
  if (items.length === 0) {
    return (
      <Animated.View
        entering={FadeInDown.duration(320).reduceMotion(ReduceMotion.System)}
        style={styles.done}
      >
        <Animated.View
          entering={ZoomIn.delay(120).springify().damping(12).reduceMotion(ReduceMotion.System)}
          style={styles.doneIcon}
        >
          <PartyPopper size={26} color={colors.success} />
        </Animated.View>
        <View style={styles.doneText}>
          <Text style={styles.doneTitle}>{t.allDone}</Text>
          <Text style={styles.doneHint}>{t.allDoneHint}</Text>
        </View>
      </Animated.View>
    );
  }
  return (
    <View style={styles.section}>
      <View style={styles.headingRow}>
        <Text role="heading" style={styles.heading}>
          {t.todoTitle}
        </Text>
        <View style={styles.count} aria-hidden>
          <Text style={styles.countText}>{items.length}</Text>
        </View>
      </View>
      <View style={styles.group}>
        {items.map((item, index) => {
          const l = line(item);
          const palette = PALETTE[l.tone];
          return (
            <Animated.View
              key={l.key}
              entering={FadeInDown.delay(50 * index)
                .duration(280)
                .reduceMotion(ReduceMotion.System)}
            >
              <Tappable
                role="link"
                aria-label={[l.title, l.detail, l.accessoryLabel ?? l.accessory]
                  .filter(Boolean)
                  .join(", ")}
                onPress={() => router.push(l.href)}
                scaleTo={0.985}
                style={[styles.row, index > 0 && styles.rowBorder]}
              >
                <View style={[styles.icon, { backgroundColor: palette.bg }]}>
                  <l.icon size={20} color={palette.fg} />
                </View>
                <View style={styles.texts}>
                  <Text style={styles.title} numberOfLines={1}>
                    {l.title}
                  </Text>
                  {l.detail ? (
                    <Text style={styles.detail} numberOfLines={1}>
                      {l.detail}
                    </Text>
                  ) : null}
                </View>
                <View style={styles.accessoryWrap}>
                  {l.clock ? (
                    <Clock
                      size={13}
                      color={l.urgent ? colors.danger : colors["muted-foreground"]}
                    />
                  ) : null}
                  <Text
                    style={[
                      styles.accessory,
                      l.clock && { color: colors["muted-foreground"] },
                      l.urgent && { color: colors.danger },
                    ]}
                    numberOfLines={1}
                  >
                    {l.accessory}
                  </Text>
                </View>
                <ChevronRight size={20} color={colors["muted-foreground"]} />
              </Tappable>
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}

/** Bouton de chaque carte « À faire » glissée (lot 101). */
const BUTTON_LABEL: Record<TodoItem["kind"], string> = fr.proLiveHome.todoButtons;

/**
 * « À faire » en cartes glissées à l'horizontale (accueil « ma journée », lot 101, ADR 0443) :
 * chaque carte avec son bouton (répondre, relire, renouveler…), la plus urgente en rouge.
 */
export function TodoCarousel({ items }: { items: TodoItem[] }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      snapToInterval={CARD_WIDTH + spacing(3)}
      decelerationRate="fast"
      contentContainerStyle={styles.carousel}
      style={styles.carouselBleed}
    >
      {items.map((item, index) => {
        const l = line(item);
        const palette = PALETTE[l.tone];
        const detail = [l.detail, l.clock ? fr.proLiveHome.left(l.accessory) : null]
          .filter(Boolean)
          .join(" · ");
        return (
          <Animated.View
            key={l.key}
            entering={FadeInDown.delay(60 * index)
              .duration(300)
              .reduceMotion(ReduceMotion.System)}
          >
            <Tappable
              role="link"
              aria-label={[l.title, l.detail, l.accessoryLabel ?? l.accessory]
                .filter(Boolean)
                .join(", ")}
              onPress={() => router.push(l.href)}
              scaleTo={0.98}
              style={[styles.slide, l.urgent && styles.slideUrgent]}
            >
              <View style={[styles.icon, { backgroundColor: palette.bg }]}>
                <l.icon size={20} color={palette.fg} />
              </View>
              <Text style={styles.slideTitle} numberOfLines={2}>
                {l.title}
              </Text>
              <Text style={styles.slideDetail} numberOfLines={2}>
                {detail}
              </Text>
              <View
                style={[
                  styles.slideButton,
                  {
                    backgroundColor:
                      l.tone === "danger"
                        ? colors.danger
                        : l.tone === "warning"
                          ? colors.warning
                          : colors.primary,
                  },
                ]}
              >
                <Text style={styles.slideButtonText}>{BUTTON_LABEL[item.kind]}</Text>
                <ArrowRight size={15} color={colors["primary-foreground"]} />
              </View>
            </Tappable>
          </Animated.View>
        );
      })}
    </ScrollView>
  );
}

const CARD_WIDTH = 252;

const styles = StyleSheet.create({
  carouselBleed: { marginHorizontal: -spacing(4) },
  carousel: { gap: spacing(3), paddingHorizontal: spacing(4), paddingBottom: spacing(1) },
  slide: {
    width: CARD_WIDTH,
    minHeight: 188,
    gap: spacing(2),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing(4),
    boxShadow: "0 1px 3px rgba(17, 23, 40, 0.06)",
  },
  slideUrgent: { borderColor: "#fecaca" },
  slideTitle: { fontFamily: font.bold, fontSize: 16, lineHeight: 21, color: colors.foreground },
  slideDetail: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  slideButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    borderRadius: 999,
    paddingHorizontal: spacing(3.5),
    paddingVertical: spacing(2),
  },
  slideButtonText: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-foreground"] },
  section: { gap: spacing(2.5) },
  // Refonte « Nette » (ADR 0245) : titre en Inter Tight et nombre en pastille bleu nuit.
  headingRow: { flexDirection: "row", alignItems: "center", gap: spacing(2.5) },
  heading: {
    fontFamily: font.display,
    fontSize: 22,
    letterSpacing: -0.5,
    color: colors.foreground,
  },
  count: {
    minWidth: 26,
    borderRadius: radius.pill,
    backgroundColor: colors.foreground,
    paddingHorizontal: spacing(2.25),
    paddingVertical: 2,
    alignItems: "center",
  },
  countText: { fontFamily: font.bold, fontSize: 13, color: colors.surface },
  group: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    minHeight: 72,
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3.5),
    backgroundColor: colors.surface,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  texts: { flex: 1, gap: 2 },
  title: { fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  detail: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  accessoryWrap: { flexDirection: "row", alignItems: "center", gap: 4, maxWidth: "30%" },
  accessory: {
    fontFamily: font.semibold,
    fontSize: 13,
    color: colors["primary-strong"],
  },
  done: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3.5),
    padding: spacing(4),
    borderRadius: radius.card,
    backgroundColor: colors["success-soft"],
  },
  doneIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  doneText: { flex: 1, gap: 2 },
  doneTitle: { fontFamily: font.bold, fontSize: 16, color: colors.success },
  doneHint: { fontFamily: font.regular, fontSize: 13, color: colors.foreground },
});
