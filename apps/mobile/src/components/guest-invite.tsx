import { BlurView } from "expo-blur";
import { router } from "expo-router";
import { Check, type LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { Screen } from "@/ui";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;

/**
 * Écran d'un visiteur sur une partie réservée aux comptes (chantiers, messages, notifications) :
 * ce qu'il y trouvera, puis création de compte ou connexion.
 */
export function GuestInvite({
  icon: Icon,
  title,
  text,
  header,
  preview,
  previewTitle,
  tab = false,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  header?: ReactNode;
  /**
   * Aperçu fictif de l'écran (lot 100, F-244), toujours flouté derrière le voile : on montre ce que
   * le compte apporte plutôt que de le dire. Sans aperçu, l'écran centré d'avant (lot 49).
   */
  preview?: ReactNode;
  /** Grand titre de l'aperçu (nom de l'onglet). */
  previewTitle?: string;
  /** Onglet de l'espace client : la barre d'onglets est déjà sous l'écran. */
  tab?: boolean;
}) {
  if (preview) {
    return (
      <GuestVeil
        icon={Icon}
        title={title}
        text={text}
        header={header}
        preview={preview}
        previewTitle={previewTitle}
        tab={tab}
      />
    );
  }
  // Refonte « Nette » (lot 49, ADR 0318) : grande icône, titre, avantages cochés, création du
  // compte et connexion dessous.
  return (
    <Screen centered header={header}>
      <View style={styles.illustration}>
        <View style={styles.tile}>
          <Icon size={34} color={colors["primary-strong"]} />
        </View>
      </View>
      <Text role="heading" style={styles.title}>
        {title}
      </Text>
      <Text style={styles.text}>{text}</Text>
      <View style={styles.benefits}>
        {fr.guest.benefits.map((benefit) => (
          <View key={benefit} style={styles.benefit}>
            <View style={styles.check}>
              <Check size={13} color={colors.success} strokeWidth={3} />
            </View>
            <Text style={styles.benefitText}>{benefit}</Text>
          </View>
        ))}
      </View>
      {/* Dans la page et non en bas d'écran : la barre d'onglets et son bouton rond y sont. */}
      <View style={styles.footer}>
        <FicheButton
          label={fr.guest.createAccount}
          tall
          onPress={() => router.push("/inscription")}
        />
        <Pressable role="link" hitSlop={8} onPress={() => router.push("/connexion")}>
          <Text style={styles.signIn}>
            {fr.guest.haveAccount} <Text style={styles.signInLink}>{fr.guest.signIn}</Text>
          </Text>
        </Pressable>
      </View>
    </Screen>
  );
}

/** Aperçu flouté de l'écran, et par-dessus une feuille avec les textes et les boutons actuels. */
function GuestVeil({
  icon: Icon,
  title,
  text,
  header,
  preview,
  previewTitle,
  tab,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  header?: ReactNode;
  preview: ReactNode;
  previewTitle?: string;
  tab: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.page}>
      {/* Comme dans `Screen` : la barre de retour sous la barre d'état, dans les marges. */}
      {header ? (
        <View style={[styles.header, { paddingTop: insets.top + spacing(2) }]}>{header}</View>
      ) : null}
      <View style={styles.stage}>
        <View
          style={[styles.preview, { paddingTop: header ? spacing(2) : insets.top + spacing(4) }]}
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          pointerEvents="none"
        >
          {previewTitle ? <Text style={styles.previewTitle}>{previewTitle}</Text> : null}
          {preview}
        </View>
        <BlurView intensity={12} tint="light" style={styles.blur} pointerEvents="none" />
        <View style={[styles.sheet, { bottom: (tab ? 0 : insets.bottom) + spacing(4.5) }]}>
          <View style={styles.sheetHead}>
            <View style={styles.sheetIcon}>
              <Icon size={22} color={colors["primary-strong"]} />
            </View>
            <Text role="heading" style={styles.sheetTitle}>
              {title}
            </Text>
          </View>
          <Text style={styles.sheetText}>{text}</Text>
          <FicheButton
            label={fr.guest.createAccount}
            tall
            onPress={() => router.push("/inscription")}
          />
          <Pressable role="link" hitSlop={8} onPress={() => router.push("/connexion")}>
            <Text style={styles.signIn}>
              {fr.guest.haveAccount} <Text style={styles.signInLink}>{fr.guest.signIn}</Text>
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing(5) },
  stage: { flex: 1, overflow: "hidden" },
  preview: {
    ...StyleSheet.absoluteFill,
    gap: spacing(3.5),
    paddingHorizontal: spacing(5),
    opacity: 0.8,
  },
  previewTitle: {
    fontFamily: font.display,
    fontSize: 30,
    letterSpacing: -0.8,
    color: colors.foreground,
  },
  blur: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(249, 247, 240, 0.25)" },
  sheet: {
    position: "absolute",
    left: spacing(4.5),
    right: spacing(4.5),
    gap: spacing(3),
    paddingTop: spacing(5.5),
    paddingHorizontal: spacing(5),
    paddingBottom: spacing(5),
    borderRadius: 26,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "rgba(255, 255, 255, 0.96)",
    shadowColor: "#111728",
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -6 },
    elevation: 8,
  },
  sheetHead: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  sheetIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["primary-soft"],
  },
  sheetTitle: {
    flex: 1,
    fontFamily: font.display,
    fontSize: 23,
    lineHeight: 26,
    letterSpacing: -0.46,
    color: colors.foreground,
  },
  sheetText: { fontFamily: font.regular, fontSize: 14.5, lineHeight: 21, color: colors.label },
  illustration: { alignItems: "center" },
  tile: {
    width: 80,
    height: 80,
    borderRadius: 24,
    backgroundColor: colors["primary-soft"],
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: font.display,
    fontSize: 24,
    letterSpacing: -0.48,
    color: colors.foreground,
    textAlign: "center",
  },
  text: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.label,
    textAlign: "center",
  },
  benefits: {
    gap: spacing(3),
    padding: spacing(4.5),
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  benefit: { flexDirection: "row", alignItems: "center", gap: spacing(2.5) },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors["success-soft"],
    alignItems: "center",
    justifyContent: "center",
  },
  benefitText: { flex: 1, fontFamily: font.regular, fontSize: 15, color: colors.foreground },
  footer: { gap: spacing(2.5) },
  signIn: {
    fontFamily: font.regular,
    fontSize: 14,
    color: colors["muted-foreground"],
    textAlign: "center",
  },
  signInLink: { fontFamily: font.semibold, color: colors["primary-strong"] },
});
