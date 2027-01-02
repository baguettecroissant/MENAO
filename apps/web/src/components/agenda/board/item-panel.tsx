"use client";

import {
  VISIT_CANCEL_REASONS,
  addressWithPlace,
  canMoveItem,
  minutesToTime,
  parisDateTime,
  smsHref,
  type Route as TravelRoute,
  type VisitCancelReason,
} from "@menao/core";
import {
  CalendarDays,
  CalendarX2,
  Car,
  ExternalLink,
  Headset,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Repeat,
  Send,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { useAssistant } from "@/components/pro/assistant";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AgendaChantierInfo, AgendaItem } from "@/lib/artisan/agenda";
import {
  agendaContact,
  cancelAgendaVisit,
  deletePersonalSlot,
  deleteWorkDay,
  onMyWay,
  planWorkDays,
  savePersonalSlot,
  skipPersonalSlotDay,
  type BoardResult,
} from "@/lib/artisan/agenda-board-actions";
import { formatDay, formatDayLong, formatPhone, formatTime } from "@/lib/format";
import { ConfirmationMark } from "./confirmation-mark";
import { VisitCallBox } from "./visit-call";
import { endOf } from "./item-card";
import { reachServer } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";
import { routeHref } from "@/lib/route-href";
import { colorOf, kindLabel, placeOf } from "./look";

const t = fr.pro.agenda;
const tp = t.board.panel;

const action =
  "flex flex-1 flex-col items-center gap-1.5 rounded-[0.875rem] bg-background px-1.5 py-3 text-[0.8125rem] font-semibold text-foreground hover:bg-border/40 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

/**
 * Fiche d'un élément de l'agenda (F-201), dans un tiroir : quand, où, qui, itinéraire, chantier ou
 * demande, et « Modifier » / « Retirer » pour le patron et le chef d'équipe.
 */
