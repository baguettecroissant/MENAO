import { useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { CHANTIER_STEPS } from "@menao/core";
import { Check, ChevronLeft, type LucideIcon } from "lucide-react-native";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { BlueWash } from "@/components/client-space-kit";
import { AgentBell } from "@/components/pro/agent/agent-bell";
import {
  DeskBack,
  DeskFrame,
  DeskNav,
  DeskSheet,
  TableFrame,
  deskStyles,
  useDesk,
  useDeskTop,
} from "@/components/scene/desk";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { goBack } from "@/lib/navigation";
import type { ScreenPreview } from "@/lib/screen-cache";
import { useNarrow } from "@/lib/use-narrow";
import { Skeleton, Tappable } from "@/ui";
import { KeyboardShift } from "@/ui/keyboard";
import { useInk, useSheet } from "@/ui/ink";
import { theme } from "@/ui/theme";
import { FirstErrorContext, RevealContext, useRevealScroll } from "@/ui/reveal";
import { useInTab, useScreenEdges } from "@/ui/top-edge";

const { colors, font, radius, spacing } = theme;

/**
 * Briques des fiches « Nette » côté artisan (F-92) : fiche d'une demande et fiche d'un chantier,
 * d'après les maquettes validées (« DemandeApp », « ChantierApp ») : barre du haut avec retour,
 * en-tête (puces, grand titre, ligne d'informations), cartes blanches, boutons en pilule, frise
 * des étapes, carte « Prochaine étape », onglets en pilule et barre d'actions fixée en bas.
 */

/** Défilement au-delà duquel la barre d'état reçoit son fond (bandeau photo de 250 points). */
const SHADE_AFTER = 240;
/** Distance du bas (points) à partir de laquelle la suite d'une longue liste se lit. */
const NEAR_END = 900;

/** Première lettre en majuscule (« votre client » en début de phrase). */
export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Écran d'une fiche : barre du haut (retour, titre centré, action facultative à droite), contenu
 * défilant sur le fond crème et barre d'actions facultative fixée en bas (fond blanc, bordure
 * haute, marge du bas du téléphone). Sans `title`, la barre ne garde que le retour (le grand titre
 * est alors dans le contenu, écrans du dossier). `band` remplace la barre (résumé du besoin du
 * parcours de demande, qui couvre la barre d'état) ; `back={false}` la retire (fin d'un parcours).
 * `keyboard` : le bas d'écran remonte avec le clavier (barre d'écriture d'un échange, lot 13).
 */
