import {
  RECAP_HOURS,
  collapseSameLink,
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
  ChevronDown,
  FileText,
  MessageSquare,
  Star,
  TriangleAlert,
  Wallet,
  type LucideIcon,
} from "lucide-react-native";
import { useCallback, useState } from "react";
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
 * Centre de notifications (F-41), comme sur le site : mêmes textes que les e-mails, préférences
 * d'e-mail. Lecture choisie (F-267, F-270) : une notification est lue quand on l'ouvre (ou qu'on
 * déplie son groupe), ou toutes avec « Tout marquer comme lu » ; ouvrir le centre ne marque rien.
 * Même type vers la même page : une ligne avec leur nombre, qui se déplie (collapseSameLink).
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
  // Lues pendant la visite : à l'écran tout de suite, puis en base ; « all » : toutes.
  const [read, setRead] = useState<Set<string> | "all">(() => new Set());

  const refreshAll = useCallback(async () => {
    setOlder(null);
    setMoreFailed(false);
    setRead(new Set());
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
  const shown = items.map((item) =>
    item.unread && (read === "all" || read.has(item.id)) ? { ...item, unread: false } : item,
  );
  const unreadCount = shown.filter((item) => item.unread).length;

  function markRead(ids: string[] | undefined) {
    if (ids && !shown.some((item) => item.unread && ids.includes(item.id))) return;
    setRead((current) => (!ids || current === "all" ? "all" : new Set([...current, ...ids])));
    void markNotificationsRead(ids).then(refresh);
  }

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
  const groups = notificationGroups(shown, now);
  return (
    <FicheScreen title={t.title} onRefresh={refreshAll}>
      <Text style={styles.lead}>{t.subtitle}</Text>
      {first === null ? (
        <Notice tone="error">{t.error}</Notice>
      ) : items.length === 0 && !next ? (
        <EmptyState illustration="notifications">{t.empty}</EmptyState>
      ) : (
        <>
          {unreadCount > 0 ? (
            <FicheButton
              label={t.markAllRead}
              variant="secondary"
              onPress={() => markRead(undefined)}
            />
          ) : null}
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
                onRead={markRead}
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

/**
 * Un groupe de notifications : carte blanche, titre (Inter Tight), puis ses lignes ; même type
 * vers la même page : une ligne avec leur nombre, qui se déplie (comme le site, F-270).
 */
function NotificationGroup({
  title,
  items,
  now,
  artisan,
  onRead,
}: {
  title: string;
  items: NotificationItem[];
  now: Date;
  artisan: boolean;
  onRead: (ids: string[]) => void;
}) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const rows = collapseSameLink(
    items.map((item) => ({ ...item, href: item.link, kind: item.type })),
  );
  return (
    <View style={styles.group}>
      <Text role="heading" style={styles.groupTitle}>
        {title}
      </Text>
      {rows.map((row) => {
        if (row.count === 1) {
          return (
            <NotificationRow
              key={row.id}
              item={row}
              now={now}
              onPress={() => {
                onRead([row.id]);
                open(row, artisan);
              }}
            />
          );
        }
        const isOpen = expanded.has(row.id);
        return (
          <View key={row.id}>
            <NotificationRow
              item={row}
              now={now}
              count={row.count}
              open={isOpen}
              onPress={() => {
                setExpanded((current) => {
                  const next = new Set(current);
                  if (next.has(row.id)) next.delete(row.id);
                  else next.add(row.id);
                  return next;
                });
                if (!isOpen) onRead(row.items.map((child) => child.id));
              }}
            />
            {isOpen
              ? row.items.map((child) => (
                  <NotificationRow
                    key={child.id}
                    item={{ ...child, unread: false }}
                    now={now}
                    nested
                    onPress={() => open(child, artisan)}
                  />
                ))
              : null}
          </View>
        );
      })}
    </View>
  );
}

/** Une ligne : carré d'icône, titre (gras si non lue), aperçu, date ; nombre si regroupée. */
function NotificationRow({
  item,
  now,
  onPress,
  count,
  open: isOpen,
  nested = false,
}: {
  item: NotificationItem;
  now: Date;
  onPress: () => void;
  count?: number;
  open?: boolean;
  nested?: boolean;
}) {
  const { icon, tone } = iconOf(item.type);
  const when = formatAgo(item.createdAt, now);
  return (
    <Tappable
      role={count ? "button" : "link"}
      aria-expanded={count ? Boolean(isOpen) : undefined}
      aria-label={[
        item.title,
        item.preview,
        when,
        count ? t.count(count) : null,
        item.unread ? t.unread : null,
        count ? (isOpen ? t.collapse : t.expand) : null,
      ]
        .filter(Boolean)
        .join(", ")}
      onPress={onPress}
      scaleTo={0.985}
      style={[styles.item, nested && styles.itemNested]}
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
        {count ? (
          <View style={styles.count}>
            <Text style={styles.countText}>{t.count(count)}</Text>
            <ChevronDown
              size={14}
              color={colors.label}
              style={isOpen ? styles.chevronOpen : undefined}
            />
          </View>
        ) : null}
      </View>
      {item.unread ? <View style={styles.dot} /> : null}
    </Tappable>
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
  const [edited, setEdited] = useState<(EmailPreferences & { news: boolean }) | null>(null);
  const [status, setStatus] = useState<"error" | null>(null);
  const [pending, setPending] = useState(false);
  const prefs = edited ?? initial;
  if (!prefs) return null;

  async function save() {
    if (!prefs) return;
    setStatus(null);
    setPending(true);
    const failed = await saveEmailPreferences(userId, prefs);
    setPending(false);
    setStatus(failed ? "error" : null);
    if (!failed) toast.success(t.saved);
  }

  return (
    <FicheCard padding={4} gap={2.5}>
      <CardHeading title={t.prefsTitle} size={17} />
      <Text style={styles.prefsIntro}>{t.prefsIntro}</Text>
      {(["activite", "rappels", "news"] as const).map((key) => (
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
  itemNested: { paddingLeft: 30, backgroundColor: colors.background },
  count: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: colors.background,
  },
  countText: { fontFamily: font.semibold, fontSize: 12, color: colors.label },
  chevronOpen: { transform: [{ rotate: "180deg" }] },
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
