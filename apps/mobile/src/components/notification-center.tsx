import {
  RECAP_HOURS,
  notificationGroups,
  type EmailPreferences,
  type RecapPreferences,
} from "@menao/core";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import {
  Bell,
  CalendarCheck,
  Camera,
  FileText,
  MessageSquare,
  Star,
  TriangleAlert,
  Wallet,
  type LucideIcon,
} from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { EmptyState } from "@/components/empty-state";
import {
  CardHeading,
  FicheButton,
  FicheCard,
  FicheScreen,
  FicheSkeleton,
  type FicheTone,
} from "@/components/pro/fiche-kit";
import { CheckRow, IconSquare } from "@/components/pro/tools-kit";
import { Segmented } from "@/components/segmented";
import { fr } from "@/i18n/fr";
import { env } from "@/lib/env";
import { formatAgo } from "@/lib/format";
import { appRouteForSitePath } from "@/lib/links";
import {
  loadEmailPreferences,
  loadNotifications,
  loadRecapPreferences,
  markNotificationsRead,
  saveEmailPreferences,
  saveRecapPreferences,
  type NotificationItem,
  type NotificationPage,
} from "@/lib/notifications";
import { paymentMomentHref } from "@/lib/payment-moment";
import { useSession } from "@/lib/session";
import { useUnread } from "@/lib/unread";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Tappable, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.notificationCenter;
const { colors, font, radius, spacing } = theme;

/**
 * Ouvre l'écran concerné dans l'application (le moment « paiement reçu » pour un paiement reçu par
 * l'artisan), sinon la page du site (contact…). Jamais de renvoi
 * vers le site pour un artisan (règle 10) : la notification reste alors affichée ici.
 */
function open(item: NotificationItem, artisan: boolean) {
  // Paiement reçu par l'artisan : son moment en plein écran (lot 101, ADR 0443).
  const moment = artisan ? paymentMomentHref(item.id, item.type, item.data) : null;
  if (moment) {
    router.push(moment);
    return;
  }
  const route = appRouteForSitePath(item.link);
  if (route) router.push(route);
  else if (!artisan) WebBrowser.openBrowserAsync(`${env.siteUrl}${item.link}`);
}

/**
 * Carré d'icône d'une notification, d'après des mots de son type (maquette « NotificationsApp ») :
 * alerte en rouge, devis en bleu, message en gris, rendez-vous en vert, argent en orange.
 */
const ICONS: readonly { words: readonly string[]; icon: LucideIcon; tone: FicheTone }[] = [
  {
    words: ["litige", "refuse", "suspendu", "radie", "impaye", "annule", "sans_reponse"],
    icon: TriangleAlert,
    tone: "danger",
  },
  { words: ["devis"], icon: FileText, tone: "primary" },
  { words: ["message", "support", "contact", "secretaire"], icon: MessageSquare, tone: "neutral" },
  {
    words: ["rdv", "creneau", "demarrage", "planifie", "planning"],
    icon: CalendarCheck,
    tone: "success",
  },
  { words: ["acompte", "solde", "paiement", "abonnement"], icon: Wallet, tone: "warning" },
  { words: ["nouveautes"], icon: Camera, tone: "neutral" },
  { words: ["avis", "badge", "niveau"], icon: Star, tone: "warning" },
];

function iconOf(type: string): { icon: LucideIcon; tone: FicheTone } {
  return (
    ICONS.find((entry) => entry.words.some((word) => type.includes(word))) ?? {
      icon: Bell,
      tone: "primary",
    }
  );
}

/**
 * Centre de notifications (F-41), comme sur le site : mêmes textes que les e-mails, non lues
 * signalées pendant la visite (toutes sont marquées lues à l'affichage), préférences d'e-mail.
 * Refonte « Nette » (lot 13, maquette « NotificationsApp ») : groupes en cartes, carré d'icône
 * coloré, titre en gras et point bleu si non lue. Par pages, comme le site (ADR 0441) : les 20
 * plus récentes, rangées en « Aujourd'hui », « Hier », « Cette semaine » et « Plus tôt », puis
 * « Afficher les notifications plus anciennes » ajoute les 20 suivantes.
 */
