import { router, type Href } from "expo-router";
import { Eye, ImageIcon, Wrench } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { AvatarImage } from "@/components/avatar";
import { ExampleLock } from "@/components/examples";
import {
  FicheButton,
  FicheScreen,
  FicheSkeleton,
  FicheTag,
  PillTabs,
} from "@/components/pro/fiche-kit";
import { FoldGroup, FoldRow } from "@/components/pro/fold";
import { NextStep, enter } from "@/components/pro/profile-hub";
import { SharePanel } from "@/components/pro/share-card";
import { fr } from "@/i18n/fr";
import { useExamplesActive } from "@/lib/examples";
import { lineSummary } from "@/lib/profile-hub-status";
import { loadProfileHub, type ProfileHub } from "@/lib/profile-hub";
import { countReviewsToAnswer, REVIEWS_TO_ANSWER_KEY } from "@/lib/pro-reviews";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proStorefront;
const h = fr.proHub;
const { colors, font, spacing } = theme;

export type StorefrontTab = "fiche" | "avis" | "niveau" | "partager";

/** Adresse de chaque onglet : chacun reste un écran, ouvrable seul (avis, niveau). */
const TAB_HREF: Record<StorefrontTab, Href> = {
  fiche: "/pro-vitrine",
  avis: "/pro-avis",
  niveau: "/pro-grade",
  partager: "/pro-partager",
};

/**
 * Onglets de « Ma vitrine » (lot 105, ADR 0449), comme sur le site (ADR 0447) : Ma fiche, Avis
 * (avec les avis à répondre), Mon niveau, Partager. Changer d'onglet remplace l'écran, sans
 * empiler les retours.
 */
export function StorefrontTabs({ value }: { value: StorefrontTab }) {
  const [toAnswer] = useFocusData(countReviewsToAnswer, undefined, REVIEWS_TO_ANSWER_KEY);
  return (
    <PillTabs
      label={t.tabsLabel}
      options={(["fiche", "avis", "niveau", "partager"] as const).map((tab) => ({
        value: tab,
        label: t.tabs[tab],
        badge: tab === "avis" && toAnswer ? toAnswer : undefined,
      }))}
      value={value}
      onChange={(tab) => {
        if (tab !== value) router.replace(TAB_HREF[tab]);
      }}
    />
  );
}

/**
 * Ma vitrine › Ma fiche (lot 105) : la fiche en aperçu (photo, nom, métier, badges), la prochaine
 * étape pour la compléter, les rubriques qui se modifient, et la fiche vue comme un client.
 */
export function StorefrontFicheScreen() {
  const [hub, reload] = useFocusData(loadProfileHub);
  const example = useExamplesActive();
  if (hub === undefined) return <FicheSkeleton title={t.title} />;
  return (
    <FicheScreen title={t.title} onRefresh={reload}>
      <StorefrontTabs value="fiche" />
      {hub === null ? (
        <Notice tone="error">{h.loadError}</Notice>
      ) : (
        <>
          <Animated.View entering={enter(0)}>
            <Cover hub={hub} />
          </Animated.View>
          <Animated.View entering={enter(1)}>
            <NextStep hub={hub} example={example} />
          </Animated.View>
          <Animated.View entering={enter(2)}>
            <ExampleLock locked={example}>
              <FoldGroup>
                {/* Une seule ligne pour l'écran de la photo, la présentation et les réalisations
                    (lot 5, F-332) : son état, ou celui des réalisations s'il n'y en a aucune. */}
                <FoldRow
                  icon={ImageIcon}
                  title={t.rows.fiche}
                  {...lineSummary(
                    hub.statuses.photo?.tone === "success" &&
                      hub.statuses.portfolio?.tone === "warning"
                      ? hub.statuses.portfolio
                      : hub.statuses.photo,
                  )}
                  href="/pro-profil-public"
                />
                <FoldRow
                  icon={Wrench}
                  title={t.rows.trades}
                  {...lineSummary(hub.statuses.trades)}
                  href="/pro-metiers"
                />
              </FoldGroup>
            </ExampleLock>
          </Animated.View>
          <Animated.View entering={enter(3)}>
            <FicheButton
              label={t.seeAsClient}
              icon={Eye}
              variant="secondary"
              onPress={() => router.push("/pro-ma-fiche")}
            />
          </Animated.View>
        </>
      )}
    </FicheScreen>
  );
}

/** Ma vitrine › Partager (lot 105) : le code de la fiche, la carte de visite, le parrainage. */
export function StorefrontShareScreen() {
  const [hub, reload] = useFocusData(loadProfileHub);
  if (hub === undefined) return <FicheSkeleton title={t.title} />;
  return (
    <FicheScreen title={t.title} onRefresh={reload}>
      <StorefrontTabs value="partager" />
      {hub === null ? (
        <Notice tone="error">{h.loadError}</Notice>
      ) : hub.pageUrl || hub.referral ? (
        <SharePanel hub={hub} />
      ) : (
        <Notice tone="info">{t.share.unavailable}</Notice>
      )}
    </FicheScreen>
  );
}

/** Aperçu de la fiche : photo, nom, entreprise, métier et ville, badges. */
function Cover({ hub }: { hub: ProfileHub }) {
  const line = [hub.trade, hub.city].filter(Boolean).join(" · ");
  const title = [hub.name, hub.company].filter(Boolean).join(" · ");
  return (
    <View style={styles.cover}>
      <View style={styles.band} />
      <View style={styles.coverBody}>
        <View style={styles.avatar}>
          {hub.avatarUrl ? (
            <AvatarImage uri={hub.avatarUrl} style={styles.avatarImage} />
          ) : (
            <Text style={styles.initials}>{hub.initials}</Text>
          )}
        </View>
        <Text role="heading" style={styles.name} numberOfLines={2}>
          {title}
        </Text>
        {line ? <Text style={styles.line}>{line}</Text> : null}
        <View style={styles.tags}>
          {hub.verified ? <FicheTag text={h.verified} tone="success" dot /> : null}
          {hub.score ? (
            <FicheTag text={h.score(hub.score.percent, hub.score.count)} tone="neutral" />
          ) : null}
          {hub.gradeLevel !== null ? (
            <FicheTag text={h.values.level(hub.gradeLevel)} tone="primary" />
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    overflow: "hidden",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: theme.cardShadow,
  },
  band: { height: 84, backgroundColor: colors["primary-soft"] },
  coverBody: { gap: spacing(1.5), paddingHorizontal: spacing(4), paddingBottom: spacing(4) },
  avatar: {
    width: 66,
    height: 66,
    marginTop: -33,
    borderRadius: 33,
    borderWidth: 3,
    borderColor: colors.surface,
    overflow: "hidden",
    backgroundColor: colors["primary-soft"],
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: { width: 60, height: 60 },
  initials: { fontFamily: font.display, fontSize: 22, color: colors.foreground },
  name: { fontFamily: font.display, fontSize: 20, color: colors.foreground },
  line: { fontFamily: font.regular, fontSize: 14, color: colors.label },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: spacing(1.5) },
});
