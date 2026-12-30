import { letterExcerpt, matchLetters } from "@menao/core";
import { router } from "expo-router";
import { Pencil } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ListSearch } from "@/components/list-kit";
import { FicheButton, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { formatDay } from "@/lib/format";
import { LETTERS_KEY, loadLetters } from "@/lib/pro-letters";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proLetters;
const { colors, font, spacing } = theme;
/** En dessous, chercher prend plus de temps que lire. */
const SEARCH_FROM = 6;

/** « Mes courriers » (F-489, ADR 0650), comme sur le site : au patron seul. */
function LettersScreen() {
  const [box, reload] = useFocusData(loadLetters, undefined, LETTERS_KEY);
  const [query, setQuery] = useState("");
  if (box === undefined) return <FicheSkeleton title={t.title} />;
  const letters = box?.letters ?? [];
  const shown = matchLetters(letters, query);
  return (
    <FicheScreen
      onRefresh={reload}
      footer={
        <FicheButton
          label={t.write}
          icon={Pencil}
          tall
          onPress={() => router.push("/pro-courrier")}
        />
      }
    >
      <View style={styles.head}>
        <Text role="heading" style={styles.title}>
          {t.title}
        </Text>
        <Text style={styles.muted}>{t.intro}</Text>
      </View>
      {letters.length >= SEARCH_FROM ? (
        <ListSearch value={query} onChangeText={setQuery} placeholder={t.search} />
      ) : null}
      {box === null ? <Notice tone="error">{fr.errors.generic}</Notice> : null}
      {box && shown.length === 0 ? (
        <Text style={styles.empty}>{letters.length === 0 ? t.empty : t.noMatch}</Text>
      ) : null}
      {shown.map((letter) => (
        <Tappable
          key={letter.id}
          role="button"
          aria-label={t.open(letter.recipient)}
          onPress={() => router.push({ pathname: "/pro-courrier", params: { id: letter.id } })}
          scaleTo={0.985}
          style={styles.card}
        >
          <Text style={styles.date}>{formatDay(letter.dated)}</Text>
          <Text style={styles.name} numberOfLines={1}>
            {letter.recipient}
          </Text>
          <Text style={styles.subject} numberOfLines={2}>
            {letter.subject}
          </Text>
          <Text style={styles.muted} numberOfLines={2}>
            {letterExcerpt(letter.body)}
          </Text>
        </Tappable>
      ))}
    </FicheScreen>
  );
}

export default withTeamPermission("money", LettersScreen);

const styles = StyleSheet.create({
  head: { gap: spacing(1) },
  title: {
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 33,
    letterSpacing: -0.9,
    color: colors.foreground,
  },
  muted: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
  empty: {
    paddingVertical: spacing(8),
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 23,
    textAlign: "center",
    color: colors["muted-foreground"],
  },
  card: {
    gap: spacing(1),
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: "0 1px 2px rgba(60, 44, 14, 0.06), 0 14px 26px -18px rgba(60, 44, 14, 0.34)",
  },
  date: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  name: { fontFamily: font.bold, fontSize: 18, color: colors.foreground },
  subject: { fontFamily: font.medium, fontSize: 16, lineHeight: 22, color: colors.foreground },
});
