import { agentMatches, teamCan, type ArtisanNoteLink } from "@menao/core";
import { HardHat, UserRound } from "lucide-react-native";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { ListSearch } from "@/components/list-kit";
import { FoldGroup, FoldRow } from "@/components/pro/fold";
import { fr } from "@/i18n/fr";
import { loadArtisanChantiers } from "@/lib/pro-chantiers";
import { carnetKey, loadCarnet } from "@/lib/pro-clients";
import { useTeamPosition } from "@/lib/team";
import { useFocusData } from "@/lib/use-focus-data";
import { theme } from "@/ui/theme";

const t = fr.proNotes;
const { colors, font, spacing } = theme;
/** Sans recherche, les plus récents suffisent. */
const SHORT = 8;

/** « Ranger avec… » (F-481), comme sur le site : un de ses chantiers, ou un client de son carnet. */
export function NoteLinkSheet({
  visible,
  current,
  onPick,
  onClose,
}: {
  visible: boolean;
  current: ArtisanNoteLink | null;
  onPick: (link: ArtisanNoteLink) => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t.linkTitle}
      closeLabel={fr.proQuickActions.close}
      large
    >
      <Choices current={current} onPick={onPick} />
    </BottomSheet>
  );
}

function Choices({
  current,
  onPick,
}: {
  current: ArtisanNoteLink | null;
  onPick: (link: ArtisanNoteLink) => void;
}) {
  const position = useTeamPosition();
  // Le carnet de clients va avec l'argent de l'entreprise (ADR 0466).
  const money = !position || teamCan(position, "money");
  const [rows] = useFocusData(loadArtisanChantiers, undefined, "tab:chantiers");
  const [carnet] = useFocusData(
    useCallback(() => (money ? loadCarnet() : Promise.resolve(null)), [money]),
    undefined,
    carnetKey,
  );
  const [query, setQuery] = useState("");
  const chantiers: ArtisanNoteLink[] = (rows ?? []).map((c) => ({
    kind: "chantier",
    id: c.chantier_id,
    title: c.title,
    detail:
      [[c.client_first_name, c.client_last_name].filter(Boolean).join(" "), c.ville_nom]
        .filter(Boolean)
        .join(", ") || null,
  }));
  // Un client venu par MENAO se retrouve par son chantier.
  const clients: ArtisanNoteLink[] = (carnet?.clients ?? [])
    .filter((c) => c.origin === "client" && !c.archived)
    .map((c) => ({ kind: "client", id: c.client_id, title: c.display_name, detail: c.ville_nom }));
  const searching = query.trim().length > 1;
  const pick = (links: ArtisanNoteLink[]) =>
    searching ? agentMatches(links, query, (l) => [l.title, l.detail]) : links.slice(0, SHORT);
  const groups = [
    { title: t.chantiers, icon: HardHat, links: pick(chantiers) },
    { title: t.clients, icon: UserRound, links: pick(clients) },
  ].filter((g) => g.links.length > 0);
  return (
    <View style={styles.body}>
      <ListSearch value={query} onChangeText={setQuery} placeholder={t.linkSearch} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {groups.length === 0 ? (
          <Text style={styles.muted}>
            {rows === undefined ? t.loading : searching ? t.linkNoMatch : t.linkEmpty}
          </Text>
        ) : null}
        {groups.map((group) => (
          <View key={group.title} style={styles.group}>
            <Text role="heading" style={styles.heading}>
              {group.title}
            </Text>
            <FoldGroup>
              {group.links.map((link) => (
                <FoldRow
                  key={link.id}
                  icon={group.icon}
                  title={link.title}
                  detail={current?.id === link.id ? t.linkHere : (link.detail ?? undefined)}
                  onPress={() => onPick(link)}
                />
              ))}
            </FoldGroup>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flexShrink: 1, gap: spacing(3) },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: spacing(4), paddingBottom: spacing(2) },
  group: { gap: spacing(2) },
  heading: { fontFamily: font.semibold, fontSize: 14, color: colors["muted-foreground"] },
  muted: {
    fontFamily: font.regular,
    fontSize: 16,
    textAlign: "center",
    paddingVertical: spacing(4),
    color: colors["muted-foreground"],
  },
});
