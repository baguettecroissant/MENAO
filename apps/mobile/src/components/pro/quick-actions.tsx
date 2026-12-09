import { router, type Href } from "expo-router";
import { artisanDay, teamCan, type TeamPermission } from "@menao/core";
import {
  CalendarDays,
  CalendarPlus,
  Camera,
  ChevronRight,
  FilePen,
  Hand,
  HardHat,
  Mic,
  ReceiptEuro,
  X,
  type LucideIcon,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, ReduceMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fr } from "@/i18n/fr";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";
import { ExampleLock } from "@/components/examples";
import { useExamplesActive } from "@/lib/examples";
import { useTeamPosition } from "@/lib/team";
import { loadUpcomingAgendaItems } from "@/lib/pro-agenda";
import { loadArtisanChantiers } from "@/lib/pro-chantiers";
import { TAG_TONES } from "./fiche-kit";
import { STAGE_TONES } from "./live-kit";

const t = fr.proQuickActions;
const { colors, font, spacing } = theme;

type Action = {
  key: "photo" | "dicter" | "devis" | "depense" | "rdv" | "bloquer";
  icon: LucideIcon;
  /** Teinte de la tuile : couleur de l'étape ou du domaine (lot 101). */
  tone: { fg: string; bg: string };
  href: Href;
  /** Action réservée aux places qui ont ce droit (ADR 0241). */
  team?: TeamPermission;
};

const ACTIONS: Action[] = [
  {
    key: "photo",
    icon: Camera,
    tone: STAGE_TONES.travaux,
    href: { pathname: "/pro-choisir", params: { action: "photo" } },
  },
  {
    key: "dicter",
    icon: Mic,
    tone: STAGE_TONES.visite,
    href: { pathname: "/pro-choisir", params: { action: "dicter" } },
    team: "money",
  },
  {
    key: "devis",
    icon: FilePen,
    tone: STAGE_TONES.devis,
    href: { pathname: "/pro-choisir", params: { action: "devis" } },
    team: "money",
  },
  {
    key: "depense",
    icon: ReceiptEuro,
    tone: STAGE_TONES.signe,
    href: "/pro-depense/nouvelle",
    team: "money",
  },
  {
    key: "rdv",
    icon: CalendarPlus,
    tone: STAGE_TONES.reception,
    href: "/pro-agenda/nouveau",
    team: "agenda",
  },
  {
    key: "bloquer",
    icon: Hand,
    tone: STAGE_TONES.clos,
    href: "/pro-agenda/bloquer",
    team: "agenda",
  },
];

/** Actions qui ont leurs exemples (ADR 0184) : le devis, sur un chantier d'exemple, et l'agenda. */
const EXAMPLE_ACTIONS: readonly Action["key"][] = ["devis", "dicter", "rdv"];

/** Chantier du jour (jour de travaux, sinon démarrage), pour la première tuile. */
function useTodayChantier(open: boolean): { id: string; title: string; place: string } | null {
  const [today, setToday] = useState<{ id: string; title: string; place: string } | null>(null);
  useEffect(() => {
    if (!open) return;
    let active = true;
    const now = new Date();
    void Promise.all([
      loadUpcomingAgendaItems(
        new Date(now.getTime() - 86_400_000),
        new Date(now.getTime() + 86_400_000),
      ),
      loadArtisanChantiers(),
    ]).then(([items, rows]) => {
      if (!active) return;
      const focus = artisanDay(items ?? [], now).focus;
      const row = focus?.chantierId
        ? (rows ?? []).find((r) => r.chantier_id === focus.chantierId)
        : undefined;
      setToday(row ? { id: row.chantier_id, title: row.title, place: row.ville_nom ?? "" } : null);
    });
    return () => {
      active = false;
    };
  }, [open]);
  return today;
}

/**
 * Bouton central (+) de l'artisan (lot 101, F-245, ADR 0443) : « Que voulez-vous faire ? » en six
 * grandes tuiles qui arrivent en cascade ; la photo va d'abord au chantier du jour. Actions
 * existantes seulement, aucun achat d'abonnement (règle 10). En tête, « Mon agenda » ouvre l'agenda,
 * qui n'a pas d'onglet (F-259).
 */
