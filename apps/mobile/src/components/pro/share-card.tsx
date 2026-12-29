import { cardObject, cardTrades, partnerLinks } from "@menao/core";
import type { ReferralRow } from "@menao/validation";
import { router } from "expo-router";
import { EyeOff, Gift, Maximize2, Share2, X } from "lucide-react-native";
import { useState } from "react";
import { Modal, Pressable, Share, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BusinessCardViewer } from "@/components/business-card/viewer";
import { Fold, FoldGroup } from "@/components/pro/fold";
import { QrCode } from "@/components/qr-code";
import { fr } from "@/i18n/fr";
import { useDismissable } from "@/lib/dismiss-sheets";
import { businessCardInfo } from "@/lib/business-card";
import { env } from "@/lib/env";
import type { ProfileHub } from "@/lib/profile-hub";
import { Button } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proHub;
const s = t.share;
const r = t.referral;
const { colors, font, radius, spacing } = theme;

const v = fr.proStorefront.share;

type Full = "card" | "referral";

/**
 * Ma vitrine › Partager (lot 105, ADR 0449), comme sur le site (ADR 0447) : tout ce qui sert à se
 * faire connaître.
 * - Le code QR de la fiche publique, que le client scanne avec l'appareil photo de son téléphone,
 *   avec l'adresse, « Partager ma fiche » et « Agrandir ».
 * - « Ma carte de visite » (F-379, `BusinessCardViewer`) : recto d'abord, un glissement la retourne ;
 *   quatre modèles, les mêmes que sur le site.
 * - « Parrainer un confrère » (ADR 0137), en une ligne à ouvrir (F-455, ADR 0617) : le code et son
 *   QR code d'inscription ; « Partager » reste du texte seul ; le suivi des filleuls (ADR 0161).
 * Un toucher sur un QR code (ou « Agrandir ») l'affiche en plein écran. Fiche retirée du site
 * public par l'équipe (`publicHidden`) : un encadré le dit au-dessus du QR code, qui mène pour
 * l'instant à une page introuvable (point 130 du test de A à Z). L'avantage du parrainage est
 * énoncé comme sur le site, sans lien ni bouton vers les formules (CLAUDE.md règle 10).
 */
