import {
  CHARTER_LADDER,
  CHARTER_RULES,
  CHARTER_SCORE_WEIGHTS,
  CHARTER_TEXT,
  ENGAGEMENT_DRAFT,
  ENGAGEMENT_TEXT,
  type CharterIcon,
  type CharterSection,
} from "@menao/core";
import {
  ArrowDown,
  Award,
  BarChart3,
  Check,
  Clock,
  Compass,
  CreditCard,
  FileText,
  Flag,
  Hand,
  Handshake,
  Hash,
  Heart,
  PenLine,
  Rocket,
  Scale,
  ShieldCheck,
  Smile,
  Star,
  Target,
  TrendingUp,
  Trophy,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { Easing, Keyframe } from "react-native-reanimated";
import { LogoMark } from "@/components/logo";
import { DeskSheet, INK, PENCIL } from "@/components/scene/desk";
import { DashRule, PencilCheck, PencilFrame } from "@/components/scene/pencil";
import { Tape } from "@/components/scene/tape-bar";
import { theme } from "@/ui/theme";

/**
 * La charte qualité dans le dossier de l'artisan (F-444), comme sur le site (F-348) : un document
 * qu'on lit et qu'on accepte feuille par feuille. Une marge rouge, les numéros des règles dans la
 * marge, une coche au crayon à chaque règle acceptée. Le texte vient de `packages/core`.
 */
const T = CHARTER_TEXT;
const { colors, font, spacing } = theme;
const MARGIN = 50;
const INNER = 14;

const SECTION_ICONS: Record<CharterIcon, LucideIcon> = {
  clock: Clock,
  heart: Heart,
  tool: Wrench,
  shield: ShieldCheck,
  star: Star,
  flag: Flag,
};
/** Les émoticônes du texte, redessinées au crayon : dans l'ordre des listes de la charte. */
const JOURNEY_ICONS = [Handshake, Star, Rocket];
const PROMISE_ICONS = [
  Target,
  Compass,
  PenLine,
  CreditCard,
  Zap,
  Wrench,
  Scale,
  FileText,
  BarChart3,
  Hand,
];
const CHEER_ICONS = [TrendingUp, Smile, Handshake];
const CHIP_ICONS = [Rocket, Award, Star];
/** « 🚀 Ta note Menao boostée » : l'émoticône est déjà dessinée à côté. */
const withoutEmoji = (text: string) =>
  text.replace(/\p{Extended_Pictographic}|\u{FE0F}/gu, "").trim();

/** Pile de feuilles : celles du dessous dépassent, jusqu'à la dernière. */
export function Pile({ left, children }: { left: number; children: ReactNode }) {
  return (
    <View>
      {left > 1 ? <View aria-hidden style={[styles.under, styles.underLow]} /> : null}
      {left > 0 ? <View aria-hidden style={[styles.under, styles.underHigh]} /> : null}
      {children}
    </View>
  );
}

/** Feuille à marge rouge : son icône dans la marge, son titre, puis son contenu. */
export function MarginSheet({
  icon: Icon,
  title,
  why,
  state,
  children,
}: {
  icon: LucideIcon;
  title: string;
  why?: string;
  state?: ReactNode;
  children: ReactNode;
}) {
  return (
    <DeskSheet style={styles.margin}>
      <View aria-hidden style={styles.redLine} />
      <View>
        <View aria-hidden style={styles.inMargin}>
          <Icon size={24} color={PENCIL} strokeWidth={2} />
        </View>
        <Text role="heading" aria-level={2} style={styles.title}>
          {title}
        </Text>
        {state}
        {why ? <Text style={styles.why}>{why}</Text> : null}
      </View>
      {children}
    </DeskSheet>
  );
}

/** Introduction : le titre, les trois temps, les deux modes d'emploi. */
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
        {T.journey.map((step, i) => {
          const Icon = JOURNEY_ICONS[i] ?? Star;
          return (
            <View key={step.title} style={styles.stage}>
              {i > 0 ? <ArrowDown size={20} color={PENCIL} strokeWidth={2.4} /> : null}
              <View style={styles.step}>
                <Icon size={30} color={PENCIL} strokeWidth={1.8} />
                <View style={styles.stepNumber}>
                  <Text allowFontScaling={false} style={styles.stepNumberText}>
                    {i + 1}
                  </Text>
                </View>
                <Text style={styles.strong}>{step.title}</Text>
                <Text style={styles.small}>{step.text}</Text>
              </View>
            </View>
          );
        })}
      </View>
      <View style={styles.hint}>
        <Hash size={20} color={PENCIL} />
        <Text style={styles.hintText}>
          <Text style={styles.bold}>{T.codeHintStrong}</Text>
          {T.codeHintBefore}
          <Text style={styles.bold}>{CHARTER_RULES[0]?.code}</Text>
          {T.codeHintAfter}
        </Text>
      </View>
      <View style={styles.hint}>
        <Hand size={20} color={PENCIL} />
        <Text style={[styles.hintText, styles.muted]}>{howTo}</Text>
      </View>
    </DeskSheet>
  );
}

