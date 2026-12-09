import { useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { PhotoViewer } from "@/components/photo-viewer";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;

/**
 * Rangée de photos arrondies avec leur titre (photos des réserves et de leur levée, F-268), comme
 * celles du fil de suivi : un appui ouvre la photo en grand. Rien sans photo.
 */
export function PhotoRow({ title, urls }: { title: string; urls: readonly string[] }) {
  const [index, setIndex] = useState<number | null>(null);
  if (urls.length === 0) return null;
  return (
    <View style={styles.group}>
      <Text style={styles.title}>{title}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.photos}
      >
        {urls.map((uri, i) => (
          <Pressable
            key={uri}
            role="button"
            aria-label={fr.photoViewer.open(i + 1, urls.length)}
            onPress={() => setIndex(i)}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Image source={{ uri }} style={styles.photo} alt={`${title} ${i + 1}`} />
          </Pressable>
        ))}
      </ScrollView>
      <PhotoViewer photos={[...urls]} index={index} onClose={() => setIndex(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing(2) },
  title: { fontFamily: font.semibold, fontSize: 13, color: colors["muted-foreground"] },
  photos: { gap: spacing(2) },
  photo: { width: 80, height: 80, borderRadius: 10, backgroundColor: colors["primary-soft"] },
  pressed: { opacity: 0.85 },
});