export function NotificationCenter() {
  const { refresh } = useUnread();
  const artisan = useSession().space === "artisan";
  const [first, reload] = useFocusData(loadNotifications);
  // Pages plus anciennes chargées à la demande ; gardées au retour sur l'écran, oubliées quand
  // on tire la liste vers le bas.
  const [older, setOlder] = useState<NotificationPage | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);

  useEffect(() => {
    if (first) markNotificationsRead().then(refresh);
  }, [first, refresh]);

  const refreshAll = useCallback(async () => {
    setOlder(null);
    setMoreFailed(false);
    await reload();
  }, [reload]);

  if (first === undefined) return <FicheSkeleton title={t.title} />;
  const items = first
    ? [
        ...first.items,
        ...(older?.items ?? []).filter((item) => !first.items.some((f) => f.id === item.id)),
      ]
    : [];
  const next = older ? older.next : (first?.next ?? null);

  async function loadMore() {
    if (!next || loadingMore) return;
    setMoreFailed(false);
    setLoadingMore(true);
    const page = await loadNotifications(next);
    setLoadingMore(false);
    if (!page) {
      setMoreFailed(true);
      return;
    }
    setOlder((current) => ({
      items: [...(current?.items ?? []), ...page.items],
      next: page.next,
    }));
  }

  const now = new Date();
  const groups = notificationGroups(items, now);
  return (
    <FicheScreen title={t.title} onRefresh={refreshAll}>
      <Text style={styles.lead}>{t.subtitle}</Text>
      {first === null ? (
        <Notice tone="error">{t.error}</Notice>
      ) : items.length === 0 && !next ? (
        <EmptyState illustration="notifications">{t.empty}</EmptyState>
      ) : (
        <>
          {(
            [
              [t.today, groups.today],
              [t.yesterday, groups.yesterday],
              [t.week, groups.week],
              [t.earlier, groups.earlier],
            ] as const
          ).map(([title, list]) =>
            list.length > 0 ? (
              <NotificationGroup
                key={title}
                title={title}
                items={list}
                now={now}
                artisan={artisan}
              />
            ) : null,
          )}
          {next ? (
            <FicheButton
              label={loadingMore ? t.loadingMore : t.more}
              variant="secondary"
              onPress={loadMore}
              loading={loadingMore}
            />
          ) : older ? (
            <Text style={styles.allShown}>{t.allShown}</Text>
          ) : null}
          {moreFailed ? <Notice tone="error">{t.moreError}</Notice> : null}
        </>
      )}
      <RecapPreferencesCard />
      <Preferences />
    </FicheScreen>
  );
}

/** Un groupe de notifications : carte blanche, titre (Inter Tight), puis ses lignes. */
function NotificationGroup({
  title,
  items,
  now,
  artisan,
}: {
  title: string;
  items: NotificationItem[];
  now: Date;
  artisan: boolean;
}) {
  return (
    <View style={styles.group}>
      <Text role="heading" style={styles.groupTitle}>
        {title}
      </Text>
      {items.map((item) => {
        const { icon, tone } = iconOf(item.type);
        const when = formatAgo(item.createdAt, now);
        return (
          <Tappable
            key={item.id}
            role="link"
            aria-label={[item.title, item.preview, when, item.unread ? t.unread : null]
              .filter(Boolean)
              .join(", ")}
            onPress={() => open(item, artisan)}
            scaleTo={0.985}
            style={styles.item}
          >
            <IconSquare icon={icon} tone={tone} size={38} />
            <View style={styles.itemText}>
              <View style={styles.itemHead}>
                <Text style={[styles.itemTitle, item.unread && styles.itemTitleUnread]}>
                  {item.title}
                </Text>
                <Text style={styles.time}>{when}</Text>
              </View>
              <Text style={styles.preview}>{item.preview}</Text>
            </View>
            {item.unread ? <View style={styles.dot} /> : null}
          </Tappable>
        );
      })}
    </View>
  );
}

