import {
  agentInstant,
  agentTime,
  frenchSpacing,
  minutesToTime,
  parisDateTime,
  type AdviceReason,
  type AdviceSlot,
  type PlanChange,
  type PlanDay,
  type ReviewFigure,
} from "@menao/core";
import { ArrowRight, Check, TriangleAlert, X } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInRight, ReduceMotion } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { capitalize } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { goBack } from "@/lib/navigation";
import { FramedInput } from "@/ui/framed-input";
import { KeyboardShift } from "@/ui/keyboard";
import { theme } from "@/ui/theme";
import { AssistantFace } from "./agent-bell";

const t = fr.proAgent.board;
const { colors, font, radius, spacing } = theme;
/** Beige des petites cases, comme sur le site. */
export const SAND = "#f1eee4";

export const clock = (iso: string) =>
  agentTime(minutesToTime(parisDateTime(new Date(iso)).minutes));

/** Une carte ou un bandeau qui arrive de la droite. */
export const arriving = FadeInRight.duration(320)
  .withInitialValues({ opacity: 0, transform: [{ translateX: 36 }] })
  .reduceMotion(ReduceMotion.System);

/** Écran de l'assistante : son portrait, où l'on en est, et de quoi fermer. */
export function BoardPanel({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children: ReactNode;
}) {
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <AssistantFace size={40} />
        <View style={styles.fill}>
          <Text role="heading" numberOfLines={1} style={styles.headTitle}>
            {title}
          </Text>
          <Text numberOfLines={1} style={styles.headDetail}>
            {detail}
          </Text>
        </View>
        <Pressable
          role="button"
          aria-label={t.close}
          onPress={goBack}
          style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
        >
          <X size={22} color={colors["muted-foreground"]} />
        </Pressable>
      </View>
      <KeyboardShift style={styles.page}>{children}</KeyboardShift>
    </SafeAreaView>
  );
}

export function Muted({ children }: { children: string }) {
  return <Text style={styles.muted}>{frenchSpacing(children)}</Text>;
}

