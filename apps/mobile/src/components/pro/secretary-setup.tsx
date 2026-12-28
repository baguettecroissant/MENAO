import { HOURS_PRESETS, type SecretarySetupKey } from "@menao/core";
import { router } from "expo-router";
import { Check, Phone, Play } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { saveHours } from "@/lib/pro-availability";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const tl = fr.proSecretary.line;
const t = tl.setup;
const { colors, font, spacing } = theme;

/**
 * Mise en route de la secrétaire, comme sur le site (F-424, ADR 0592) : tant qu'elle ne peut pas
 * répondre, l'écran commence par ce qu'il reste à faire. Trois étapes, une seule ouverte à la fois,
 * avec son bouton ; les horaires courants se posent d'un toucher.
 */
export function SecretarySetupCard({
  steps,
  next,
  name,
  il,
  la,
  available,
  onChanged,
}: {
  steps: { key: SecretarySetupKey; done: boolean }[];
  next: SecretarySetupKey;
  /** Prénom de la voix choisie. */
  name: string;
  il: string;
  /** « la » ou « le ». */
  la: string;
  /** Un numéro MENAO est ouvert pour recevoir les appels. */
  available: boolean;
  onChanged: () => Promise<void>;
}) {
  const left = steps.filter((step) => !step.done).length;
  return (
    <View style={styles.card}>
      <Text role="heading" style={styles.title}>
        {t.title(left, name)}
      </Text>
      {steps.map((step, index) => {
        const open = step.key === next;
        const { title } = t[step.key];
        return (
          <View key={step.key} style={[styles.step, open && styles.stepOpen]}>
            <View
              style={[
                styles.mark,
                step.done ? styles.markDone : open ? styles.markOpen : styles.markLater,
              ]}
            >
              {step.done ? (
                <Check size={16} strokeWidth={3} color={colors.success} />
              ) : (
                <Text style={[styles.number, open && styles.numberOpen]}>{index + 1}</Text>
              )}
            </View>
            <View style={styles.body}>
              <Text
                style={styles.stepTitle}
                aria-label={step.done ? `${title} (${t.done})` : undefined}
              >
                {title}
              </Text>
              {open ? (
                <>
                  <Text style={styles.text}>
                    {step.key === "ligne"
                      ? available
                        ? t.ligne.text
                        : t.ligne.unavailable(la)
                      : t[step.key].text(il)}
                  </Text>
                  {step.key === "horaires" ? (
                    <HoursStep onChanged={onChanged} />
                  ) : step.key === "verifier" ? (
                    <FicheButton
                      label={t.verifier.action}
                      onPress={() =>
                        router.push({
                          pathname: "/pro-secretaire-brancher",
                          params: { verifier: "1" },
                        })
                      }
                    />
                  ) : available ? (
                    <FicheButton
                      label={tl.connect}
                      icon={Phone}
                      onPress={() => router.push("/pro-secretaire-brancher")}
                    />
                  ) : (
                    <FicheButton
                      label={t.ligne.tryIt}
                      icon={Play}
                      variant="secondary"
                      onPress={() => router.push("/pro-secretaire-reglages")}
                    />
                  )}
                </>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function HoursStep({ onChanged }: { onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function usual() {
    setBusy(true);
    setError(null);
    const result = await saveHours([...HOURS_PRESETS.semaine]);
    if ("error" in result) {
      setBusy(false);
      return setError(result.error);
    }
    toast.success(result.success);
    await onChanged();
    setBusy(false);
  }

  return (
    <View style={styles.hours}>
      <FicheButton label={t.horaires.preset} loading={busy} onPress={() => void usual()} />
      <Text style={styles.presetHours}>{t.horaires.presetHours}</Text>
      <Pressable
        role="link"
        hitSlop={8}
        onPress={() => router.push("/pro-disponibilites")}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <Text style={styles.link}>{t.horaires.other}</Text>
      </Pressable>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing(2.5),
    padding: spacing(4.5),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: theme.cardShadow,
  },
  title: {
    marginBottom: spacing(1),
    fontFamily: font.display,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: colors.foreground,
  },
  step: {
    flexDirection: "row",
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(2.5),
    borderRadius: 18,
    backgroundColor: colors.background,
  },
  stepOpen: {
    paddingVertical: spacing(4),
    borderWidth: 1,
    borderColor: colors["primary-soft"],
    backgroundColor: colors["primary-softer"],
  },
  mark: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  markDone: { backgroundColor: colors["success-soft"] },
  markOpen: { backgroundColor: colors.primary },
  markLater: { backgroundColor: colors.surface },
  number: { fontFamily: font.bold, fontSize: 14, color: colors.label },
  numberOpen: { color: colors["primary-foreground"] },
  body: { flex: 1, minWidth: 0, gap: spacing(2) },
  stepTitle: {
    paddingTop: 3,
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 21,
    letterSpacing: -0.2,
    color: colors.foreground,
  },
  text: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  hours: { gap: spacing(2) },
  presetHours: {
    fontFamily: font.regular,
    fontSize: 13,
    textAlign: "center",
    color: colors["muted-foreground"],
  },
  link: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  pressed: { opacity: 0.6 },
});
