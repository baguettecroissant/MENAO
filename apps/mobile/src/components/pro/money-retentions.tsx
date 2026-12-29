import {
  RETENTION_ALERT_DAYS,
  daysBetween,
  parisToday,
  retentionsTotalCents,
  type MoneyRetentionItem,
} from "@menao/core";
import { router, type Href } from "expo-router";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  Clock,
  MessageCircle,
  type LucideIcon,
} from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { ExampleLock } from "@/components/examples";
import { CardHeading, FicheButton, type FicheTone } from "@/components/pro/fiche-kit";
import { DateField, IconSquare } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { formatCents, formatCivilDay, formatDayMonth, formatDayMonthAbbr } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { supabase } from "@/lib/supabase";
import { toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.moneyOverview;
const { colors, font, spacing } = theme;

/** « 3 janvier » cette année, « 12 janvier 2028 » au-delà. */
const releaseDay = (day: string, today: string) =>
  day.slice(0, 4) === today.slice(0, 4) ? formatDayMonth(`${day}T12:00:00Z`) : formatCivilDay(day);

type Look = { text: string; tone: FicheTone; icon: LucideIcon; muted: boolean };

/** Ligne d'état d'une retenue, comme la maquette : or bientôt, rouge si réserve, gris sinon. */
function look(item: MoneyRetentionItem, today: string): Look {
  if (item.state === "bloquee" && item.reserve) {
    return {
      text: t.retentionReserve(formatDayMonthAbbr(item.reserve.at)),
      tone: "danger",
      icon: AlertTriangle,
      muted: false,
    };
  }
  if (item.inProgress)
    return { text: t.retentionPaying, tone: "primary", icon: Clock, muted: false };
  if (item.state === "reclamee" && item.claimedAt) {
    return {
      text: t.retentionClaimed(formatDayMonthAbbr(item.claimedAt)),
      tone: "primary",
      icon: Clock,
      muted: false,
    };
  }
  if (item.releaseOn) {
    const days = daysBetween(today, item.releaseOn);
    if (days <= 0) {
      return {
        text: days === 0 ? t.retentionToday : t.retentionSince(releaseDay(item.releaseOn, today)),
        tone: "warning",
        icon: Clock,
        muted: false,
      };
    }
    if (days <= RETENTION_ALERT_DAYS) {
      return {
        text: t.retentionSoon(releaseDay(item.releaseOn, today), days),
        tone: "warning",
        icon: Clock,
        muted: false,
      };
    }
    return {
      text: t.retentionOn(releaseDay(item.releaseOn, today)),
      tone: "neutral",
      icon: CalendarDays,
      muted: true,
    };
  }
  return { text: t.retentionNoReception, tone: "neutral", icon: CalendarDays, muted: true };
}

/**
 * « Retenues de garantie » dans Argent (F-299, lot 114, ADR 0492), comme sur le site : le total
 * retenu, une ligne par chantier avec sa date de libération et son état. « Réclamer » à l'échéance
 * (le client reçoit le lien pour payer), « Voir la réserve » (lever ou répondre), date de
 * réception à saisir sans procès-verbal signé. Jamais compté comme un impayé.
 */
export function MoneyRetentions({
  retentions,
  locked,
  onRefresh,
  titled = true,
}: {
  retentions: readonly MoneyRetentionItem[];
  locked: boolean;
  onRefresh: () => Promise<unknown>;
  /** Faux : à l'intérieur de la ligne « Retenues de garantie », qui a déjà le cadre et le titre. */
  titled?: boolean;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [reserveOpen, setReserveOpen] = useState<string | null>(null);
  const [reception, setReception] = useState<MoneyRetentionItem | null>(null);
  if (retentions.length === 0) return null;
  const today = parisToday();

  const run = async (
    item: MoneyRetentionItem,
    call: () => PromiseLike<{ error: { code?: string; message: string } | null }>,
    done: string,
  ): Promise<boolean> => {
    setBusy(item.chantierId);
    const { error } = await call();
    setBusy(null);
    if (error) {
      toast.error(
        error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
      );
      return false;
    }
    haptic.success();
    toast.success(done);
    void onRefresh();
    return true;
  };
  const claim = (item: MoneyRetentionItem) =>
    run(
      item,
      () => supabase.rpc("artisan_claim_retention", { p_chantier_id: item.chantierId }),
      t.retentionClaimDone,
    );
  const lift = async (item: MoneyRetentionItem) => {
    const ok = await run(
      item,
      () => supabase.rpc("artisan_lift_retention_reserve", { p_chantier_id: item.chantierId }),
      t.retentionLifted,
    );
    if (ok) setReserveOpen(null);
  };

  return (
    <View style={titled && styles.list}>
      {titled ? (
        <View style={styles.listHead}>
          <CardHeading
            title={t.retentionsTitle}
            size={17}
            right={
              <Text style={styles.meta}>
                {t.retentionsTotal(
                  formatCents(retentionsTotalCents(retentions)),
                  retentions.length,
                )}
              </Text>
            }
          />
        </View>
      ) : null}
      {retentions.map((item, index) => {
        const l = look(item, today);
        const reserve = item.state === "bloquee" ? item.reserve : null;
        const claimable = item.state === "liberable" && !item.inProgress;
        const action = reserve
          ? {
              label: t.retentionSeeReserve,
              primary: false,
              onPress: () => setReserveOpen(item.chantierId),
            }
          : claimable
            ? { label: t.retentionClaim, primary: true, onPress: () => void claim(item) }
            : !item.releaseOn
              ? {
                  label: t.retentionReceptionButton,
                  primary: false,
                  onPress: () => setReception(item),
                }
              : null;
        return (
          <View
            key={item.chantierId}
            style={[styles.row, (titled || index > 0) && styles.separator]}
          >
            <Pressable
              role="link"
              onPress={() => router.push(`/pro-chantier/${item.chantierId}` as Href)}
              style={({ pressed }) => [styles.rowHead, pressed && styles.pressed]}
            >
              <IconSquare icon={l.icon} tone={l.tone} size={38} />
              <View style={styles.grow}>
                <Text style={styles.strong} numberOfLines={2}>
                  {t.retentionItem(item.client, item.chantier)}
                </Text>
                <Text
                  style={[
                    styles.meta,
                    !l.muted && {
                      color:
                        l.tone === "danger"
                          ? colors.danger
                          : l.tone === "warning"
                            ? colors.warning
                            : colors["primary-strong"],
                    },
                  ]}
                >
                  {l.text}
                </Text>
              </View>
              <Text style={styles.strong}>{formatCents(item.totalCents)}</Text>
            </Pressable>
            {action && reserveOpen !== item.chantierId ? (
              <ExampleLock locked={locked}>
                <View style={styles.actions}>
                  <FicheButton
                    label={action.label}
                    variant={action.primary ? "primary" : "secondary"}
                    grow
                    loading={busy === item.chantierId}
                    disabled={busy !== null}
                    onPress={action.onPress}
                  />
                </View>
              </ExampleLock>
            ) : null}
            {reserve && reserveOpen === item.chantierId ? (
              // Réserve signalée par le client (maquette « 3. Une réserve bloque »).
              <View style={styles.reserve}>
                <View style={styles.reserveHead}>
                  <IconSquare icon={AlertTriangle} tone="danger" size={36} />
                  <Text style={[styles.strong, styles.grow]}>
                    {t.retentionReserveBy(item.client)}
                  </Text>
                </View>
                <Text style={styles.quote}>
                  {t.retentionReserveQuote(reserve.text, formatDayMonthAbbr(reserve.at))}
                </Text>
                <ExampleLock locked={locked}>
                  <View style={styles.actions}>
                    <FicheButton
                      label={t.retentionLift}
                      icon={Check}
                      grow
                      loading={busy === item.chantierId}
                      disabled={busy !== null}
                      onPress={() => void lift(item)}
                    />
                    <FicheButton
                      label={t.retentionReply}
                      icon={MessageCircle}
                      variant="secondary"
                      grow
                      disabled={busy !== null}
                      onPress={() => router.push(`/conversation/${item.chantierId}` as Href)}
                    />
                  </View>
                </ExampleLock>
              </View>
            ) : null}
          </View>
        );
      })}
      <ReceptionSheet
        item={reception}
        today={today}
        onClose={() => setReception(null)}
        onSave={async (item, day) => {
          const ok = await run(
            item,
            () =>
              supabase.rpc("artisan_set_retention_reception", {
                p_chantier_id: item.chantierId,
                p_received_on: day,
              }),
            t.retentionReceptionDone,
          );
          if (ok) setReception(null);
        }}
        busy={busy !== null}
      />
    </View>
  );
}

/** Date de réception saisie par l'artisan, quand le chantier n'a pas de procès-verbal signé. */
function ReceptionSheet({
  item,
  today,
  busy,
  onClose,
  onSave,
}: {
  item: MoneyRetentionItem | null;
  today: string;
  busy: boolean;
  onClose: () => void;
  onSave: (item: MoneyRetentionItem, day: string) => Promise<void>;
}) {
  const [day, setDay] = useState(today);
  return (
    <BottomSheet
      visible={item !== null}
      onClose={onClose}
      title={t.retentionReceptionTitle}
      closeLabel={t.close}
    >
      {item ? (
        <View style={styles.sheet}>
          <Text style={styles.meta}>{t.retentionReceptionHint}</Text>
          <DateField
            label={t.retentionReceptionTitle}
            labelHidden
            date={day}
            minDate={`${Number(today.slice(0, 4)) - 3}${today.slice(4)}`}
            onDate={setDay}
          />
          <FicheButton
            label={t.retentionReceptionSave}
            tall
            loading={busy}
            disabled={busy || !day}
            onPress={() => void onSave(item, day)}
          />
        </View>
      ) : null}
    </BottomSheet>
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
  },
  separator: { borderTopWidth: 1, borderTopColor: colors.border },
  rowHead: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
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
  reserve: {
    gap: spacing(2.5),
    padding: spacing(4),
    ...theme.sheet,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  reserveHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  quote: {
    fontFamily: font.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  sheet: { gap: spacing(3) },
});