export function PrincipleCard() {
  return (
    <DeskSheet style={styles.principle}>
      <Text role="heading" style={styles.strong}>
        {T.principleTitle}
      </Text>
      <Text style={styles.small}>{T.principle}</Text>
    </DeskSheet>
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
  /** Les règles se cochent l'une après l'autre, juste avant la feuille suivante. */
  ticking: boolean;
  /** « Validé », sur une partie déjà acceptée. */
  tag: string;
}) {
  return (
    <MarginSheet
      icon={SECTION_ICONS[section.icon]}
      title={`${index + 1}. ${section.title}`}
      why={section.why}
      state={accepted && !ticking ? <Text style={styles.accepted}>{tag}</Text> : null}
    >
      {section.key ? <KeyBanner /> : null}
      {section.score ? <ScoreBlock /> : null}
      {section.ladder ? <Ladder /> : null}
      <View style={styles.rules}>
        {section.rules.map((rule, i) => (
          <View key={rule.title}>
            <DashRule />
            <View style={styles.rule}>
              <View style={styles.codeBox}>
                <Text allowFontScaling={false} style={styles.code}>
                  {`R${index + 1}.${i + 1}`}
                </Text>
                {accepted ? <PencilCheck width={30} delay={ticking ? i * 55 : 0} /> : null}
              </View>
              <Text style={styles.strong}>
                {rule.title}
                {rule.tag ? <Text style={styles.ruleTag}>{`  ${rule.tag}`}</Text> : null}
              </Text>
              <Text style={styles.small}>{rule.text}</Text>
            </View>
          </View>
        ))}
      </View>
    </MarginSheet>
  );
}

/** « 72 h », entouré au crayon. */
function KeyBanner() {
  return (
    <View style={styles.key}>
      <View style={styles.keyBig}>
        <PencilFrame />
        <Text style={styles.keyText}>{T.keyBig}</Text>
      </View>
      <Text style={styles.keyWhy}>{T.keyText}</Text>
    </View>
  );
}

function ScoreBlock() {
  return (
    <View style={styles.score}>
      <Text style={styles.scoreTitle}>{T.scoreTitle}</Text>
      {CHARTER_SCORE_WEIGHTS.map((w) => (
        <View key={w.key} style={styles.scoreRow}>
          <Text style={styles.scoreLabel}>{w.label}</Text>
          <View style={styles.scoreLine}>
            <View style={styles.scoreTape}>
              <Tape share={(w.weight * 2) / 100} />
            </View>
            <Text style={styles.scoreValue}>{w.weight} %</Text>
          </View>
        </View>
      ))}
      <Text style={styles.small}>
        {T.scoreNote}
        <Text style={styles.bold}>{T.scoreElite}</Text>.
      </Text>
      <DeskSheet kraft style={styles.cup}>
        <Trophy size={40} color="#6b430a" strokeWidth={1.7} />
        <Text style={styles.cupTitle}>{T.challengeTitle}</Text>
        <Text style={styles.cupText}>{T.challengeText}</Text>
        <View style={styles.chips}>
          {T.challengeChips.map((chip, i) => {
            const Icon = CHIP_ICONS[i] ?? Star;
            return (
              <View key={chip} style={styles.chip}>
                <Icon size={13} color="#2c1c07" strokeWidth={2.2} />
                <Text style={styles.chipText}>{withoutEmoji(chip)}</Text>
              </View>
            );
          })}
        </View>
      </DeskSheet>
    </View>
  );
}

const LADDER = {
  info: colors["primary-softer"],
  warning: colors["warning-soft"],
  orange: "#ffe3cc",
  danger: colors["danger-soft"],
} as const;

function Ladder() {
  return (
    <View style={styles.ladder}>
      {CHARTER_LADDER.map((step) => (
        <View key={step.title} style={[styles.rung, { backgroundColor: LADDER[step.tone] }]}>
          <View aria-hidden style={styles.rungEdge} />
          <Text style={styles.rungTitle}>{step.title}</Text>
          <Text style={styles.rungText}>{step.text}</Text>
        </View>
      ))}
    </View>
  );
}

