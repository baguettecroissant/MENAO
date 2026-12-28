import { router, useNavigation } from "expo-router";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  type LucideIcon,
} from "lucide-react-native";
import { useCallback, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { BlueWash } from "@/components/client-space-kit";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { goBack } from "@/lib/navigation";
import type { SaveStatus } from "@/lib/use-auto-save";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";
import { useScreenEdges } from "@/ui/top-edge";
import { PREVIEW_FAB_SPACE, PreviewFab } from "./quote-preview";

/**
 * Briques de « Mes réglages de devis » (lot 116, F-307, maquette « Sur téléphone ») : écran à
 * retour écrit (« ‹ Argent », « ‹ Réglages de devis »), état de l'enregistrement automatique,
 * carte d'un bloc, sections sur le fond crème, choix en grille ou en segments, options repliées.
 */

const t = fr.proQuoteSettings;
const { colors, font, radius, spacing } = theme;

/** Route de la liste des blocs : un bloc ouvert depuis elle y revient, sinon il l'ouvre. */
const LIST_ROUTE = "pro-reglages-devis/index";

/** Retour d'un bloc vers « Réglages de devis » (lien direct vers un bloc compris). */
export function useBackToSettings(): () => void {
  const navigation = useNavigation();
  return useCallback(() => {
    const state = navigation.getState();
    const previous = state ? state.routes[state.index - 1] : undefined;
    if (previous?.name === LIST_ROUTE) router.back();
    else router.replace("/pro-reglages-devis");
  }, [navigation]);
}

/**
 * Formulaire d'un bloc : il suit les réglages relus (données gardées puis rafraîchies) tant qu'on
 * n'y a pas touché, puis garde la saisie en cours. `source` résume les réglages du bloc.
 */
export function useFormKey(source: string): readonly [string, () => void] {
  const [frozen, setFrozen] = useState<string | null>(null);
  const touch = useCallback(() => setFrozen((current) => current ?? source), [source]);
  return [frozen ?? source, touch] as const;
}

/** « Enregistrement… », « Enregistré » ou « Non enregistré », lu par les lecteurs d'écran. */
export function SaveBadge({ status }: { status: SaveStatus }) {
  if (status === "idle") return null;
  return (
    <View style={styles.badge} aria-live="polite">
      {status === "saving" ? (
        <ActivityIndicator size="small" color={colors["muted-foreground"]} />
      ) : status === "saved" ? (
        <Check size={15} color={colors.success} strokeWidth={2.6} />
      ) : null}
      <Text
        style={[
          styles.badgeText,
          status === "saved" && styles.badgeSaved,
          status === "error" && styles.badgeError,
        ]}
      >
        {t.status[status]}
      </Text>
    </View>
  );
}

/**
 * Écran des réglages : retour écrit en petit, grand titre, état de l'enregistrement, contenu sur
 * le fond crème ; `onPreview` pose le bouton flottant « Voir l'aperçu » en bas.
 */
export function SettingsScreen({
  back,
  onBack = goBack,
  title,
  status = "idle",
  onRefresh,
  onPreview,
  children,
  overlay,
}: {
  back: string;
  onBack?: () => void;
  title: string;
  status?: SaveStatus;
  onRefresh?: () => Promise<unknown>;
  onPreview?: () => void;
  children: ReactNode;
  /** Aperçu plein écran (fenêtre par-dessus l'écran). */
  overlay?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const edges = useScreenEdges();
  const [refreshing, setRefreshing] = useState(false);
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      <BlueWash />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingBottom:
              insets.bottom + (onPreview ? PREVIEW_FAB_SPACE + spacing(4) : spacing(10)),
          },
        ]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        refreshControl={
          onRefresh ? (
            <RefreshControlBridge
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                try {
                  await onRefresh();
                } finally {
                  setRefreshing(false);
                }
              }}
            />
          ) : undefined
        }
      >
        <View style={styles.topRow}>
          <Pressable
            role="button"
            aria-label={`${fr.nav.back} : ${back}`}
            onPress={onBack}
            hitSlop={8}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          >
            <ChevronLeft size={20} color={colors["muted-foreground"]} strokeWidth={2.4} />
            <Text style={styles.backText}>{back}</Text>
          </Pressable>
          <SaveBadge status={status} />
        </View>
        <Text role="heading" style={styles.title}>
          {title}
        </Text>
        {children}
      </ScrollView>
      {onPreview ? <PreviewFab onPress={onPreview} /> : null}
      {overlay}
    </SafeAreaView>
  );
}

