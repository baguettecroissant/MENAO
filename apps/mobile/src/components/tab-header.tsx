import { router, useFocusEffect } from "expo-router";
import { Bell, MessageCircle, UserRound } from "lucide-react-native";
import { useCallback, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AvatarImage } from "@/components/avatar";
import { Logo } from "@/components/logo";
import { TitleActions } from "@/components/pro/title-actions";
import { fr } from "@/i18n/fr";
import { useProfileSummary } from "@/lib/profile-summary";
import { useSession } from "@/lib/session";
import { useUnread } from "@/lib/unread";
import { useNarrow } from "@/lib/use-narrow";
import { theme } from "@/ui/theme";
import { useInTab } from "@/ui/top-edge";

const { colors, font, radius, spacing } = theme;
/** Au-delà, le titre passe sous les boutons au lieu de s'écraser à côté (« Faire vérifier… »). */
const LONG_TITLE = 18;

/**
 * En-tête des onglets, comme les maquettes (« Dashboard », « Mes chantiers », « Devis ») : grand
 * titre et sous-titre, cloche des notifications avec sa pastille, photo du compte qui ouvre
 * « Mon compte ». Artisan : les messages, qui n'ont plus d'onglet (ADR 0188), avec leur pastille.
 * `children` : contenu sous le sous-titre (compteurs, lien). Onglets de l'artisan (F-456) : le titre
 * et, à sa droite, les messages, la cloche et le rond du compte (`TitleActions`).
 */
export function TabHeader({
  title,
  subtitle,
  eyebrow,
  children,
}: {
  title: string;
  subtitle?: string;
  /** Petite ligne au-dessus du titre (date du jour de l'accueil, ADR 0245). */
  eyebrow?: string;
  children?: ReactNode;
}) {
  const { notifications, messages, refresh } = useUnread();
  const { space } = useSession();
  const profile = useProfileSummary();
  const inTabs = useInTab();
  // Retour sur l'onglet : pastille de la cloche à jour.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );
  const actions = (
    <>
      {space === "artisan" ? (
        <Pressable
          role="link"
          aria-label={
            messages > 0 ? `${fr.tabs.messages}, ${fr.messages.unread(messages)}` : fr.tabs.messages
          }
          onPress={() => router.push("/pro-messages")}
          style={({ pressed }) => [styles.bell, pressed && styles.pressed]}
        >
          <MessageCircle size={20} color={colors.foreground} />
          {messages > 0 ? (
            <View style={[styles.badge, styles.messagesBadge]}>
              <Text allowFontScaling={false} style={styles.badgeText}>
                {messages > 9 ? "9+" : messages}
              </Text>
            </View>
          ) : null}
        </Pressable>
      ) : null}
      <Pressable
        role="button"
        aria-label={fr.notificationCenter.bell(notifications)}
        onPress={() => router.push("/notifications")}
        style={({ pressed }) => [styles.bell, pressed && styles.pressed]}
      >
        <Bell size={20} color={colors.foreground} />
        {notifications > 0 ? (
          <View style={styles.badge}>
            <Text allowFontScaling={false} style={styles.badgeText}>
              {notifications > 9 ? "9+" : notifications}
            </Text>
          </View>
        ) : null}
      </Pressable>
      <Pressable
        role="link"
        // Artisan : la photo ouvre « Moi » (lot 5, F-332) ; particulier : « Mon compte ».
        aria-label={space === "artisan" ? fr.proMe.title : fr.account.title}
        onPress={() => router.push("/compte")}
        style={({ pressed }) => [styles.avatar, pressed && styles.pressed]}
      >
        {profile?.avatarUrl ? (
          <AvatarImage uri={profile.avatarUrl} style={styles.avatarImage} />
        ) : profile?.initials ? (
          <Text style={styles.initial}>{profile.initials}</Text>
        ) : (
          <UserRound size={22} color={colors["primary-foreground"]} />
        )}
      </Pressable>
    </>
  );
  const tight = useNarrow();
  const heading = (
    <Text role="heading" style={[styles.title, tight && styles.titleTight]}>
      {title}
    </Text>
  );
  if (inTabs) {
    return (
      <View style={[styles.header, styles.headerTabs]}>
        <View style={styles.top}>
          {eyebrow ? (
            <Text style={[styles.eyebrow, styles.texts]}>{eyebrow}</Text>
          ) : (
            <Text
              role="heading"
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.title, styles.titleTab, styles.texts, tight && styles.titleTight]}
            >
              {title}
            </Text>
          )}
          <TitleActions />
        </View>
        {eyebrow ? (
          <Text role="heading" style={[styles.title, styles.titleTab, styles.titleStacked]}>
            {title}
          </Text>
        ) : null}
        {subtitle ? <Text style={[styles.subtitle, styles.subtitleBelow]}>{subtitle}</Text> : null}
        {children}
      </View>
    );
  }
  // Avec une ligne au-dessus (accueil) : date et boutons sur une ligne, grand titre sur toute la
  // largeur dessous, pour que « Bonjour Prénom » tienne sur une ligne. Un long titre fait de même,
  // la marque à la place de la date (F-376).
  if (eyebrow || title.length > LONG_TITLE) {
    return (
      <View style={styles.header}>
        <View style={styles.top}>
          {eyebrow ? (
            <Text style={[styles.eyebrow, styles.texts]}>{eyebrow}</Text>
          ) : (
            <View style={styles.texts}>
              <Logo size={24} />
            </View>
          )}
          {actions}
        </View>
        <View style={styles.stacked}>
          {heading}
          {subtitle ? <Text style={[styles.subtitle]}>{subtitle}</Text> : null}
        </View>
        {children}
      </View>
    );
  }
  // Titre et boutons sur une ligne ; le sous-titre dessous, sur toute la largeur : un long
  // sous-titre (« Documents ») ne repousse plus la cloche et la photo vers le bas.
  return (
    <View style={styles.header}>
      <View style={styles.top}>
        <View style={styles.texts}>{heading}</View>
        {actions}
      </View>
      {subtitle ? <Text style={[styles.subtitle, styles.subtitleBelow]}>{subtitle}</Text> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing(2.5) },
  headerTabs: { marginTop: -spacing(3) },
  titleStacked: { marginTop: -spacing(2.5) },
  top: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  texts: { flex: 1, gap: spacing(0.5) },
  stacked: { gap: spacing(1), marginTop: -spacing(1) },
  eyebrow: { fontFamily: font.semibold, fontSize: 14, color: colors["muted-foreground"] },
  titleTab: { fontSize: 31, lineHeight: 36, letterSpacing: -1 },
  title: {
    fontFamily: font.display,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -0.8,
    color: colors.foreground,
  },
  // Téléphone étroit (360 points) : « Mes documents » reste sur une ligne, à côté des boutons.
  titleTight: { fontSize: 28, lineHeight: 33 },
  subtitle: { fontFamily: font.regular, fontSize: 15, color: colors["muted-foreground"] },
  subtitleBelow: { marginTop: -spacing(1.5) },
  pressed: { opacity: 0.85 },
  bell: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.danger,
    borderWidth: 2,
    borderColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  messagesBadge: { backgroundColor: colors.primary },
  badgeText: { fontFamily: font.bold, fontSize: 10, color: colors["primary-foreground"] },
  avatar: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    overflow: "hidden",
    borderRadius: radius.pill,
    backgroundColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: { width: theme.touchTarget, height: theme.touchTarget },
  initial: { fontFamily: font.bold, fontSize: 16, color: colors["primary-foreground"] },
});