/** Ce que MENAO promet à l'artisan. */
export function PromisesSheet({ index }: { index: number }) {
  return (
    <MarginSheet icon={Handshake} title={`${index}. ${T.promisesTitle}`} why={T.promisesWhy}>
      <View style={styles.rules}>
        {T.promises.map((promise, i) => {
          const Icon = PROMISE_ICONS[i] ?? Check;
          return (
            <View key={promise.title}>
              <DashRule />
              <View style={styles.promise}>
                <Icon size={21} color={PENCIL} strokeWidth={1.9} />
                <View style={styles.grow}>
                  <Text style={styles.strong}>{promise.title}</Text>
                  <Text style={styles.plain}>{promise.text}</Text>
                </View>
              </View>
            </View>
          );
        })}
      </View>
    </MarginSheet>
  );
}

export function CheerSection() {
  return (
    <DeskSheet kraft style={styles.cheer}>
      <Text role="heading" style={styles.cheerTitle}>
        {withoutEmoji(T.cheerTitle)}
      </Text>
      {T.cheer.map((p) => (
        <Text key={p} style={styles.cheerText}>
          {p}
        </Text>
      ))}
      <View style={styles.trio}>
        {T.cheerTrio.map((item, i) => {
          const Icon = CHEER_ICONS[i] ?? Star;
          return (
            <View key={item.text} style={styles.trioItem}>
              <Icon size={20} color={PENCIL} strokeWidth={2} />
              <Text style={styles.trioText}>{item.text}</Text>
            </View>
          );
        })}
      </View>
      <Text style={[styles.cheerText, styles.bold]}>{T.cheerSign}</Text>
    </DeskSheet>
  );
}

