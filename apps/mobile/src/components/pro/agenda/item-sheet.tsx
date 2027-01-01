import {
  agentRouteUrl,
  canMoveItem,
  minutesToTime,
  parisDateTime,
  smsHref,
  type Route,
} from "@menao/core";
import { router } from "expo-router";
import {
  CalendarDays,
  Car,
  ExternalLink,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Repeat,
  Send,
  Square,
  SquareCheck,
  XCircle,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { fr } from "@/i18n/fr";
import { confirmationBadge } from "@/lib/agenda-view";
import { formatCivilDay, formatDayMonthNumeric, formatTime } from "@/lib/format";
import {
  agendaContact,
  cancelVisit,
  deleteBlockedSlot,
  deleteWorkDay,
  onMyWay,
  planWorkDays,
  savePersonalSlot,
  skipBlockedSlotDay,
  type AgendaChantierInfo,
  type AgendaEntry,
  type VisitCancelReason,
} from "@/lib/pro-agenda";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";
import { ConfirmationPill } from "./agenda-kit";
import { capitalize, dayName } from "./item-card";
import { colorOf, kindLabel, titleOf, whereOf } from "./look";
import { VisitCallBox } from "./visit-call";

const { colors, font } = theme;
const tp = fr.proAgenda.board.panel;
const tw = fr.proAgenda.board.travel;
const tm = fr.proAgenda.board.onMyWay;
const tc = fr.proAgenda.board.cancelVisit;
const tconf = fr.proAgenda.board.confirmation;
const REASONS: readonly VisitCancelReason[] = ["empechement", "meteo", "client", "autre"];

/** Paramètres de l'écran « Modifier » pour un élément de l'agenda. */
export function editParams(item: AgendaEntry): Record<string, string> {
  const at = parisDateTime(new Date(item.start));
  const end = Math.min(at.minutes + item.durationMinutes, 23 * 60 + 59);
  const hhmm = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  return {
    mode: "edit",
    type: item.kind === "visite" ? "visite" : item.kind === "chantier" ? "chantier" : "creneau",
    id: item.kind === "chantier" ? item.id.slice("chantier-".length) : (item.seriesId ?? item.id),
    chantierId: item.chantierId ?? "",
    date: at.date,
    debut: hhmm(at.minutes),
    fin: hhmm(end),
    motif: item.kind === "creneau" ? (item.title ?? "") : "",
    lieu: item.kind === "creneau" ? (item.place ?? "") : "",
    repete: item.repeatUntil ?? "",
  };
}

/**
 * Fiche d'un élément de l'agenda (F-202) : quand, où, qui, itinéraire, chantier ou demande, et
 * « Modifier » / « Retirer » pour le patron et le chef d'équipe. Lot 6 (F-333) : couleur du type,
 * réponse du client au rappel, « Annuler la visite » ; hors connexion, lecture seule.
 */
export function ItemSheet({
  item,
  info,
  canEdit,
  example = false,
  travel = null,
  canNotify = false,
  offline = false,
  onClose,
  onEdit,
  onDeleted,
  onCancelled,
  onAnswered,
}: {
  item: AgendaEntry | null;
  info: AgendaChantierInfo | null;
  canEdit: boolean;
  /** Mode exemples : rien ne se modifie, sans le dire « lecture seule ». */
  example?: boolean;
  /** Trajet estimé avant ce rendez-vous (F-203). */
  travel?: Route | null;
  /** « En route » : rendez-vous du jour, hors exemples (F-203). */
  canNotify?: boolean;
  /** Hors connexion : agenda gardé, rien ne s'écrit (lot 6). */
  offline?: boolean;
  onClose: () => void;
  /** « Modifier » touché, juste avant d'ouvrir le formulaire. */
  onEdit?: (item: AgendaEntry) => void;
  /** Retiré, avec de quoi le remettre (« Annuler », F-491). */
  onDeleted: (undo?: () => Promise<string | null>) => void;
  /** Visite annulée ; chantier dont proposer tout de suite d'autres créneaux, ou null. */
  onCancelled?: (proposeFor: string | null) => void;
  /** Le client a répondu à l'appel de confirmation (F-508) : l'agenda se relit. */
  onAnswered?: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [minutes, setMinutes] = useState<number | null>(null);
  // « En route » envoyé : la confirmation reste dans la feuille (le bandeau passait dessous) et le
  // bouton disparaît, sans second envoi refusé (F-268, point 27).
  const [onWaySent, setOnWaySent] = useState<string | null>(null);
  // « Annuler la visite » (lot 6) : motif en un toucher, créneaux proposés ensuite par défaut.
  // Le formulaire appartient à une fiche : une autre fiche ouverte repart de zéro.
  const [cancel, setCancel] = useState<{
    itemId: string;
    reason: VisitCancelReason | null;
    propose: boolean;
  } | null>(null);
  // Retirer un jour de travaux ou une série se confirme (F-491).
  const [removing, setRemoving] = useState<{ itemId: string; notify: boolean } | null>(null);
  const cancelling = item !== null && cancel?.itemId === item.id;
  const reason = cancelling ? (cancel?.reason ?? null) : null;
  const proposeNext = cancelling ? (cancel?.propose ?? true) : true;
  // Appeler et écrire au client d'une visite ou d'un chantier, lus à l'ouverture (F-323).
  const contactId =
    item &&
    !example &&
    item.chantierId &&
    (item.kind === "visite" || item.kind === "chantier" || item.kind === "demarrage")
      ? item.chantierId
      : null;
  const [contact, setContact] = useState<{
    chantierId: string;
    phone: string | null;
    canMessage: boolean;
  } | null>(null);
  useEffect(() => {
    if (!contactId) return;
    let live = true;
    void agendaContact(contactId)
      .then((c) => {
        if (live) setContact({ chantierId: contactId, ...c });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [contactId]);
  if (!item)
    return (
      <BottomSheet visible={false} onClose={onClose} title="" closeLabel={tp.close}>
        {null}
      </BottomSheet>
    );
  const end = new Date(
    new Date(item.start).getTime() + item.durationMinutes * 60_000,
  ).toISOString();
  // Ville et code postal sans répétition quand la voie les contient (F-265, P2-14).
  const where = whereOf(item, info);
  const editable =
    canEdit && (item.kind === "visite" || item.kind === "chantier" || item.kind === "creneau");

  const shown = contact && contact.chantierId === contactId ? contact : null;
  const phone = example ? null : (item.secretary?.callerPhone ?? shown?.phone ?? null);
  const color = colorOf(item);
  const now = new Date();
  const badge = confirmationBadge(item.visit, item.start, now);
  const appointmentId = item.kind === "visite" ? (item.visit?.appointmentId ?? null) : null;
  // Mêmes droits que « Déplacer » : patron ou chef d'équipe, visite à venir, en ligne.
  const canCancel =
    canEdit &&
    !offline &&
    appointmentId !== null &&
    new Date(item.start).getTime() > now.getTime() &&
    onCancelled !== undefined;
  // « Proposer d'autres créneaux » passe par la conversation MENAO du chantier.
  const canPropose = Boolean(shown?.canMessage && item.chantierId);
  const removal = removing?.itemId === item.id ? removing : null;
  // Sans compte MENAO, aucun avis ne part : la case ne se montre pas.
  const canTell = !shown || shown.canMessage;
  // Devis parti : la base refuse de déplacer la visite, mieux vaut le dire avant (F-491).
  const movable = canMoveItem(item, info?.status, now);
  const fixedVisit = editable && !movable && new Date(item.start).getTime() > now.getTime();

  async function confirmCancel() {
    if (!item || !appointmentId) return;
    if (!reason) return setError(tc.chooseReason);
    setError(null);
    setPending(true);
    const failed = await cancelVisit(appointmentId, reason);
    setPending(false);
    if (failed) return setError(failed);
    onCancelled?.(proposeNext && canPropose ? item.chantierId : null);
  }

  async function skipDay() {
    const day = item?.id.split("~")[1];
    if (!item?.seriesId || !day) return;
    setError(null);
    setPending(true);
    const failed = await skipBlockedSlotDay(item.seriesId, day);
    setPending(false);
    if (failed) setError(failed);
    else onDeleted();
  }

  async function remove() {
    if (!item) return;
    setError(null);
    setPending(true);
    const at = parisDateTime(new Date(item.start));
    const slot = {
      start: minutesToTime(at.minutes),
      end: minutesToTime(Math.min(at.minutes + item.durationMinutes, 24 * 60 - 1)),
    };
    const { chantierId } = item;
    const notify = canTell && (removal?.notify ?? true);
    const failed =
      item.kind === "chantier" && chantierId
        ? await deleteWorkDay(item.id.slice("chantier-".length), chantierId, notify)
        : await deleteBlockedSlot(item.seriesId ?? item.id);
    setPending(false);
    if (failed) return setError(failed);
    if (item.kind === "chantier" && chantierId) {
      onDeleted(() => planWorkDays({ chantierId, days: [at.date], ...slot, notify }));
    } else if (item.seriesId) onDeleted();
    else {
      onDeleted(() =>
        savePersonalSlot({
          date: at.date,
          ...slot,
          label: item.title ?? "",
          place: item.place ?? "",
          repeatUntil: null,
        }),
      );
    }
  }

  const action = (label: string, Icon: typeof Navigation, onPress: () => void, primary = false) => (
    <Pressable
      key={label}
      role="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        primary && styles.actionPrimary,
        pressed && styles.pressed,
      ]}
    >
      <Icon size={20} color={primary ? colors.surface : colors.foreground} />
      <Text style={[styles.actionText, primary && styles.actionTextPrimary]}>{label}</Text>
    </Pressable>
  );

  return (
    <BottomSheet visible onClose={onClose} title={kindLabel(item)} closeLabel={tp.close}>
      <View style={styles.body}>
        <View style={styles.head}>
          <Text role="heading" style={styles.title}>
            {titleOf(item)}
          </Text>
          <Text style={[styles.when, { color: color.fg }]}>
            {capitalize(dayName(parisDateTime(new Date(item.start)).date))} ·{" "}
            {formatTime(item.start)} – {formatTime(end)}
            {item.workDay
              ? ` · ${fr.proAgenda.board.workDayLong(item.workDay.index, item.workDay.count)}`
              : ""}
          </Text>
          {item.seriesId && item.repeatUntil ? (
            <View style={styles.row}>
              <Repeat size={14} color={colors["muted-foreground"]} />
              <Text style={styles.muted}>{tp.repeats(formatCivilDay(item.repeatUntil))}</Text>
            </View>
          ) : null}
          {badge ? (
            <View style={styles.badgeRow}>
              <View style={badge === "confirme" ? styles.badgeOutline : null}>
                <ConfirmationPill badge={badge} />
              </View>
              <Text style={[styles.muted, styles.flex]}>
                {badge === "confirme" && item.visit?.confirmedAt
                  ? tconf.confirmedAt(
                      `${formatDayMonthNumeric(item.visit.confirmedAt)} à ${formatTime(item.visit.confirmedAt)}`,
                    )
                  : tconf.details[badge]}
              </Text>
            </View>
          ) : null}
        </View>

        {cancelling ? (
          <View style={styles.box}>
            <Text style={styles.strong}>{tc.title}</Text>
            <View role="radiogroup" aria-label={tc.reasonsLabel} style={styles.chips}>
              {REASONS.map((r) => {
                const on = reason === r;
                return (
                  <Pressable
                    key={r}
                    role="radio"
                    aria-checked={on}
                    onPress={() => {
                      setCancel((c) => (c ? { ...c, reason: r } : c));
                      setError(null);
                    }}
                    style={[styles.reason, on && styles.chipOn]}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{tc.reasons[r]}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.muted}>{tc.notice}</Text>
            {canPropose ? (
              <Pressable
                role="checkbox"
                aria-checked={proposeNext}
                onPress={() => setCancel((c) => (c ? { ...c, propose: !c.propose } : c))}
                style={styles.checkRow}
              >
                {proposeNext ? (
                  <SquareCheck size={22} color={colors.primary} />
                ) : (
                  <Square size={22} color={colors["border-strong"]} />
                )}
                <Text style={styles.text}>{tc.propose}</Text>
              </Pressable>
            ) : null}
            {error ? <Notice tone="error">{error}</Notice> : null}
            <Pressable
              role="button"
              disabled={pending}
              aria-busy={pending}
              onPress={() => void confirmCancel()}
              style={({ pressed }) => [
                styles.send,
                styles.sendDanger,
                pending && styles.pressed,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.sendText}>{tc.confirm}</Text>
            </Pressable>
            <Pressable
              role="button"
              disabled={pending}
              onPress={() => {
                setCancel(null);
                setError(null);
              }}
              style={({ pressed }) => [styles.button, pressed && styles.pressed]}
            >
              <Text style={styles.buttonText}>{tc.keep}</Text>
            </Pressable>
          </View>
        ) : null}

        {removal ? (
          <View style={styles.box}>
            <Text style={styles.strong}>
              {item.seriesId ? tp.removeSeriesTitle : tp.removeDayTitle}
            </Text>
            {item.seriesId ? (
              <Text style={styles.muted}>{tp.removeSeriesText}</Text>
            ) : canTell ? (
              <Pressable
                role="checkbox"
                aria-checked={removal.notify}
                onPress={() => setRemoving({ ...removal, notify: !removal.notify })}
                style={styles.checkRow}
              >
                {removal.notify ? (
                  <SquareCheck size={22} color={colors.primary} />
                ) : (
                  <Square size={22} color={colors["border-strong"]} />
                )}
                <Text style={styles.text}>{tp.removeNotify}</Text>
              </Pressable>
            ) : null}
            {error ? <Notice tone="error">{error}</Notice> : null}
            <Pressable
              role="button"
              disabled={pending}
              aria-busy={pending}
              onPress={() => void remove()}
              style={({ pressed }) => [
                styles.send,
                styles.sendDanger,
                (pending || pressed) && styles.pressed,
              ]}
            >
              <Text style={styles.sendText}>
                {item.seriesId ? tp.removeConfirmSeries : tp.removeConfirm}
              </Text>
            </Pressable>
            <Pressable
              role="button"
              disabled={pending}
              onPress={() => {
                setRemoving(null);
                setError(null);
              }}
              style={({ pressed }) => [styles.button, pressed && styles.pressed]}
            >
              <Text style={styles.buttonText}>{tp.removeKeep}</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.actions}>
          {where
            ? action(
                tp.route,
                Navigation,
                () => {
                  void Linking.openURL(
                    agentRouteUrl(where, Platform.OS === "ios" ? "apple" : "google"),
                  );
                },
                true,
              )
            : null}
          {phone
            ? action(tp.call, Phone, () => {
                void Linking.openURL(`tel:${phone}`);
              })
            : null}
          {shown?.canMessage && item.chantierId
            ? action(tp.write, MessageCircle, () => {
                onClose();
                router.push(`/conversation/${item.chantierId}`);
              })
            : null}
          {item.chantierId
            ? action(tp.openChantier, ExternalLink, () => {
                onClose();
                router.push(`/pro-chantier/${item.chantierId}`);
              })
            : null}
          {item.requestId
            ? action(tp.openRequest, ExternalLink, () => {
                onClose();
                router.push(`/opportunite/${item.requestId}`);
              })
            : null}
        </View>

        {where || info?.client || item.secretary ? (
          <View style={styles.box}>
            {info?.client ? <Text style={styles.strong}>{info.client}</Text> : null}
            {item.secretary ? <Text style={styles.text}>{item.secretary.reason}</Text> : null}
            {where ? (
              <View style={styles.row}>
                <MapPin size={15} color={colors["muted-foreground"]} />
                <Text style={styles.text}>{where}</Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {travel ? (
          <View style={styles.travel}>
            <Car size={16} color={colors["muted-foreground"]} />
            <Text style={styles.text}>
              {tw.detail(travel.minutes, travel.fromHome, formatTime(travel.departAt))}
            </Text>
          </View>
        ) : null}
        {canNotify && (shown?.canMessage || phone) ? (
          <View style={styles.box}>
            <Text style={styles.strong}>{tm.title}</Text>
            {onWaySent ? <Notice tone="success">{onWaySent}</Notice> : null}
            <View style={[styles.chips, onWaySent ? styles.hidden : null]}>
              {[
                ...new Set(
                  [travel?.minutes, 10, 20, 30, 45].filter((m): m is number => Boolean(m)),
                ),
              ]
                .sort((a, b) => a - b)
                .map((m) => {
                  const on = (minutes ?? travel?.minutes ?? 20) === m;
                  return (
                    <Pressable
                      key={m}
                      role="button"
                      aria-pressed={on}
                      onPress={() => setMinutes(m)}
                      style={[styles.chip, on && styles.chipOn]}
                    >
                      <Text style={[styles.chipText, on && styles.chipTextOn]}>
                        {m === travel?.minutes ? tm.estimated(m) : tm.minutes(m)}
                      </Text>
                    </Pressable>
                  );
                })}
            </View>
            <Pressable
              role="button"
              disabled={pending || onWaySent !== null}
              onPress={() => {
                const m = minutes ?? travel?.minutes ?? 20;
                const arrival = formatTime(new Date(Date.now() + m * 60_000).toISOString());
                // Sans compte MENAO, aucune notification ne part : SMS prérempli (F-425).
                if (!shown?.canMessage) {
                  if (phone) void Linking.openURL(smsHref(phone, tm.smsText(arrival)));
                  return;
                }
                setPending(true);
                setError(null);
                void onMyWay(item.chantierId ?? "", m).then((failed) => {
                  setPending(false);
                  if (failed) return setError(failed);
                  const text = tm.sent(arrival);
                  setOnWaySent(text);
                  toast.success(text);
                });
              }}
              style={({ pressed }) => [
                styles.send,
                onWaySent ? styles.hidden : null,
                pressed && styles.pressed,
              ]}
            >
              <Send size={16} color={colors.surface} />
              <Text style={styles.sendText}>{shown?.canMessage ? tm.send : tm.sendSms}</Text>
            </Pressable>
          </View>
        ) : null}
        {canCancel && !cancelling && !example && phone && appointmentId ? (
          <VisitCallBox key={appointmentId} appointmentId={appointmentId} onAnswered={onAnswered} />
        ) : null}
        {item.kind === "propose" ? <Text style={styles.muted}>{tp.proposedText}</Text> : null}
        {item.kind === "occupe" ? <Text style={styles.muted}>{tp.busyText}</Text> : null}
        {item.kind === "demarrage" ? <Text style={styles.muted}>{tp.startText}</Text> : null}
        {fixedVisit ? <Text style={styles.muted}>{tp.visitFixed}</Text> : null}
        {error && !cancelling && !removal ? <Notice tone="error">{error}</Notice> : null}

        {cancelling || removal ? null : editable ? (
          <View style={styles.buttons}>
            {movable ? (
              <Pressable
                role="button"
                onPress={() => {
                  onEdit?.(item);
                  onClose();
                  router.push({ pathname: "/pro-agenda/nouveau", params: editParams(item) });
                }}
                style={({ pressed }) => [styles.button, pressed && styles.pressed]}
              >
                <CalendarDays size={16} color={colors.foreground} />
                <Text style={styles.buttonText}>{tp.edit}</Text>
              </Pressable>
            ) : null}
            {canCancel ? (
              <Pressable
                role="button"
                disabled={pending}
                onPress={() => {
                  setCancel({ itemId: item.id, reason: null, propose: true });
                  setError(null);
                }}
                style={({ pressed }) => [styles.button, pressed && styles.pressed]}
              >
                <XCircle size={16} color={colors.danger} />
                <Text style={[styles.buttonText, styles.danger]}>{tc.button}</Text>
              </Pressable>
            ) : null}
            {item.kind === "creneau" && item.seriesId ? (
              <Pressable
                role="button"
                disabled={pending}
                onPress={() => void skipDay()}
                style={({ pressed }) => [styles.button, pressed && styles.pressed]}
              >
                <Text style={[styles.buttonText, styles.danger]}>{tp.deleteDay}</Text>
              </Pressable>
            ) : null}
            {item.kind !== "visite" ? (
              <Pressable
                role="button"
                disabled={pending}
                onPress={() => {
                  setError(null);
                  if (item.kind === "chantier" || item.seriesId) {
                    setRemoving({ itemId: item.id, notify: true });
                  } else void remove();
                }}
                style={({ pressed }) => [styles.button, pressed && styles.pressed]}
              >
                <Text style={[styles.buttonText, styles.danger]}>
                  {item.kind === "chantier"
                    ? tp.deleteWorkDay
                    : item.seriesId
                      ? tp.deleteSeries
                      : tp.deleteSlot}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : offline ? (
          <Text style={styles.muted}>{fr.proAgenda.board.offline.readOnly}</Text>
        ) : !canEdit &&
          !example &&
          (item.kind === "visite" || item.kind === "chantier" || item.kind === "creneau") ? (
          <Text style={styles.muted}>{tp.readOnly}</Text>
        ) : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  hidden: { display: "none" },
  body: { gap: 16 },
  head: { gap: 6 },
  title: { fontFamily: font.display, fontSize: 24, lineHeight: 28, color: colors.foreground },
  flex: { flex: 1 },
  badgeRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  badgeOutline: { borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  reason: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    justifyContent: "center",
  },
  checkRow: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  when: { fontFamily: font.semibold, fontSize: 15.5, lineHeight: 21 },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  muted: {
    fontFamily: font.regular,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  actions: { flexDirection: "row", gap: 8 },
  action: {
    flex: 1,
    alignItems: "center",
    gap: 6,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: colors.background,
  },
  actionPrimary: { backgroundColor: colors.primary },
  actionText: { fontFamily: font.semibold, fontSize: 12.5, color: colors.foreground },
  actionTextPrimary: { color: colors.surface },
  pressed: { opacity: 0.7 },
  box: { gap: 8, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  strong: { fontFamily: font.semibold, fontSize: 14.5, color: colors.foreground },
  text: { flex: 1, fontFamily: font.regular, fontSize: 14, color: colors.label },
  buttons: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  button: {
    flex: 1,
    minWidth: 140,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  buttonText: { fontFamily: font.semibold, fontSize: 14.5, color: colors.foreground },
  danger: { color: colors.danger },
  travel: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    height: 32,
    paddingHorizontal: 11,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: "center",
  },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontFamily: font.semibold, fontSize: 13, color: colors.foreground },
  chipTextOn: { color: colors.surface },
  send: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
  },
  sendText: { fontFamily: font.semibold, fontSize: 15, color: colors.surface },
  sendDanger: { backgroundColor: colors.danger },
});
