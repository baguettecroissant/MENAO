import type { JournalDay } from "@menao/core";
import { useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { PhotoViewer } from "@/components/photo-viewer";
import { capitalize } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { formatAgo, formatDayLabel, formatTime } from "@/lib/format";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;

/**
 * « Aujourd'hui » : il y a 4 h ; sinon « Hier » ou la date, avec l'heure : deux moments d'une
 * même journée (matin, après-midi) ne portent plus la même étiquette (F-268, point 101).
 */
function whenLabel(iso: string): string {
  const day = formatDayLabel(iso);
  return capitalize(
    day === fr.ago.today ? formatAgo(iso) : fr.chantier.journal.dayAt(day, formatTime(iso)),
  );
}

/**
 * Fil chronologique du suivi d'un chantier (refonte « Nette », ADR 0246), commun aux fiches de
 * l'artisan et du particulier : une entrée par jour, la plus récente en tête (point bleu), avec
 * le moment, l'auteur éventuel, les messages et les photos arrondies (ouvertes en grand d'un
 * appui). `authorOf` : auteur affiché d'une journée (« Vous », un collègue), ou rien. `large` :
 * photos en grand, pour le particulier qui suit ses travaux de loin (F-376).
 */
export function JournalTimeline({
  days,
  photoUrlByPath,
  authorOf,
  large = false,
  strongDay = false,
}: {
  days: JournalDay[];
  photoUrlByPath: Readonly<Record<string, string>>;
  authorOf: (day: JournalDay) => string | null;
  large?: boolean;
  /** « **Hier** · 17h30 », comme sur le site (fiche de l'artisan, F-455). */
  strongDay?: boolean;
}) {
  const [viewing, setViewing] = useState<{ photos: string[]; index: number } | null>(null);
  return (
    <View style={styles.timeline}>
      {days.map((day, i) => {
        const last = i === days.length - 1;
        // Photos du jour, par leur lien signé (celles sans lien ignorées).
        const photoUrls = day.photos.flatMap((p) => {
          const url = photoUrlByPath[p];
          return url ? [url] : [];
        });
        return (
          <View key={`${day.day}-${day.lastAt}`} style={styles.entry}>
            <View style={styles.rail}>
              <View style={[styles.dot, i === 0 && styles.dotRecent]} />
              {last ? null : <View style={styles.railLine} />}
            </View>
            <View style={[styles.entryBody, !last && styles.entrySpace]}>
              {strongDay ? (
                <Text style={styles.entryTime}>
                  <Text style={styles.entryDay}>{capitalize(formatDayLabel(day.lastAt))}</Text>
                  {[" ", formatTime(day.lastAt), authorOf(day)]
                    .filter(Boolean)
                    .join(" · ")
                    .slice(1)}
                </Text>
              ) : (
                <Text style={styles.entryWhen}>
                  {fr.proChantierFiche.entry(whenLabel(day.lastAt), authorOf(day))}
                </Text>
              )}
              {day.messages.map((m) => (
                <Text key={m.id} style={styles.entryText}>
                  {m.message}
                </Text>
              ))}
              {photoUrls.length > 0 ? (
                <ScrollView
                  horizontal
                  scrollEnabled={!large || photoUrls.length > 1}
                  showsHorizontalScrollIndicator={false}
                  style={large && styles.bleed}
                  contentContainerStyle={[
                    styles.photos,
                    large && styles.photosLarge,
                    large && photoUrls.length === 1 && styles.photosOne,
                  ]}
                >
                  {photoUrls.map((uri, index) => (
                    <Pressable
                      key={uri}
                      role="button"
                      aria-label={fr.photoViewer.open(index + 1, photoUrls.length)}
                      onPress={() => setViewing({ photos: photoUrls, index })}
                      style={({ pressed }) => [
                        large && photoUrls.length === 1 && styles.whole,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Image
                        source={{ uri }}
                        style={[
                          styles.photo,
                          large && styles.photoLarge,
                          large && photoUrls.length === 1 && styles.photoOne,
                        ]}
                        alt={`${fr.chantier.journal.photosTitle} ${index + 1}`}
                      />
                    </Pressable>
                  ))}
                </ScrollView>
              ) : null}
            </View>
          </View>
        );
      })}
      <PhotoViewer
        photos={viewing?.photos ?? []}
        index={viewing?.index ?? null}
        onClose={() => setViewing(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  timeline: { paddingTop: spacing(1.5) },
  entry: { flexDirection: "row", gap: spacing(3.5) },
  rail: { alignItems: "center" },
  dot: {
    width: 12,
    height: 12,
    marginTop: 5,
    borderRadius: 6,
    backgroundColor: colors["border-strong"],
  },
  dotRecent: { backgroundColor: colors.primary },
  railLine: { flex: 1, width: 2, backgroundColor: colors.border },
  entryBody: { flex: 1, minWidth: 0, gap: spacing(2) },
  entrySpace: { paddingBottom: spacing(4.5) },
  entryWhen: { fontFamily: font.semibold, fontSize: 13, color: colors["muted-foreground"] },
  entryTime: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  entryDay: { fontFamily: font.bold, color: colors.label },
  entryText: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.foreground },
  photos: { gap: spacing(2) },
  photo: {
    width: 92,
    height: 92,
    borderRadius: 10,
    backgroundColor: colors["primary-soft"],
  },
  // En grand : une photo sur toute la largeur ; plusieurs, une rangée qui file au bord de la carte.
  bleed: { marginRight: -spacing(5) },
  photosLarge: { paddingRight: spacing(5) },
  photosOne: { flexGrow: 1 },
  photoLarge: { width: 212, height: 159, borderRadius: 14 },
  photoOne: { width: "100%", height: undefined, aspectRatio: 4 / 3 },
  whole: { flex: 1 },
  pressed: { opacity: 0.85 },
});