/** Engagement de l'artisan (ADR 0117), signé avec la charte. */
export function EngagementSheet() {
  const E = ENGAGEMENT_TEXT;
  return (
    <MarginSheet
      icon={ShieldCheck}
      title={E.title}
      state={ENGAGEMENT_DRAFT ? <Text style={styles.draft}>{E.draft}</Text> : null}
    >
      <Text style={styles.small}>{E.why}</Text>
      <Text style={styles.strong}>{E.intro}</Text>
      <View>
        {E.items.map((item) => (
          <View key={item}>
            <DashRule />
            <View style={styles.vow}>
              <Check size={16} color={PENCIL} strokeWidth={3} />
              <Text style={[styles.plain, styles.grow]}>{item}</Text>
            </View>
          </View>
        ))}
      </View>
    </MarginSheet>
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
        <LogoMark size={68} tone="white" />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  under: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 6,
    backgroundColor: "#f3e9d3",
    boxShadow: "0 1px 1px rgba(10, 18, 62, 0.3), 0 12px 20px -10px rgba(8, 14, 50, 0.6)",
  },
  underHigh: { transform: [{ translateX: 2 }, { translateY: 6 }, { rotate: "0.5deg" }] },
  underLow: { transform: [{ translateX: -2 }, { translateY: 8 }, { rotate: "-0.4deg" }] },
  margin: {
    gap: spacing(3),
    paddingTop: spacing(6),
    paddingBottom: 22,
    paddingRight: spacing(4),
    paddingLeft: MARGIN + INNER,
  },
  redLine: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: MARGIN,
    width: 1,
    backgroundColor: "rgba(206, 84, 70, 0.55)",
  },
  inMargin: {
    position: "absolute",
    top: 1,
    left: -(MARGIN + INNER),
    width: MARGIN,
    alignItems: "center",
  },
  title: {
    fontFamily: font.display,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: INK.strong,
  },
  why: {
    marginTop: 2,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: INK.muted,
  },
  accepted: {
    alignSelf: "flex-start",
    overflow: "hidden",
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: colors["success-soft"],
    fontFamily: font.bold,
    fontSize: 12,
    color: colors.success,
  },
  draft: {
    alignSelf: "flex-start",
    overflow: "hidden",
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: colors["warning-soft"],
    fontFamily: font.bold,
    fontSize: 12,
    color: colors.warning,
  },
  hero: { gap: spacing(4), padding: spacing(6) },
  eyebrow: {
    fontFamily: font.bold,
    fontSize: 12,
    letterSpacing: 0.72,
    textTransform: "uppercase",
    color: colors["primary-strong"],
  },
  heroTitle: {
    fontFamily: font.display,
    fontSize: 30,
    lineHeight: 37,
    letterSpacing: -1,
    color: INK.strong,
  },
  accent: { color: colors.primary },
  lead: { fontFamily: font.regular, fontSize: 16, lineHeight: 24, color: INK.muted },
  journey: { gap: spacing(2) },
  stage: { alignItems: "center", gap: spacing(2) },
  step: {
    alignSelf: "stretch",
    gap: spacing(2),
    padding: spacing(4),
    borderRadius: 3,
    backgroundColor: "#fffefb",
    boxShadow: "0 0 0 1px rgba(120, 98, 52, 0.18), 0 10px 18px -10px rgba(52, 34, 8, 0.5)",
  },
  stepNumber: {
    position: "absolute",
    top: 14,
    right: 14,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: PENCIL,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumberText: { fontFamily: font.bold, fontSize: 12, color: PENCIL },
  hint: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  hintText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: INK.strong,
  },
  muted: { color: INK.muted },
  bold: { fontFamily: font.bold },
  principle: { gap: 6, padding: spacing(4) },
  strong: { fontFamily: font.bold, fontSize: 16, lineHeight: 22, color: INK.strong },
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: INK.muted },
  plain: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: INK.strong },
  grow: { flex: 1 },
  rules: { marginTop: 2 },
  rule: { gap: 4, paddingVertical: 14 },
  codeBox: {
    position: "absolute",
    top: 16,
    left: -(MARGIN + INNER),
    width: MARGIN,
    alignItems: "center",
  },
  code: { fontFamily: font.bold, fontSize: 13, color: PENCIL },
  ruleTag: { fontFamily: font.bold, fontSize: 12, color: colors.warning },
  key: { gap: spacing(3), paddingTop: 6, paddingBottom: 4 },
  keyBig: { alignSelf: "flex-start", paddingTop: 8, paddingBottom: 10, paddingHorizontal: 18 },
  keyText: {
    fontFamily: font.display,
    fontSize: 48,
    lineHeight: 52,
    letterSpacing: -1.8,
    color: PENCIL,
  },
  keyWhy: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: INK.label },
  score: { gap: spacing(2.5) },
  scoreTitle: { fontFamily: font.bold, fontSize: 14, color: INK.strong },
  scoreRow: { gap: 4 },
  scoreLabel: { fontFamily: font.regular, fontSize: 14, color: INK.strong },
  scoreLine: { flexDirection: "row", alignItems: "center", gap: 10 },
  scoreTape: { flex: 1 },
  scoreValue: {
    width: 42,
    textAlign: "right",
    fontFamily: font.bold,
    fontSize: 14,
    color: INK.strong,
  },
  cup: { gap: spacing(1.5), marginTop: spacing(2), padding: spacing(4) },
  cupTitle: { fontFamily: font.bold, fontSize: 17, lineHeight: 23, color: "#2c1c07" },
  cupText: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: "#4a320f" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: "rgba(74, 50, 15, 0.55)",
    backgroundColor: "rgba(255, 253, 247, 0.34)",
  },
  chipText: { fontFamily: font.bold, fontSize: 12, color: "#2c1c07" },
  ladder: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  rung: {
    flexGrow: 1,
    flexBasis: "46%",
    gap: 4,
    overflow: "hidden",
    borderRadius: 3,
    padding: 12,
    paddingTop: 14,
  },
  rungEdge: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: "rgba(27, 34, 51, 0.72)",
  },
  rungTitle: { fontFamily: font.bold, fontSize: 14, lineHeight: 19, color: INK.strong },
  rungText: { fontFamily: font.regular, fontSize: 13.5, lineHeight: 19, color: INK.label },
  promise: { flexDirection: "row", alignItems: "flex-start", gap: 11, paddingVertical: 12 },
  vow: { flexDirection: "row", alignItems: "flex-start", gap: 8, paddingVertical: 10 },
  cheer: { gap: 14, padding: spacing(6) },
  cheerTitle: {
    fontFamily: font.display,
    fontSize: 24,
    lineHeight: 29,
    letterSpacing: -0.6,
    color: "#2c1c07",
  },
  cheerText: { fontFamily: font.regular, fontSize: 16, lineHeight: 24, color: "#3a270b" },
  trio: { gap: 10 },
  trioItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 3,
    backgroundColor: "#fffefb",
    boxShadow: "0 8px 16px -8px rgba(52, 34, 8, 0.6)",
  },
  trioText: { flex: 1, fontFamily: font.bold, fontSize: 16, color: "#2c1c07" },
  seal: {
    width: 132,
    height: 132,
    borderRadius: 66,
    padding: 5,
    backgroundColor: colors["primary-strong"],
    boxShadow: "0 10px 20px -8px rgba(20, 32, 110, 0.7)",
    transform: [{ rotate: "-6deg" }],
  },
  sealRing: {
    flex: 1,
    borderRadius: 61,
    borderWidth: 1.5,
    borderColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
});