/** Récapitulatifs du soir et du dimanche (F-234) : patron et chefs d'équipe seulement. */
function RecapPreferencesCard() {
  const [initial] = useFocusData(loadRecapPreferences);
  const [edited, setEdited] = useState<RecapPreferences | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const prefs = edited ?? initial;
  if (!prefs) return null;

  async function save() {
    if (!prefs) return;
    setFailed(false);
    setPending(true);
    const error = await saveRecapPreferences(prefs);
    setPending(false);
    setFailed(Boolean(error));
    if (!error) toast.success(t.recapSaved);
  }

  return (
    <FicheCard padding={4} gap={2.5}>
      <CardHeading title={t.recapTitle} size={17} />
      <Text style={styles.prefsIntro}>{t.recapIntro}</Text>
      <CheckRow
        label={t.recapSoir}
        checked={prefs.soir}
        onChange={(value) => setEdited({ ...prefs, soir: value })}
      />
      <CheckRow
        label={t.recapSemaine}
        checked={prefs.semaine}
        onChange={(value) => setEdited({ ...prefs, semaine: value })}
      />
      <Text style={styles.prefsIntro}>{t.recapHeure}</Text>
      <Segmented
        label={t.recapHeure}
        options={RECAP_HOURS.map((hour) => ({ value: hour, label: t.recapHour(hour) }))}
        value={prefs.heure}
        onChange={(value) => setEdited({ ...prefs, heure: value })}
      />
      {failed ? <Notice tone="error">{fr.errors.generic}</Notice> : null}
      <FicheButton label={t.recapSave} variant="secondary" onPress={save} loading={pending} />
    </FicheCard>
  );
}

/** Préférences d'e-mail (F-41) : activité du chantier et rappels, désactivables. */
function Preferences() {
  const { session } = useSession();
  const userId = session?.user.id ?? "";
  const load = useCallback(() => loadEmailPreferences(userId), [userId]);
  const [initial] = useFocusData(load);
  const [edited, setEdited] = useState<EmailPreferences | null>(null);
  const [status, setStatus] = useState<"error" | null>(null);
  const [pending, setPending] = useState(false);
  const prefs = edited ?? initial;
  if (!prefs) return null;

  async function save() {
    if (!prefs) return;
    setStatus(null);
    setPending(true);
    const failed = await saveEmailPreferences(prefs);
    setPending(false);
    setStatus(failed ? "error" : null);
    if (!failed) toast.success(t.saved);
  }

  return (
    <FicheCard padding={4} gap={2.5}>
      <CardHeading title={t.prefsTitle} size={17} />
      <Text style={styles.prefsIntro}>{t.prefsIntro}</Text>
      {(["activite", "rappels"] as const).map((key) => (
        <CheckRow
          key={key}
          label={t[key]}
          checked={prefs[key]}
          onChange={(value) => {
            setEdited({ ...prefs, [key]: value });
            setStatus(null);
          }}
        />
      ))}
      {status === "error" ? <Notice tone="error">{fr.errors.generic}</Notice> : null}
      <FicheButton label={t.save} variant="secondary" onPress={save} loading={pending} />
    </FicheCard>
  );
}

const styles = StyleSheet.create({
  lead: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.label },
  group: {
    overflow: "hidden",
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  groupTitle: {
    paddingHorizontal: 14,
    paddingTop: spacing(3),
    paddingBottom: spacing(2),
    fontFamily: font.display,
    fontSize: 16,
    letterSpacing: -0.3,
    color: colors.foreground,
  },
  item: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing(3),
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  itemText: { flex: 1, minWidth: 0, gap: 2 },
  itemHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing(2),
  },
  itemTitle: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.foreground,
  },
  itemTitleUnread: { fontFamily: font.bold },
  time: { fontFamily: font.regular, fontSize: 12, color: colors["muted-foreground"] },
  preview: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    marginTop: 6,
    backgroundColor: colors.primary,
    flexShrink: 0,
  },
  allShown: {
    textAlign: "center",
    fontFamily: font.regular,
    fontSize: 14,
    color: colors["muted-foreground"],
  },
  prefsIntro: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
});
