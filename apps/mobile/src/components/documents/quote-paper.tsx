import { QUOTE_TEXTS, type QuoteDocumentModel } from "@menao/documents";
import { Image, StyleSheet, Text, View } from "react-native";
import { PaperSheet } from "@/components/paper-sheet";
import { theme } from "@/ui/theme";

const t = QUOTE_TEXTS;
const { colors, font, radius, spacing } = theme;

/**
 * Le devis tel qu'il a été envoyé, issu du même modèle que le PDF (`@menao/documents`), mis en
 * page pour le téléphone : une ligne de travaux par bloc, montants alignés à droite.
 */
export function QuotePaper({
  model,
  logoUrl = null,
  stamp = null,
}: {
  model: QuoteDocumentModel;
  /** Logo de l'entreprise (URL signée), s'il y en a un. */
  logoUrl?: string | null;
  /** Mot du tampon, une fois le devis signé. */
  stamp?: string | null;
}) {
  const last = model.totals.length - 1;
  return (
    <PaperSheet stamp={stamp} style={styles.paper}>
      <View style={styles.titleBlock}>
        <Text style={styles.title}>{model.title}</Text>
        <Text style={styles.text}>{model.numberLine}</Text>
        <Text style={styles.text}>{model.dateLine}</Text>
        <Text style={styles.muted}>{model.validityLine}</Text>
      </View>

      <View style={styles.block}>
        {logoUrl ? (
          <Image
            source={{ uri: logoUrl }}
            style={styles.logo}
            resizeMode="contain"
            accessible={false}
          />
        ) : null}
        <Text style={styles.issuer}>{model.issuerName}</Text>
        {model.issuerLines.map((line, i) => (
          <Text key={i} style={styles.muted}>
            {line}
          </Text>
        ))}
      </View>

      <View style={styles.parties}>
        <View style={styles.party}>
          <Text style={styles.label}>{t.client}</Text>
          {model.clientLines.map((line, i) => (
            <Text key={i} style={i === 0 ? styles.strong : styles.text}>
              {line}
            </Text>
          ))}
        </View>
        <View style={styles.party}>
          <Text style={styles.label}>{t.site}</Text>
          {model.siteLines.map((line, i) => (
            <Text key={i} style={styles.text}>
              {line}
            </Text>
          ))}
        </View>
      </View>

      <View style={styles.block}>
        <Text style={styles.strong}>{model.subjectLine}</Text>
        <Text style={styles.muted}>{model.insuranceLine}</Text>
        <Text style={styles.muted}>{model.datesLine}</Text>
      </View>

      <View>
        <View style={styles.rowsHeader}>
          <Text style={styles.label}>{t.columns.designation}</Text>
          <Text style={styles.label}>{t.columns.total}</Text>
        </View>
        {model.rows.map((row, i) =>
          // Lot 111 : titre de partie, sous-total de partie, ligne en option.
          row.kind === "section" ? (
            <Text key={i} style={[styles.sectionTitle, styles.row]}>
              {row.designation}
            </Text>
          ) : row.kind === "subtotal" ? (
            <View key={i} style={styles.row}>
              <Text style={[styles.strong, styles.rowMain]}>{row.designation}</Text>
              <Text style={[styles.amount, styles.strong]}>{row.total}</Text>
            </View>
          ) : (
            <View key={i} style={[styles.row, row.kind === "option" && styles.option]}>
              <View style={styles.rowMain}>
                <Text style={styles.strong}>{row.designation}</Text>
                {row.description ? <Text style={styles.muted}>{row.description}</Text> : null}
                <Text style={styles.muted}>
                  {row.quantity} {row.unit} × {row.unitPrice}
                  {model.vatExempt ? "" : ` · ${t.columns.vat} ${row.vat}`}
                </Text>
              </View>
              <Text style={styles.amount}>{row.total}</Text>
            </View>
          ),
        )}
      </View>

      <View style={styles.totals}>
        {model.totals.map(([name, value], i) => (
          <View key={name} style={[styles.total, i === last && styles.totalLast]}>
            <Text style={i === last ? styles.strong : styles.text}>{name}</Text>
            <Text style={[styles.amount, i === last && styles.strong]}>{value}</Text>
          </View>
        ))}
      </View>

      <View style={styles.block}>
        <Text style={styles.strong}>{t.scheduleTitle}</Text>
        {model.scheduleLines.map((line, i) => (
          <Text key={i} style={styles.text}>
            • {line}
          </Text>
        ))}
        {model.scheduleNote ? <Text style={styles.text}>{model.scheduleNote}</Text> : null}
      </View>

      {model.quoteNote || model.note ? (
        <View style={styles.block}>
          {model.quoteNote ? <Text style={styles.text}>{model.quoteNote}</Text> : null}
          {model.note ? <Text style={styles.text}>{model.note}</Text> : null}
        </View>
      ) : null}

      <View style={styles.block}>
        {model.mentions.map((mention, i) => (
          <Text key={i} style={styles.muted}>
            {mention}
          </Text>
        ))}
      </View>
    </PaperSheet>
  );
}

const text = { fontFamily: font.regular, fontSize: 12, lineHeight: 17, color: colors.foreground };

const styles = StyleSheet.create({
  paper: {
    gap: spacing(3.5),
    paddingTop: spacing(6),
    paddingHorizontal: spacing(5),
    paddingBottom: spacing(6),
  },
  titleBlock: { gap: 1 },
  title: { fontFamily: font.display, fontSize: 18, color: colors.primary, marginBottom: 2 },
  block: { gap: 1 },
  logo: { width: 120, height: 40, marginBottom: spacing(1) },
  issuer: { ...text, fontFamily: font.bold, fontSize: 13 },
  text,
  strong: { ...text, fontFamily: font.medium },
  muted: { ...text, color: colors["muted-foreground"] },
  sectionTitle: { ...text, fontFamily: font.bold, fontSize: 13 },
  option: { opacity: 0.7 },
  label: { ...text, fontFamily: font.medium, color: colors["muted-foreground"] },
  parties: {
    flexDirection: "row",
    gap: spacing(3),
    borderRadius: radius.chip,
    backgroundColor: colors["primary-softer"],
    padding: spacing(3),
  },
  party: { flex: 1, gap: 1 },
  rowsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderRadius: radius.chip,
    backgroundColor: colors["primary-softer"],
    paddingHorizontal: spacing(2),
    paddingVertical: spacing(1),
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing(3),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: spacing(2),
    paddingVertical: spacing(2),
  },
  rowMain: { flex: 1, gap: 1 },
  amount: { ...text, textAlign: "right" },
  totals: { alignSelf: "flex-end", width: "75%", gap: 2 },
  total: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing(3),
    paddingHorizontal: spacing(2),
  },
  totalLast: {
    borderRadius: radius.chip,
    backgroundColor: colors["primary-softer"],
    paddingVertical: spacing(1),
  },
});