export function SharePanel({ hub }: { hub: ProfileHub }) {
  const { pageUrl, referral } = hub;
  const [full, setFull] = useState<Full | null>(null);
  const code = referral?.code ?? "";
  // Lien court du site (ADR 0137) : il ouvre l'inscription artisan avec le code rempli.
  const referralUrl = referral ? partnerLinks(env.siteUrl, code.toLowerCase()).pros : "";

  return (
    <>
      {pageUrl && hub.publicHidden ? <HiddenFiche /> : null}
      {pageUrl ? (
        <View style={styles.card}>
          <View style={styles.qrHead}>
            <QrTile
              value={pageUrl}
              label={s.card.qrLabel}
              size={124}
              onPress={() => setFull("card")}
            />
            <View style={styles.qrText}>
              <Text style={styles.cardTitle}>{v.qrTitle}</Text>
              <Text style={styles.hint}>{v.qrText}</Text>
              <Text style={styles.url} selectable>
                {pageUrl.replace(/^https?:\/\//, "")}
              </Text>
            </View>
          </View>
          <View style={styles.actions}>
            <View style={styles.action}>
              <Button
                label={v.shareFiche}
                icon={Share2}
                onPress={() => Share.share({ message: s.card.shareMessage(hub.name, pageUrl) })}
              />
            </View>
            <Button
              label={s.expand}
              icon={Maximize2}
              variant="secondary"
              onPress={() => setFull("card")}
            />
          </View>
        </View>
      ) : null}

      {pageUrl ? (
        <View style={styles.card}>
          <Text role="heading" style={styles.cardTitle}>
            {v.cardTitle}
          </Text>
          <BusinessCardViewer
            card={{
              // Tous les métiers de l'entreprise (point 131 du test de A à Z).
              ...businessCardInfo({ ...hub, trade: cardTrades(hub.trades) }),
              logoUrl: hub.logoUrl,
              object: cardObject(hub.tradeCode),
              verified: hub.verified ? s.card.verified : null,
              scan: s.card.tagline,
            }}
            pageUrl={pageUrl}
            onExpand={() => setFull("card")}
          />
        </View>
      ) : null}

      {referral ? (
        <FoldGroup>
          <Fold icon={Gift} title={v.referralTitle} detail={v.referralText}>
            <Text style={styles.hint}>{v.referralHint}</Text>
            <View style={styles.ticket}>
              <QrTile
                value={referralUrl}
                label={s.referral.qrLabel}
                onPress={() => setFull("referral")}
              />
              <View
                style={styles.codeBox}
                accessible
                accessibilityLabel={`${r.codeLabel} : ${code.toUpperCase()}`}
              >
                <Text style={styles.codeLabel}>{s.referral.orCode}</Text>
                <Text style={styles.code} selectable>
                  {code.toUpperCase()}
                </Text>
              </View>
            </View>
            <Text style={styles.hint}>{s.referral.hint}</Text>
            <View style={styles.actions}>
              <View style={styles.action}>
                <Button
                  label={s.expand}
                  icon={Maximize2}
                  variant="secondary"
                  onPress={() => setFull("referral")}
                />
              </View>
              <View style={styles.action}>
                <Button
                  label={s.share}
                  icon={Share2}
                  variant="secondary"
                  onPress={() => Share.share({ message: r.shareMessage(code.toUpperCase()) })}
                />
              </View>
            </View>
            <ReferralProgress
              joined={referral.joined}
              rewarded={referral.rewarded}
              referrals={hub.referrals}
            />
          </Fold>
        </FoldGroup>
      ) : null}

      <FullScreenQr
        visible={full !== null}
        onClose={() => setFull(null)}
        title={full === "card" ? hub.name : s.fullscreen.referral}
        hint={full === "card" ? s.fullscreen.cardHint : s.fullscreen.referralHint}
        value={full === "card" ? (pageUrl ?? "") : referralUrl}
        label={full === "card" ? s.card.qrLabel : s.referral.qrLabel}
        code={full === "referral" ? code.toUpperCase() : null}
      />
    </>
  );
}

/** Fiche masquée du site public : le dire, et proposer d'écrire à l'équipe qui peut la remettre. */
function HiddenFiche() {
  return (
    <View style={styles.hidden} role="alert">
      <View style={styles.hiddenHead}>
        <EyeOff size={18} color={colors.warning} />
        <Text style={styles.hiddenTitle}>{v.hidden.title}</Text>
      </View>
      <Text style={styles.hiddenText}>{v.hidden.text}</Text>
      <Button label={v.hidden.action} variant="secondary" onPress={() => router.push("/contact")} />
    </View>
  );
}

/** QR code sur sa tuile blanche ; un toucher l'agrandit. */
function QrTile({
  value,
  label,
  size = 172,
  onPress,
}: {
  value: string;
  label: string;
  size?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="button"
      aria-label={`${label}, ${s.expand}`}
      onPress={onPress}
      style={({ pressed }) => [styles.qrTile, pressed && styles.pressed]}
    >
      <QrCode value={value} size={size} label={label} />
    </Pressable>
  );
}

/** Confrères inscrits, score de fidélité et suivi de chaque filleul (ADR 0161). */
function ReferralProgress({
  joined,
  rewarded,
  referrals,
}: {
  joined: number;
  rewarded: number;
  referrals: ReferralRow[];
}) {
  return (
    <View style={styles.progress}>
      <Text style={styles.progressText}>{r.joined(joined)}</Text>
      <Text style={styles.progressText}>
        {r.loyalty(rewarded)} · {r.loyaltyHint}
      </Text>
      {referrals.length ? (
        <View style={styles.list}>
          <Text style={styles.codeLabel}>{r.listTitle}</Text>
          {referrals.map((row) => (
            <View key={row.id} style={styles.listRow}>
              <Text style={styles.listName} numberOfLines={1}>
                {row.nom}
              </Text>
              <Text style={[styles.listStep, row.etape === "abonne" && styles.listStepDone]}>
                {r.steps[row.etape]}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** QR code en plein écran, sur fond blanc, pour le montrer de près sur un chantier. */
function FullScreenQr({
  visible,
  onClose,
  title,
  hint,
  value,
  label,
  code,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  hint: string;
  value: string;
  label: string;
  code: string | null;
}) {
  const { width } = useWindowDimensions();
  // Lues ici : dans une fenêtre à part, `SafeAreaView` ne connaît plus l'encoche.
  useDismissable(visible, onClose);
  const insets = useSafeAreaInsets();
  const size = Math.min(width - spacing(16), 340);
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose}>
      <View style={[styles.full, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <Pressable
          role="button"
          aria-label={s.fullscreen.close}
          onPress={onClose}
          hitSlop={8}
          style={({ pressed }) => [styles.close, pressed && styles.pressed]}
        >
          <X size={22} color={colors.foreground} />
        </Pressable>
        <View style={styles.fullBody}>
          <Text role="heading" style={styles.fullTitle} numberOfLines={2}>
            {title}
          </Text>
          {value ? <QrCode value={value} size={size} label={label} /> : null}
          {code ? (
            <View style={styles.fullCode}>
              <Text style={styles.codeLabel}>{s.referral.orCode}</Text>
              <Text style={[styles.code, styles.codeLarge]}>{code}</Text>
            </View>
          ) : null}
          <Text style={styles.fullHint}>{hint}</Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  hidden: {
    gap: spacing(2),
    padding: spacing(4),
    borderRadius: radius.card,
    backgroundColor: colors["warning-soft"],
  },
  hiddenHead: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  hiddenTitle: { flex: 1, fontFamily: font.bold, fontSize: 15, color: colors.warning },
  hiddenText: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.foreground },
  card: {
    gap: spacing(3.5),
    padding: spacing(4),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: theme.cardShadow,
  },
  ticket: {
    alignItems: "center",
    gap: spacing(3),
    padding: spacing(4),
    borderRadius: radius.hero,
    backgroundColor: colors["primary-softer"],
  },
  cardTitle: { fontFamily: font.display, fontSize: 17, color: colors.foreground },
  qrHead: { flexDirection: "row", alignItems: "center", gap: spacing(3.5) },
  qrText: { flex: 1, gap: spacing(1) },
  url: { fontFamily: font.semibold, fontSize: 12.5, color: colors["primary-strong"] },
  qrTile: {
    padding: spacing(2),
    borderRadius: radius.card,
    backgroundColor: "#ffffff",
  },
  pressed: { opacity: 0.85 },
  codeBox: { alignItems: "center", gap: 2 },
  codeLabel: { fontFamily: font.regular, fontSize: 12, color: colors["muted-foreground"] },
  code: {
    fontFamily: font.bold,
    fontSize: 24,
    letterSpacing: 3,
    color: colors["primary-strong"],
  },
  codeLarge: { fontSize: 32, letterSpacing: 5 },
  hint: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  actions: { flexDirection: "row", gap: spacing(2) },
  action: { flex: 1 },
  progress: { gap: spacing(1.5) },
  progressText: { fontFamily: font.medium, fontSize: 13, color: colors["muted-foreground"] },
  list: { gap: spacing(1.5) },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(3),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing(1.5),
  },
  listName: { flex: 1, fontFamily: font.medium, fontSize: 14, color: colors.foreground },
  listStep: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  listStepDone: { color: colors.success },
  full: { flex: 1, backgroundColor: "#ffffff" },
  close: {
    alignSelf: "flex-end",
    width: theme.touchTarget,
    height: theme.touchTarget,
    margin: spacing(3),
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.background,
  },
  fullBody: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(5),
    paddingHorizontal: spacing(8),
    paddingBottom: spacing(16),
  },
  fullTitle: {
    fontFamily: font.bold,
    fontSize: 24,
    textAlign: "center",
    color: colors.foreground,
  },
  fullCode: { alignItems: "center", gap: 2 },
  fullHint: {
    fontFamily: font.regular,
    fontSize: 15,
    textAlign: "center",
    color: colors["muted-foreground"],
  },
});
