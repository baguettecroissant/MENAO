import { openingLabel, type LaunchDraft } from "@menao/core";
import * as WebBrowser from "expo-web-browser";
import { router } from "expo-router";
import {
  Bell,
  Camera,
  Check,
  ChevronRight,
  ClipboardList,
  Clock,
  ShieldCheck,
  Siren,
  UserRound,
  type LucideIcon,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { FicheButton, FicheCard, FicheScreen } from "@/components/pro/fiche-kit";
import { CheckRow, ToolField } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { siteLinks } from "@/lib/env";
import { haptic } from "@/lib/haptics";
import { loadLaunchDraft, subscribeLaunchAlert } from "@/lib/launch-alert";
import { pushSupported } from "@/lib/push";
import { useRequestsOpening } from "@/lib/requests-opening";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.launch;
const { colors, font, spacing } = theme;
// Logo en verre du lot 97.
const GLASS = require("../assets/espace/lumiere-accueil.png");

/**
 * Avant l'ouverture des demandes (ADR 0387), après la saisie (lot 100, F-244) : le projet décrit
 * est gardé sur le téléphone (rien n'est envoyé aux artisans), et le visiteur peut être prévenu à
 * l'ouverture, par une notification et/ou un e-mail. Puis « C'est noté ! ».
 */
export default function ProjetGarde() {
  const [draft, setDraft] = useState<LaunchDraft | null>(null);
  const [push, setPush] = useState(pushSupported);
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<"email" | "emailConsent", string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const opening = useRequestsOpening();

  useEffect(() => {
    let active = true;
    loadLaunchDraft().then((found) => {
      if (active) setDraft(found);
    });
    return () => {
      active = false;
    };
  }, []);

  async function submit() {
    setFailure(null);
    setPending(true);
    const outcome = await subscribeLaunchAlert({
      email: email.trim() || undefined,
      emailConsent: consent,
      push,
    });
    setPending(false);
    if (outcome.pushDenied) setPush(false);
    if (!outcome.ok) {
      setErrors(outcome.fieldErrors ?? {});
      if (outcome.error) setFailure(outcome.error);
      return;
    }
    setErrors({});
    haptic.success();
    setDone(true);
  }

  if (done) return <Done />;

  return (
    <FicheScreen
      footer={
        <FicheButton label={t.alertSubmit} icon={Bell} tall loading={pending} onPress={submit} />
      }
    >
      <View style={styles.titleRow}>
        <Image source={GLASS} style={styles.glass} resizeMode="contain" alt="" />
        <Text role="heading" aria-level={1} style={styles.title}>
          {t.keptTitle}
        </Text>
      </View>

      {draft ? (
        <FicheCard padding={4} gap={2.5}>
          <Text style={styles.quote}>« {draft.text} »</Text>
          {draft.photos > 0 || draft.urgent ? (
            <View style={styles.chips}>
              {draft.photos > 0 ? (
                <View style={styles.chip}>
                  <Camera size={14} color={colors.foreground} />
                  <Text style={styles.chipText}>{t.keptPhotos(draft.photos)}</Text>
                </View>
              ) : null}
              {draft.urgent ? (
                <View style={[styles.chip, styles.chipUrgent]}>
                  <Siren size={14} color={colors.warning} />
                  <Text style={[styles.chipText, styles.chipUrgentText]}>{t.keptUrgent}</Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </FicheCard>
      ) : null}

      <View style={styles.info}>
        <Clock size={18} color={colors.warning} style={styles.infoIcon} />
        <Text style={styles.infoText}>
          <Text style={styles.infoStrong}>{t.requestsTitle(openingLabel(opening.opensAt))}</Text>{" "}
          {t.requestsText}
        </Text>
      </View>

      <FicheCard padding={4} gap={3.5}>
        <Text role="heading" style={styles.cardTitle}>
          {t.alertTitle}
        </Text>
        {failure ? <Notice tone="error">{failure}</Notice> : null}
        {pushSupported ? (
          <View style={styles.pushRow}>
            <View style={styles.iconTile}>
              <Bell size={18} color={colors["primary-strong"]} />
            </View>
            <Text style={styles.pushLabel}>{t.alertPush}</Text>
            <Switch
              value={push}
              onValueChange={setPush}
              aria-label={t.alertPush}
              trackColor={{ true: colors.primary, false: colors["border-strong"] }}
            />
          </View>
        ) : null}
        <ToolField
          label={t.alertEmail}
          value={email}
          onChangeText={setEmail}
          error={errors.email}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
        />
        {/* TODO(legal) : consentement et durée de conservation de l'adresse (ADR 0442). */}
        <CheckRow
          label={t.alertConsent}
          checked={consent}
          onChange={setConsent}
          error={errors.emailConsent}
        />
      </FicheCard>

      <Pressable role="link" hitSlop={8} onPress={() => router.push("/pro-inscription")}>
        <Text style={styles.artisan}>
          {t.artisanQuestion} <Text style={styles.artisanLink}>{t.artisanLink}</Text>
        </Text>
      </Pressable>
    </FicheScreen>
  );
}

/** « C'est noté ! » : confirmation, puis trois chemins pour continuer. */
function Done() {
  const rows: { icon: LucideIcon; label: string; onPress: () => void; tint: string; bg: string }[] =
    [
      {
        icon: ShieldCheck,
        label: t.doneVerify,
        onPress: () => WebBrowser.openBrowserAsync(siteLinks.guarantees),
        tint: colors.success,
        bg: colors["success-soft"],
      },
      {
        icon: ClipboardList,
        label: t.doneTrades,
        onPress: () => WebBrowser.openBrowserAsync(siteLinks.trades),
        tint: colors["primary-strong"],
        bg: colors["primary-soft"],
      },
      {
        icon: UserRound,
        label: t.doneAccount,
        onPress: () => router.push("/inscription"),
        tint: colors.foreground,
        bg: colors.background,
      },
    ];
  return (
    <FicheScreen
      back={false}
      footer={
        <FicheButton
          label={t.doneHome}
          variant="dark"
          tall
          onPress={() => router.dismissTo("/accueil")}
        />
      }
    >
      <View style={styles.done}>
        <View style={styles.doneHalo}>
          <View style={styles.doneCheck}>
            <Check size={44} strokeWidth={3} color={colors["primary-foreground"]} />
          </View>
        </View>
        <Text role="heading" aria-level={1} style={styles.doneTitle}>
          {t.doneTitle}
        </Text>
        <Text style={styles.doneText}>{t.doneText}</Text>
      </View>
      <FicheCard padding={0} gap={0}>
        {rows.map((row, index) => (
          <Pressable
            key={row.label}
            role="link"
            onPress={row.onPress}
            style={({ pressed }) => [
              styles.row,
              index > 0 && styles.rowBorder,
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.iconTile, { backgroundColor: row.bg }]}>
              <row.icon size={18} color={row.tint} />
            </View>
            <Text style={styles.rowLabel}>{row.label}</Text>
            <ChevronRight size={18} color={colors["muted-foreground"]} />
          </Pressable>
        ))}
      </FicheCard>
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: "row", alignItems: "center", gap: spacing(3.5) },
  glass: { width: 64, height: 64 },
  title: {
    flex: 1,
    fontFamily: font.display,
    fontSize: 27,
    lineHeight: 30,
    letterSpacing: -0.7,
    color: colors.foreground,
  },
  quote: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.foreground },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.25),
    paddingVertical: spacing(1),
    paddingHorizontal: spacing(2.5),
    borderRadius: 999,
    backgroundColor: colors.background,
  },
  chipText: { fontFamily: font.semibold, fontSize: 12.5, color: colors.foreground },
  chipUrgent: { backgroundColor: colors["warning-soft"] },
  chipUrgentText: { fontFamily: font.bold, color: colors.warning },
  info: { flexDirection: "row", alignItems: "flex-start", gap: spacing(2.5) },
  infoIcon: { marginTop: 2 },
  infoText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 14.5,
    lineHeight: 21,
    color: colors.label,
  },
  infoStrong: { fontFamily: font.bold, color: colors.foreground },
  cardTitle: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  pushRow: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["primary-soft"],
  },
  pushLabel: { flex: 1, fontFamily: font.semibold, fontSize: 14.5, color: colors.foreground },
  artisan: { fontFamily: font.regular, fontSize: 14.5, color: colors.label, textAlign: "center" },
  artisanLink: { fontFamily: font.semibold, color: colors["primary-strong"] },
  done: {
    alignItems: "center",
    gap: spacing(3),
    paddingTop: spacing(10),
    paddingBottom: spacing(2),
  },
  doneHalo: {
    width: 140,
    height: 140,
    borderRadius: 70,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["success-soft"],
  },
  doneCheck: {
    width: 92,
    height: 92,
    borderRadius: 46,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.success,
  },
  doneTitle: {
    marginTop: spacing(2),
    fontFamily: font.display,
    fontSize: 30,
    letterSpacing: -0.8,
    color: colors.foreground,
  },
  doneText: {
    maxWidth: 310,
    fontFamily: font.regular,
    fontSize: 15.5,
    lineHeight: 22,
    color: colors.label,
    textAlign: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: spacing(3.5),
    paddingHorizontal: spacing(4),
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  rowLabel: { flex: 1, fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  pressed: { opacity: 0.7 },
});
