import {
  CHARTER_LADDER,
  CHARTER_RULES,
  CHARTER_SCORE_WEIGHTS,
  CHARTER_TEXT,
  ENGAGEMENT_DRAFT,
  ENGAGEMENT_TEXT,
  type CharterSection,
} from "@menao/core";
import { Check } from "lucide-react-native";
import type { ReactNode } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, Keyframe, useReducedMotion, ZoomIn } from "react-native-reanimated";
import { LogoMark } from "@/components/logo";
import { DeskSheet } from "@/components/scene/desk";
import { theme } from "@/ui/theme";

/**
 * La charte qualité dans l'inscription de l'artisan, comme sur le site (F-475) : un document qu'on
 * lit et qu'on accepte partie par partie. Des chiffres, des titres et des filets, ni émoticône ni
 * icône décorative ; une coche verte à chaque règle acceptée. Le texte vient de `packages/core`.
 */
const T = CHARTER_TEXT;
const YARD = require("../../../assets/scene/strip-yard.webp") as number;
const { colors, font, spacing } = theme;

/** Une partie de la charte : son numéro en grand, son titre, à quoi elle sert, son contenu. */
export function PartSheet({
  index,
  title,
  why,
  state,
  children,
}: {
  index?: number;
  title: string;
  why?: string;
  state?: ReactNode;
  children: ReactNode;
}) {
  return (
    <DeskSheet style={styles.part}>
      <View style={styles.partHead}>
        {state}
        <Text role="heading" aria-level={2} style={styles.title}>
          {index === undefined ? null : <Text style={styles.accent}>{`${index}. `}</Text>}
          {title}
        </Text>
        {why ? <Text style={styles.why}>{why}</Text> : null}
      </View>
      {children}
    </DeskSheet>
  );
}

/** Introduction : le titre, les trois temps en grands chiffres, les deux modes d'emploi. */
export function CharterHero({ howTo }: { howTo: string }) {
  return (
    <DeskSheet style={styles.hero}>
      <Text style={styles.eyebrow}>{T.eyebrow}</Text>
      <Text role="heading" aria-level={1} style={styles.heroTitle}>
        {T.title}
        <Text style={styles.accent}>{T.titleAccent}</Text>
      </Text>
      <Text style={styles.lead}>{T.lead}</Text>
      <View style={styles.journey}>
        {T.journey.map((step, i) => (
          <View key={step.title} style={styles.step}>
            <Text aria-hidden allowFontScaling={false} style={styles.stepNumber}>
              {i + 1}
            </Text>
            <View style={styles.grow}>
              <Text style={styles.strong}>{step.title}</Text>
              <Text style={styles.small}>{step.text}</Text>
            </View>
          </View>
        ))}
      </View>
      <View style={styles.hints}>
        <Text style={styles.small}>
          <Text style={styles.bold}>{T.codeHintStrong}</Text>
          {T.codeHintBefore}
          <Text style={styles.bold}>{CHARTER_RULES[0]?.code}</Text>
          {T.codeHintAfter}
        </Text>
        <Text style={styles.small}>{howTo}</Text>
      </View>
    </DeskSheet>
  );
}

export function PrincipleCard() {
  return (
    <View style={styles.principle}>
      <Text role="heading" style={styles.strong}>
        {T.principleTitle}
      </Text>
      <Text style={styles.small}>{T.principle}</Text>
    </View>
  );
}

/** Une partie de la charte : ce qui lui est propre, puis ses règles. */
export function SectionSheet({
  section,
  index,
  accepted,
  ticking,
  tag,
}: {
  section: CharterSection;
  index: number;
  accepted: boolean;
  /** Les règles se cochent l'une après l'autre, juste avant la partie suivante. */
  ticking: boolean;
  /** « Validé », sur une partie déjà acceptée. */
  tag: string;
}) {
  return (
    <PartSheet
      index={index + 1}
      title={section.title}
      why={section.why}
      state={accepted && !ticking ? <Text style={styles.accepted}>{tag}</Text> : null}
    >
      {section.key ? <KeyBanner /> : null}
      {section.score ? <ScoreBlock /> : null}
      {section.ladder ? <Ladder /> : null}
      <View>
        {section.rules.map((rule, i) => (
          <View key={rule.title} style={styles.rule}>
            <Text allowFontScaling={false} style={styles.code}>
              {`R${index + 1}.${i + 1}`}
            </Text>
            <View style={styles.grow}>
              <Text style={styles.strong}>
                {rule.title}
                {rule.tag ? <Text style={styles.ruleTag}>{`  ${rule.tag}`}</Text> : null}
              </Text>
              <Text style={styles.small}>{rule.text}</Text>
            </View>
            <View style={styles.tickPlace}>
              {accepted ? <Tick delay={ticking ? i * 55 : null} /> : null}
            </View>
          </View>
        ))}
      </View>
    </PartSheet>
  );
}

