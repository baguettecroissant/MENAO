import { Check, CircleAlert, CircleCheck, Info, type LucideIcon } from "lucide-react-native";
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
  type TextInputProps,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { BlueWash } from "@/components/client-space-kit";
import { DeskFrame, deskStyles, useDesk, useDeskTop } from "@/components/scene/desk";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { useScreenEdges, useUnderTopBar } from "./top-edge";
import { FramedInput } from "./framed-input";
import { KeyboardShift } from "./keyboard";
import { Skeleton, Tappable } from "./motion";
import { FirstErrorContext, useErrorReveal, useRevealScroll } from "./reveal";
import { theme } from "./theme";

export { Skeleton, Tappable, useCountUp, useReveal } from "./motion";
export { celebrate, SuccessHost } from "./success";
export { toast, ToastHost, UNDO_DELAY_MS } from "./toast";

const { colors, radius, font, spacing } = theme;

// Accessibilité : props « role » et « aria-* », comprises à la fois par React Native (iOS, Android)
// et par react-native-web (les anciennes props accessibilityState… ne sont plus lues sur le web).

/**
 * Écran défilant sur le fond crème, dans les marges sûres du téléphone. `header` reste fixé en
 * haut (barre de retour des écrans ouverts par-dessus les onglets) ; `band` le remplace par le
 * bandeau bleu des maquettes, qui couvre aussi la barre d'état.
 */
export type ScreenScrollMetrics = { offset: number; viewport: number; content: number };
export type ScreenScrollSource = "scroll" | "layout" | "content";
export type ScreenScroll = {
  ref: RefObject<ScrollViewInstance | null>;
  onMetrics: (metrics: ScreenScrollMetrics, source: ScreenScrollSource) => void;
};

export function Screen({
  children,
  centered = false,
  header,
  band,
  footer,
  onRefresh,
  scroll,
  page,
  voile = true,
}: {
  children: ReactNode;
  centered?: boolean;
  header?: ReactNode;
  /** Bandeau bleu en haut de l'écran (`HeaderBand`), bord à bord. */
  band?: ReactNode;
  /** Bas d'écran fixe (bouton d'action principal), au-dessus de la marge du bas du téléphone. */
  footer?: ReactNode;
  /** « Tirer pour actualiser » : recharge les données de l'écran. */
  onRefresh?: () => Promise<unknown>;
  /**
   * Suivi du défilement (charte lue partie par partie, ADR 0374) : la position, la hauteur visible
   * et celle du contenu à chaque changement, et la liste pour la faire défiler.
   */
  scroll?: ScreenScroll;
  /** Étape affichée d'un parcours en plusieurs étapes : chacune s'ouvre en haut de l'écran. */
  page?: string;
  /**
   * Voile bleu derrière le haut de l'écran, comme sur le site (ADR 0449) : partout par défaut,
   * sauf sous un bandeau.
   */
  voile?: boolean;
}) {
  const insets = useSafeAreaInsets();
  // Onglets de l'artisan : la barre du haut, fixe, couvre déjà la barre d'état (F-455).
  const under = useUnderTopBar();
  const edges = useScreenEdges();
  // Inscription de l'artisan : la chemise bleue ouverte sur l'établi (F-444).
  const desk = useDesk();
  const deskTop = useDeskTop();
  const [refreshing, setRefreshing] = useState(false);
  const metrics = useRef({ offset: 0, viewport: 0, content: 0 });
  const ownList = useRef<ScrollViewInstance | null>(null);
  const list = scroll?.ref ?? ownList;
  const { moved, revealError } = useRevealScroll(list);
  useLayoutEffect(() => {
    if (page !== undefined) list.current?.scrollTo({ y: 0, animated: false });
  }, [page, list]);
  function report(change: Partial<ScreenScrollMetrics>, source: ScreenScrollSource) {
    metrics.current = { ...metrics.current, ...change };
    scroll?.onMetrics(metrics.current, source);
  }
  async function refresh() {
    if (!onRefresh) return;
    setRefreshing(true);
    haptic.select();
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }
  const body = (
    <KeyboardShift active={Boolean(footer)}>
      <ScrollView
        ref={list}
        contentContainerStyle={[
          styles.screen,
          centered && styles.centered,
          desk ? { ...styles.desk, paddingTop: deskTop } : null,
          { paddingBottom: spacing(desk || under ? 10 : 5) },
        ]}
        keyboardShouldPersistTaps="handled"
        // Le contenu défile au-dessus du clavier : un bouton sous le champ reste joignable ; avec
        // un pied d'écran, c'est l'écran entier qui remonte (F-264).
        automaticallyAdjustKeyboardInsets={!footer}
        scrollEventThrottle={64}
        onScroll={(e) => {
          moved({ y: e.nativeEvent.contentOffset.y });
          if (scroll) report({ offset: e.nativeEvent.contentOffset.y }, "scroll");
        }}
        onLayout={(e) => {
          moved({ height: e.nativeEvent.layout.height });
          if (scroll) report({ viewport: e.nativeEvent.layout.height }, "layout");
        }}
        onContentSizeChange={
          scroll ? (_, height) => report({ content: height }, "content") : undefined
        }
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={desk ? "#ffffff" : colors.primary}
              colors={[colors.primary]}
              accessibilityLabel={fr.nav.refreshing}
            />
          ) : undefined
        }
      >
        <FirstErrorContext value={revealError}>{children}</FirstErrorContext>
      </ScrollView>
      {footer ? (
        <View
          style={[
            styles.footer,
            desk && [deskStyles.footer, styles.deskFooter],
            // Au-dessus de la barre du bas : seule la bosse du « + » dépasse, pas la zone du téléphone.
            { paddingBottom: under ? spacing(7) : insets.bottom + spacing(3) },
          ]}
        >
          {footer}
        </View>
      ) : null}
    </KeyboardShift>
  );
  if (desk) return <DeskFrame right={header}>{body}</DeskFrame>;
  return (
    <SafeAreaView style={styles.safe} edges={band ? ["left", "right"] : edges}>
      {voile && !band ? <BlueWash /> : null}
      {band}
      {header && !band ? <View style={styles.header}>{header}</View> : null}
      {body}
    </SafeAreaView>
  );
}