export function Box({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={styles.box}>
      {title ? (
        <Text role="heading" style={styles.boxTitle}>
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

const FIGURE_TONES = {
  bon: colors["success-soft"],
  moyen: colors["warning-soft"],
  mauvais: colors["danger-soft"],
} as const;

/** Deux ou trois chiffres, le plus parlant d'abord. */
export function Figures({ list }: { list: readonly ReviewFigure[] }) {
  return (
    <View style={styles.figures}>
      {list.map(({ nom, valeur, detail, ton }) => (
        <View
          key={nom}
          accessible
          style={[styles.figure, ton ? { backgroundColor: FIGURE_TONES[ton] } : null]}
        >
          <Text style={styles.small}>{frenchSpacing(nom)}</Text>
          <Text style={styles.figureValue}>{frenchSpacing(valeur)}</Text>
          {detail ? <Text style={styles.small}>{frenchSpacing(detail)}</Text> : null}
        </View>
      ))}
    </View>
  );
}

/** Raisons d'un avis, cochées ; `next` : des choses à faire, donc une flèche et non une coche. */
export function Reasons({ list, next }: { list: readonly AdviceReason[]; next?: boolean }) {
  return (
    <View role="list" style={styles.reasons}>
      {list.map(({ texte, attention }) => {
        const Icon = attention ? TriangleAlert : next ? ArrowRight : Check;
        return (
          <View key={texte} role="listitem" style={styles.reason}>
            <Icon
              size={20}
              color={attention ? colors.warning : next ? colors.primary : colors.success}
              style={styles.reasonIcon}
            />
            <Text style={styles.reasonText}>{frenchSpacing(texte)}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** Créneaux à laisser ou à retirer d'un toucher. */
export function Slots({
  list,
  chosen,
  onChange,
}: {
  list: readonly AdviceSlot[];
  chosen: readonly string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <View style={styles.slots}>
      {list.map(({ debut, detail }) => {
        const on = chosen.includes(debut);
        const when = frenchSpacing(capitalize(agentInstant(debut)).replace(" à ", ", "));
        return (
          <Pressable
            key={debut}
            role="checkbox"
            aria-checked={on}
            aria-label={`${when}, ${detail}`}
            onPress={() => {
              haptic.select();
              onChange(
                on
                  ? chosen.filter((d) => d !== debut)
                  : list.map((s) => s.debut).filter((d) => d === debut || chosen.includes(d)),
              );
            }}
            style={({ pressed }) => [styles.slot, on && styles.slotOn, pressed && styles.pressed]}
          >
            <View style={[styles.tick, on && styles.tickOn]}>
              {on ? <Check size={14} strokeWidth={3} color="#ffffff" /> : null}
            </View>
            <View style={styles.fill}>
              <Text style={styles.slotText}>{when}</Text>
              <Text style={styles.small}>{frenchSpacing(detail)}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const LETTER = ["D", "L", "M", "M", "J", "V", "S"];
const worked = (d: PlanDay) => d.etat === "travail" || d.etat === "ajoute";
const dayNumber = (d: PlanDay) => Number(d.date.slice(8));

/** Jours travaillés avant et après, sur la même semaine. */
export function Plan({ plan }: { plan: PlanChange }) {
  return (
    <View style={styles.plan}>
      {(
        [
          [t.before, plan.avant],
          [t.after, plan.apres],
        ] as const
      ).map(([label, days]) => (
        <View
          key={label}
          accessible
          aria-label={`${label} : ${days.filter(worked).map(dayNumber).join(", ")}`}
          style={styles.planRow}
        >
          <Text style={styles.planLabel}>{label}</Text>
          {days.map((d) => {
            const ink = d.etat === "ajoute" ? "#ffffff" : d.etat === "travail" ? colors.ink : null;
            const color = ink ?? colors["muted-foreground"];
            return (
              <View key={d.date} style={[styles.day, styles[d.etat]]}>
                <Text maxFontSizeMultiplier={1.2} style={[styles.dayLetter, { color }]}>
                  {LETTER[new Date(`${d.date}T12:00:00Z`).getUTCDay()]}
                </Text>
                <Text maxFontSizeMultiplier={1.2} style={[styles.dayNumber, { color }]}>
                  {dayNumber(d)}
                </Text>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

export function MessageField({
  label,
  value,
  max,
  placeholder,
  corner,
  onChange,
}: {
  label: string;
  value: string;
  placeholder?: string;
  /** Dans le coin du champ : la dictée. */
  corner?: ReactNode;
  max: number;
  onChange: (text: string) => void;
}) {
  const [active, setActive] = useState(false);
  const field = (
    <FramedInput
      frame={[styles.message, active && styles.messageActive]}
      style={[styles.messageText, corner ? styles.messageCorner : null]}
      aria-label={label}
      placeholder={placeholder}
      placeholderTextColor={colors["subtle-foreground"]}
      value={value}
      maxLength={max}
      multiline
      scrollEnabled={false}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
      onChangeText={onChange}
    />
  );
  return corner ? (
    <View>
      {field}
      <View pointerEvents="box-none" style={styles.corner}>
        {corner}
      </View>
    </View>
  ) : (
    field
  );
}

/** Bandeau vert : c'est décidé, ça part bientôt, et ça s'arrête encore. */
export function Leaving({
  text,
  detail,
  action = t.cancel,
  onPress,
}: {
  text: string;
  detail?: string;
  action?: string;
  /** Rend le refus éventuel, montré à la place du détail. */
  onPress?: () => Promise<string | null>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const small = error ?? detail;
  return (
    <Animated.View role="status" entering={arriving} style={styles.leaving}>
      <View style={[styles.fill, styles.leavingTexts]}>
        <Text style={styles.leavingText}>{frenchSpacing(text)}</Text>
        {small ? (
          <Text role={error ? "alert" : undefined} style={[styles.small, error && styles.refused]}>
            {frenchSpacing(small)}
          </Text>
        ) : null}
      </View>
      {onPress ? (
        <Pressable
          role="button"
          aria-disabled={busy}
          disabled={busy}
          onPress={async () => {
            haptic.tap();
            setBusy(true);
            setError(await onPress());
            setBusy(false);
          }}
          style={({ pressed }) => [
            styles.leavingButton,
            pressed && styles.leavingPressed,
            busy && styles.pressed,
          ]}
        >
          <Text style={styles.leavingAction}>{action}</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  fill: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    minHeight: 60,
    paddingLeft: spacing(4),
    paddingRight: spacing(1.5),
    paddingBottom: spacing(2),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headTitle: { fontFamily: font.bold, fontSize: 17, lineHeight: 22, color: colors.foreground },
  headDetail: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  close: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    borderRadius: theme.touchTarget / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  closePressed: { backgroundColor: colors["primary-soft"] },
  page: { backgroundColor: colors.background },
  muted: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors["muted-foreground"],
  },
  small: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  box: {
    paddingHorizontal: spacing(4),
    paddingVertical: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: theme.cardShadow,
  },
  boxTitle: {
    marginBottom: spacing(2),
    fontFamily: font.semibold,
    fontSize: 14,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  figures: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  figure: {
    flexGrow: 1,
    flexBasis: 136,
    paddingHorizontal: 14,
    paddingVertical: spacing(3),
    borderRadius: 14,
    backgroundColor: SAND,
  },
  figureValue: {
    fontFamily: font.bold,
    fontSize: 20,
    lineHeight: 25,
    letterSpacing: -0.4,
    color: colors.foreground,
    fontVariant: ["tabular-nums"],
  },
  reasons: { gap: spacing(2) },
  reason: { flexDirection: "row", gap: spacing(2.5) },
  reasonIcon: { marginTop: 1 },
  reasonText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors.foreground,
  },
  slots: { gap: spacing(2) },
  slot: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  slotOn: { borderColor: colors.primary, backgroundColor: colors["primary-softer"] },
  slotText: { fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: colors.foreground },
  tick: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors["border-strong"],
    alignItems: "center",
    justifyContent: "center",
  },
  tickOn: { borderColor: colors.primary, backgroundColor: colors.primary },
  plan: { gap: spacing(2.5) },
  planRow: { flexDirection: "row", alignItems: "center", gap: spacing(1) },
  planLabel: {
    width: 46,
    fontFamily: font.regular,
    fontSize: 13,
    color: colors["muted-foreground"],
  },
  day: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 8 },
  vide: { backgroundColor: SAND },
  travail: { backgroundColor: colors["primary-soft"] },
  ajoute: { backgroundColor: colors.ink },
  libere: { borderWidth: 1.5, borderStyle: "dashed", borderColor: colors["border-strong"] },
  dayLetter: { fontFamily: font.regular, fontSize: 12, lineHeight: 15 },
  dayNumber: { fontFamily: font.bold, fontSize: 15, lineHeight: 18 },
  message: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fbfaf5",
  },
  messageActive: {
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    boxShadow: "0 0 0 4px rgba(72, 105, 246, 0.18)",
  },
  messageText: {
    minHeight: 80,
    paddingHorizontal: 14,
    paddingTop: spacing(3),
    paddingBottom: spacing(3),
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 23,
    color: colors.foreground,
    textAlignVertical: "top",
  },
  messageCorner: { paddingRight: 60 },
  corner: { position: "absolute", right: 8, bottom: 8 },
  leaving: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    minHeight: 56,
    paddingLeft: 14,
    paddingRight: spacing(1.5),
    paddingVertical: spacing(1.5),
    borderRadius: 14,
    backgroundColor: colors["success-soft"],
  },
  leavingTexts: { gap: 1 },
  leavingText: {
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.foreground,
  },
  leavingButton: {
    minHeight: theme.touchTarget,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: radius.pill,
  },
  leavingPressed: { backgroundColor: colors.surface },
  leavingAction: { fontFamily: font.semibold, fontSize: 15, color: colors.ink },
  refused: { color: colors.danger },
});
