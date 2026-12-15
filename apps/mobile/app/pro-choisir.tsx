import { isAwaitingQuote, isJournalOpen, type ChantierStatus } from "@menao/core";
import { router, useLocalSearchParams } from "expo-router";
import { ChevronRight, UserRound } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { ChantierListRow } from "@/components/pro/chantier-row";
import { FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { loadArtisanChantiers } from "@/lib/pro-chantiers";
import { useExamplesActive } from "@/lib/examples";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proQuickActions;
const { colors, font, radius, spacing } = theme;

/**
 * Choix du chantier d'une action du bouton (+) : `action=devis`, un chantier qui attend un devis
 * (vers la préparation du devis) ; `action=dicter`, de même, la dictée ouverte d'emblée (lot 101) ;
 * `action=photo`, un chantier en cours (vers son suivi). Pour un devis, « Pour un de mes clients »
 * vient d'abord (carnet ou nouveau client, F-291), hors exemples.
 */
export default function ChooseChantierScreen() {
  const { action } = useLocalSearchParams<{ action?: string }>();
  const photo = action === "photo";
  const dictate = action === "dicter";
  const [rows] = useFocusData(loadArtisanChantiers, undefined, "tab:chantiers");
  const examples = useExamplesActive();
  const forClient = !photo && !dictate && !examples;

  const bar = photo ? t.photo : dictate ? t.tiles.dicter : t.quote;
  if (rows === undefined) return <FicheSkeleton title={bar} />;
  const list = (rows ?? []).filter((r) =>
    photo ? isJournalOpen(r.status as ChantierStatus) : isAwaitingQuote(r.status as ChantierStatus),
  );
  return (
    // Refonte « Nette » (lot 49, ADR 0318) : l'action dans la barre, la question en titre.
    <FicheScreen title={bar}>
      <View style={styles.head}>
        <Text role="heading" style={styles.title}>
          {photo ? t.choosePhotoTitle : forClient ? t.chooseQuoteFor : t.chooseQuoteTitle}
        </Text>
        {forClient ? null : (
          <Text style={styles.intro}>{photo ? t.choosePhotoIntro : t.chooseQuoteIntro}</Text>
        )}
      </View>
      {forClient ? (
        <>
          <Tappable
            role="link"
            aria-label={`${t.forMyClient}, ${t.forMyClientHint}`}
            onPress={() => router.replace("/pro-clients")}
            style={styles.mine}
          >
            <View style={styles.mineIcon}>
              <UserRound size={20} color={colors["primary-strong"]} />
            </View>
            <View style={styles.mineText}>
              <Text style={styles.mineTitle}>{t.forMyClient}</Text>
              <Text style={styles.intro}>{t.forMyClientHint}</Text>
            </View>
            <ChevronRight size={18} color={colors["muted-foreground"]} />
          </Tappable>
          <Text style={styles.section}>{t.awaitingQuote}</Text>
        </>
      ) : null}
      {rows === null ? <Notice tone="error">{fr.proChantiers.error}</Notice> : null}
      {rows !== null && list.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>{photo ? t.emptyPhoto : t.emptyQuote}</Text>
        </View>
      ) : null}
      {list.length > 0 ? (
        <View style={styles.list}>
          {list.map((r) => (
            <ChantierListRow
              key={r.chantier_id}
              row={r}
              onPress={() =>
                router.replace(
                  photo
                    ? // La prise de vue s'ouvre d'elle-même sur la fiche (F-268, P2-38).
                      { pathname: "/pro-chantier/[id]", params: { id: r.chantier_id, photo: "1" } }
                    : dictate
                      ? {
                          pathname: "/pro-chantier/[id]/devis",
                          params: { id: r.chantier_id, dicter: "1" },
                        }
                      : `/pro-chantier/${r.chantier_id}/devis`,
                )
              }
            />
          ))}
        </View>
      ) : null}
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  head: { gap: spacing(1.5) },
  mine: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    padding: spacing(4),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  mineIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.input,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["primary-soft"],
  },
  mineText: { flex: 1, gap: 2 },
  mineTitle: { fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  section: { fontFamily: font.semibold, fontSize: 13, color: colors["muted-foreground"] },
  list: { gap: spacing(3) },
  title: { fontFamily: font.display, fontSize: 22, letterSpacing: -0.44, color: colors.foreground },
  intro: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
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
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
    textAlign: "center",
  },
});