/**
 * Écran en cours de premier chargement : la forme du contenu en blocs gris qui pulsent, plutôt
 * qu'un rond qui tourne (perçu plus rapide), avec la barre de retour pour pouvoir repartir.
 */
export function ScreenSkeleton({ header, cards = 3 }: { header?: ReactNode; cards?: number }) {
  const desk = useDesk();
  return (
    <Screen header={header}>
      <View role="progressbar" aria-label={fr.nav.loading} aria-busy style={styles.skeleton}>
        <Skeleton width="60%" height={28} />
        <Skeleton width="85%" height={14} />
        {Array.from({ length: cards }, (_, i) => (
          <View key={i} style={[styles.card, desk && deskStyles.sheet]}>
            <Skeleton width="45%" height={18} />
            <Skeleton height={14} />
            <Skeleton width="70%" height={14} />
          </View>
        ))}
      </View>
    </Screen>
  );
}

export function Title({ children, center = false }: { children: ReactNode; center?: boolean }) {
  return (
    <Text role="heading" style={[styles.title, center && styles.center]}>
      {children}
    </Text>
  );
}

export function Body({
  children,
  muted = false,
  center = false,
}: {
  children: ReactNode;
  muted?: boolean;
  center?: boolean;
}) {
  return (
    <Text style={[styles.body, muted && styles.muted, center && styles.center]}>{children}</Text>
  );
}

/** Titre de section, avec une phrase d'introduction facultative. */
export function Section({
  title,
  text,
  children,
}: {
  title: string;
  text?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text role="heading" style={styles.sectionTitle}>
          {title}
        </Text>
        {text ? <Text style={styles.sectionText}>{text}</Text> : null}
      </View>
      {children}
    </View>
  );
}

