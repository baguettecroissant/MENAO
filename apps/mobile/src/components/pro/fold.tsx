import type { Href } from "expo-router";
import { router } from "expo-router";
import { ChevronDown, ChevronRight, type LucideIcon } from "lucide-react-native";
import { Children, isValidElement, useEffect, useRef, useState, type ReactNode } from "react";
import { StyleSheet, Text, View, type ViewInstance } from "react-native";
import Animated, { FadeIn, ReduceMotion } from "react-native-reanimated";
import { haptic } from "@/lib/haptics";
import { Tappable } from "@/ui";
import { useReveal } from "@/ui/reveal";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;

/**
 * Lignes de l'espace artisan, comme sur le site (F-454, ADR 0616) : ce qui ne sert pas tout de
 * suite tient en une ligne (icône, titre, résumé) et s'ouvre d'un toucher, sur place (`Fold`) ou
 * sur son écran (`FoldRow`). Rien n'est retiré, tout est rangé.
 */

type Line = {
  icon?: LucideIcon;
  /** À la place de l'icône : badge du niveau, objet, photo. */
  visual?: ReactNode;
  title: string;
  /** Résumé : ce que la ligne contient, sans l'ouvrir. */
  detail?: string | null;
  /** Ce qui attend une réponse, après le résumé et en couleur : « 1 à encaisser ». */
  alert?: string | null;
  alertTone?: "warning" | "danger";
  /** Résumé coupé à une ligne : le contenu entier est à l'intérieur. */
  brief?: boolean;
  /** À droite, avant la flèche : montant, état. */
  trailing?: ReactNode;
  /** Titre en grand : le mois d'une liste. */
  strong?: boolean;
};

const spoken = (line: Line) => [line.title, line.detail, line.alert].filter(Boolean).join(", ");

function Body({
  icon: Icon,
  visual,
  title,
  detail,
  alert,
  alertTone = "warning",
  brief = false,
  trailing,
  strong = false,
}: Line) {
  return (
    <>
      {visual ??
        (Icon ? (
          <View style={styles.icon}>
            <Icon size={20} color={colors["primary-strong"]} />
          </View>
        ) : null)}
      <View style={styles.texts}>
        <Text style={[styles.title, strong && styles.strong]}>{title}</Text>
        {detail || alert ? (
          <Text style={styles.detail} numberOfLines={brief ? 1 : 3}>
            {detail}
            {alert ? (
              <Text style={[styles.alert, { color: colors[alertTone] }]}>
                {detail ? ` · ${alert}` : alert}
              </Text>
            ) : null}
          </Text>
        ) : null}
      </View>
      {trailing}
    </>
  );
}

/** Clé stable d'une ligne : une ligne ajoutée ou retirée au-dessus ne referme pas les autres. */
const rowKey = (child: ReactNode, index: number) =>
  isValidElement(child) && child.key !== null ? child.key : index;

/** Le cadre blanc d'un groupe de lignes, séparées d'un trait fin. */
export function FoldGroup({ label, children }: { label?: string; children: ReactNode }) {
  const rows = Children.toArray(children);
  if (rows.length === 0) return null;
  return (
    <View role={label ? "group" : undefined} aria-label={label} style={styles.group}>
      {rows.map((child, index) => (
        <View key={rowKey(child, index)} style={index > 0 && styles.separator}>
          {child}
        </View>
      ))}
    </View>
  );
}

/** Des lignes à l'intérieur d'une ligne ouverte (`flush`), séparées d'un trait fin, sans cadre. */
export function FoldLines({ children }: { children: ReactNode }) {
  return Children.toArray(children).map((child, index) => (
    <View key={rowKey(child, index)} style={index > 0 && styles.separator}>
      {child}
    </View>
  ));
}

/** Un titre et son groupe de lignes. */
export function FoldSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text role="heading" style={styles.sectionTitle}>
        {title}
      </Text>
      <FoldGroup>{children}</FoldGroup>
    </View>
  );
}

