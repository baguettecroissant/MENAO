import {
  trancheDue,
  type ChantierStatus,
  type PaymentTrigger,
  type ScheduleTrancheStatus,
} from "@menao/core";
import { fr } from "@/i18n/fr";
import { formatCents } from "@/lib/format";
import { Check } from "lucide-react-native";
import type { Ref } from "react";
import { StyleSheet, Text, TextInput, View, type TextInputInstance } from "react-native";
import { theme } from "@/ui/theme";

/**
 * Pièces de l'échéancier de paiement (F-146, maquette lot 40), comme sur le site : couleur de
 * chaque moment, barre segmentée, ligne d'une tranche (pourcentage réglable ou calculé) et frise
 * du client. Calculs dans @menao/core.
 */
const { colors, font, radius, spacing } = theme;

/** Acompte (bleu), démarrage (violet), réception (bleu nuit), comme sur le site. */
export const TRANCHE_COLORS: Record<PaymentTrigger, string> = {
  signature: colors.primary,
  demarrage: colors.violet,
  reception: colors.ink,
};

export function ScheduleBar({
  tranches,
  height = 10,
}: {
  tranches: readonly { percent: number; trigger: PaymentTrigger }[];
  height?: number;
}) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.bar, { height, borderRadius: height / 2 }]}
    >
      {tranches
        .filter((tranche) => tranche.percent > 0)
        .map((tranche) => (
          <View
            key={tranche.trigger}
            style={{ flex: tranche.percent, backgroundColor: TRANCHE_COLORS[tranche.trigger] }}
          />
        ))}
    </View>
  );
}

/**
 * Échéancier d'un chantier en barres (fiche de l'artisan, lot 101) : une barre par tranche, large
 * comme sa part, verte une fois reçue ; dessous le nom, le pourcentage et l'état (« à encaisser »
 * dès que la tranche est due, F-268). Montants et parts venus de l'échéancier enregistré
 * (@menao/core).
 */
export function TrancheBars({
  tranches,
  status = null,
}: {
  tranches: readonly ScheduleTrancheStatus[];
  /** État du chantier : la tranche due et pas encore reçue est marquée « à encaisser ». */
  status?: ChantierStatus | null;
}) {
  const ts = fr.proLiveChantiers.schedule;
  return (
    <View style={styles.tranches} role="list">
      {tranches.map((tranche) => {
        const name = ts.tranches[tranche.trigger];
        const due =
          tranche.paidAt === null && status !== null && trancheDue(tranche.trigger, status);
        const state =
          tranche.paidAt !== null ? ts.received : due ? ts.due : ts.when[tranche.trigger];
        return (
          <View
            key={tranche.trigger}
            role="listitem"
            aria-label={ts.spoken(name, formatCents(tranche.amountCents), tranche.percent, state)}
            style={[styles.tranche, { flex: Math.max(tranche.percent, 22) }]}
          >
            <View
              style={[
                styles.trancheBar,
                tranche.paidAt !== null ? styles.trancheBarPaid : due ? styles.trancheBarDue : null,
              ]}
            />
            <Text style={styles.trancheName} numberOfLines={1}>
              {name}
            </Text>
            <Text style={styles.trancheDetail} numberOfLines={2}>
              {ts.detail(tranche.percent, state)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** Ligne d'une tranche : pastille, titre, moment, pourcentage (champ, ou calculé pour le solde). */
export function TrancheRow({
  trigger,
  title,
  hint,
  percent,
  value,
  onChange,
  label,
  invalid = false,
  first = false,
  amount,
  onBlur,
  inputRef,
}: {
  trigger: PaymentTrigger;
  title: string;
  hint: string;
  percent: number;
  /** Valeur saisie ; sans `onChange`, la part est calculée (solde). */
  value?: string;
  onChange?: (value: string) => void;
  label?: string;
  invalid?: boolean;
  first?: boolean;
  /** Montant de la tranche sur un devis d'exemple (réglages de devis, lot 116). */
  amount?: string;
  onBlur?: () => void;
  inputRef?: Ref<TextInputInstance>;
}) {
  return (
    <View style={[styles.row, !first && styles.rowBorder]}>
      <View style={[styles.dot, { backgroundColor: TRANCHE_COLORS[trigger] }]} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowHint}>{hint}</Text>
        {amount ? <Text style={styles.rowAmount}>{amount}</Text> : null}
      </View>
      {onChange ? (
        <View style={[styles.field, invalid && styles.fieldInvalid]}>
          <TextInput
            ref={inputRef}
            value={value}
            onChangeText={(text) => onChange(text.replace(/\D/g, ""))}
            onBlur={onBlur}
            keyboardType="number-pad"
            maxLength={2}
            accessibilityLabel={label ?? title}
            style={styles.input}
          />
          <Text style={styles.percent}>%</Text>
        </View>
      ) : (
        <View style={[styles.field, styles.fieldFixed]}>
          <Text style={styles.fixed}>{percent} %</Text>
        </View>
      )}
    </View>
  );
}

/** Frise du client : étape faite (coche verte), en cours (bleu) ou à venir (cercle vide). */
export function PaymentTimeline({
  steps,
}: {
  steps: readonly { label: string; detail: string; state: "done" | "now" | "todo" }[];
}) {
  return (
    <View style={styles.timeline}>
      {steps.map((step) => (
        <View key={step.label} style={styles.step}>
          <View
            style={[
              styles.stepDot,
              step.state === "done" && { backgroundColor: colors.success },
              step.state === "now" && { backgroundColor: colors.primary },
              step.state === "todo" && styles.stepTodo,
            ]}
          >
            {step.state === "done" ? <Check size={14} strokeWidth={3} color="#ffffff" /> : null}
          </View>
          <View style={styles.stepText}>
            <Text style={styles.rowTitle}>{step.label}</Text>
            <Text style={styles.rowHint}>{step.detail}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tranches: { flexDirection: "row", gap: spacing(2) },
  tranche: { gap: 4, minWidth: 0 },
  trancheBar: { height: 8, borderRadius: 4, backgroundColor: colors.border, marginBottom: 4 },
  trancheBarPaid: { backgroundColor: colors.success },
  trancheBarDue: { backgroundColor: colors.warning },
  trancheName: { fontFamily: font.bold, fontSize: 14, color: colors.foreground },
  trancheDetail: { fontFamily: font.regular, fontSize: 12, color: colors["muted-foreground"] },
  bar: { flexDirection: "row", gap: 3, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing(3), paddingVertical: spacing(3) },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  dot: { width: 12, height: 12, borderRadius: 6 },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: font.bold, fontSize: 15, lineHeight: 20, color: colors.foreground },
  rowHint: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  rowAmount: { fontFamily: font.semibold, fontSize: 13, lineHeight: 18, color: colors.label },
  field: {
    width: 84,
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 4,
    paddingHorizontal: spacing(3),
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  fieldInvalid: { borderColor: colors.danger },
  fieldFixed: { borderWidth: 0, backgroundColor: colors.background },
  input: {
    flex: 1,
    textAlign: "right",
    fontFamily: font.bold,
    fontSize: 16,
    color: colors.foreground,
    padding: 0,
  },
  percent: { fontFamily: font.medium, fontSize: 15, color: colors["muted-foreground"] },
  fixed: { fontFamily: font.bold, fontSize: 16, color: colors.label },
  timeline: { gap: spacing(3) },
  step: { flexDirection: "row", alignItems: "flex-start", gap: spacing(3) },
  stepDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  stepTodo: { borderWidth: 2, borderColor: colors["border-strong"] },
  stepText: { flex: 1, gap: 2, paddingTop: 2 },
});
