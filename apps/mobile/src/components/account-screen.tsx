import Constants from "expo-constants";
import * as WebBrowser from "expo-web-browser";
import {
  Bell,
  Building2,
  Camera,
  CircleHelp,
  Download,
  FileText,
  ImageIcon,
  KeyRound,
  LogOut,
  Mail,
  Megaphone,
  MessageSquare,
  ShieldCheck,
  Trash2,
  UserRound,
  Users,
} from "lucide-react-native";
import { CLIENT_HOME_BLUE, CLIENT_NAV_COLORS } from "@menao/ui-tokens";
import { router, type Href } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { LightMark } from "@/components/light-mark";
import { PageHead } from "@/components/pro/dossier-kit";
import { FicheScreen, FicheTag, TAG_TONES } from "@/components/pro/fiche-kit";
import { SettingsRow, SettingsSection, SettingsSwitch } from "@/components/settings-list";
import { AvatarImage } from "@/components/avatar";
import { fr } from "@/i18n/fr";
import { loadAccount, saveMarketingOptIn, shareAccountData } from "@/lib/account";
import { signOut, signOutEverywhere } from "@/lib/auth";
import { siteLinks } from "@/lib/env";
import { formatDay } from "@/lib/format";
import { loadLogementProgress } from "@/lib/logement";
import { pickAvatar, removeAvatar, uploadPhoto } from "@/lib/photos";
import { forgetProfileSummary, useProfileSummary } from "@/lib/profile-summary";
import { useSession } from "@/lib/session";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.account;
const { colors, font, radius, spacing } = theme;

/**
 * Compte de l'utilisateur, comme « Mon compte » sur le site (F-08, ADR 0039 et 0083), organisé en
 * sections comme « Mon profil » (ADR 0132) : en-tête, compte (informations, e-mail, mot de passe,
 * notifications, actualités), aide (particuliers seulement : aucun lien vers le site pour les
 * artisans, règle 10), données et sécurité (export, déconnexion de tous les appareils,
 * suppression du compte, Apple 5.1.1 v), informations légales et déconnexion. Pour l'artisan,
 * c'est « Identité et connexion », ouvert depuis « Mon profil » (ADR 0129). Refonte « Nette »
 * (lot 13, maquette « CompteApp ») : grand titre, carte d'identité, rubriques en listes façon
 * iPhone (carrés d'icône colorés), « Me déconnecter » en rouge centré. Particulier : version
 * « Centré » du lot 99 (F-240, ADR 0438), lavis bleu, grande photo devant le logo en verre, trois
 * raccourcis (Mes artisans, Mon logement et son avancement, Aide) et rubriques titrées.
 */
