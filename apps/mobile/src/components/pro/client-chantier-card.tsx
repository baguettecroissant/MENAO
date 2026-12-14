import type { ArtisanChantierDetail } from "@menao/validation";
import { Eye, Mail, Phone, Send, Share2 } from "lucide-react-native";
import { useState } from "react";
import { Linking, Share, StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { formatDay, formatTime } from "@/lib/format";
import { quoteLinkUrl, resendQuoteEmail } from "@/lib/pro-clients";
import { toast } from "@/ui";
import { theme } from "@/ui/theme";
import { CardHeading, FicheButton, FicheCard } from "./fiche-kit";

const t = fr.proClients.card;
const { colors, font, radius, spacing } = theme;
const LINK_STATUSES = ["devis_envoye", "devis_en_revision", "devis_signe", "devis_refuse"];

/**
 * Carte « Mon client » d'un chantier du carnet (F-285, ADR 0480) : le client, le lien personnel
 * du devis partagé par la feuille de partage du téléphone, le renvoi par e-mail et l'ouverture.
 */
export function ClientChantierCard({
  c,
  example = false,
}: {
  c: ArtisanChantierDetail;
  example?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const liens = c.liens;
  const status = c.chantier.status;
  const linkOpen = liens !== null && !example && LINK_STATUSES.includes(status);
  const canResend = linkOpen && status === "devis_envoye" && !!c.client.email;

  async function share() {
    if (!liens) return;
    setBusy(true);
    const r = await quoteLinkUrl(liens.quote_id);
    setBusy(false);
    if (!r.ok) {
      toast.error(r.error ?? fr.errors.generic);
      return;
    }
    await Share.share({ message: t.shareMessage(c.chantier.title, r.url) }).catch(() => undefined);
  }

  async function resend() {
    if (!liens) return;
    setBusy(true);
    const error = await resendQuoteEmail(liens.quote_id);
    setBusy(false);
    if (error) toast.error(error);
    else toast.success(t.resent);
  }

  return (
    <FicheCard>
      <CardHeading title={t.title} />
      <View style={styles.row}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {(c.carnet?.display_name ?? "?").slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <View style={styles.who}>
          <Text style={styles.name}>{c.carnet?.display_name}</Text>
          {c.carnet?.siren ? (
            <Text style={styles.meta}>
              SIREN {c.carnet.siren.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3")}
            </Text>
          ) : null}
        </View>
      </View>
      {c.client.phone || c.client.email ? (
        <View style={styles.actions}>
          {c.client.phone ? (
            <FicheButton
              label={t.call}
              icon={Phone}
              variant="secondary"
              grow
              onPress={() => void Linking.openURL(`tel:${c.client.phone}`)}
            />
          ) : null}
          {c.client.email ? (
            <FicheButton
              label={t.write}
              icon={Mail}
              variant="secondary"
              grow
              onPress={() => void Linking.openURL(`mailto:${c.client.email}`)}
            />
          ) : null}
        </View>
      ) : null}
      {liens ? (
        <View style={styles.link}>
          {/* « Pas encore ouvert » seulement tant qu'une réponse est attendue (signature sur place). */}
          {liens.open_count > 0 || status === "devis_envoye" || status === "devis_en_revision" ? (
            <View style={styles.row}>
              <Eye size={16} color={colors["muted-foreground"]} />
              <Text style={[styles.meta, liens.open_count > 0 && styles.strong]}>
                {liens.open_count > 0 && liens.last_opened_at
                  ? t.opened(
                      liens.open_count,
                      `${formatDay(liens.last_opened_at)} à ${formatTime(liens.last_opened_at)}`,
                    )
                  : t.notOpened}
              </Text>
            </View>
          ) : null}
          {linkOpen ? (
            <>
              <Text style={styles.hint}>{t.linkHint}</Text>
              <FicheButton
                label={t.share}
                icon={Share2}
                loading={busy}
                onPress={() => void share()}
              />
              {canResend ? (
                <FicheButton
                  label={t.resend}
                  icon={Send}
                  variant="secondary"
                  disabled={busy}
                  onPress={() => void resend()}
                />
              ) : null}
              {!c.client.email ? <Text style={styles.hint}>{t.noEmail}</Text> : null}
            </>
          ) : null}
        </View>
      ) : null}
    </FicheCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing(2.5) },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.input,
    backgroundColor: colors["primary-soft"],
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontFamily: font.semibold, fontSize: 16, color: colors["primary-strong"] },
  who: { flex: 1, gap: 2 },
  name: { fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  meta: {
    flexShrink: 1,
    fontFamily: font.regular,
    fontSize: 14,
    color: colors["muted-foreground"],
  },
  strong: { fontFamily: font.semibold, color: colors.foreground },
  hint: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  actions: { flexDirection: "row", gap: spacing(2) },
  link: {
    gap: spacing(2.5),
    padding: spacing(4),
    borderRadius: radius.card,
    backgroundColor: colors.background,
  },
});
