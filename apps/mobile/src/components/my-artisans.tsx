import { CLIENT_NAV_COLORS } from "@menao/ui-tokens";
import { router } from "expo-router";
import { MessageCircle, Search, Star, UserPlus, Users } from "lucide-react-native";
import { useState } from "react";
import { Image, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { rehire, tagOf } from "@/components/chantier/chantier-card";
import { ArtisanAvatar, LinearFill, RoundButton, TradePill } from "@/components/client-space-kit";
import { FicheButton } from "@/components/pro/fiche-kit";
import { TabHeader } from "@/components/tab-header";
import { fr } from "@/i18n/fr";
import { loadMyArtisans, type MyArtisan } from "@/lib/client-space";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, ScreenSkeleton, useReveal } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.clientSpace.artisans;
const { colors, font, spacing } = theme;
const STAR_ON = "#f59e0b";

/**
 * « Mes artisans » (F-237, lot 96, ADR 0435) : les artisans avec qui le particulier a travaillé,
 * une carte chacun (photo, avatar, métier, dernier chantier, note laissée), « Redemander un devis »
 * (demande envoyée à cet artisan seul, ADR 0198) et « Écrire » vers la conversation du chantier ;
 * puis l'invitation d'un artisan de confiance. Pas de favoris.
 */
export function MyArtisansScreen() {
  const [artisans, reload] = useFocusData(loadMyArtisans);
  const [refreshing, setRefreshing] = useState(false);
  const reveal = useReveal(artisans !== undefined);
  if (artisans === undefined) return <ScreenSkeleton />;
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.primary}
            accessibilityLabel={fr.nav.refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await reload();
              setRefreshing(false);
            }}
          />
        }
      >
        <TabHeader title={t.title} subtitle={t.lead} />
        <Animated.View entering={reveal} style={styles.stack}>
          {artisans === null ? (
            <Notice tone="error">{t.error}</Notice>
          ) : artisans.length === 0 ? (
            <Empty />
          ) : (
            artisans.map((a) => <ArtisanCard key={a.artisanId} artisan={a} />)
          )}
          <InviteCard />
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

function ArtisanCard({ artisan: a }: { artisan: MyArtisan }) {
  const tag = tagOf(a.chantier);
  return (
    <View style={styles.card}>
      <View style={styles.photo}>
        {a.photoUrl ? (
          <Image source={{ uri: a.photoUrl }} style={styles.photoImage} alt="" />
        ) : null}
        <LinearFill
          stops={[
            [0, "#0a0f28", 0],
            [1, "#0a0f28", 0.35],
          ]}
        />
      </View>
      <View style={styles.body}>
        <View style={styles.avatarRing}>
          <ArtisanAvatar name={a.name} url={a.avatarUrl} size={54} />
        </View>
        <View style={styles.identity}>
          <Text role="heading" style={styles.name}>
            {a.name}
          </Text>
          <View style={styles.tradeRow}>
            <TradePill code={a.tradeCode} label={a.tradeLabel} small />
            <Text style={styles.meta}>{fr.clientSpace.verified}</Text>
          </View>
        </View>
        <Text style={styles.line} numberOfLines={2}>
          {t.line(a.chantier.title, tag.text)}
        </Text>
        <Stars value={a.stars} />
        <View style={styles.actions}>
          <FicheButton
            label={t.rehire}
            grow
            onPress={() =>
              rehire({
                artisan_id: a.artisanId,
                chantier_id: a.chantier.chantier_id,
                artisan_name: a.name,
              })
            }
          />
          <RoundButton
            icon={MessageCircle}
            label={fr.clientSpace.write(a.name)}
            onPress={() => router.push(`/conversation/${a.chantier.chantier_id}`)}
          />
        </View>
      </View>
    </View>
  );
}

/** Note laissée à l'artisan (étoiles du dernier avis), sinon l'invitation discrète à le noter. */
function Stars({ value }: { value: number | null }) {
  const label = value === null ? t.notRated : t.rated(value);
  return (
    <View style={styles.stars} accessible aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = value !== null && n <= value;
        return (
          <Star
            key={n}
            size={13}
            color={on ? STAR_ON : colors.border}
            fill={on ? STAR_ON : colors.border}
          />
        );
      })}
      <Text style={styles.starsText}>{label}</Text>
    </View>
  );
}

/** « Invitez votre artisan de confiance » (ADR 0162), vers l'écran d'invitation. */
function InviteCard() {
  const { fg, bg } = CLIENT_NAV_COLORS.artisans;
  return (
    <View style={[styles.card, styles.invite]}>
      <View style={styles.inviteHead}>
        <View style={[styles.square, { backgroundColor: bg }]}>
          <UserPlus size={22} color={fg} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.inviteTitle}>{fr.inviteArtisan.title}</Text>
          <Text style={styles.meta}>{fr.inviteArtisan.cardText}</Text>
        </View>
      </View>
      <FicheButton
        label={fr.inviteArtisan.cardAction}
        variant="secondary"
        onPress={() => router.push("/inviter-artisan")}
      />
    </View>
  );
}

/** Aucun artisan encore : ce que la rubrique apportera, et la saisie d'une demande. */
function Empty() {
  const { fg, bg } = CLIENT_NAV_COLORS.artisans;
  return (
    <View style={[styles.card, styles.empty]}>
      <View style={[styles.emptyIcon, { backgroundColor: bg }]}>
        <Users size={28} color={fg} />
      </View>
      <Text role="heading" style={styles.emptyTitle}>
        {t.emptyTitle}
      </Text>
      <Text style={styles.emptyText}>{t.emptyText}</Text>
      <FicheButton label={t.emptyAction} icon={Search} onPress={() => router.push("/recherche")} />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing(5), gap: spacing(4), paddingBottom: spacing(10) },
  stack: { gap: spacing(4) },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  card: {
    overflow: "hidden",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  photo: { height: 96, backgroundColor: colors["primary-soft"] },
  photoImage: { width: "100%", height: "100%" },
  body: {
    gap: spacing(2.5),
    marginTop: -26,
    paddingHorizontal: spacing(4.5),
    paddingBottom: spacing(4.5),
  },
  avatarRing: {
    alignSelf: "flex-start",
    borderRadius: 30,
    borderWidth: 3,
    borderColor: colors.surface,
  },
  identity: { gap: spacing(1) },
  name: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  tradeRow: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  meta: { fontFamily: font.regular, fontSize: 12.5, color: colors["muted-foreground"] },
  line: { fontFamily: font.regular, fontSize: 13.5, color: colors.label },
  stars: { flexDirection: "row", alignItems: "center", gap: 3 },
  starsText: {
    marginLeft: spacing(1),
    fontFamily: font.regular,
    fontSize: 13,
    color: colors["muted-foreground"],
  },
  actions: { flexDirection: "row", alignItems: "center", gap: spacing(2), paddingTop: spacing(1) },
  invite: { gap: spacing(3.5), padding: spacing(4) },
  inviteHead: { flexDirection: "row", alignItems: "center", gap: spacing(3.5) },
  square: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  inviteTitle: { fontFamily: font.bold, fontSize: 15.5, color: colors.foreground },
  empty: { alignItems: "center", gap: spacing(3), padding: spacing(6) },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontFamily: font.display,
    fontSize: 18,
    letterSpacing: -0.3,
    color: colors.foreground,
    textAlign: "center",
  },
  emptyText: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
    textAlign: "center",
  },
});