/** Tirer pour actualiser, aux couleurs de l'application. */
function RefreshControlBridge(props: { refreshing: boolean; onRefresh: () => void }) {
  return (
    <RefreshControl
      {...props}
      tintColor={colors.primary}
      colors={[colors.primary]}
      accessibilityLabel={fr.nav.refreshing}
    />
  );
}

/** Teintes des carrés d'icône des blocs (maquette : vert, bleu, violet). */
const BLOCK_TONES = {
  success: { bg: colors["success-soft"], fg: colors.success },
  primary: { bg: colors["primary-soft"], fg: colors["primary-strong"] },
  violet: { bg: colors["violet-soft"], fg: colors.violet },
} as const;

/** Carte d'un bloc de la liste : icône, nom, résumé des réglages et chevron. */
export function BlockCard({
  icon: Icon,
  tone,
  title,
  summary,
  onPress,
}: {
  icon: LucideIcon;
  tone: keyof typeof BLOCK_TONES;
  title: string;
  summary: string;
  onPress: () => void;
}) {
  const c = BLOCK_TONES[tone];
  return (
    <Tappable
      role="button"
      aria-label={t.openBlock(title, summary)}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      scaleTo={0.98}
      style={styles.block}
    >
      <View style={[styles.blockIcon, { backgroundColor: c.bg }]}>
        <Icon size={20} color={c.fg} strokeWidth={2.2} />
      </View>
      <View style={styles.blockText}>
        <Text style={styles.blockTitle}>{title}</Text>
        <Text style={styles.blockSummary}>{summary}</Text>
      </View>
      <ChevronRight size={20} color={colors["subtle-foreground"]} />
    </Tappable>
  );
}

/** Section d'un bloc, sur le fond crème : titre, précision à droite, contenu. */
export function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text role="heading" style={styles.sectionTitle}>
          {title}
        </Text>
        {aside ? <Text style={styles.sectionAside}>{aside}</Text> : null}
      </View>
      {children}
    </View>
  );
}