export function AccountScreen({ title = t.title }: { title?: string }) {
  const { session, role } = useSession();
  const summary = useProfileSummary();
  const [account] = useFocusData(loadAccount);
  const [leaving, setLeaving] = useState<"here" | "everywhere" | null>(null);
  const [optIn, setOptIn] = useState<boolean | null>(null);
  const [optInError, setOptInError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  // Photo de profil du particulier (lot 66, ADR 0360) : le rond ouvre trois choix.
  const [photoSheet, setPhotoSheet] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const artisan = role === "artisan" || role === "artisan_en_attente";
  const roleLabel =
    role === "artisan"
      ? t.artisan
      : role === "artisan_en_attente"
        ? t.artisanPending
        : t.particulier;
  const name = [account?.firstName, account?.lastName].filter(Boolean).join(" ");
  const email = account?.email || session?.user.email || "";
  const marketing = optIn ?? account?.marketingOptIn ?? false;

  async function toggleMarketing(value: boolean) {
    setOptIn(value);
    setOptInError(null);
    const error = await saveMarketingOptIn(value);
    if (error) {
      setOptIn(!value);
      setOptInError(error);
    } else {
      toast.success(value ? t.communications.subscribed : t.communications.unsubscribed);
    }
  }

  async function exportData() {
    setExporting(true);
    setExportFailed(false);
    const shared = await shareAccountData();
    setExporting(false);
    setExportFailed(!shared);
  }

  async function changePhoto(source: "camera" | "library") {
    setPhotoSheet(false);
    setPhotoError(null);
    // iOS : la feuille doit avoir fini de se fermer avant d'ouvrir l'appareil photo ou la photothèque.
    await new Promise((resolve) => setTimeout(resolve, 400));
    const picked = await pickAvatar(source);
    if ("error" in picked) return setPhotoError(picked.error);
    const photo = picked.photos[0];
    if (!photo) return;
    setPhotoBusy(true);
    const status = await uploadPhoto({ purpose: "avatar" }, photo);
    setPhotoBusy(false);
    if (status !== "ok") {
      return setPhotoError(fr.search.upload[status] ?? fr.search.upload.unavailable);
    }
    forgetProfileSummary();
    toast.success(t.photo.saved);
  }

  async function removePhoto() {
    setPhotoSheet(false);
    setPhotoError(null);
    setPhotoBusy(true);
    const removed = await removeAvatar();
    setPhotoBusy(false);
    if (!removed) return setPhotoError(t.photo.removeFailed);
    forgetProfileSummary();
    toast.success(t.photo.removed);
  }

  async function leave(scope: "here" | "everywhere") {
    setLeaving(scope);
    await (scope === "everywhere" ? signOutEverywhere() : signOut());
    setLeaving(null);
  }

  const avatar = summary?.avatarUrl ? (
    <AvatarImage
      uri={summary.avatarUrl}
      style={artisan ? styles.avatarImage : styles.avatarImageLarge}
    />
  ) : summary?.initials || name ? (
    <Text style={[styles.initials, !artisan && styles.initialsLarge]}>
      {summary?.initials || name.charAt(0)}
    </Text>
  ) : (
    <UserRound size={26} color={colors["primary-foreground"]} />
  );

  return (
    <FicheScreen wash={!artisan} floatingBack={!artisan}>
      {artisan ? (
        <>
          <PageHead title={title} />
          <View style={styles.identity}>
            <View style={styles.avatar}>{avatar}</View>
            <View style={styles.identityText}>
              {name ? (
                <Text style={styles.name} numberOfLines={1}>
                  {name}
                </Text>
              ) : null}
              <Text style={styles.email} numberOfLines={1}>
                {email}
              </Text>
              <View style={styles.badge}>
                <FicheTag text={roleLabel} tone="primary" />
              </View>
            </View>
          </View>
        </>
      ) : (
        // Particulier (lot 99) : grande photo devant le logo en verre, nom, e-mail, « Particulier ».
        <View style={styles.profile}>
          <Pressable
            role="button"
            aria-label={summary?.avatarUrl ? t.photo.change : t.photo.add}
            aria-busy={photoBusy}
            disabled={photoBusy}
            onPress={() => setPhotoSheet(true)}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <View style={styles.halo} aria-hidden pointerEvents="none">
              <LightMark mood="accueil" width={HALO} />
            </View>
            <View style={[styles.avatar, styles.avatarLarge]}>
              {photoBusy ? <ActivityIndicator color={colors["primary-foreground"]} /> : avatar}
            </View>
            <View style={[styles.camera, styles.cameraLarge]}>
              <Camera size={14} strokeWidth={2.4} color={colors["primary-foreground"]} />
            </View>
          </Pressable>
          <View style={styles.profileText}>
            {/* Pas de barre de titre (lot 99) : VoiceOver annonce « Mon compte » sur le nom. */}
            <Text
              role="heading"
              aria-level={1}
              aria-label={name ? `${title}, ${name}` : title}
              style={styles.profileName}
              numberOfLines={1}
            >
              {name || email}
            </Text>
            {name ? (
              <Text style={styles.email} numberOfLines={1}>
                {email}
              </Text>
            ) : null}
          </View>
          <View style={styles.roleTag}>
            <FicheTag text={roleLabel} tone="primary" />
          </View>
          <Text style={[styles.privacy, styles.center]}>{t.photo.privacy}</Text>
        </View>
      )}
      {photoError ? <Notice tone="error">{photoError}</Notice> : null}
      <BottomSheet
        visible={photoSheet}
        onClose={() => setPhotoSheet(false)}
        title={t.photo.title}
        closeLabel={fr.proHelp.close}
      >
        <View style={styles.sheet}>
          <Pressable
            role="button"
            onPress={() => void changePhoto("camera")}
            style={({ pressed }) => [styles.sheetAction, pressed && styles.pressed]}
          >
            <Camera size={20} color={colors.foreground} />
            <Text style={styles.sheetActionText}>{t.photo.take}</Text>
          </Pressable>
          <Pressable
            role="button"
            onPress={() => void changePhoto("library")}
            style={({ pressed }) => [styles.sheetAction, pressed && styles.pressed]}
          >
            <ImageIcon size={20} color={colors.foreground} />
            <Text style={styles.sheetActionText}>{t.photo.choose}</Text>
          </Pressable>
          {summary?.avatarUrl ? (
            <Pressable
              role="button"
              onPress={() => void removePhoto()}
              style={({ pressed }) => [styles.sheetAction, pressed && styles.pressed]}
            >
              <Trash2 size={20} color={colors.danger} />
              <Text style={[styles.sheetActionText, styles.sheetDanger]}>{t.photo.remove}</Text>
            </Pressable>
          ) : null}
        </View>
      </BottomSheet>

      {artisan ? null : <Shortcuts />}

      {/* Particulier : nom et e-mail déjà en haut, pas répétés à droite des lignes (lot 99). */}
      <SettingsSection title={artisan ? undefined : t.sections.profile}>
        <SettingsRow
          icon={UserRound}
          label={t.rows.profile}
          value={artisan ? name || undefined : undefined}
          href="/compte-informations"
        />
        <SettingsRow
          icon={Mail}
          label={t.rows.email}
          value={
            account?.pendingEmail ? t.rows.emailPending : artisan ? email || undefined : undefined
          }
          tone={account?.pendingEmail ? "warning" : "neutral"}
          href="/compte-email"
        />
        <SettingsRow icon={KeyRound} label={t.rows.password} href="/compte-mot-de-passe" />
      </SettingsSection>

      <SettingsSection
        title={artisan ? undefined : t.sections.preferences}
        hint={t.communications.marketingHint}
      >
        <SettingsRow
          icon={Bell}
          iconTone="warning"
          label={t.rows.notifications}
          href="/notifications"
        />
        <SettingsSwitch
          icon={Megaphone}
          iconTone="warning"
          label={t.rows.marketing}
          value={marketing}
          onChange={toggleMarketing}
        />
      </SettingsSection>
      {optInError ? <Notice tone="error">{optInError}</Notice> : null}

      {artisan ? (
        // CLAUDE.md règle 10 : aucun bouton ni lien d'achat de l'abonnement artisan.
        <Notice tone="info">{t.subscriptionText}</Notice>
      ) : (
        // Questions, contact et assistant dans l'application (ADR 0361) : « Aide » est un raccourci
        // sous la photo (lot 99), les échanges restent ici.
        <SettingsSection title={t.sections.help}>
          <SettingsRow
            icon={MessageSquare}
            iconTone="success"
            label={fr.clientHelp.exchanges.title}
            href="/echanges"
          />
        </SettingsSection>
      )}

      <SettingsSection
        title={artisan ? undefined : t.sections.data}
        hint={t.security.signOutAllHint}
      >
        <SettingsRow
          icon={Download}
          iconTone="neutral"
          label={t.rows.export}
          onPress={exportData}
          loading={exporting}
        />
        <SettingsRow
          icon={LogOut}
          iconTone="neutral"
          label={t.rows.signOutAll}
          onPress={() => leave("everywhere")}
          loading={leaving === "everywhere"}
        />
        <SettingsRow
          icon={Trash2}
          danger
          label={t.rows.deletion}
          value={
            account?.deletionRequestedAt
              ? t.rows.deletionPending(formatDay(account.deletionRequestedAt))
              : undefined
          }
          href="/suppression-compte"
        />
      </SettingsSection>
      {exportFailed ? <Notice tone="error">{t.data.error}</Notice> : null}

      <SettingsSection title={artisan ? undefined : t.legal}>
        <SettingsRow
          icon={FileText}
          iconTone="neutral"
          label={t.terms}
          onPress={() => WebBrowser.openBrowserAsync(siteLinks.terms)}
        />
        <SettingsRow
          icon={ShieldCheck}
          iconTone="neutral"
          label={t.privacy}
          onPress={() => WebBrowser.openBrowserAsync(siteLinks.privacy)}
        />
      </SettingsSection>

      <Pressable
        role="button"
        aria-label={t.signOut}
        aria-busy={leaving === "here"}
        aria-disabled={leaving !== null}
        disabled={leaving !== null}
        hitSlop={6}
        onPress={() => leave("here")}
        style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}
      >
        {leaving === "here" ? (
          <ActivityIndicator color={colors.danger} />
        ) : (
          <Text style={[styles.signOutText, leaving !== null && styles.disabled]}>{t.signOut}</Text>
        )}
      </Pressable>
      <Text style={styles.version}>{t.version(Constants.expoConfig?.version ?? "")}</Text>
    </FicheScreen>
  );
}

