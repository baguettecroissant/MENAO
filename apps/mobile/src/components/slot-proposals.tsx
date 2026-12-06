import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { GroupTitle } from "@/components/list-kit";
import { FicheCard } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { formatDayMonthShort, formatTime } from "@/lib/format";
import { chooseSlot, type SlotProposal } from "@/lib/requests";
import { Body, Chip, Notice, celebrate } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.myChantiers.slots;
const { colors, font, spacing } = theme;

/**
 * « Rendez-vous à choisir » (ADR 0222), sur l'accueil et dans l'onglet « Chantiers » : le projet
 * concerné, l'artisan et ses créneaux ; un toucher fixe le rendez-vous.
 */
export function SlotProposals({
  proposals,
  projectTitle,
}: {
  proposals: readonly SlotProposal[];
  /** Nom du projet de chaque demande (sujet), par identifiant de projet. */
  projectTitle: ReadonlyMap<string, string>;
}) {
  const [error, setError] = useState<string | null>(null);
  if (proposals.length === 0) return null;

  async function choose(proposalId: string, slot: string) {
    setError(null);
    const result = await chooseSlot(proposalId, slot);
    if ("error" in result) return setError(result.error);
    celebrate(fr.moments.appointment);
    router.push(`/chantier/${result.chantierId}`);
  }

  return (
    <View style={styles.group}>
      <GroupTitle title={t.title} count={proposals.length} />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {proposals.map((p) => {
        const project = projectTitle.get(p.projectId);
        return (
          <FicheCard key={p.id} padding={4} gap={0}>
            {project ? (
              <Text style={styles.project} numberOfLines={2}>
                {project}
              </Text>
            ) : null}
            <Text style={styles.from}>{t.from(p.artisan)}</Text>
            <View style={styles.chips}>
              {p.slots.map((iso) => (
                <Chip
                  key={iso}
                  label={fr.proAppointment.suggestion(formatDayMonthShort(iso), formatTime(iso))}
                  onPress={() => choose(p.id, iso)}
                />
              ))}
            </View>
            <Body muted>{t.hint}</Body>
          </FicheCard>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing(3) },
  project: {
    fontFamily: font.display,
    fontSize: 17,
    lineHeight: 22,
    color: colors.foreground,
    marginBottom: spacing(1),
  },
  from: {
    fontFamily: font.semibold,
    fontSize: 14.5,
    color: colors["primary-strong"],
    marginBottom: spacing(2),
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2), marginBottom: spacing(2) },
});
