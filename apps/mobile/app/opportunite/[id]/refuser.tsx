import { REFUSAL_REASONS, type RefusalReason } from "@menao/core";
import { refusalSchema } from "@menao/validation";
import { router, useLocalSearchParams } from "expo-router";
import { Info, Users } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { z } from "zod";
import { ActionScreen, ActionSubmit, RadioCards } from "@/components/pro/action-kit";
import { SoftBanner } from "@/components/pro/dossier-kit";
import { ToolField } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { refusalRangeReminder, type JobRange } from "@/lib/job-range";
import { loadMyJobRange } from "@/lib/my-company";
import { refuseRequest } from "@/lib/pro-requests";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";
import { withTeamPermission } from "@/components/team-gate";

const t = fr.proRequests;
const { colors, font, radius, spacing } = theme;
/** Motifs de taille (F-334) en tête, sans pénalité, puis les autres dans l'ordre du cœur. */
const SIZE_REASONS = ["trop_petit", "trop_gros"] as const satisfies readonly RefusalReason[];
const REASONS = [
  ...SIZE_REASONS,
  ...REFUSAL_REASONS.filter((value) => !(SIZE_REASONS as readonly string[]).includes(value)),
].map((value) => ({ value, label: t.reasons[value] }));
const isSizeReason = (value: RefusalReason | null): value is (typeof SIZE_REASONS)[number] =>
  value === "trop_petit" || value === "trop_gros";

/**
 * F-17 « Refuser le chantier », comme sur le site : motif de la liste, précisé si « Autre ».
 * Écran d'action « Nette » (lot 10) : raisons en cartes, bouton rouge collé en bas.
 * Taille de chantiers (F-334) : « Trop petit / Trop gros pour moi » en tête, avec le rappel de la
 * fourchette réglée et un lien pour la modifier.
 */
function RefuseRequestScreen() {
  const { id, partenaires } = useLocalSearchParams<{ id: string; partenaires?: string }>();
  const [reason, setReason] = useState<RefusalReason | null>(null);
  const [detail, setDetail] = useState("");
  const [errors, setErrors] = useState<{ reason?: string; detail?: string }>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [range, setRange] = useState<JobRange | null>(null);

  useEffect(() => {
    let current = true;
    void loadMyJobRange().then((value) => {
      if (current) setRange(value);
    });
    return () => {
      current = false;
    };
  }, []);

  async function submit() {
    const parsed = refusalSchema.safeParse({ reason: reason ?? "", detail });
    if (!parsed.success) {
      const fields = z.flattenError(parsed.error).fieldErrors;
      setErrors({ reason: fields.reason?.[0], detail: fields.detail?.[0] });
      return;
    }
    setErrors({});
    setFailure(null);
    setPending(true);
    const error = await refuseRequest(id, parsed.data.reason, parsed.data.detail);
    setPending(false);
    if (error) return setFailure(error);
    router.back();
  }

  return (
    <ActionScreen
      bar={t.refuse}
      title={t.refuseQuestion}
      lead={t.refusalNoPenalty}
      footer={<ActionSubmit label={t.confirmRefuse} onPress={submit} loading={pending} danger />}
    >
      <RadioCards
        legend={t.refusalLegend}
        hideLegend
        options={REASONS}
        value={reason}
        onChange={(value) => {
          setReason(value);
          setErrors({});
        }}
        error={errors.reason}
      />
      {isSizeReason(reason) && range ? (
        // Tout le bandeau mène au réglage : cible tactile de 44 px au moins.
        <Pressable
          role="link"
          aria-label={`${refusalRangeReminder(reason, range)} ${t.rangeEditLabel}`}
          onPress={() => router.push("/pro-metiers")}
          style={({ pressed }) => [styles.reminder, pressed && styles.pressed]}
        >
          <Info size={16} color={colors.warning} style={styles.reminderIcon} />
          <Text style={styles.reminderText}>
            {refusalRangeReminder(reason, range)}{" "}
            <Text style={styles.reminderLink}>{t.rangeEdit}</Text>
          </Text>
        </Pressable>
      ) : null}
      {reason === "autre" ? (
        <ToolField
          label={t.refusalDetail}
          value={detail}
          onChangeText={(value) => {
            setDetail(value);
            setErrors((prev) => ({ ...prev, detail: undefined }));
          }}
          maxLength={500}
          multiline
          error={errors.detail}
        />
      ) : null}
      {partenaires === "1" ? <SoftBanner icon={Users} text={fr.proPartners.afterRefusal} /> : null}
      {failure ? <Notice tone="error">{failure}</Notice> : null}
    </ActionScreen>
  );
}

const styles = StyleSheet.create({
  reminder: {
    minHeight: 44,
    alignItems: "center",
    flexDirection: "row",
    gap: spacing(2),
    paddingVertical: spacing(2.5),
    paddingHorizontal: spacing(3),
    borderRadius: radius.input,
    backgroundColor: colors["warning-soft"],
  },
  reminderIcon: { flexShrink: 0 },
  reminderText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: "#5c3a06",
  },
  reminderLink: { fontFamily: font.bold, color: colors["primary-strong"] },
  pressed: { opacity: 0.7 },
});

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("requests", RefuseRequestScreen);
