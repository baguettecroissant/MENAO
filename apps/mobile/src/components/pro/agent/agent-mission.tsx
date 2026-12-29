import { agentTypography, type AgentMissionStep, type AgentSource } from "@menao/core";
import { Check, Minus } from "lucide-react-native";
import { Linking, StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

const t = fr.proAgent;
const { colors, font, spacing } = theme;

function Mark({ state }: { state: AgentMissionStep["etat"] }) {
  if (state === "faite") {
    return (
      <View style={[styles.mark, { backgroundColor: colors["success-soft"] }]}>
        <Check size={13} strokeWidth={3} color={colors.success} />
      </View>
    );
  }
  if (state === "bloquee") {
    return (
      <View style={[styles.mark, { backgroundColor: colors["warning-soft"] }]}>
        <Minus size={13} strokeWidth={3} color={colors.warning} />
      </View>
    );
  }
  return (
    <View
      style={[
        styles.mark,
        styles.open,
        { borderColor: state === "en_cours" ? colors.primary : colors["border-strong"] },
      ]}
    />
  );
}

/** Longue demande menée en plusieurs étapes (F-472) : où elle en est, et ce qui a bloqué. */
export function MissionSteps({ steps }: { steps: readonly AgentMissionStep[] }) {
  if (steps.length === 0) return null;
  return (
    <View role="list" aria-label={t.mission.label} style={styles.card}>
      {steps.map((step) => (
        <View
          key={step.texte}
          accessible
          role="listitem"
          aria-label={[step.texte, t.mission.states[step.etat], step.note]
            .filter(Boolean)
            .join(", ")}
          style={styles.step}
        >
          <Mark state={step.etat} />
          <View style={styles.fill}>
            <Text style={[styles.text, step.etat === "a_faire" && styles.soft]}>
              {agentTypography(step.texte)}
            </Text>
            {step.note ? <Text style={styles.note}>{agentTypography(step.note)}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Pages web d'où vient la réponse. */
export function Sources({ list }: { list: readonly AgentSource[] }) {
  if (list.length === 0) return null;
  return (
    <View style={styles.sources}>
      <Text style={styles.note}>{t.sources}</Text>
      {list.map(({ titre, url }) => (
        <Text
          key={url}
          role="link"
          numberOfLines={1}
          onPress={() => void Linking.openURL(url).catch(() => undefined)}
          style={styles.link}
        >
          {titre}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...theme.sheet,
    gap: spacing(2.5),
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(4),
    paddingVertical: 14,
  },
  step: { flexDirection: "row", alignItems: "flex-start", gap: spacing(2.5) },
  mark: {
    marginTop: 1,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  open: { borderWidth: 2 },
  fill: { flex: 1, minWidth: 0 },
  text: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.foreground },
  soft: { color: colors["muted-foreground"] },
  note: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  sources: { gap: 2, paddingHorizontal: 4 },
  link: {
    fontFamily: font.semibold,
    fontSize: 14,
    lineHeight: 22,
    color: colors["primary-strong"],
  },
});