/** Coche verte d'une règle acceptée ; `delay` : elle arrive à son tour, sinon elle est déjà là. */
function Tick({ delay }: { delay: number | null }) {
  const reduced = useReducedMotion();
  return (
    <Animated.View
      aria-hidden
      entering={delay === null || reduced ? undefined : ZoomIn.duration(220).delay(delay)}
      style={styles.tick}
    >
      <Check size={14} color="#ffffff" strokeWidth={3.4} />
    </Animated.View>
  );
}

function KeyBanner() {
  return (
    <View style={styles.key}>
      <Text style={styles.keyBig}>{T.keyBig}</Text>
      <Text style={styles.keyText}>{T.keyText}</Text>
    </View>
  );
}

function ScoreBlock() {
  return (
    <View style={styles.score}>
      <Text style={styles.strong}>{T.scoreTitle}</Text>
      {CHARTER_SCORE_WEIGHTS.map((w) => (
        <View key={w.key} style={styles.scoreRow}>
          <Text style={styles.scoreLabel}>{w.label}</Text>
          <View style={styles.scoreLine}>
            <View aria-hidden style={styles.scoreTrack}>
              <View style={[styles.scoreFill, { width: `${w.weight * 2}%` }]} />
            </View>
            <Text style={styles.scoreValue}>{w.weight} %</Text>
          </View>
        </View>
      ))}
      <Text style={styles.small}>
        {T.scoreNote}
        <Text style={styles.bold}>{T.scoreElite}</Text>.
      </Text>
    </View>
  );
}

const LADDER = {
  info: colors["primary-soft"],
  warning: colors["warning-soft"],
  orange: "#ffe3cc",
  danger: colors["danger-soft"],
} as const;

function Ladder() {
  return (
    <View style={styles.ladder}>
      {CHARTER_LADDER.map((step) => (
        <View key={step.title} style={[styles.rung, { backgroundColor: LADDER[step.tone] }]}>
          <Text style={styles.strong}>{step.title}</Text>
          <Text style={styles.small}>{step.text}</Text>
        </View>
      ))}
    </View>
  );
}

/** Ce que MENAO promet à l'artisan. */
export function PromisesSheet({ index }: { index: number }) {
  return (
    <PartSheet index={index} title={T.promisesTitle} why={T.promisesWhy}>
      <View>
        {T.promises.map((promise) => (
          <View key={promise.title} style={styles.promise}>
            <Text style={styles.strong}>{promise.title}</Text>
            <Text style={styles.small}>{promise.text}</Text>
          </View>
        ))}
      </View>
    </PartSheet>
  );
}

/** Le mot de bienvenue : la cour ouverte derrière la porte bleue. */
export function CheerSection() {
  return (
    <View style={styles.cheer}>
      <Image source={YARD} aria-hidden resizeMode="cover" style={styles.cheerPhoto} />
      <View style={styles.cheerBody}>
        <Text role="heading" style={styles.cheerTitle}>
          {T.cheerTitle}
        </Text>
        {T.cheer.map((p) => (
          <Text key={p} style={styles.cheerText}>
            {p}
          </Text>
        ))}
        <View>
          {T.cheerTrio.map((item) => (
            <Text key={item.text} style={styles.trio}>
              {item.text}
            </Text>
          ))}
        </View>
        <Text style={[styles.cheerText, styles.cheerSign]}>{T.cheerSign}</Text>
      </View>
    </View>
  );
}

/** Engagement de l'artisan (ADR 0117), signé avec la charte. */
export function EngagementSheet() {
  const E = ENGAGEMENT_TEXT;
  return (
    <PartSheet
      title={E.title}
      why={E.why}
      state={ENGAGEMENT_DRAFT ? <Text style={styles.draft}>{E.draft}</Text> : null}
    >
      <Text style={styles.strong}>{E.intro}</Text>
      <View>
        {E.items.map((item) => (
          <View key={item} style={styles.vow}>
            <Check size={16} color={colors.primary} strokeWidth={3} style={styles.vowTick} />
            <Text style={[styles.plain, styles.grow]}>{item}</Text>
          </View>
        ))}
      </View>
    </PartSheet>
  );
}

const SEALED = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 1.5 }, { rotate: "-16deg" }] },
  100: {
    opacity: 1,
    transform: [{ scale: 1 }, { rotate: "-6deg" }],
    easing: Easing.bezier(0.3, 1.5, 0.5, 1),
  },
});

/** Le sceau de MENAO, sur la charte signée. */
export function Seal() {
  return (
    <Animated.View aria-hidden entering={SEALED.duration(420).delay(250)} style={styles.seal}>
      <View style={styles.sealRing}>
        <LogoMark size={60} tone="white" />
      </View>
    </Animated.View>
  );
}

const RULE = "rgba(60, 46, 16, 0.13)";
const TAG = {
  alignSelf: "flex-start",
  overflow: "hidden",
  marginBottom: 4,
  paddingHorizontal: 12,
  paddingVertical: 5,
  borderRadius: 13,
  fontFamily: font.bold,
  fontSize: 12,
} as const;

