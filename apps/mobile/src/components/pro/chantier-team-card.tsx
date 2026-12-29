import { teamMemberName, type ChantierTeamMember } from "@menao/core";
import { Square, SquareCheck } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { fr } from "@/i18n/fr";
import { loadChantierTeam, saveChantierTeam } from "@/lib/team";
import { Body, Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proChantierTeam;
const { colors, font, spacing } = theme;

/** Équipe du chantier pour le patron ou le chef (ADR 0241) ; null sans membre, sans droit. */
export function useChantierTeam(
  chantierId: string,
  enabled: boolean,
): readonly [ChantierTeamMember[] | null, (members: ChantierTeamMember[]) => void] {
  const [members, setMembers] = useState<ChantierTeamMember[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    loadChantierTeam(chantierId)
      .then((team) => active && setMembers(team))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [chantierId, enabled]);
  return [members, setMembers];
}

/** « Karim Essai, Lucas Essai » : le résumé de la ligne ; null si personne n'y est attribué. */
export const teamSummary = (members: readonly ChantierTeamMember[]): string | null =>
  members
    .filter((m) => m.assigned)
    .map((m) => teamMemberName({ ...m, email: null }))
    .join(", ") || null;

/**
 * « Équipe sur ce chantier » (ADR 0241), à l'intérieur de sa ligne : le patron ou le chef d'équipe
 * coche les membres qui y travaillent, enregistré à chaque choix.
 */
export function ChantierTeamForm({
  chantierId,
  members,
  onChange: setMembers,
}: {
  chantierId: string;
  members: ChantierTeamMember[];
  onChange: (members: ChantierTeamMember[]) => void;
}) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function toggle(userId: string) {
    if (pending) return;
    const next = members.map((m) => (m.userId === userId ? { ...m, assigned: !m.assigned } : m));
    setMembers(next);
    setPending(true);
    setFailed(false);
    const ok = await saveChantierTeam(
      chantierId,
      next.filter((m) => m.assigned).map((m) => m.userId),
    );
    setPending(false);
    if (!ok) {
      setMembers(members);
      setFailed(true);
    }
  }

  return (
    <>
      <Body muted>{t.intro}</Body>
      {members.map((m) => {
        const Icon = m.assigned ? SquareCheck : Square;
        return (
          <Pressable
            key={m.userId}
            role="checkbox"
            aria-checked={m.assigned}
            disabled={pending}
            onPress={() => void toggle(m.userId)}
            style={styles.row}
          >
            <Icon size={22} color={m.assigned ? colors.primary : colors["muted-foreground"]} />
            <Text style={styles.name}>{teamMemberName({ ...m, email: null })}</Text>
            <Text style={styles.role}>{fr.proTeam.roles[m.role]}</Text>
          </Pressable>
        );
      })}
      {failed ? <Notice tone="error">{t.error}</Notice> : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing(3), minHeight: 44 },
  name: { flexShrink: 1, fontFamily: font.medium, fontSize: 15, color: colors.foreground },
  role: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
});
