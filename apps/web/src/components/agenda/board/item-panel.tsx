"use client";

import {
  VISIT_CANCEL_REASONS,
  addressWithPlace,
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
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Repeat,
  Send,
  X,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AgendaChantierInfo, AgendaItem } from "@/lib/artisan/agenda";
import {
  agendaContact,
  cancelAgendaVisit,
  deletePersonalSlot,
  deleteWorkDay,
  onMyWay,
  skipPersonalSlotDay,
} from "@/lib/artisan/agenda-board-actions";
import { formatDay, formatDayLong, formatPhone, formatTime } from "@/lib/format";
import { ConfirmationMark } from "./legend";
import { kindLabel, lookOf, placeOf, titleOf } from "./look";

const t = fr.pro.agenda;
const tp = t.board.panel;

const action =
  "flex flex-1 flex-col items-center gap-1.5 rounded-[0.875rem] bg-background px-1.5 py-3 text-[0.8125rem] font-semibold text-foreground hover:bg-border/40 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

/**
 * Fiche d'un élément de l'agenda (F-201) : quand, où, qui, itinéraire, chantier ou demande, et
 * « Modifier » / « Retirer » pour le patron et le chef d'équipe.
 */
export function ItemPanel({
  item,
  info,
  base,
  canEdit,
  onEdit,
  onDeleted,
  onClose,
  inline = false,
  travel = null,
  canNotify = false,
  onNotified,
  onVisitCancelled,
  now,
  example = false,
}: {
  item: AgendaItem;
  info: AgendaChantierInfo | null;
  base: string;
  /** Modifier et retirer : patron et chef, hors pages d'exemple. */
  canEdit: boolean;
  onEdit: (item: AgendaItem) => void;
  onDeleted: (message: string) => void;
  onClose: () => void;
  /** Colonne de droite (grand écran) plutôt que tiroir. */
  inline?: boolean;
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
  /** Heure de l'écran : seule une visite à venir s'annule (F-333). */
  now?: Date;
  /** Pages d'exemple : ni appel ni conversation (F-323). */
  example?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const look = lookOf(item);
  const end = new Date(
    new Date(item.start).getTime() + item.durationMinutes * 60_000,
  ).toISOString();
  // Ville et code postal sans répétition quand la voie les contient (F-265, P2-14).
  const where = info?.adresse ? addressWithPlace(info.adresse, item.place) : placeOf(item);
  const route = where
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(where)}`
    : null;
  const chantierHref = item.chantierId ? (`${base}/chantiers/${item.chantierId}` as Route) : null;
  const requestHref = item.requestId ? (`${base}/demandes/${item.requestId}` as Route) : null;
  const s = item.secretary;
  const callHref = s?.callId ? (`${base}/secretaire/appels/${s.callId}` as Route) : null;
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
    shown?.canMessage && item.chantierId ? (`${base}/messages/${item.chantierId}` as Route) : null;
  const [minutes, setMinutes] = useState<number>(travel?.minutes ?? 20);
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
      const result = await onMyWay(item.chantierId ?? "", minutes);
      if (result.error) setError(result.error);
      else onNotified?.(t.board.onMyWay.sent(arrival()));
    });
  }

  function skipDay() {
    const day = item.id.split("~")[1];
    if (!item.seriesId || !day) return;
    setError(null);
    startTransition(async () => {
      const result = await skipPersonalSlotDay(item.seriesId ?? "", day);
      if (result.error) setError(result.error);
      else onDeleted(tp.deleted);
    });
  }

  function remove() {
    setError(null);
    startTransition(async () => {
      const result =
        item.kind === "chantier" && item.chantierId
          ? await deleteWorkDay({
              id: item.id.slice("chantier-".length),
              chantierId: item.chantierId,
              notify: true,
            })
          : await deletePersonalSlot(item.seriesId ?? item.id);
      if (result.error) setError(result.error);
      else onDeleted(tp.deleted);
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

  function cancelVisit() {
    if (!appointmentId || !reason) return;
    setError(null);
    startTransition(async () => {
      const result = await cancelAgendaVisit(appointmentId, reason);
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
  return (
    <div className={`flex flex-col gap-4 ${inline ? "p-5" : ""}`}>
      {inline && (
        <div className="flex items-center justify-between gap-3">
          <span
            className="inline-flex items-center gap-1 rounded-[0.375rem] px-2 py-1 text-xs font-bold"
            style={look.block}
          >
            <look.icon aria-hidden="true" className="size-3.5" />
            {kindLabel(item)}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={tp.close}
            className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <h2 className="text-[1.5rem] leading-tight">{titleOf(item)}</h2>
        <p className="text-[0.9375rem] text-label first-letter:uppercase">
          {formatDayLong(parisDateTime(new Date(item.start)).date)} · {formatTime(item.start)} –{" "}
          {formatTime(end)}
          {item.workDay ? ` · ${t.board.workDay(item.workDay.index, item.workDay.count)}` : ""}
        </p>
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

      {(notifiable || smsTo) && (
        <div className="flex flex-col gap-2.5 rounded-card border border-border p-3.5">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Send aria-hidden="true" className="size-4" />
            {t.board.onMyWay.title}
          </p>
          <div role="group" aria-label={t.board.onMyWay.arrival} className="flex flex-wrap gap-1.5">
            {choices.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={minutes === m}
                onClick={() => setMinutes(m)}
                className={`h-8 rounded-pill px-3 text-[0.8125rem] font-semibold ${
                  minutes === m
                    ? "bg-foreground text-surface"
                    : "border border-border bg-surface hover:bg-background"
                }`}
              >
                {m === travel?.minutes ? t.board.onMyWay.estimated(m) : t.board.onMyWay.minutes(m)}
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
          <p className="text-[0.8125rem] text-muted-foreground">
            {smsTo ? t.board.onMyWay.howSms : t.board.onMyWay.how}
          </p>
        </div>
      )}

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
                    ? "bg-foreground text-surface"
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

      {error && <Alert tone="error">{error}</Alert>}

      {editable ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => onEdit(item)} className="flex-1">
            <CalendarDays aria-hidden="true" className="size-4" />
            {tp.edit}
          </Button>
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
          {(item.kind === "chantier" || item.kind === "creneau") && (
            <Button
              type="button"
              variant="secondary"
              onClick={remove}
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
