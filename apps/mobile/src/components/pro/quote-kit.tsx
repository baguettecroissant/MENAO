import { Check, ChevronDown, Plus } from "lucide-react-native";
import { Fragment, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { keepTogether } from "@/lib/format";
import { theme } from "@/ui/theme";

const t = fr.proQuote;
const { colors, font, spacing } = theme;

/**
 * Briques du devis (F-455, ADR 0616), comme sur le site : en-tête et étapes Lignes · Aperçu ·
 * Envoi, état d'enregistrement, taux de TVA et pied avec le total.
 */

export const QUOTE_STEPS = ["lines", "preview", "send"] as const;
export type QuoteStep = (typeof QUOTE_STEPS)[number];

/** Titre du chantier et « Marc Bertin, Nice », en tête des trois étapes du devis. */
export function QuoteHead({ title, who }: { title: string; who: string | null }) {
  return (
    <View style={styles.head}>
      <Text role="heading" aria-level={1} style={styles.title}>
        {keepTogether(title)}
      </Text>
      {who ? <Text style={styles.who}>{who}</Text> : null}
    </View>
  );
}

/** Étapes du devis : la courante en bleu nuit, les précédentes se touchent pour y revenir. */
export function QuoteSteps({
  current,
  onBack,
}: {
  current: QuoteStep;
  onBack?: (step: QuoteStep) => void;
}) {
  const index = QUOTE_STEPS.indexOf(current);
  return (
    <View style={styles.steps} role="group" aria-label={t.steps.label}>
      {QUOTE_STEPS.map((step, i) => {
        const now = i === index;
        const label = t.steps[step];
        const body = (
          <>
            <View style={[styles.stepDot, now && styles.dotNow]}>
              <Text style={[styles.stepNumber, now && styles.stepNumberNow]}>{i + 1}</Text>
            </View>
            <Text style={[styles.stepLabel, now && styles.stepLabelNow]}>{label}</Text>
          </>
        );
        return (
          <Fragment key={step}>
            {i > 0 ? <View style={styles.stepLine} /> : null}
            {i < index && onBack ? (
              <Pressable
                role="link"
                hitSlop={8}
                aria-label={`${label}, ${fr.nav.doneStep}`}
                onPress={() => onBack(step)}
                style={({ pressed }) => [styles.step, pressed && styles.dim]}
              >
                {body}
              </Pressable>
            ) : (
              <View
                accessible
                style={styles.step}
                aria-label={now ? `${label}, ${fr.nav.currentStep}` : label}
              >
                {body}
              </View>
            )}
          </Fragment>
        );
      })}
    </View>
  );
}

/** « Enregistré » en vert avec sa coche, à droite de la barre du haut. */
export function SavedState() {
  return (
    <View style={styles.saved} role="status">
      <Check size={14} color={colors.success} strokeWidth={2.6} />
      <Text style={styles.savedText}>{t.statusSaved}</Text>
    </View>
  );
}

/** Pied d'un devis ou d'une facture : le total à gauche, l'action à droite (F-377). */
export function TotalFooter({
  label,
  amount,
  children,
}: {
  label: string;
  amount: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.footer}>
      <View style={styles.footerTotal}>
        <Text style={styles.footerLabel}>{label}</Text>
        <Text style={styles.footerAmount} numberOfLines={1} adjustsFontSizeToFit>
          {amount}
        </Text>
      </View>
      {children}
    </View>
  );
}

/** « TVA 10 % » dans le titre des lignes : le taux de tout le document, se touche pour en changer. */
export function VatPill({
  rate,
  label,
  onPress,
}: {
  rate: string;
  label: string;
  /** Absent (exemple) : le taux se lit, sans plus. */
  onPress?: () => void;
}) {
  return (
    <Pressable
      role={onPress ? "button" : undefined}
      disabled={!onPress}
      aria-label={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.vat, pressed && styles.dim]}
    >
      <Text style={styles.vatText}>{t.vatLine(rate)}</Text>
      {onPress ? <ChevronDown size={17} color={colors.label} /> : null}
    </Pressable>
  );
}

/** « Ajouter une ligne » : cadre en pointillés sous les lignes ; `alone` : rien au-dessus. */
export function AddLine({
  label,
  onPress,
  alone = false,
}: {
  label: string;
  onPress: () => void;
  alone?: boolean;
}) {
  return (
    <View style={[styles.addBox, alone && styles.addAlone]}>
      <Pressable
        role="button"
        onPress={onPress}
        style={({ pressed }) => [styles.add, pressed && styles.pressed]}
      >
        <Plus size={18} color={colors["primary-strong"]} strokeWidth={2.4} />
        <Text style={styles.addText}>{label}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { flexDirection: "row", alignItems: "center", gap: spacing(3.5) },
  footerTotal: { flex: 1, minWidth: 0 },
  footerLabel: { fontFamily: font.regular, fontSize: 15, color: colors["muted-foreground"] },
  footerAmount: {
    fontFamily: font.display,
    fontSize: 27,
    letterSpacing: -0.8,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  vat: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    minHeight: 40,
    paddingLeft: spacing(3.5),
    paddingRight: spacing(3),
    borderRadius: 12,
    backgroundColor: colors["primary-softer"],
  },
  vatText: { fontFamily: font.semibold, fontSize: 15, color: colors.label },
  addBox: {
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3.5),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  addAlone: { paddingTop: spacing(1), borderTopWidth: 0 },
  add: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(2),
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors["border-strong"],
  },
  addText: { fontFamily: font.semibold, fontSize: 15, color: colors["primary-strong"] },
  pressed: { backgroundColor: colors["primary-softer"] },
  dim: { opacity: 0.6 },
  head: { gap: spacing(1) },
  title: {
    fontFamily: font.display,
    fontSize: 29,
    lineHeight: 33,
    letterSpacing: -1.1,
    color: colors.foreground,
  },
  who: {
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 22,
    color: colors["muted-foreground"],
  },
  steps: { flexDirection: "row", alignItems: "center", gap: spacing(2.5) },
  step: { flexDirection: "row", alignItems: "center", gap: spacing(2), minHeight: 32 },
  stepLine: {
    flexShrink: 1,
    width: 18,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors["border-strong"],
  },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#e4e6ef",
  },
  dotNow: { backgroundColor: colors.ink },
  stepNumber: { fontFamily: font.bold, fontSize: 14, color: colors.label },
  stepNumberNow: { color: colors["primary-foreground"] },
  stepLabel: { fontFamily: font.semibold, fontSize: 15.5, color: colors["muted-foreground"] },
  stepLabelNow: { color: colors.ink },
  saved: { flexDirection: "row", alignItems: "center", gap: spacing(1.5) },
  savedText: { fontFamily: font.semibold, fontSize: 14, color: colors.success },
});