/** Largeur du logo en verre derrière la photo du particulier (lot 99). */
const HALO = 170;

/**
 * Raccourcis ronds sous la photo du particulier (lot 99) : « Mes artisans » (F-237), « Mon
 * logement » avec son avancement en pastille tant qu'il n'est pas complet, et « Aide ».
 */
function Shortcuts() {
  const [progress] = useFocusData(loadLogementProgress);
  const l = fr.clientSpace;
  const incomplete = progress && progress.done < progress.total ? progress : null;
  const items: {
    icon: typeof Users;
    label: string;
    spoken?: string;
    href: Href;
    tone: { fg: string; bg: string };
    badge?: string;
  }[] = [
    { icon: Users, label: l.artisans.title, href: "/artisans", tone: TAG_TONES.primary },
    {
      icon: Building2,
      label: l.logement.accountRow,
      spoken: incomplete ? l.logementCardLabel(incomplete.done, incomplete.total) : undefined,
      href: "/mon-logement",
      tone: CLIENT_NAV_COLORS.logement,
      badge: incomplete ? t.shortcuts.logementBadge(incomplete.done, incomplete.total) : undefined,
    },
    { icon: CircleHelp, label: fr.clientHelp.row, href: "/aide", tone: TAG_TONES.success },
  ];
  return (
    <View role="list" aria-label={t.shortcuts.label} style={styles.shortcuts}>
      {items.map(({ icon: Icon, label, spoken, href, tone, badge }) => (
        <Pressable
          key={label}
          role="link"
          aria-label={spoken ?? label}
          onPress={() => router.push(href)}
          style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}
        >
          <View style={[styles.shortcutIcon, { backgroundColor: tone.bg }]}>
            <Icon size={24} color={tone.fg} />
            {badge ? (
              <View style={[styles.shortcutBadge, { backgroundColor: tone.fg }]}>
                <Text style={styles.shortcutBadgeText}>{badge}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.shortcutLabel} numberOfLines={1}>
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Photo du particulier (lot 99). */
const AVATAR = 84;

const styles = StyleSheet.create({
  // Carte d'identité (maquette « CompteApp ») : avatar bleu nuit, nom, e-mail.
  identity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: spacing(4),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: colors.foreground,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarImage: { width: 56, height: 56 },
  // Particulier (lot 99) : photo de 84 points cerclée de blanc, logo en verre derrière.
  profile: { alignItems: "center", gap: spacing(2.5), paddingTop: spacing(2) },
  avatarLarge: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    borderWidth: 3,
    borderColor: colors.surface,
  },
  avatarImageLarge: { width: AVATAR, height: AVATAR },
  initialsLarge: { fontSize: 29 },
  halo: {
    position: "absolute",
    left: (AVATAR - HALO) / 2,
    top: (AVATAR - HALO * (381 / 420)) / 2,
    opacity: 0.55,
  },
  cameraLarge: { right: -2, bottom: -2, width: 30, height: 30, borderRadius: 15 },
  profileText: { alignItems: "center", gap: 2, maxWidth: "100%" },
  profileName: {
    fontFamily: font.display,
    fontSize: 26,
    letterSpacing: -0.7,
    color: colors.foreground,
  },
  center: { textAlign: "center", paddingHorizontal: spacing(2) },
  roleTag: { alignItems: "center" },
  shortcuts: {
    flexDirection: "row",
    paddingVertical: spacing(4),
    paddingHorizontal: spacing(1.5),
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: CLIENT_HOME_BLUE.ring,
    backgroundColor: colors.surface,
    boxShadow: "0 18px 36px -20px rgba(72, 105, 246, 0.55)",
  },
  shortcut: { flex: 1, alignItems: "center", gap: spacing(2) },
  shortcutIcon: {
    width: 58,
    height: 58,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  shortcutBadge: {
    position: "absolute",
    top: -6,
    right: -10,
    minWidth: 30,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  shortcutBadgeText: { fontFamily: font.bold, fontSize: 11, color: colors["primary-foreground"] },
  shortcutLabel: { fontFamily: font.semibold, fontSize: 13.5, color: colors.foreground },
  camera: {
    position: "absolute",
    right: -4,
    bottom: -4,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2.5,
    borderColor: colors.surface,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  privacy: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  sheet: { gap: spacing(2.5) },
  sheetAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    minHeight: 54,
    paddingHorizontal: spacing(4),
    borderRadius: 16,
    backgroundColor: colors.background,
  },
  sheetActionText: { fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  sheetDanger: { color: colors.danger },
  initials: { fontFamily: font.bold, fontSize: 19, color: colors["primary-foreground"] },
  identityText: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: font.display, fontSize: 19, letterSpacing: -0.4, color: colors.foreground },
  email: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  badge: { marginTop: spacing(1) },
  signOut: {
    alignSelf: "center",
    minHeight: theme.touchTarget,
    justifyContent: "center",
    paddingHorizontal: spacing(4),
  },
  signOutText: { fontFamily: font.semibold, fontSize: 15, color: colors.danger },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
  version: {
    textAlign: "center",
    fontFamily: font.regular,
    fontSize: 13,
    color: colors["muted-foreground"],
  },
});
