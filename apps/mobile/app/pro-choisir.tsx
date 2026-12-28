import { isAwaitingQuote, isJournalOpen, type ChantierStatus } from "@menao/core";
import { router, useLocalSearchParams } from "expo-router";
import { UserRound } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { FoldGroup, FoldRow, FoldSection } from "@/components/pro/fold";
import { Thumb } from "@/components/pro/live-kit";
import { fr } from "@/i18n/fr";
import { useExamplesActive } from "@/lib/examples";
import { loadArtisanChantiers } from "@/lib/pro-chantiers";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proQuickActions;
const { colors, font, radius, spacing } = theme;

/**
 * Choix du chantier d'une action du bouton « + » : `action=devis`, un chantier qui attend un devis
 * (vers la préparation du devis) ; `action=photo`, un chantier en cours (la prise de vue s'ouvre sur
 * sa fiche). Pour un devis, « Pour un de mes clients » vient d'abord (carnet ou nouveau client,
 * F-291), hors exemples.
 */
export default function ChooseChantierScreen() {
  const { action } = useLocalSearchParams<{ action?: string }>();
  const photo = action === "photo";
  const [rows] = useFocusData(loadArtisanChantiers, undefined, "tab:chantiers");
  const forClient = !useExamplesActive() && !photo;

  const bar = photo ? t.photo : t.quote;
  if (rows === undefined) return <FicheSkeleton title={bar} />;
  const list = (rows ?? []).filter((r) =>
    photo ? isJournalOpen(r.status as ChantierStatus) : isAwaitingQuote(r.status as ChantierStatus),
  );
  const chantiers = list.map((r) => (
    <FoldRow
      key={r.chantier_id}
      visual={
        <Thumb url={r.photoUrl} code={r.trade_code} seed={r.chantier_id} size={46} radius={12} />
      }
      title={r.title}
      detail={[[r.client_first_name, r.client_last_name].filter(Boolean).join(" "), r.ville_nom]
        .filter(Boolean)
        .join(" · ")}
      onPress={() =>
        router.replace(
          photo
            ? // La prise de vue s'ouvre d'elle-même sur la fiche (F-268, P2-38).
              { pathname: "/pro-chantier/[id]", params: { id: r.chantier_id, photo: "1" } }
            : `/pro-chantier/${r.chantier_id}/devis`,
        )
      }
    />
  ));
  return (
    <FicheScreen title={bar}>
      <Text role="heading" style={styles.title}>
        {photo ? t.choosePhotoTitle : forClient ? t.chooseQuoteFor : t.chooseQuoteTitle}
      </Text>
      {forClient ? (
        <FoldGroup>
          <FoldRow
            icon={UserRound}
            title={t.forMyClient}
            detail={t.forMyClientHint}
            onPress={() => router.replace("/pro-clients")}
          />
        </FoldGroup>
      ) : null}
      {rows === null ? <Notice tone="error">{fr.proChantiers.error}</Notice> : null}
      {rows !== null && list.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>{photo ? t.emptyPhoto : t.emptyQuote}</Text>
        </View>
      ) : null}
      {list.length === 0 ? null : forClient ? (
        <FoldSection title={t.awaitingQuote}>{chantiers}</FoldSection>
      ) : (
        <FoldGroup>{chantiers}</FoldGroup>
      )}
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 33,
    letterSpacing: -0.9,
    color: colors.foreground,
  },
  empty: {
    borderRadius: radius.card,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(6),
    paddingVertical: spacing(10),
  },
  emptyText: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
    textAlign: "center",
  },
});
