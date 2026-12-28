import { openingLabel, type LaunchDraft } from "@menao/core";
import * as WebBrowser from "expo-web-browser";
import { router } from "expo-router";
import {
  Bell,
  Camera,
  ChevronRight,
  ClipboardList,
  Clock,
  ShieldCheck,
  Siren,
  UserRound,
  type LucideIcon,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { FicheButton, FicheCard } from "@/components/pro/fiche-kit";
import { CheckRow, ToolField } from "@/components/pro/tools-kit";
import { MailArt } from "@/components/scene/door-arts";
import { NOTE_LINE, PaperNote } from "@/components/scene/paper-note";
import { SceneScreen } from "@/components/scene/scene-screen";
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

/**
 * Avant l'ouverture des demandes (ADR 0387), après la saisie (lot 100, F-244) : le projet décrit
 * est gardé sur le téléphone (rien n'est envoyé aux artisans), et le visiteur peut être prévenu à
 * l'ouverture, par une notification et/ou un e-mail. Puis « C'est noté ! ». Nouvelle identité
 * (F-355) : le projet sur une feuille de bloc-notes, la lettre à moitié glissée dans la porte ; elle
 * tombe dans la fente quand c'est noté.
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

  return (
    <SceneScreen
      logo={false}
      back={!done}
      page={done ? "note" : "projet"}
      art={(box) => <MailArt box={box} letter={done ? "inside" : "waiting"} />}
      footer={
        done ? (
          <FicheButton
            label={t.doneHome}
            variant="dark"
            tall
            onPress={() => router.dismissTo("/accueil")}
          />
        ) : (
          <FicheButton label={t.alertSubmit} icon={Bell} tall loading={pending} onPress={submit} />
        )
      }
    >
      {done ? (
        <Done />
      ) : (
        <>
          <Text role="heading" aria-level={1} style={styles.title}>
            {t.keptTitle}
          </Text>

          {draft ? (
            <PaperNote>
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
            </PaperNote>
          ) : null}

          <View style={styles.info}>
            <Clock size={18} color={colors.warning} style={styles.infoIcon} />
            <Text style={styles.infoText}>
              <Text style={styles.infoStrong}>
                {t.requestsTitle(openingLabel(opening.opensAt))}
              </Text>{" "}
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
                  <Bell size={18} color={colors.foreground} />
                </View>
                <Text style={styles.pushLabel}>{t.alertPush}</Text>
                <Switch
                  value={push}
                  onValueChange={setPush}
                  accessibilityLabel={t.alertPush}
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
        </>
      )}
    </SceneScreen>
  );
}

/** « C'est noté ! » : confirmation, puis trois chemins pour continuer. */
function Done() {
  const rows: { icon: LucideIcon; label: string; onPress: () => void }[] = [
    {
      icon: ShieldCheck,
      label: t.doneVerify,
      onPress: () => WebBrowser.openBrowserAsync(siteLinks.guarantees),
    },
    {
      icon: ClipboardList,
      label: t.doneTrades,
      onPress: () => WebBrowser.openBrowserAsync(siteLinks.trades),
    },
    { icon: UserRound, label: t.doneAccount, onPress: () => router.push("/inscription") },
  ];
  return (
    <>
      <View style={styles.done}>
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
            <View style={styles.iconTile}>
              <row.icon size={18} color={colors.foreground} />
            </View>
            <Text style={styles.rowLabel}>{row.label}</Text>
            <ChevronRight size={18} color={colors["muted-foreground"]} />
          </Pressable>
        ))}
      </FicheCard>
    </>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: font.display,
    fontSize: 32,
    lineHeight: 35,
    letterSpacing: -1,
    color: colors.foreground,
  },
  quote: {
    fontFamily: font.medium,
    fontSize: 16,
    lineHeight: NOTE_LINE,
    color: colors.foreground,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2), marginTop: spacing(2.5) },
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
    backgroundColor: colors.background,
  },
  pushLabel: { flex: 1, fontFamily: font.semibold, fontSize: 14.5, color: colors.foreground },
  artisan: { fontFamily: font.regular, fontSize: 14.5, color: colors.label, textAlign: "center" },
  artisanLink: { fontFamily: font.semibold, color: colors["primary-strong"] },
  done: { gap: spacing(2.5), paddingBottom: spacing(2) },
  doneTitle: {
    fontFamily: font.display,
    fontSize: 40,
    lineHeight: 43,
    letterSpacing: -1.4,
    color: colors.foreground,
  },
  doneText: {
    fontFamily: font.regular,
    fontSize: 16.5,
    lineHeight: 24,
    color: colors.label,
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
