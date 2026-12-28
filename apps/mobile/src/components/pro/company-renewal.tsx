import type { CompanyCompliance } from "@menao/core";
import { router, type Href } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { FicheButton } from "@/components/pro/fiche-kit";
import { RealObject } from "@/components/real-object";
import { fr } from "@/i18n/fr";
import { formatDay } from "@/lib/format";
import { theme } from "@/ui/theme";

const alert = fr.proLiveHome;
const { colors, font, spacing } = theme;

/** La chose à faire d'abord : une pièce qui expire, avec le seul bouton plein de la page. */
export function RenewalAlert({
  renewal,
  href,
}: {
  renewal: NonNullable<CompanyCompliance["renewal"]>;
  href: Href | null;
}) {
  return (
    <PaperBanner
      tone="warning"
      title={alert.documentAlert(
        alert.documentNames[renewal.type] ?? renewal.type,
        renewal.daysLeft,
      )}
      text={alert.documentAlertText(formatDay(renewal.dateFin), renewal.daysLeft < 0)}
    >
      {href ? (
        <FicheButton label={alert.documentAction} tall onPress={() => router.push(href)} />
      ) : null}
    </PaperBanner>
  );
}

const TONES = {
  success: { bg: colors["success-soft"], border: "rgba(23, 120, 78, 0.2)" },
  warning: { bg: colors["warning-soft"], border: "rgba(180, 83, 9, 0.25)" },
  primary: { bg: colors["primary-softer"], border: "rgba(72, 105, 246, 0.2)" },
} as const;

/** L'état des papiers en une phrase, avec l'attestation posée à côté. */
export function PaperBanner({
  tone,
  title,
  text,
  children,
}: {
  tone: keyof typeof TONES;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  const { bg, border } = TONES[tone];
  return (
    <View style={[styles.banner, { backgroundColor: bg, borderColor: border }]}>
      <View style={styles.row}>
        <RealObject name="attestation" width={56} height={56} />
        <View style={styles.texts}>
          <Text role="heading" style={styles.title}>
            {title}
          </Text>
          <Text style={styles.text}>{text}</Text>
        </View>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    gap: spacing(3.5),
    padding: spacing(4),
    borderRadius: 20,
    borderWidth: 1,
    boxShadow: theme.cardShadow,
  },
  row: { flexDirection: "row", alignItems: "center", gap: spacing(3.5) },
  texts: { flex: 1, minWidth: 0, gap: 3 },
  title: {
    fontFamily: font.display,
    fontSize: 19,
    lineHeight: 23,
    letterSpacing: -0.4,
    color: colors.foreground,
  },
  text: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.foreground },
});
