import type { MoneyTransferNotice } from "@menao/core";
import { router, type Href } from "expo-router";
import { Check } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ExampleLock } from "@/components/examples";
import { CardHeading, FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { formatAgo, formatCents } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { supabase } from "@/lib/supabase";
import { toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.moneyOverview;
const { colors, font, spacing } = theme;

function itemLabel(item: MoneyTransferNotice): string {
  if (item.kind === "situation") return t.situationNumber(item.situationNumber ?? 1);
  if (item.kind === "acompte_avenant") return t.amendmentDeposit(item.amendmentNumber);
  return t.kinds[item.kind] ?? item.kind;
}

/**
 * « Virements annoncés » dans Argent (F-298, lot 113, ADR 0491), comme sur le site : le client dit
 * avoir payé ; « Je l'ai reçu » note le règlement par virement, « Pas encore » le remet à
 * encaisser (la relance reprend). Jamais compté comme payé sans l'artisan.
 */
export function MoneyTransfers({
  transfers,
  locked,
  onRefresh,
}: {
  transfers: readonly MoneyTransferNotice[];
  locked: boolean;
  onRefresh: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  if (transfers.length === 0) return null;
  const answer = async (item: MoneyTransferNotice, received: boolean) => {
    setBusy(item.id);
    const { error } = received
      ? await supabase.rpc("artisan_confirm_transfer", { p_notice_id: item.id })
      : await supabase.rpc("artisan_dismiss_transfer", { p_notice_id: item.id });
    setBusy(null);
    if (error) {
      toast.error(
        error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
      );
      return;
    }
    haptic.success();
    toast.success(received ? t.transferDoneReceived : t.transferDoneNotYet);
    void onRefresh();
  };
  return (
    <View style={styles.list}>
      <View style={styles.listHead}>
        <CardHeading title={t.transfersTitle} size={17} />
      </View>
      {transfers.map((item) => (
        <View key={item.id} style={styles.row}>
          <Pressable
            role="link"
            onPress={() => router.push(`/pro-chantier/${item.chantierId}` as Href)}
            style={({ pressed }) => [styles.rowHead, pressed && styles.pressed]}
          >
            <View style={styles.grow}>
              <Text style={styles.strong}>
                {t.transferItem(item.client || item.chantier, itemLabel(item))}
              </Text>
              {item.announcedAt ? (
                <Text style={styles.meta}>{t.transferAnnounced(formatAgo(item.announcedAt))}</Text>
              ) : null}
            </View>
            <Text style={styles.strong}>{formatCents(item.amountCents)}</Text>
          </Pressable>
          <ExampleLock locked={locked}>
            <View style={styles.actions}>
              <FicheButton
                label={t.transferReceived}
                icon={Check}
                grow
                loading={busy === item.id}
                disabled={busy !== null}
                onPress={() => void answer(item, true)}
              />
              <FicheButton
                label={t.transferNotYet}
                variant="secondary"
                grow
                disabled={busy !== null}
                onPress={() => void answer(item, false)}
              />
            </View>
          </ExampleLock>
        </View>
      ))}
      <Text style={[styles.meta, styles.note]}>{t.transfersNote}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    overflow: "hidden",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: theme.cardShadow,
  },
  listHead: { paddingTop: 14, paddingBottom: 10, paddingHorizontal: spacing(4) },
  row: {
    gap: spacing(2.5),
    paddingVertical: 14,
    paddingHorizontal: spacing(4),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowHead: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  actions: { flexDirection: "row", gap: spacing(2) },
  grow: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.7 },
  strong: { fontFamily: font.bold, fontSize: 15, lineHeight: 20, color: colors.foreground },
  meta: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  note: { paddingHorizontal: spacing(4), paddingBottom: 14 },
});
