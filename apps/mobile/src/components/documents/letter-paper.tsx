import type { LetterModel } from "@menao/documents";
import { Image, StyleSheet, Text, View } from "react-native";
import { PaperSheet } from "@/components/paper-sheet";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;

/** Le courrier en papier, issu du même modèle que le PDF (F-489), mis en page pour le téléphone. */
export function LetterPaper({ model, logoUrl }: { model: LetterModel; logoUrl: string | null }) {
  const { tradeName, address, legal, contact } = model.issuer;
  return (
    <PaperSheet style={styles.paper}>
      <View>
        {logoUrl ? (
          <Image
            source={{ uri: logoUrl }}
            style={styles.logo}
            resizeMode="contain"
            accessible={false}
          />
        ) : null}
        <Text style={styles.issuer}>{model.issuerName}</Text>
        {[tradeName, ...address, contact, legal.join(" · ")].filter(Boolean).map((line) => (
          <Text key={line} style={styles.muted}>
            {line}
          </Text>
        ))}
      </View>
      <View style={styles.right}>
        <Text style={styles.strong}>{model.recipient}</Text>
        {model.address.map((line, i) => (
          <Text key={i} style={styles.text}>
            {line}
          </Text>
        ))}
        <Text style={[styles.text, styles.place]}>{model.placeLine}</Text>
      </View>
      <Text style={styles.strong}>{fr.proLetters.subjectLine(model.subject)}</Text>
      <View style={styles.body}>
        {model.paragraphs.map((text, i) => (
          <Text key={i} style={styles.text}>
            {text}
          </Text>
        ))}
      </View>
      <View style={styles.right}>
        {model.signature.map((line, i) => (
          <Text key={line} style={i === 0 ? styles.strong : styles.mutedLine}>
            {line}
          </Text>
        ))}
      </View>
    </PaperSheet>
  );
}

const text = { fontFamily: font.regular, fontSize: 14, lineHeight: 21, color: colors.foreground };
const styles = StyleSheet.create({
  paper: {
    gap: spacing(5),
    paddingTop: spacing(8),
    paddingHorizontal: spacing(5),
    paddingBottom: spacing(8),
  },
  logo: { width: 120, height: 40, marginBottom: spacing(1) },
  issuer: { ...text, fontFamily: font.bold },
  muted: { ...text, fontSize: 12, lineHeight: 17, color: colors["muted-foreground"] },
  mutedLine: { ...text, color: colors["muted-foreground"] },
  right: { paddingLeft: "38%" },
  place: { marginTop: spacing(3) },
  strong: { ...text, fontFamily: font.semibold },
  text,
  body: { gap: spacing(3) },
});