export function ItemPanel({
  item,
  info,
  base,
  canEdit,
  onEdit,
  onDeleted,
  travel = null,
  canNotify = false,
  onNotified,
  onVisitCancelled,
  onVisitAnswered,
  now,
  example = false,
}: {
  item: AgendaItem;
  info: AgendaChantierInfo | null;
  base: string;
  /** Modifier et retirer : patron et chef, hors pages d'exemple. */
  canEdit: boolean;
  onEdit: (item: AgendaItem) => void;
  /** Retiré : message, et de quoi le remettre (« Annuler », F-491). */
  onDeleted: (message: string, undo?: () => Promise<BoardResult>) => void;
  /** Trajet estimé avant ce rendez-vous (F-203). */
  travel?: TravelRoute | null;
  /** « En route » : rendez-vous du jour, hors pages d'exemple (F-203). */
  canNotify?: boolean;
  onNotified?: (message: string) => void;
  /**
   * Visite annulée (F-333) : message à afficher, et chantier dont il faut proposer tout de suite
   * d'autres créneaux (null : rien à proposer).
   */
  onVisitCancelled?: (message: string, proposeFor: string | null) => void;
  /** Le client a répondu à l'appel de confirmation (F-508) : l'agenda se relit. */
  onVisitAnswered?: () => void;
  /** Heure de l'écran : seule une visite à venir s'annule (F-333). */
  now?: Date;
  /** Pages d'exemple : ni appel ni conversation (F-323). */
  example?: boolean;
}) {
  const assistant = useAssistant();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Ville et code postal sans répétition quand la voie les contient (F-265, P2-14).
  const where = info?.adresse ? addressWithPlace(info.adresse, item.place) : placeOf(item);
  // Adresse retirée de la mémoire de l'appareil (F-506) : pas d'itinéraire vers la ville seule.
  const route = where && info?.adresse !== "" ? routeHref(where) : null;
  const chantierHref = item.chantierId
    ? (`${base}/chantiers/${item.chantierId}` as AnyRoute)
    : null;
  const requestHref = item.requestId ? (`${base}/demandes/${item.requestId}` as AnyRoute) : null;
  const s = item.secretary;
  const callHref = s?.callId ? (`${base}/secretaire/appels/${s.callId}` as AnyRoute) : null;
  // Appeler et écrire au client d'une visite ou d'un chantier, lus à l'ouverture (F-323).
  const contactable =
    !example &&
    Boolean(item.chantierId) &&
    (item.kind === "visite" || item.kind === "chantier" || item.kind === "demarrage");
  const [contact, setContact] = useState<{
    chantierId: string;
    phone: string | null;
    canMessage: boolean;
  } | null>(null);
  useEffect(() => {
    if (!contactable || !item.chantierId) return;
    const chantierId = item.chantierId;
    let live = true;
    void agendaContact(chantierId)
      .then((c) => {
        if (live) setContact({ chantierId, phone: c.phone, canMessage: c.canMessage });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [contactable, item.chantierId]);
  const shown = contact && contact.chantierId === item.chantierId ? contact : null;
  const phone = s?.callerPhone ?? shown?.phone ?? null;
  const messageHref =
    shown?.canMessage && item.chantierId
      ? (`${base}/messages/${item.chantierId}` as AnyRoute)
      : null;
  const [minutes, setMinutes] = useState<number>(travel?.minutes ?? 20);
  const [telling, setTelling] = useState(false);
  const choices = [
    ...new Set([travel?.minutes, 10, 20, 30, 45].filter((m): m is number => Boolean(m))),
  ]
    .filter((m) => m >= 5 && m <= 180)
    .sort((a, b) => a - b);
  // « En route » : e-mail et notification pour un client MENAO ; sinon (client du carnet ou de la
  // secrétaire, sans compte), un SMS prérempli sur le téléphone de l'artisan (F-425).
  const notifiable = canNotify && Boolean(shown?.canMessage);
  const smsTo = canNotify && !shown?.canMessage ? phone : null;
  const arrival = () => formatTime(new Date(Date.now() + minutes * 60_000).toISOString());

  function notify() {
    if (!item.chantierId) return;
    setError(null);
    startTransition(async () => {
      const result = await reachServer(onMyWay(item.chantierId ?? "", minutes));
      if (result.error) setError(result.error);
      else onNotified?.(t.board.onMyWay.sent(arrival()));
    });
  }

  function skipDay() {
    const day = item.id.split("~")[1];
    if (!item.seriesId || !day) return;
    setError(null);
    startTransition(async () => {
      const result = await reachServer(skipPersonalSlotDay(item.seriesId ?? "", day));
      if (result.error) setError(result.error);
      else onDeleted(tp.deleted);
    });
  }

  // Retirer un jour de travaux ou une série se confirme (F-491) ; un créneau seul, non : « Annuler »
  // le remet.
  const [removing, setRemoving] = useState(false);
  const [tellClient, setTellClient] = useState(true);
  const confirmed = item.kind === "chantier" || Boolean(item.seriesId);

  function remove() {
    const at = parisDateTime(new Date(item.start));
    const slot = {
      start: minutesToTime(at.minutes),
      end: minutesToTime(Math.min(at.minutes + item.durationMinutes, 24 * 60 - 1)),
    };
    const { chantierId } = item;
    setError(null);
    startTransition(async () => {
      if (item.kind === "chantier" && chantierId) {
        const notify = tellClient && canTell;
        const result = await reachServer(
          deleteWorkDay({ id: item.id.slice("chantier-".length), chantierId, notify }),
        );
        if (result.error) return setError(result.error);
        onDeleted(
          "unnotified" in result && result.unnotified ? tp.deletedUnnotified : tp.deleted,
          () => planWorkDays({ chantierId, days: [at.date], ...slot, notify }),
        );
        return;
      }
      const result = await reachServer(deletePersonalSlot(item.seriesId ?? item.id));
      if (result.error) return setError(result.error);
      onDeleted(
        tp.deleted,
        item.seriesId
          ? undefined
          : () =>
              savePersonalSlot({
                date: at.date,
                ...slot,
                label: item.title ?? "",
                place: item.place ?? "",
                repeatUntil: null,
              }),
      );
    });
  }

  // « Annuler la visite » (F-333) : visite à venir, patron ou chef, hors pages d'exemple.
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState<VisitCancelReason | null>(null);
  const [propose, setPropose] = useState(true);
  const appointmentId = item.appointmentId ?? null;
  const cancellable =
    canEdit &&
    !example &&
    item.kind === "visite" &&
    Boolean(appointmentId) &&
    Boolean(now) &&
    new Date(item.start).getTime() > (now?.getTime() ?? 0);
  const canPropose = Boolean(shown?.canMessage);
  // Sans compte MENAO, aucun avis ne part : la case ne se montre pas.
  const canTell = !shown || shown.canMessage;

  function cancelVisit() {
    if (!appointmentId || !reason) return;
    setError(null);
    startTransition(async () => {
      const result = await reachServer(cancelAgendaVisit(appointmentId, reason));
      if (result.error) setError(result.error);
      else
        onVisitCancelled?.(
          tp.cancelled,
          propose && canPropose && item.chantierId ? item.chantierId : null,
        );
    });
  }

  const editable =
    canEdit && (item.kind === "visite" || item.kind === "chantier" || item.kind === "creneau");
  // Devis parti : la base refuse de déplacer la visite, mieux vaut le dire avant (F-491).
  const movable = !now || canMoveItem(item, info?.status, now);
  const fixedVisit =
    editable && !movable && Boolean(now) && new Date(item.start).getTime() > (now?.getTime() ?? 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="-mt-3 flex flex-col gap-1.5">
        <p className="text-base text-label">
          <b style={{ color: colorOf(item).fg }}>{kindLabel(item)}</b> ·{" "}
          {formatDayLong(parisDateTime(new Date(item.start)).date)} · {formatTime(item.start)} –{" "}
          {formatTime(endOf(item))}
          {item.workDay ? ` · ${t.board.workDayLong(item.workDay.index, item.workDay.count)}` : ""}
        </p>
        {item.secretary && (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Headset aria-hidden="true" className="size-4" />
            {t.board.takenBy(assistant.name)}
          </p>
        )}
        {item.seriesId && item.repeatUntil && (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Repeat aria-hidden="true" className="size-4" />
            {tp.repeats(formatDay(item.repeatUntil))}
          </p>
        )}
      </div>

      <div className="flex gap-2">
        {route && (
          <a
            href={route}
            target="_blank"
            rel="noreferrer"
            className={`${action} bg-primary text-white hover:bg-primary-strong`}
          >
            <Navigation aria-hidden="true" className="size-5" />
            {tp.route}
          </a>
        )}
        {phone && (
          <a href={`tel:${phone}`} className={action}>
            <Phone aria-hidden="true" className="size-5" />
            {tp.call}
          </a>
        )}
        {messageHref && (
          <Link href={messageHref} className={action}>
            <MessageCircle aria-hidden="true" className="size-5" />
            {tp.write}
          </Link>
        )}
        {chantierHref && (
          <Link href={chantierHref} className={action}>
            <ExternalLink aria-hidden="true" className="size-5" />
            {tp.openChantier}
          </Link>
        )}
        {requestHref && (
          <Link href={requestHref} className={action}>
            <ExternalLink aria-hidden="true" className="size-5" />
            {tp.openRequest}
          </Link>
        )}
        {callHref && (
          <Link href={callHref} className={action}>
            <ExternalLink aria-hidden="true" className="size-5" />
            {tp.openCall}
          </Link>
        )}
      </div>

      {(where || info?.client || s) && (
        <dl className="flex flex-col gap-2.5 rounded-card border border-border p-3.5 text-sm">
          {info?.client && (
            <div className="flex gap-2.5">
              <dt className="sr-only">{t.details.client}</dt>
              <dd className="font-semibold">{info.client}</dd>
            </div>
          )}
          {s && (
            <>
              <div className="flex gap-2.5">
                <dt className="sr-only">{t.details.phone}</dt>
                <dd>{formatPhone(s.callerPhone)}</dd>
              </div>
              <div className="flex gap-2.5">
                <dt className="sr-only">{t.details.reason}</dt>
                <dd>{s.reason}</dd>
              </div>
            </>
          )}
          {where && (
            <div className="flex items-start gap-2.5">
              <dt className="sr-only">{t.details.city}</dt>
              <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <dd>{where}</dd>
            </div>
          )}
        </dl>
      )}

      {travel && (
        <p
          className="flex items-start gap-2.5 rounded-xl bg-background px-3 py-2.5 text-sm"
          title={t.board.travel.estimate}
        >
          <Car aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          {t.board.travel.detail(travel.minutes, travel.fromHome, formatTime(travel.departAt))}
        </p>
      )}

      {(notifiable || smsTo) &&
        (telling ? (
          <div className="flex flex-col gap-3 rounded-card border border-border p-3.5">
            <p className="text-sm font-semibold">{t.board.onMyWay.arrival}</p>
            <div role="group" aria-label={t.board.onMyWay.arrival} className="flex flex-wrap gap-2">
              {choices.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={minutes === m}
                  onClick={() => setMinutes(m)}
                  className={`min-h-11 rounded-pill px-4 text-sm font-semibold focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
                    minutes === m
                      ? "bg-ink text-surface"
                      : "border border-border bg-surface hover:bg-background"
                  }`}
                >
                  {m === travel?.minutes
                    ? t.board.onMyWay.estimated(m)
                    : t.board.onMyWay.minutes(m)}
                </button>
              ))}
            </div>
            {smsTo ? (
              <Button
                type="button"
                onClick={() => {
                  window.location.href = smsHref(smsTo, t.board.onMyWay.smsText(arrival()));
                }}
              >
                {t.board.onMyWay.sendSms}
              </Button>
            ) : (
              <Button type="button" onClick={notify} disabled={pending}>
                {t.board.onMyWay.send}
              </Button>
            )}
            <p className="text-sm text-muted-foreground">
              {smsTo ? t.board.onMyWay.howSms : t.board.onMyWay.how}
            </p>
          </div>
        ) : (
          <Button type="button" variant="secondary" onClick={() => setTelling(true)}>
            <Send aria-hidden="true" className="size-4" />
            {t.board.onMyWay.open}
          </Button>
        ))}

      {item.confirmation && (
        <div className="flex flex-col gap-2 rounded-card border border-border p-3.5">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            {tp.confirmationTitle}
            <ConfirmationMark value={item.confirmation} withText />
          </p>
          <p className="text-sm text-label">{tp.confirmationText[item.confirmation]}</p>
          {item.confirmation === "a_decaler" && canEdit && canPropose && item.chantierId && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => onVisitCancelled?.("", item.chantierId)}
            >
              {tp.proposeSlots}
            </Button>
          )}
        </div>
      )}

      {cancellable && !cancelling && phone && appointmentId && (
        <VisitCallBox appointmentId={appointmentId} onAnswered={onVisitAnswered} />
      )}

      {item.kind === "propose" && (
        <p className="text-sm text-muted-foreground">{tp.proposedText}</p>
      )}
      {item.kind === "occupe" && <p className="text-sm text-muted-foreground">{tp.busyText}</p>}
      {item.kind === "demarrage" && <p className="text-sm text-muted-foreground">{tp.startText}</p>}

      {cancelling && (
        <fieldset className="flex flex-col gap-3 rounded-card border-2 border-danger/40 p-3.5">
          <legend className="px-1 text-sm font-bold">{tp.cancelTitle}</legend>
          <div role="radiogroup" aria-label={tp.cancelReason} className="flex flex-wrap gap-1.5">
            {VISIT_CANCEL_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={reason === r}
                onClick={() => setReason(r)}
                className={`min-h-11 rounded-pill px-3.5 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:outline-none ${
                  reason === r
                    ? "bg-ink text-surface"
                    : "border border-border-strong bg-surface hover:bg-background"
                }`}
              >
                {tp.cancelReasons[r]}
              </button>
            ))}
          </div>
          {canPropose && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium">
              <input
                type="checkbox"
                checked={propose}
                onChange={(e) => setPropose(e.target.checked)}
                className="size-5 accent-primary"
              />
              {tp.cancelPropose}
            </label>
          )}
          <p className="text-[0.8125rem] text-muted-foreground">
            {canPropose ? tp.cancelNotify : tp.cancelNotifyNone}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCancelling(false)}
              className="flex-1"
            >
              {tp.cancelBack}
            </Button>
            <Button
              type="button"
              onClick={cancelVisit}
              disabled={pending || !reason}
              className="flex-1 bg-danger hover:bg-danger"
            >
              {tp.cancelConfirm}
            </Button>
          </div>
        </fieldset>
      )}

      {removing && (
        <fieldset className="flex flex-col gap-3 rounded-card border-2 border-danger/40 p-3.5">
          <legend className="px-1 text-sm font-bold">
            {item.seriesId ? tp.removeSeriesTitle : tp.removeDayTitle}
          </legend>
          {item.seriesId ? (
            <p className="text-sm text-label">{tp.removeSeriesText}</p>
          ) : canTell ? (
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium">
              <input
                type="checkbox"
                checked={tellClient}
                onChange={(e) => setTellClient(e.target.checked)}
                className="size-5 accent-primary"
              />
              {tp.removeNotify}
            </label>
          ) : (
            <p className="text-sm text-label">{tp.cancelNotifyNone}</p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setRemoving(false)}
              className="flex-1"
            >
              {tp.removeKeep}
            </Button>
            <Button
              type="button"
              onClick={remove}
              disabled={pending}
              className="flex-1 bg-danger hover:bg-danger"
            >
              {item.seriesId ? tp.removeConfirmSeries : tp.removeConfirm}
            </Button>
          </div>
        </fieldset>
      )}

      {fixedVisit && <p className="text-sm text-muted-foreground">{tp.visitFixed}</p>}
      {error && <Alert tone="error">{error}</Alert>}

      {editable ? (
        <div className="flex flex-wrap gap-2">
          {movable && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => onEdit(item)}
              className="flex-1"
            >
              <CalendarDays aria-hidden="true" className="size-4" />
              {tp.edit}
            </Button>
          )}
          {item.kind === "creneau" && item.seriesId && (
            <Button
              type="button"
              variant="secondary"
              onClick={skipDay}
              disabled={pending}
              className="flex-1 text-danger"
            >
              {tp.deleteDay}
            </Button>
          )}
          {cancellable && !cancelling && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCancelling(true)}
              className="flex-1 text-danger"
            >
              <CalendarX2 aria-hidden="true" className="size-4" />
              {tp.cancelVisit}
            </Button>
          )}
          {(item.kind === "chantier" || item.kind === "creneau") && !removing && (
            <Button
              type="button"
              variant="secondary"
              onClick={confirmed ? () => setRemoving(true) : remove}
              disabled={pending}
              className="flex-1 text-danger"
            >
              {item.kind === "chantier"
                ? tp.deleteWorkDay
                : item.seriesId
                  ? tp.deleteSeries
                  : tp.deleteSlot}
            </Button>
          )}
        </div>
      ) : (
        !canEdit &&
        (item.kind === "visite" || item.kind === "chantier" || item.kind === "creneau") && (
          <p className="text-[0.8125rem] text-muted-foreground">{tp.readOnly}</p>
        )
      )}
    </div>
  );
}