export function FicheScreen({
  title,
  right,
  band,
  back: backProp = true,
  footer,
  keyboard: keyboardProp,
  wash = false,
  floatingBack = false,
  voile = true,
  underStatusBar = false,
  lightStatus = false,
  deskNav = true,
  onRefresh,
  onNearEnd,
  scrollRef,
  children,
}: {
  title?: string;
  right?: ReactNode;
  band?: ReactNode;
  back?: boolean;
  footer?: ReactNode;
  /**
   * Le pied d'écran remonte au-dessus du clavier : par défaut dès qu'il y a un pied, pour que
   * « Enregistrer » réponde au premier appui sans fermer le clavier d'abord (F-264).
   */
  keyboard?: boolean;
  /** Lavis bleu derrière le haut de l'écran (« Mon compte » du particulier, lot 99). */
  wash?: boolean;
  /**
   * Retour en bouton rond posé sur le contenu, sans barre qui prend de la place (« Mon compte »
   * du particulier, lot 99).
   */
  floatingBack?: boolean;
  /**
   * Voile bleu fixe derrière la barre et le haut du contenu, comme sur le site (ADR 0449) :
   * partout par défaut, sauf sous un bandeau ou avec le lavis qui défile (`wash`).
   */
  voile?: boolean;
  /**
   * Le contenu défile sous la barre d'état (bandeau photo de la fiche d'un chantier) : un fond
   * crème couvre l'heure dès que le texte passe dessous (F-268, P2-15).
   */
  underStatusBar?: boolean;
  /** Photo sous la barre d'état : l'heure en blanc tant que la page n'a pas défilé (F-444). */
  lightStatus?: boolean;
  /** Dossier d'inscription : `false` quand la barre d'étapes porte déjà le retour (F-444). */
  deskNav?: boolean;
  onRefresh?: () => Promise<unknown>;
  /** Le bas de la page approche : lire la suite d'une longue liste (planning, F-451). */
  onNearEnd?: () => void;
  scrollRef?: RefObject<ScrollViewInstance | null>;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const edges = useScreenEdges();
  // Onglet de l'artisan (agenda) : pas de retour, le titre est sur la ligne des boutons.
  const inTab = useInTab();
  const back = backProp && !inTab;
  // Inscription de l'artisan : la chemise bleue ouverte sur l'établi (F-444).
  const desk = useDesk();
  const deskTop = useDeskTop();
  const table = desk?.look === "wood";
  const tableTop = spacing(3) + (band ? 0 : insets.top);
  const sheet = useSheet();
  const keyboard = keyboardProp ?? footer !== undefined;
  const [refreshing, setRefreshing] = useState(false);
  // Écran sous la barre d'état (lavis) : un fond crème la couvre dès que le contenu passe dessous,
  // pour que l'heure ne se lise pas sur le texte (fiche d'une demande, lot 101).
  const underStatus = (wash && !band) || underStatusBar;
  const [shaded, setShaded] = useState(false);
  const ownScroller = useRef<ScrollViewInstance | null>(null);
  const scroller = scrollRef ?? ownScroller;
  const { moved, reveal, revealError } = useRevealScroll(scroller);
  const focused = useIsFocused();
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
  const content = (
    <>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          band
            ? styles.contentBand
            : floatingBack
              ? null
              : inTab
                ? styles.contentTab
                : back
                  ? null
                  : styles.contentBare,
          // Le lavis défile avec la page : l'écran passe alors sous la barre d'état.
          wash && !band ? { paddingTop: insets.top + spacing(1.5) } : null,
          desk ? { gap: spacing(5), paddingTop: table ? tableTop : deskTop } : null,
          { paddingBottom: (footer ? 0 : insets.bottom) + spacing(10) },
        ]}
        keyboardShouldPersistTaps="handled"
        // Sans pied qui remonte, le contenu défile au-dessus du clavier : un bouton sous le champ
        // reste joignable sans fermer le clavier (F-264).
        automaticallyAdjustKeyboardInsets={!keyboard}
        ref={scroller}
        onLayout={(e) => moved({ height: e.nativeEvent.layout.height })}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          moved({ y: contentOffset.y });
          const next = contentOffset.y > SHADE_AFTER;
          if (underStatus && next !== shaded) setShaded(next);
          if (contentSize.height - layoutMeasurement.height - contentOffset.y < NEAR_END)
            onNearEnd?.();
        }}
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
        {wash ? <BlueWash /> : null}
        {table && !band && back ? <DeskBack /> : null}
        {desk && !table && deskNav ? <DeskNav /> : null}
        <RevealContext value={reveal}>
          <FirstErrorContext value={revealError}>{children}</FirstErrorContext>
        </RevealContext>
      </ScrollView>
      {footer ? (
        <View
          style={[
            styles.footer,
            sheet && styles.footerPaper,
            desk && deskStyles.footer,
            { paddingBottom: insets.bottom + spacing(3) },
          ]}
        >
          {footer}
        </View>
      ) : null}
    </>
  );
  if (table) {
    return (
      <TableFrame band={band}>
        <KeyboardShift active={Boolean(keyboard)}>{content}</KeyboardShift>
      </TableFrame>
    );
  }
  if (desk) {
    return (
      <DeskFrame right={right}>
        <KeyboardShift active={Boolean(keyboard)}>{content}</KeyboardShift>
      </DeskFrame>
    );
  }
  return (
    <SafeAreaView style={styles.safe} edges={band || wash ? ["left", "right"] : edges}>
      {lightStatus && focused ? <StatusBar style={shaded ? "dark" : "light"} /> : null}
      {voile && !band && !wash ? <BlueWash /> : null}
      {band}
      {band || !back || floatingBack ? null : (
        <View style={styles.bar}>
          <Pressable
            role="button"
            aria-label={fr.nav.back}
            onPress={goBack}
            hitSlop={8}
            style={({ pressed }) => [
              title ? styles.barButton : styles.barBack,
              pressed && styles.barPressed,
            ]}
          >
            <ChevronLeft size={26} color={colors.foreground} strokeWidth={2.2} />
            {title ? null : <Text style={styles.barBackText}>{fr.nav.back}</Text>}
          </Pressable>
          {title ? (
            <Text role="heading" style={styles.barTitle} numberOfLines={1}>
              {title}
            </Text>
          ) : (
            <View style={styles.barSpacer} />
          )}
          <View style={[styles.barButton, styles.barRight]}>
            {right}
            <AgentBell />
          </View>
        </View>
      )}
      <KeyboardShift active={Boolean(keyboard)}>{content}</KeyboardShift>
      {underStatus && shaded ? (
        <Animated.View
          entering={FadeIn.duration(160)}
          exiting={FadeOut.duration(160)}
          pointerEvents="none"
          style={[styles.statusShade, { height: insets.top }]}
        />
      ) : null}
      {floatingBack && back && !band ? (
        <Pressable
          role="button"
          aria-label={fr.nav.back}
          onPress={goBack}
          hitSlop={8}
          style={({ pressed }) => [
            styles.barButton,
            styles.floatingBack,
            { top: insets.top + spacing(1) },
            pressed && styles.barPressed,
          ]}
        >
          <ChevronLeft size={26} color={colors.foreground} strokeWidth={2.2} />
        </Pressable>
      ) : null}
      {floatingBack && back && !band ? (
        <View style={[styles.floatingBell, { top: insets.top + spacing(1.5) }]}>
          <AgentBell place="photo" />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

/** Fiche en cours de chargement : barre du haut, titre connu de la liste, cartes grises. */
export function FicheSkeleton({ title, preview }: { title?: string; preview?: ScreenPreview }) {
  const desk = useDesk();
  return (
    <FicheScreen title={title}>
      <View role="progressbar" aria-label={fr.nav.loading} aria-busy style={styles.skeleton}>
        {preview ? (
          <Text style={styles.headTitle}>{preview.title}</Text>
        ) : (
          <Skeleton width="75%" height={30} />
        )}
        {preview?.subtitle ? (
          <Text style={styles.headMeta}>{preview.subtitle}</Text>
        ) : (
          <Skeleton width="55%" height={14} />
        )}
        {Array.from({ length: 3 }, (_, i) => (
          <View key={i} style={[styles.card, desk && deskStyles.sheet, styles.skeletonCard]}>
            <Skeleton width="45%" height={18} />
            <Skeleton height={14} />
            <Skeleton width="70%" height={14} />
          </View>
        ))}
      </View>
    </FicheScreen>
  );
}

/** En-tête d'une fiche : puces, grand titre (Inter Tight), ligne d'informations. */
export function FicheHead({
  tags,
  title,
  meta,
}: {
  tags: ReactNode;
  title: string;
  meta: string | null;
}) {
  return (
    <View style={styles.head}>
      <View style={styles.tags}>{tags}</View>
      <Text role="heading" aria-level={1} style={styles.headTitle}>
        {title}
      </Text>
      {meta ? <Text style={styles.headMeta}>{meta}</Text> : null}
    </View>
  );
}

export type FicheTone = "primary" | "success" | "warning" | "danger" | "neutral" | "dark";

/** Couleurs des puces (texte, fond), reprises par les icônes des listes « Nette ». */
export const TAG_TONES: Record<FicheTone, { fg: string; bg: string }> = {
  primary: { fg: colors["primary-strong"], bg: colors["primary-soft"] },
  success: { fg: colors.success, bg: colors["success-soft"] },
  warning: { fg: colors.warning, bg: colors["warning-soft"] },
  danger: { fg: colors.danger, bg: colors["danger-soft"] },
  neutral: { fg: colors.label, bg: "#f1f2f5" },
  // Carré d'icône bleu nuit (lecture automatique, demande de la zone : refonte « Nette », lot 9).
  dark: { fg: colors["primary-foreground"], bg: colors.foreground },
};

/** Puce carrée des maquettes : métier en gris, état en couleur, point facultatif. */
export function FicheTag({
  text,
  tone,
  dot = false,
}: {
  text: string;
  tone: FicheTone;
  dot?: boolean;
}) {
  const c = TAG_TONES[tone];
  return (
    <View style={[styles.tag, { backgroundColor: c.bg }]}>
      {dot ? <View style={[styles.tagDot, { backgroundColor: c.fg }]} /> : null}
      <Text style={[styles.tagText, { color: c.fg }]}>{text}</Text>
    </View>
  );
}

/** Carte blanche bordée des fiches. */
export function FicheCard({
  children,
  padding = 5,
  gap = 3.5,
}: {
  children: ReactNode;
  /** Marge intérieure, en pas de 4 px. */
  padding?: number;
  gap?: number;
}) {
  const desk = useDesk();
  const sheet = useSheet();
  const inside = { padding: spacing(padding), gap: spacing(gap) };
  if (desk?.on === "folder") return <DeskSheet style={inside}>{children}</DeskSheet>;
  return <View style={[styles.card, desk ? deskStyles.nested : sheet, inside]}>{children}</View>;
}

/** Titre d'une carte (Inter Tight), avec un lien ou un élément à droite. */
export function CardHeading({
  title,
  size = 18,
  link,
  right,
}: {
  title: string;
  size?: number;
  link?: { label: string; onPress: () => void } | null;
  right?: ReactNode;
}) {
  return (
    <View style={styles.cardHead}>
      <Text
        role="heading"
        style={[styles.cardTitle, { fontSize: size, letterSpacing: -size * 0.02 }]}
      >
        {title}
      </Text>
      {link ? (
        <Pressable role="link" hitSlop={8} onPress={link.onPress}>
          <Text style={styles.cardLink}>{link.label}</Text>
        </Pressable>
      ) : (
        right
      )}
    </View>
  );
}

/** Bouton en pilule des maquettes, icône avant le libellé. */
export function FicheButton({
  label,
  onPress,
  variant = "primary",
  icon: Icon,
  after: After,
  tall = false,
  grow = false,
  loading = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  /**
   * « danger » : fond rouge (refuser, annuler le chantier : refonte « Nette », lot 10) ; « dark » :
   * fond bleu nuit (choix d'un artisan dans le parcours de demande, lot 12).
   */
  variant?: "primary" | "secondary" | "danger" | "dark";
  icon?: LucideIcon;
  /** Icône après le libellé (« Continuer → » des écrans de compte, F-444). */
  after?: LucideIcon;
  /** 50 px (barre d'actions, prochaine étape) au lieu de 44. */
  tall?: boolean;
  /**
   * Partage la largeur de sa rangée avec ses voisins ; « fit » : jamais plus étroit que son
   * libellé, la rangée passe alors à la ligne.
   */
  grow?: boolean | "fit";
  loading?: boolean;
  disabled?: boolean;
}) {
  const ink = useInk();
  // Texte blanc sur fond bleu ou rouge.
  const primary = variant !== "secondary";
  const fg = primary ? colors["primary-foreground"] : colors.foreground;
  const inactive = disabled || loading;
  return (
    <Tappable
      role="button"
      aria-label={label}
      aria-disabled={inactive}
      aria-busy={loading}
      disabled={inactive}
      onPress={onPress}
      scaleTo={0.98}
      style={[
        styles.button,
        { height: tall ? 50 : 44 },
        primary ? styles.buttonPrimary : styles.buttonSecondary,
        variant === "danger" && styles.buttonDanger,
        variant === "dark" && { backgroundColor: ink },
        grow && (grow === "fit" ? styles.growFit : styles.grow),
        grow && styles.buttonTight,
        inactive && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={primary ? colors["primary-foreground"] : colors.primary} />
      ) : (
        <>
          {Icon ? <Icon size={16} color={fg} strokeWidth={2.2} style={styles.icon} /> : null}
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[styles.buttonLabel, { color: fg, fontSize: tall ? 15 : 14 }]}
          >
            {label}
          </Text>
          {After ? <After size={16} color={fg} strokeWidth={2.2} style={styles.icon} /> : null}
        </>
      )}
    </Tappable>
  );
}

/** Lien discret avec icône (expertise, signalement, annulation). */
export function FicheLink({
  icon: Icon,
  label,
  onPress,
  tone = "muted",
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  tone?: "muted" | "danger";
}) {
  const onDark = useDesk()?.on === "folder";
  const color = tone === "danger" ? colors.danger : onDark ? "#ffffff" : colors["muted-foreground"];
  return (
    <Pressable
      role="link"
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      <Icon size={16} color={color} style={styles.icon} />
      <Text style={[styles.linkText, { color }]}>{label}</Text>
    </Pressable>
  );
}

/** Ligne « intitulé : valeur » des cartes Planning et Argent ; `success` : montant payé, en vert. */
export function FicheRow({
  label,
  value,
  tone,
  detail = null,
}: {
  label: string;
  value: string;
  tone?: "success";
  /** Précision sous le libellé (« Libérable le 12 déc. »). */
  detail?: string | null;
}) {
  return (
    <View style={styles.row}>
      {detail ? (
        <View style={styles.rowText}>
          <Text style={styles.rowLabel}>{label}</Text>
          <Text style={styles.rowDetail}>{detail}</Text>
        </View>
      ) : (
        <Text style={styles.rowLabel}>{label}</Text>
      )}
      <Text style={[styles.rowValue, tone === "success" && styles.rowSuccess]}>{value}</Text>
    </View>
  );
}

/** Frise des 5 étapes (spec §9), `current` venant de chantierStepIndex. */
export function FicheStepper({ current }: { current: number }) {
  const n = CHANTIER_STEPS.length;
  return (
    <View style={styles.stepper} aria-label={fr.chantier.stepsLabel}>
      {CHANTIER_STEPS.map((step, i) => {
        const state = i < current ? "done" : i === current ? "now" : "next";
        const leftOn = state !== "next";
        const rightOn = state === "done";
        return (
          <View key={step} style={styles.step}>
            <View style={styles.stepTrack}>
              <View
                style={[
                  styles.stepLine,
                  i === 0 ? styles.transparent : leftOn ? styles.lineOn : styles.lineOff,
                ]}
              />
              <View
                style={[
                  styles.stepDot,
                  state === "done" && styles.dotDone,
                  state === "now" && styles.dotNow,
                  state === "next" && styles.dotNext,
                ]}
              >
                {state === "done" ? (
                  <Check size={15} color={colors["primary-foreground"]} strokeWidth={3} />
                ) : null}
                {state === "now" ? <View style={styles.dotNowInner} /> : null}
              </View>
              <View
                style={[
                  styles.stepLine,
                  i === n - 1 ? styles.transparent : rightOn ? styles.lineOn : styles.lineOff,
                ]}
              />
            </View>
            <View style={styles.stepLabelBox}>
              <Text
                style={[
                  styles.stepLabel,
                  state === "now" && styles.stepLabelNow,
                  state === "next" && styles.stepLabelNext,
                ]}
                numberOfLines={1}
              >
                {fr.chantier.steps[step]}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Carte « Prochaine étape » sur fond bleu clair : icône (facultative, absente côté particulier),
 * intitulé, titre, texte, puis l'action principale du moment (`children`), en pleine largeur.
 */
export function NextStepCard({
  icon: Icon,
  title,
  text,
  children,
}: {
  icon?: LucideIcon;
  title: string;
  text?: string | null;
  children?: ReactNode;
}) {
  return (
    <View style={styles.next}>
      <View style={styles.nextHead}>
        {Icon ? (
          <View style={styles.nextIcon}>
            <Icon size={20} color={colors["primary-strong"]} />
          </View>
        ) : null}
        <View style={styles.nextText}>
          <Text style={styles.nextEyebrow}>{fr.proChantierFiche.nextStep.toUpperCase()}</Text>
          <Text role="heading" style={styles.nextTitle}>
            {title}
          </Text>
          {text ? <Text style={styles.nextBody}>{text}</Text> : null}
        </View>
      </View>
      {children}
    </View>
  );
}

/**
 * Onglets en pilule pleine largeur : actif en bleu nuit, pastille de non-lus facultative.
 * `scrollable` (quatre onglets ou plus, « Argent ») : des pastilles détachées, chacune à la largeur
 * de son texte, qui défilent jusqu'au bord de l'écran (F-455, comme le site au téléphone) ; l'onglet
 * actif est ramené au milieu.
 */
export function PillTabs<V extends string>({
  label,
  options,
  value,
  onChange,
  scrollable = false,
}: {
  label: string;
  options: { value: V; label: string; badge?: number }[];
  value: V;
  onChange: (value: V) => void;
  scrollable?: boolean;
}) {
  const ink = useInk();
  const tight = useNarrow();
  const scroller = useRef<ScrollViewInstance>(null);
  const spots = useRef(new Map<V, { x: number; width: number }>());
  const width = useRef(0);
  const reveal = (key: V, animated: boolean) => {
    const spot = spots.current.get(key);
    if (!spot || width.current === 0) return;
    const x = spot.x - (width.current - spot.width) / 2;
    scroller.current?.scrollTo({ x: Math.max(0, x), animated });
  };
  // L'onglet actif change (ou l'écran s'ouvre) : il est ramené à l'écran une fois mesuré.
  useEffect(() => {
    if (!scrollable) return;
    const timer = setTimeout(() => reveal(value, false), 80);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `reveal` ne lit que des références
  }, [scrollable, value]);
  const tabs = options.map((o) => {
    const on = o.value === value;
    return (
      <Pressable
        key={o.value}
        role="tab"
        aria-selected={on}
        aria-label={o.badge ? `${o.label}, ${fr.messages.card.unread(o.badge)}` : o.label}
        onPress={() => {
          if (!on) haptic.select();
          onChange(o.value);
          if (scrollable) reveal(o.value, true);
        }}
        onLayout={
          scrollable
            ? (event) => {
                const { x, width: tab } = event.nativeEvent.layout;
                spots.current.set(o.value, { x, width: tab });
              }
            : undefined
        }
        style={[
          styles.tab,
          scrollable && styles.tabFree,
          on && { backgroundColor: ink, borderColor: ink },
        ]}
      >
        <Text
          numberOfLines={1}
          // Onglets à largeur égale : une grande taille de texte les couperait.
          maxFontSizeMultiplier={scrollable ? undefined : 1.05}
          style={[styles.tabText, on && styles.tabTextOn, tight && styles.tabTextTight]}
        >
          {o.label}
        </Text>
        {o.badge ? (
          <View style={styles.tabBadge}>
            <Text allowFontScaling={false} style={styles.tabBadgeText}>
              {o.badge > 9 ? "9+" : o.badge}
            </Text>
          </View>
        ) : null}
      </Pressable>
    );
  });
  if (scrollable) {
    return (
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        role="tablist"
        aria-label={label}
        style={styles.tabsBleed}
        contentContainerStyle={styles.tabsContent}
        onLayout={(event) => {
          width.current = event.nativeEvent.layout.width;
          reveal(value, false);
        }}
        // Une fois la rangée mesurée : l'onglet actif est ramené à l'écran.
        onContentSizeChange={() => reveal(value, false)}
      >
        {tabs}
      </ScrollView>
    );
  }
  return (
    <View role="tablist" aria-label={label} style={styles.tabs}>
      {tabs}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  statusShade: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.background,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1),
    paddingHorizontal: spacing(2),
    paddingTop: spacing(1),
    paddingBottom: spacing(1.5),
  },
  barButton: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  // Action de droite plus large qu'une icône (« Enregistré » de l'éditeur de devis).
  barRight: { flexDirection: "row", gap: 8, width: "auto", minWidth: theme.touchTarget },
  barBack: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingRight: spacing(3),
    borderRadius: radius.pill,
  },
  barBackText: { fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  barPressed: { backgroundColor: colors["primary-soft"] },
  barSpacer: { flex: 1 },
  barTitle: {
    flex: 1,
    textAlign: "center",
    fontFamily: font.semibold,
    fontSize: 17,
    color: colors.foreground,
  },
  content: { paddingHorizontal: spacing(4), paddingTop: spacing(1.5), gap: spacing(4) },
  contentBand: { paddingTop: spacing(5) },
  contentBare: { paddingTop: spacing(10) },
  /** Onglet sous la barre du haut : même marge que les autres onglets. */
  /** Même hauteur de titre que les autres onglets. */
  contentTab: { paddingTop: spacing(5) },
  floatingBack: {
    position: "absolute",
    left: spacing(2),
    backgroundColor: colors.surface,
    boxShadow: "0 6px 16px -4px rgba(17, 23, 40, 0.22)",
  },
  floatingBell: { position: "absolute", right: spacing(4) },
  footer: {
    flexDirection: "column",
    gap: spacing(2.5),
    paddingHorizontal: spacing(4),
    paddingTop: spacing(3),
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerPaper: { backgroundColor: colors.paper },
  skeleton: { gap: spacing(4) },
  skeletonCard: { padding: spacing(5), gap: spacing(3) },
  head: { gap: spacing(2) },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  headTitle: {
    fontFamily: font.display,
    fontSize: 30,
    lineHeight: 33,
    letterSpacing: -0.8,
    color: colors.foreground,
  },
  headMeta: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.label },
  tag: {
    alignSelf: "flex-start",
    // Une pastille trop longue passe à la ligne au lieu de déborder de sa carte.
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    borderRadius: radius.chip,
    paddingHorizontal: 9,
    paddingVertical: spacing(1),
  },
  tagDot: { width: 6, height: 6, borderRadius: 3 },
  tagText: { flexShrink: 1, fontFamily: font.bold, fontSize: 12 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing(3),
  },
  cardTitle: { flexShrink: 1, fontFamily: font.display, color: colors.foreground },
  cardLink: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(2),
    paddingHorizontal: spacing(4),
    borderRadius: radius.button,
  },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonDanger: { backgroundColor: colors.danger },
  buttonSecondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors["border-strong"],
  },
  buttonLabel: { flexShrink: 1, fontFamily: font.semibold },
  // Les icônes ne rétrécissent pas quand le libellé est long (version web).
  icon: { flexShrink: 0 },
  grow: { flexGrow: 1, flexBasis: 0 },
  growFit: { flexGrow: 1, flexShrink: 1, flexBasis: "auto" },
  // Boutons qui partagent une rangée (Message / Appeler / Itinéraire) : marges réduites.
  buttonTight: { paddingHorizontal: spacing(2.5), gap: spacing(1.5) },
  disabled: { opacity: 0.5 },
  link: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    minHeight: 32,
  },
  linkText: { flexShrink: 1, fontFamily: font.semibold, fontSize: 14 },
  pressed: { opacity: 0.7 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing(3),
    paddingVertical: spacing(2),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowLabel: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  rowText: { flexShrink: 1, gap: 1 },
  rowDetail: { fontFamily: font.regular, fontSize: 12.5, color: colors["subtle-foreground"] },
  rowValue: {
    flexShrink: 1,
    textAlign: "right",
    fontFamily: font.semibold,
    fontSize: 14,
    color: colors.foreground,
  },
  rowSuccess: { color: colors.success },
  stepper: { flexDirection: "row", alignItems: "flex-start" },
  step: { flex: 1, minWidth: 0, alignItems: "center", gap: spacing(2) },
  stepTrack: { alignSelf: "stretch", flexDirection: "row", alignItems: "center" },
  stepLine: { flex: 1, height: 3 },
  transparent: { backgroundColor: "transparent" },
  lineOn: { backgroundColor: colors.primary },
  lineOff: { backgroundColor: colors["border-strong"] },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  dotDone: { backgroundColor: colors.primary },
  dotNow: { borderWidth: 3, borderColor: colors.primary },
  dotNext: { borderWidth: 2, borderColor: colors["border-strong"] },
  dotNowInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  // Libellé un peu plus large que sa colonne (« Planification ») : il déborde sur les marges.
  stepLabelBox: { width: 84, alignItems: "center" },
  stepLabel: {
    textAlign: "center",
    fontFamily: font.semibold,
    fontSize: 12,
    lineHeight: 14,
    color: colors.foreground,
  },
  stepLabelNow: { fontFamily: font.bold },
  stepLabelNext: { color: colors["muted-foreground"] },
  next: {
    gap: spacing(3.5),
    borderRadius: radius.card,
    backgroundColor: colors["primary-soft"],
    padding: spacing(4.5),
  },
  nextHead: { flexDirection: "row", alignItems: "flex-start", gap: spacing(3) },
  nextIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  nextText: { flex: 1, gap: 2 },
  nextEyebrow: {
    fontFamily: font.bold,
    fontSize: 13,
    letterSpacing: 0.5,
    color: colors["primary-strong"],
  },
  nextTitle: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22, color: colors.foreground },
  nextBody: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  tabs: {
    flexDirection: "row",
    gap: spacing(1),
    padding: spacing(1),
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
  },
  // Chaque onglet a la place de son mot, plus une part égale du reste.
  tab: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: "auto",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(1.5),
    height: 40,
    paddingHorizontal: spacing(1.5),
    borderRadius: 20,
  },
  // Rangée qui défile : elle sort des marges de l'écran, jusqu'au bord.
  tabsBleed: { flexGrow: 0, marginHorizontal: -spacing(5) },
  tabsContent: { gap: spacing(2), paddingHorizontal: spacing(5) },
  // Largeur du libellé, jamais rétrécie : c'est la rangée qui défile.
  tabFree: {
    flexGrow: 0,
    flexShrink: 0,
    paddingHorizontal: spacing(4),
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tabText: { fontFamily: font.medium, fontSize: 15, color: colors.foreground },
  tabTextOn: { fontFamily: font.semibold, color: colors["primary-foreground"] },
  /** Téléphone étroit (360 points, courant sur Android). */
  tabTextTight: { fontSize: 14 },
  tabBadge: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  tabBadgeText: { fontFamily: font.bold, fontSize: 11, color: colors["primary-foreground"] },
});