/** Texte d'aide ou erreur sous un réglage. */
export function Hint({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <Text style={error ? styles.error : styles.hint}>{children}</Text>;
}

/** « Plus d'options : … » : options rarement changées, repliées par défaut. */
export function MoreOptions({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const Icon = open ? ChevronUp : ChevronDown;
  return (
    <View style={styles.more}>
      <Pressable
        role="button"
        aria-expanded={open}
        onPress={() => {
          haptic.select();
          setOpen((v) => !v);
        }}
        style={({ pressed }) => [styles.moreButton, pressed && styles.pressedText]}
      >
        <Text style={styles.moreText}>{open ? t.less : t.more(label)}</Text>
        <Icon size={18} color={colors["primary-strong"]} strokeWidth={2.4} />
      </Pressable>
      {open ? <View style={styles.moreBody}>{children}</View> : null}
    </View>
  );
}

/** Grille 2 × 2 de la TVA proposée : taux en gros, usage dessous ; choisi en bleu nuit. */
export function ChoiceGrid<V extends string | number | null>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: V; title: string; hint: string }[];
  value: V;
  onChange: (value: V) => void;
}) {
  return (
    <View role="radiogroup" aria-label={label} style={styles.grid}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            role="radio"
            aria-checked={on}
            aria-label={`${option.title}, ${option.hint}`}
            onPress={() => {
              if (on) return;
              haptic.select();
              onChange(option.value);
            }}
            style={({ pressed }) => [
              styles.gridCell,
              on && styles.gridCellOn,
              pressed && !on && styles.pressed,
            ]}
          >
            <Text style={[styles.gridTitle, on && styles.textOn]}>{option.title}</Text>
            <Text style={[styles.gridHint, on && styles.gridHintOn]}>{option.hint}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Segments sur fond grège, le choisi en bleu nuit (validité, délai de relance). */
export function Segments<V extends string | number>({
  label,
  options,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  options: readonly { value: V; title: string; label?: string }[];
  value: V;
  onChange: (value: V) => void;
  disabled?: boolean;
}) {
  return (
    <View
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled}
      style={[styles.segments, disabled && styles.disabled]}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            role="radio"
            aria-checked={on}
            aria-label={option.label ?? option.title}
            disabled={disabled}
            onPress={() => {
              if (on) return;
              haptic.select();
              onChange(option.value);
            }}
            style={[styles.segment, on && styles.segmentOn]}
          >
            <Text
              style={[styles.segmentText, on && styles.textOn]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {option.title}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Carte blanche d'un groupe de réglages (relances, logo). */
export function SettingsCard({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing(4), paddingTop: spacing(1), gap: spacing(5) },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(2),
    marginBottom: -spacing(4),
  },
  back: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    minHeight: theme.touchTarget,
    marginLeft: -spacing(1.5),
    paddingRight: spacing(2),
    paddingLeft: spacing(0.5),
    borderRadius: radius.pill,
  },
  backText: { fontFamily: font.semibold, fontSize: 15, color: colors["muted-foreground"] },
  pressed: { backgroundColor: colors["primary-soft"] },
  pressedText: { opacity: 0.6 },
  title: {
    fontFamily: font.display,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.4,
    color: colors.foreground,
    marginBottom: -spacing(1),
  },
  badge: { flexDirection: "row", alignItems: "center", gap: spacing(1.5) },
  badgeText: { fontFamily: font.semibold, fontSize: 13, color: colors["muted-foreground"] },
  badgeSaved: { color: colors.success },
  badgeError: { color: colors.danger },
  block: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3.5),
    padding: spacing(3.5),
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  blockIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  blockText: { flex: 1, gap: 3 },
  blockTitle: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  blockSummary: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  section: { gap: spacing(3) },
  sectionHead: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    columnGap: spacing(3),
    rowGap: 2,
  },
  sectionTitle: { fontFamily: font.bold, fontSize: 17, color: colors.foreground },
  sectionAside: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  hint: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  error: { fontFamily: font.medium, fontSize: 13, lineHeight: 18, color: colors.danger },
  more: { gap: spacing(3) },
  moreButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    minHeight: theme.touchTarget,
  },
  moreText: {
    flexShrink: 1,
    fontFamily: font.semibold,
    fontSize: 14.5,
    color: colors["primary-strong"],
  },
  moreBody: { gap: spacing(4) },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2.5) },
  gridCell: {
    flexBasis: "47%",
    flexGrow: 1,
    gap: 2,
    paddingVertical: spacing(3),
    paddingHorizontal: spacing(3.5),
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  gridCellOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  gridTitle: { fontFamily: font.bold, fontSize: 18, color: colors.foreground },
  gridHint: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  gridHintOn: { color: "#c7cbe0" },
  textOn: { color: colors["primary-foreground"] },
  segments: {
    flexDirection: "row",
    gap: spacing(1),
    padding: spacing(1),
    borderRadius: 14,
    backgroundColor: "#f1efe9",
  },
  segment: {
    flex: 1,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing(1.5),
    borderRadius: 10,
  },
  segmentOn: { backgroundColor: colors.ink },
  segmentText: { fontFamily: font.semibold, fontSize: 14, color: colors.label },
  disabled: { opacity: 0.45 },
  card: {
    gap: spacing(3.5),
    padding: spacing(4),
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