/** Icône dans un carré bleu clair aux coins arrondis. */
export function IconTile({
  icon: Icon,
  size = "md",
}: {
  icon: LucideIcon;
  size?: "sm" | "md" | "lg";
}) {
  const box = { sm: 36, md: 44, lg: 64 }[size];
  return (
    <View
      style={[
        styles.iconTile,
        { width: box, height: box, borderRadius: size === "lg" ? radius.card + 4 : 12 },
      ]}
    >
      <Icon size={{ sm: 18, md: 22, lg: 30 }[size]} color={colors.primary} />
    </View>
  );
}

/** Puce sélectionnable (métier, exemple de projet). */
export function Chip({
  label,
  selected = false,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="button"
      aria-selected={selected}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.chipSelected,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{label}</Text>
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  variant = "primary",
  loading = false,
  disabled = false,
  icon: Icon,
  immediate = false,
}: {
  label: string;
  onPress: () => void;
  /**
   * Répond dès le toucher (bouton sous un champ, clavier ouvert) : le premier appui n'est plus
   * perdu à la fermeture du clavier (F-268, P2-46).
   */
  immediate?: boolean;
  /** « danger » : action à risque en texte rouge (refuser, annuler), comme les maquettes. */
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
  disabled?: boolean;
  /** Icône après le libellé (« Message », « Appeler », « Ajouter à mon calendrier »). */
  icon?: LucideIcon;
}) {
  const inactive = disabled || loading;
  const labelColor =
    variant === "primary"
      ? colors["primary-foreground"]
      : variant === "danger"
        ? colors.danger
        : colors["primary-strong"];
  return (
    <Tappable
      role="button"
      aria-disabled={inactive}
      aria-busy={loading}
      onPress={immediate ? undefined : onPress}
      onPressIn={immediate ? onPress : undefined}
      disabled={inactive}
      scaleTo={0.98}
      style={[
        styles.button,
        variant === "primary" && styles.buttonPrimary,
        variant === "secondary" && styles.buttonSecondary,
        inactive && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          color={variant === "primary" ? colors["primary-foreground"] : colors.primary}
        />
      ) : (
        <View style={styles.buttonContent}>
          <Text
            style={[
              styles.buttonLabel,
              variant === "primary"
                ? styles.buttonLabelPrimary
                : variant === "danger"
                  ? styles.buttonLabelDanger
                  : styles.buttonLabelOther,
            ]}
          >
            {label}
          </Text>
          {Icon ? <Icon size={18} color={labelColor} /> : null}
        </View>
      )}
    </Tappable>
  );
}