export function QuickActions({ open, onClose }: { open: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  // Exemples (ADR 0184) : seuls le devis (sur un chantier d'exemple) et l'agenda s'ouvrent.
  const example = useExamplesActive();
  const position = useTeamPosition();
  const today = useTodayChantier(open && !example);
  const actions = ACTIONS.filter(({ team }) => !team || !position || teamCan(position, team));
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} aria-label={t.close} role="button" onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing(4) }]}>
        <View style={styles.handle} />
        <View style={styles.head}>
          <Text role="heading" style={styles.title}>
            {t.title}
          </Text>
          <Pressable
            role="button"
            aria-label={t.close}
            hitSlop={6}
            onPress={onClose}
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}
          >
            <X size={18} color={colors.foreground} strokeWidth={2.2} />
          </Pressable>
        </View>
        {/* Sept entrées : le menu défile sur les petits écrans (iPhone SE). */}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <Animated.View
            entering={FadeInDown.springify().damping(16).reduceMotion(ReduceMotion.System)}
          >
            <Tappable
              role="link"
              aria-label={`${t.agenda}, ${t.agendaDetail}`}
              onPress={() => {
                onClose();
                router.push("/pro-agenda");
              }}
              style={styles.agenda}
            >
              <View style={[styles.icon, { backgroundColor: STAGE_TONES.visite.bg }]}>
                <CalendarDays size={20} color={STAGE_TONES.visite.fg} />
              </View>
              <View style={styles.agendaText}>
                <Text style={styles.label}>{t.agenda}</Text>
                <Text style={styles.detail}>{t.agendaDetail}</Text>
              </View>
              <ChevronRight size={18} color={colors["muted-foreground"]} />
            </Tappable>
          </Animated.View>
          {today ? (
            <View style={styles.today}>
              <HardHat size={18} color={STAGE_TONES.travaux.fg} />
              <Text style={styles.todayText} numberOfLines={1}>
                {t.today}
                <Text style={styles.todayStrong}>
                  {[today.title, today.place].filter(Boolean).join(t.at)}
                </Text>
              </Text>
            </View>
          ) : null}
          <View style={styles.grid}>
            {actions.map(({ key, icon: Icon, tone, href }, i) => {
              const label = t.tiles[key];
              const detail =
                key === "photo" && today ? t.tiles.photoToday : t.tiles[`${key}Detail`];
              // Photo du chantier du jour : la prise de vue s'ouvre sur la fiche (F-268, P2-38).
              const target: Href =
                key === "photo" && today
                  ? { pathname: "/pro-chantier/[id]", params: { id: today.id, photo: "1" } }
                  : href;
              return (
                <Animated.View
                  key={key}
                  style={styles.cell}
                  entering={FadeInDown.delay(40 * (i + 1))
                    .springify()
                    .damping(16)
                    .reduceMotion(ReduceMotion.System)}
                >
                  <ExampleLock locked={example && !EXAMPLE_ACTIONS.includes(key)}>
                    <Tappable
                      role="link"
                      aria-label={`${label}, ${detail}`}
                      onPress={() => {
                        onClose();
                        router.push(target);
                      }}
                      style={styles.tile}
                    >
                      <View style={[styles.icon, { backgroundColor: tone.bg }]}>
                        <Icon size={20} color={tone.fg} />
                      </View>
                      <Text style={styles.label}>{label}</Text>
                      <Text style={styles.detail}>{detail}</Text>
                    </Tappable>
                  </ExampleLock>
                </Animated.View>
              );
            })}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: `${colors.foreground}73` },
  sheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    backgroundColor: colors.background,
    paddingHorizontal: spacing(4),
    paddingTop: spacing(2.5),
    gap: spacing(3),
    maxHeight: "94%",
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  scrollContent: { gap: spacing(3) },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors["border-strong"],
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(3),
    paddingTop: spacing(2),
  },
  title: {
    flexShrink: 1,
    fontFamily: font.display,
    fontSize: 24,
    letterSpacing: -0.6,
    color: colors.foreground,
  },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: TAG_TONES.neutral.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.7 },
  today: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    borderRadius: 14,
    backgroundColor: STAGE_TONES.travaux.bg,
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3),
  },
  todayText: { flex: 1, fontFamily: font.regular, fontSize: 14, color: colors.label },
  todayStrong: { fontFamily: font.bold, color: colors.foreground },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing(3), paddingTop: spacing(1) },
  cell: { width: "48%", flexGrow: 1 },
  tile: {
    gap: spacing(2),
    minHeight: 136,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing(4),
  },
  agenda: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing(4),
  },
  agendaText: { flex: 1, gap: spacing(0.5) },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  detail: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
});
