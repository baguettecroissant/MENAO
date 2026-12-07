import { Bell, FileText } from "lucide-react-native";
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

/**
 * Aperçus des onglets sans compte (lot 100, F-244) : ce que le compte apportera, avec des données
 * fictives (aucune donnée réelle), toujours affichés derrière le voile flouté de `GuestInvite`.
 */

const p = fr.guest.previews;
const { colors, font, spacing } = theme;
const PHOTOS: ImageSourcePropType[] = [
  require("../../assets/home/etape-suivi.jpg"),
  require("../../assets/home/etape-projet.jpg"),
];
const DOC_COLORS = {
  devis: { fg: colors["primary-strong"], bg: colors["primary-soft"] },
  facture: { fg: colors.success, bg: colors["success-soft"] },
  pv: { fg: colors.violet, bg: colors["violet-soft"] },
} as const;

export function ChantiersPreview() {
  return (
    <>
      {p.chantiers.map((chantier, index) => (
        <View key={chantier.title} style={styles.card}>
          <Image source={PHOTOS[index]} style={styles.photo} resizeMode="cover" alt="" />
          <View style={styles.cardBody}>
            <Text style={styles.cardTitle}>{chantier.title}</Text>
            <View style={styles.gauge}>
              {[0, 1, 2, 3].map((step) => (
                <View
                  key={step}
                  style={[styles.gaugeStep, step < (index === 0 ? 2 : 1) && styles.gaugeDone]}
                />
              ))}
            </View>
            <Text style={styles.muted}>
              {chantier.artisan} · {chantier.status}
            </Text>
          </View>
        </View>
      ))}
    </>
  );
}

export function MessagesPreview() {
  return (
    <>
      <View style={styles.person}>
        <View style={styles.avatar} />
        <Text style={styles.cardTitle}>{p.conversation}</Text>
      </View>
      {p.bubbles.map((bubble) => (
        <View key={bubble.text} style={[styles.bubble, bubble.mine && styles.bubbleMine]}>
          <Text style={[styles.bubbleText, bubble.mine && styles.bubbleTextMine]}>
            {bubble.text}
          </Text>
        </View>
      ))}
      <View style={[styles.row, styles.file]}>
        <View style={[styles.tile, { backgroundColor: colors["primary-soft"] }]}>
          <FileText size={18} color={colors["primary-strong"]} />
        </View>
        <Text style={styles.rowTitle}>{p.quoteFile}</Text>
      </View>
    </>
  );
}

export function DocumentsPreview() {
  return (
    <>
      {p.documents.map((doc) => (
        <View key={doc.title + doc.text} style={styles.row}>
          <View style={[styles.tile, { backgroundColor: DOC_COLORS[doc.kind].bg }]}>
            <FileText size={19} color={DOC_COLORS[doc.kind].fg} />
          </View>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>{doc.title}</Text>
            <Text style={styles.muted}>{doc.text}</Text>
          </View>
        </View>
      ))}
    </>
  );
}

export function NotificationsPreview() {
  return (
    <>
      {p.notifications.map((item) => (
        <View key={item.title} style={styles.row}>
          <View style={[styles.tile, { backgroundColor: colors["primary-soft"] }]}>
            <Bell size={18} color={colors["primary-strong"]} />
          </View>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>{item.title}</Text>
            <Text style={styles.muted}>{item.text}</Text>
          </View>
        </View>
      ))}
    </>
  );
}

export function ArtisansPreview() {
  return (
    <>
      {p.artisans.map((artisan) => (
        <View key={artisan.name} style={styles.row}>
          <View style={styles.avatar}>
            <Text style={styles.initial}>{artisan.name.charAt(0)}</Text>
          </View>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>{artisan.name}</Text>
            <Text style={styles.muted}>{artisan.trade}</Text>
          </View>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: "hidden",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  photo: { width: "100%", height: 120 },
  cardBody: { gap: spacing(2), paddingVertical: spacing(3), paddingHorizontal: spacing(3.5) },
  cardTitle: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  gauge: { flexDirection: "row", gap: 5 },
  gaugeStep: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.border },
  gaugeDone: { backgroundColor: colors.primary },
  muted: { fontFamily: font.regular, fontSize: 13.5, color: colors["muted-foreground"] },
  person: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    paddingVertical: spacing(2),
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["primary-soft"],
  },
  initial: { fontFamily: font.bold, fontSize: 16, color: colors["primary-strong"] },
  bubble: {
    alignSelf: "flex-start",
    maxWidth: 270,
    paddingVertical: spacing(2.5),
    paddingHorizontal: spacing(3.5),
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  bubbleMine: { alignSelf: "flex-end", borderWidth: 0, backgroundColor: colors.foreground },
  bubbleText: {
    fontFamily: font.regular,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.foreground,
  },
  bubbleTextMine: { color: colors["primary-foreground"] },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: spacing(3),
    paddingHorizontal: spacing(3.5),
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  file: { alignSelf: "flex-start" },
  tile: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
});