export function TextField({
  label,
  error,
  hint,
  onFocus,
  onBlur,
  ...input
}: TextInputProps & { label: string; error?: string; hint?: string }) {
  const [focused, setFocused] = useState(false);
  const box = useErrorReveal(error);
  return (
    <View ref={box} style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <FramedInput
        aria-label={label}
        accessibilityHint={error ?? hint}
        placeholderTextColor={colors["subtle-foreground"]}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        frame={[
          styles.inputFrame,
          focused ? styles.inputFocused : null,
          error ? styles.inputError : null,
        ]}
        style={[styles.input, input.multiline ? styles.inputMultiline : null]}
        {...input}
      />
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function Checkbox({
  label,
  checked,
  onChange,
  error,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
}) {
  const box = useErrorReveal(error);
  return (
    <View ref={box} style={styles.field}>
      <Pressable
        role="checkbox"
        aria-checked={checked}
        aria-label={label}
        onPress={() => {
          haptic.select();
          onChange(!checked);
        }}
        style={styles.checkboxRow}
      >
        <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
          {checked ? <Check size={14} color={colors["primary-foreground"]} /> : null}
        </View>
        <Text style={styles.checkboxLabel}>{label}</Text>
      </Pressable>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

export function Notice({
  tone,
  children,
}: {
  tone: "error" | "success" | "info";
  children: ReactNode;
}) {
  const palette = {
    error: { bg: colors["danger-soft"], fg: colors.danger, Icon: CircleAlert },
    success: { bg: colors["success-soft"], fg: colors.success, Icon: CircleCheck },
    info: { bg: colors["primary-soft"], fg: colors["primary-strong"], Icon: Info },
  }[tone];
  return (
    <View
      role={tone === "error" ? "alert" : undefined}
      style={[styles.notice, { backgroundColor: palette.bg }]}
    >
      <palette.Icon size={16} color={palette.fg} />
      <Text style={[styles.noticeText, { color: palette.fg }]}>{children}</Text>
    </View>
  );
}

export function Card({
  children,
  tone = "default",
}: {
  children: ReactNode;
  tone?: "default" | "soft";
}) {
  return <View style={[styles.card, tone === "soft" && styles.cardSoft]}>{children}</View>;
}

export function LinkText({
  label,
  onPress,
  light = false,
}: {
  label: string;
  onPress: () => void;
  /** Sur un fond sombre (table du visiteur). */
  light?: boolean;
}) {
  return (
    <Pressable role="link" onPress={onPress} hitSlop={8}>
      <Text style={[styles.link, light && styles.linkLight]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing(5), paddingTop: spacing(2) },
  footer: {
    gap: spacing(2),
    paddingHorizontal: spacing(5),
    paddingTop: spacing(3),
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  screen: { flexGrow: 1, padding: spacing(5), gap: spacing(4) },
  desk: { paddingHorizontal: spacing(4), gap: spacing(5) },
  deskFooter: { paddingHorizontal: spacing(4) },
  centered: { justifyContent: "center" },
  title: {
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.6,
    color: colors.foreground,
  },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.foreground },
  muted: { color: colors["muted-foreground"] },
  center: { textAlign: "center" },
  section: { gap: spacing(3) },
  sectionHead: { gap: spacing(1) },
  sectionTitle: {
    fontFamily: font.display,
    fontSize: 20,
    lineHeight: 26,
    color: colors.foreground,
  },
  sectionText: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  iconTile: {
    backgroundColor: colors["primary-soft"],
    alignItems: "center",
    justifyContent: "center",
  },
  chip: {
    // Une puce trop longue passe à la ligne au lieu de déborder de l'écran.
    maxWidth: "100%",
    minHeight: 36,
    justifyContent: "center",
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(3.5),
    paddingVertical: spacing(1.5),
  },
  chipSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipLabel: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  chipLabelSelected: { color: colors["primary-foreground"] },
  button: {
    minHeight: theme.touchTarget + 4,
    borderRadius: radius.button,
    paddingHorizontal: spacing(5),
    alignItems: "center",
    justifyContent: "center",
  },
  buttonContent: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonSecondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors["border-strong"],
  },
  buttonLabel: { fontFamily: font.semibold, fontSize: 15 },
  buttonLabelPrimary: { color: colors["primary-foreground"] },
  buttonLabelDanger: { color: colors.danger },
  buttonLabelOther: { color: colors["primary-strong"] },
  pressed: { opacity: 0.85 },
  skeleton: { gap: spacing(3) },
  disabled: { opacity: 0.5 },
  field: { gap: spacing(1.5) },
  label: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  inputFrame: {
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  // 48 points avec le contour du cadre.
  input: {
    minHeight: 46,
    paddingHorizontal: spacing(4),
    // Android : sans marge verticale précisée, il remplace aussi celles des côtés par les siennes.
    paddingVertical: 0,
    fontFamily: font.regular,
    fontSize: 15,
    color: colors.foreground,
  },
  inputMultiline: {
    minHeight: 138,
    paddingTop: spacing(3),
    paddingBottom: spacing(3),
    textAlignVertical: "top",
  },
  inputFocused: { borderColor: colors.primary },
  inputError: { borderColor: colors.danger },
  error: { fontFamily: font.regular, fontSize: 13, color: colors.danger },
  hint: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  checkboxRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing(3),
    minHeight: theme.touchTarget,
  },
  checkbox: {
    width: 22,
    height: 22,
    marginTop: 1,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkboxLabel: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors.foreground,
  },
  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing(2.5),
    borderRadius: radius.input,
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3),
  },
  noticeText: { flex: 1, fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(5),
    gap: spacing(3),
  },
  cardSoft: { backgroundColor: colors["primary-softer"], borderColor: colors["primary-soft"] },
  link: { fontFamily: font.semibold, fontSize: 15, color: colors["primary-strong"] },
  linkLight: { color: "#ffffff", textDecorationLine: "underline" },
});