const styles = StyleSheet.create({
  part: { gap: spacing(4), padding: spacing(5) },
  partHead: { gap: 6 },
  title: {
    fontFamily: font.display,
    fontSize: 25,
    lineHeight: 28,
    letterSpacing: -0.75,
    color: colors.foreground,
  },
  accent: { color: colors.primary },
  why: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.label },
  accepted: { ...TAG, backgroundColor: colors["success-soft"], color: colors.success },
  draft: { ...TAG, backgroundColor: colors["warning-soft"], color: colors.warning },
  hero: { gap: spacing(3), padding: spacing(5) },
  eyebrow: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  heroTitle: {
    fontFamily: font.display,
    fontSize: 32,
    lineHeight: 34,
    letterSpacing: -1.3,
    color: colors.foreground,
  },
  lead: { fontFamily: font.regular, fontSize: 16, lineHeight: 24, color: colors.label },
  journey: { gap: spacing(4), marginTop: spacing(2) },
  step: {
    flexDirection: "row",
    gap: spacing(2),
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "rgba(60, 46, 16, 0.42)",
  },
  stepNumber: {
    width: 36,
    fontFamily: font.display,
    fontSize: 32,
    lineHeight: 34,
    letterSpacing: -1,
    color: colors.primary,
  },
  hints: {
    gap: spacing(2),
    marginTop: spacing(1),
    paddingTop: spacing(4),
    borderTopWidth: 1,
    borderTopColor: RULE,
  },
  bold: { fontFamily: font.bold, color: colors.foreground },
  principle: {
    gap: 4,
    paddingVertical: spacing(4),
    paddingHorizontal: spacing(5),
    borderRadius: 24,
    backgroundColor: colors["primary-soft"],
  },
  strong: { fontFamily: font.bold, fontSize: 16, lineHeight: 22, color: colors.foreground },
  small: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.label },
  plain: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.foreground },
  grow: { flex: 1, minWidth: 0, gap: 3 },
  rule: {
    flexDirection: "row",
    gap: spacing(2),
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: RULE,
  },
  code: {
    width: 38,
    fontFamily: font.bold,
    fontSize: 14,
    lineHeight: 22,
    color: colors["primary-strong"],
  },
  ruleTag: { fontFamily: font.bold, fontSize: 12, color: colors.warning },
  tickPlace: { width: 24 },
  tick: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.success,
  },
  key: { gap: spacing(2), padding: spacing(5), borderRadius: 24, backgroundColor: colors.primary },
  keyBig: {
    fontFamily: font.display,
    fontSize: 60,
    lineHeight: 60,
    letterSpacing: -2.8,
    color: "#ffffff",
  },
  keyText: { fontFamily: font.medium, fontSize: 15, lineHeight: 22, color: "#ffffff" },
  score: { gap: spacing(3) },
  scoreRow: { gap: 5 },
  scoreLabel: { fontFamily: font.regular, fontSize: 14, color: colors.foreground },
  scoreLine: { flexDirection: "row", alignItems: "center", gap: 10 },
  scoreTrack: {
    flex: 1,
    height: 8,
    overflow: "hidden",
    borderRadius: 4,
    backgroundColor: colors["primary-soft"],
  },
  scoreFill: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
  scoreValue: {
    width: 42,
    textAlign: "right",
    fontFamily: font.bold,
    fontSize: 14,
    color: colors.foreground,
  },
  ladder: { gap: spacing(2) },
  rung: { gap: 3, padding: spacing(4), borderRadius: 20 },
  promise: { gap: 3, paddingVertical: 14, borderTopWidth: 1, borderTopColor: RULE },
  vow: {
    flexDirection: "row",
    gap: 10,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: RULE,
  },
  vowTick: { marginTop: 3 },
  cheer: { overflow: "hidden", borderRadius: 28, backgroundColor: "#0b2f63" },
  cheerPhoto: { width: "100%", height: 176 },
  cheerBody: { gap: 14, padding: spacing(6) },
  cheerTitle: {
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 30,
    letterSpacing: -0.85,
    color: "#ffffff",
  },
  cheerText: {
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 24,
    color: "rgba(255, 255, 255, 0.92)",
  },
  cheerSign: { fontFamily: font.semibold, color: "#ffffff" },
  trio: {
    paddingVertical: 13,
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.3)",
    fontFamily: font.display,
    fontSize: 18,
    lineHeight: 22,
    color: "#ffffff",
  },
  seal: {
    width: 116,
    height: 116,
    borderRadius: 58,
    padding: 4,
    backgroundColor: colors.primary,
    transform: [{ rotate: "-6deg" }],
  },
  sealRing: {
    flex: 1,
    borderRadius: 54,
    borderWidth: 2,
    borderColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
});