/** Une ligne qui mène ailleurs : écran (`href`) ou feuille (`onPress`). */
export function FoldRow({
  href,
  onPress,
  label,
  ...line
}: Line & {
  href?: Href;
  onPress?: () => void;
  /** Nom lu par VoiceOver, quand le titre et le résumé ne suffisent pas. */
  label?: string;
}) {
  return (
    <Tappable
      role={href ? "link" : "button"}
      aria-label={label ?? spoken(line)}
      onPress={onPress ?? (() => href && router.push(href))}
      scaleTo={0.985}
      style={styles.line}
    >
      <Body {...line} />
      <ChevronRight size={20} color={colors["subtle-foreground"]} />
    </Tappable>
  );
}

/** Une ligne fixe, avec son réglage à droite (interrupteur). */
export function FoldLine({ children, ...line }: Line & { children?: ReactNode }) {
  return (
    <View>
      <View style={styles.line}>
        <Body {...line} />
      </View>
      {children}
    </View>
  );
}

/**
 * Une ligne qui s'ouvre sur place. Son contenu se monte à la première ouverture, puis reste monté :
 * une saisie commencée n'est pas perdue quand on referme la ligne.
 */
export function Fold({
  open: openAtFirst = false,
  flush = false,
  action,
  children,
  ...line
}: Line & {
  open?: boolean;
  /** Bouton à la place de la flèche tant que la ligne est fermée (« Ajouter »). */
  action?: string;
  /** Contenu bord à bord (une liste), sans marge. */
  flush?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(openAtFirst);
  const [mounted, setMounted] = useState(openAtFirst);
  // Ce qui doit s'ouvrir peut n'être connu qu'après : une lecture en cours, un devis envoyé depuis.
  const [asked, setAsked] = useState(openAtFirst);
  if (openAtFirst !== asked) {
    setAsked(openAtFirst);
    if (openAtFirst) {
      setMounted(true);
      setOpen(true);
    }
  }
  const box = useRef<ViewInstance>(null);
  const reveal = useReveal();
  // Ouverte tout en bas de l'écran : son contenu remonte dans la partie visible.
  const byHand = useRef(false);
  useEffect(() => {
    if (!open || !byHand.current) return;
    const timer = setTimeout(() => reveal(box.current), 80);
    return () => clearTimeout(timer);
  }, [open, reveal]);
  return (
    <View ref={box}>
      <Tappable
        role="button"
        aria-expanded={open}
        aria-label={spoken(line)}
        onPress={() => {
          haptic.select();
          byHand.current = true;
          setMounted(true);
          setOpen(!open);
        }}
        scaleTo={0.985}
        style={styles.line}
      >
        <Body {...line} />
        {action && !open ? (
          <View style={styles.action}>
            <Text style={styles.actionText}>{action}</Text>
          </View>
        ) : (
          <View style={open && styles.turned}>
            <ChevronDown size={20} color={colors["subtle-foreground"]} />
          </View>
        )}
      </Tappable>
      {mounted ? (
        <Animated.View
          entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)}
          style={[flush ? styles.flush : styles.content, !open && styles.closed]}
        >
          {children}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing(3) },
  sectionTitle: {
    paddingHorizontal: 2,
    fontFamily: font.display,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: colors.foreground,
  },
  group: {
    overflow: "hidden",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: theme.cardShadow,
  },
  separator: { borderTopWidth: 1, borderTopColor: colors.border },
  line: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3.5),
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3.25),
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  texts: { flex: 1, minWidth: 0, gap: 1 },
  title: {
    fontFamily: font.semibold,
    fontSize: 16,
    lineHeight: 21,
    letterSpacing: -0.25,
    color: colors.foreground,
  },
  strong: { fontFamily: font.display, fontSize: 18, lineHeight: 23, letterSpacing: -0.3 },
  detail: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  alert: { fontFamily: font.semibold },
  action: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: spacing(4),
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  actionText: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  turned: { transform: [{ rotate: "180deg" }] },
  content: {
    gap: spacing(4),
    paddingHorizontal: spacing(4),
    paddingTop: 6,
    paddingBottom: spacing(5),
  },
  flush: { borderTopWidth: 1, borderTopColor: colors.border },
  closed: { display: "none" },
});
