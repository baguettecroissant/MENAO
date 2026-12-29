import { Check } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { formatDay } from "@/lib/format";
import { confirmPlanning, loadMenaoScore } from "@/lib/score";
import { useFocusData } from "@/lib/use-focus-data";
import { Tappable, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proScore;
const { colors, font, radius, spacing } = theme;

/**
 * « Mon planning est à jour », à confirmer chaque semaine même sans changement (score MENAO,
 * ADR 0105) : la date de la dernière confirmation se lit dessous, comme sur le site.
 */
export function PlanningConfirm() {
  const [score, reload] = useFocusData(loadMenaoScore);
  const [pending, setPending] = useState(false);
  if (score === undefined) return null;

  async function confirm() {
    setPending(true);
    const ok = await confirmPlanning();
    if (ok) await reload();
    setPending(false);
    if (ok) toast.success(t.confirmed);
    else toast.error(fr.errors.generic);
  }

  return (
    <View style={styles.wrap}>
      <Tappable
        role="button"
        aria-label={t.confirm}
        aria-busy={pending}
        disabled={pending}
        onPress={() => void confirm()}
        scaleTo={0.98}
        style={styles.button}
      >
        {pending ? (
          <ActivityIndicator color={colors.ink} />
        ) : (
          <>
            <Check size={20} color={colors.ink} strokeWidth={2.3} />
            <Text style={styles.label}>{t.confirm}</Text>
          </>
        )}
      </Tappable>
      {/* Date illisible : le bouton reste, sans dire une date fausse. */}
      {score ? (
        <Text style={styles.when}>
          {score.planning_updated_at
            ? t.planningUpdated(formatDay(score.planning_updated_at))
            : t.planningNever}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing(2) },
  button: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(2.5),
    borderRadius: radius.pill,
    backgroundColor: colors["primary-soft"],
  },
  label: { fontFamily: font.semibold, fontSize: 16, color: colors.ink },
  when: {
    textAlign: "center",
    fontFamily: font.regular,
    fontSize: 14,
    color: colors["muted-foreground"],
  },
});
