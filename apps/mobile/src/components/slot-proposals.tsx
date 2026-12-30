import { CLIENT_HOME_BLUE } from "@menao/ui-tokens";
import { router } from "expo-router";
import { CalendarClock, Clock } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { GroupTitle } from "@/components/list-kit";
import { fr } from "@/i18n/fr";
import { formatDayMonthShort, formatTime } from "@/lib/format";
import { chooseSlot, type SlotProposal } from "@/lib/requests";
import { Notice, Tappable, celebrate } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.myChantiers.slots;
const { colors, font, spacing } = theme;

/**
 * « Rendez-vous à choisir » (ADR 0222), sur l'accueil et dans l'onglet « Chantiers » : le projet
 * concerné, l'artisan et ses créneaux ; un toucher fixe le rendez-vous. Carte bleutée, cerclée de
 * bleu, avec une icône pleine et des créneaux en boutons : elle se distingue des cartes photo des
 * chantiers en cours, juste en dessous (retour de l'utilisateur, 7 décembre 2026).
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
          <View key={p.id} style={styles.card}>
            <View style={styles.head}>
              <View style={styles.icon}>
                <CalendarClock size={20} strokeWidth={2.2} color={colors["primary-foreground"]} />
              </View>
              <View style={styles.headTexts}>
                {project ? (
                  <Text style={styles.project} numberOfLines={2}>
                    {project}
                  </Text>
                ) : null}
                <Text style={styles.from}>{t.from(p.artisan)}</Text>
              </View>
            </View>
            {p.message ? <Text style={styles.message}>{p.message}</Text> : null}
            <View style={styles.slots}>
              {p.slots.map((iso) => {
                const label = fr.proAppointment.suggestion(
                  formatDayMonthShort(iso),
                  formatTime(iso),
                );
                return (
                  <Tappable
                    key={iso}
                    role="button"
                    aria-label={label}
                    onPress={() => choose(p.id, iso)}
                    style={styles.slot}
                  >
                    <Clock size={16} strokeWidth={2.2} color={colors["primary-strong"]} />
                    <Text style={styles.slotText}>{label}</Text>
                  </Tappable>
                );
              })}
            </View>
            <Text style={styles.hint}>{t.hint}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing(3) },
  card: {
    gap: spacing(3),
    padding: spacing(4),
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: CLIENT_HOME_BLUE.ring,
    backgroundColor: colors["primary-softer"],
  },
  head: { flexDirection: "row", alignItems: "flex-start", gap: spacing(3) },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  headTexts: { flex: 1, gap: spacing(1) },
  project: { fontFamily: font.display, fontSize: 17, lineHeight: 22, color: colors.foreground },
  from: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  message: {
    padding: spacing(3),
    borderRadius: 16,
    borderTopLeftRadius: 6,
    backgroundColor: colors.surface,
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors.foreground,
  },
  slots: { gap: spacing(2) },
  slot: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    minHeight: theme.touchTarget,
    paddingHorizontal: spacing(4),
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  slotText: {
    flexShrink: 1,
    fontFamily: font.semibold,
    fontSize: 15,
    color: colors["primary-strong"],
  },
  hint: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
});
