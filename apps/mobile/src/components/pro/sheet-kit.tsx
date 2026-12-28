import { Clock, Info, type LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Thumb } from "@/components/pro/live-kit";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;

/**
 * Fiches de l'espace artisan (F-455, ADR 0616), comme sur le site au téléphone : la vignette et le
 * titre, quatre repères, une carte de texte. Le reste tient en lignes (`fold.tsx`).
 */

/** En tête d'une fiche : photo ou outils du métier, pastilles, titre, une ligne de détails. */
export function SheetTop({
  photoUrl,
  tradeCode,
  seed,
  chips,
  title,
  meta,
}: {
  photoUrl: string | null | undefined;
  tradeCode: string | null | undefined;
  /** Identifiant de la demande ou du chantier : toujours le même outil. */
  seed: string;
  chips?: ReactNode;
  title: string;
  meta: string | null;
}) {
  return (
    <View style={styles.top}>
      <Thumb url={photoUrl} code={tradeCode} seed={seed} size={76} radius={18} />
      <View style={styles.topTexts}>
        {chips ? <View style={styles.chips}>{chips}</View> : null}
        <Text role="heading" aria-level={1} style={styles.title}>
          {title}
        </Text>
        {meta ? <Text style={styles.meta}>{meta}</Text> : null}
      </View>
    </View>
  );
}

/** « Encore 13 jours pour répondre » : rouge sous 24 heures. */
export function DeadlineBanner({ hours, urgent }: { hours: number; urgent: boolean }) {
  const color = urgent ? colors.danger : colors.ink;
  return (
    <View
      style={[
        styles.banner,
        { backgroundColor: urgent ? colors["danger-soft"] : colors["primary-soft"] },
      ]}
    >
      <Clock size={20} color={color} />
      <Text style={[styles.bannerText, { color }]}>{fr.proLive.hoursLeftLabel(hours)}</Text>
    </View>
  );
}

/** Une phrase à savoir : hors zone, autres métiers du chantier. */
export function SheetNotice({ children }: { children: string }) {
  return (
    <View style={[styles.banner, styles.notice]}>
      <Info size={18} color={colors["primary-strong"]} style={styles.noticeIcon} />
      <Text style={styles.noticeText}>{children}</Text>
    </View>
  );
}

/** Repères en deux colonnes : icône, intitulé, valeur. */
export function SheetFacts({
  facts,
}: {
  facts: readonly { icon: LucideIcon; label: string; value: string }[];
}) {
  return (
    <SheetCard style={styles.facts}>
      {facts.map(({ icon: Icon, label, value }) => (
        <View key={label} accessible style={styles.fact}>
          <Icon size={20} color={colors.ink} />
          <View style={styles.factTexts}>
            <Text style={styles.small}>{label}</Text>
            <Text style={styles.factValue} numberOfLines={2}>
              {value}
            </Text>
          </View>
        </View>
      ))}
    </SheetCard>
  );
}

/** Le cadre blanc d'une fiche. */
export function SheetCard({ style, children }: { style?: object; children: ReactNode }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** « Appartement », « 78 m² »… en deux colonnes, à l'intérieur d'une ligne ouverte. */
export function SheetDetails({
  items,
}: {
  items: readonly (readonly [label: string, value: string])[];
}) {
  if (items.length === 0) return null;
  return (
    <View style={styles.details}>
      {items.map(([label, value]) => (
        <View key={label} accessible style={styles.detail}>
          <Text style={styles.small}>{label}</Text>
          <Text style={styles.factValue}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", gap: 14 },
  topTexts: { flex: 1, minWidth: 0, gap: 3 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(1.5), marginBottom: 2 },
  title: {
    fontFamily: font.display,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: -0.75,
    color: colors.foreground,
  },
  meta: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    borderRadius: 16,
    paddingHorizontal: spacing(4),
    paddingVertical: 13,
  },
  bannerText: { flex: 1, fontFamily: font.semibold, fontSize: 16, lineHeight: 21 },
  notice: { alignItems: "flex-start", backgroundColor: colors["primary-soft"] },
  noticeIcon: { marginTop: 2 },
  noticeText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["primary-strong"],
  },
  card: {
    gap: spacing(3),
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: theme.cardShadow,
  },
  facts: { flexDirection: "row", flexWrap: "wrap", columnGap: 0, rowGap: spacing(4) },
  fact: {
    width: "50%",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingRight: spacing(1),
  },
  factTexts: { flex: 1, minWidth: 0 },
  factValue: {
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.1,
    color: colors.foreground,
  },
  small: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  details: { flexDirection: "row", flexWrap: "wrap", rowGap: spacing(4) },
  detail: { width: "50%", paddingRight: spacing(4), gap: 2 },
});
