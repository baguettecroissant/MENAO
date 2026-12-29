import { LOGEMENT_USAGES, LOGEMENT_USAGE_TEXTS, type LogementUsage } from "@menao/core";
import { router } from "expo-router";
import { Check, House, KeyRound, Store, Sun, Users, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ActionScreen, ActionSubmit } from "@/components/pro/action-kit";
import { FicheSkeleton } from "@/components/pro/fiche-kit";
import { ToolField } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { loadHomes, saveHome, type SaveHomeResult } from "@/lib/logement";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const m = fr.clientSpace.homes;
const { colors, font, spacing } = theme;

const ICONS: Record<LogementUsage, LucideIcon> = {
  principale: House,
  secondaire: Sun,
  location: KeyRound,
  client: Users,
  autre: Store,
};

/**
 * « À quoi correspond ce logement ? » (F-477) : l'usage et le nom, puis la fiche du nouveau bien
 * s'ouvre, à compléter ligne par ligne.
 */
export function LogementAddScreen() {
  const [homes] = useFocusData(loadHomes);
  const [usage, setUsage] = useState<LogementUsage | null>(null);
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<SaveHomeResult | null>(null);
  if (homes === undefined) return <FicheSkeleton />;
  const failed = result && !result.ok ? result : null;
  const hasMain = homes?.some((home) => home.usage === "principale") ?? false;

  async function submit() {
    if (!usage) return;
    setPending(true);
    const saved = await saveHome(null, {
      usage,
      nom: usage === "principale" ? null : name,
      statut: usage === "location" ? "proprietaire_bailleur" : null,
    });
    setPending(false);
    setResult(saved);
    if (saved.ok) router.replace({ pathname: "/mon-logement", params: { bien: saved.id } });
  }

  return (
    <ActionScreen
      title={m.question}
      footer={<ActionSubmit label={m.next} onPress={submit} loading={pending} disabled={!usage} />}
    >
      {failed?.error ? <Notice tone="error">{failed.error}</Notice> : null}
      <View role="radiogroup" aria-label={m.question} style={styles.list}>
        {LOGEMENT_USAGES.filter((key) => key !== "principale" || !hasMain).map((key) => {
          const Icon = ICONS[key];
          const { choice, hint } = LOGEMENT_USAGE_TEXTS[key];
          const on = usage === key;
          return (
            <Tappable
              key={key}
              role="radio"
              aria-checked={on}
              aria-label={`${choice}, ${hint}`}
              onPress={() => {
                haptic.select();
                setUsage(key);
              }}
              scaleTo={0.985}
              style={[styles.choice, on && styles.choiceOn]}
            >
              <View style={[styles.icon, on && styles.iconOn]}>
                <Icon size={22} color={on ? "#ffffff" : colors.label} />
              </View>
              <View style={styles.texts}>
                <Text style={styles.title}>{choice}</Text>
                <Text style={styles.hint}>{hint}</Text>
              </View>
              {on ? <Check size={22} color={colors.primary} strokeWidth={3} /> : null}
            </Tappable>
          );
        })}
      </View>
      {usage && usage !== "principale" ? (
        <ToolField
          label={usage === "client" ? m.clientName : `${m.name} ${m.optional}`}
          value={name}
          onChangeText={(value) => {
            setName(value);
            setResult(null);
          }}
          placeholder={m.examples[usage]}
          maxLength={80}
          error={failed?.fieldErrors?.nom}
        />
      ) : null}
    </ActionScreen>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing(2.5) },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  choiceOn: { borderColor: colors.primary, backgroundColor: colors["primary-softer"] },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  iconOn: { backgroundColor: colors.primary },
  texts: { flex: 1, minWidth: 0 },
  title: { fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: colors.foreground },
  hint: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
});
