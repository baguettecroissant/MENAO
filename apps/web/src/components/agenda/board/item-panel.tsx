"use client";

import { parisDateTime } from "@menao/core";
import { CalendarDays, ExternalLink, MapPin, Navigation, Phone, Repeat, X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AgendaChantierInfo, AgendaItem } from "@/lib/artisan/agenda";
import { deletePersonalSlot, deleteWorkDay } from "@/lib/artisan/agenda-board-actions";
import { formatDay, formatDayLong, formatPhone, formatTime } from "@/lib/format";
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
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const look = lookOf(item);
  const end = new Date(
    new Date(item.start).getTime() + item.durationMinutes * 60_000,
  ).toISOString();
  const where = info?.adresse
    ? [info.adresse, item.place].filter(Boolean).join(", ")
    : placeOf(item);
  const route = where
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(where)}`
    : null;
  const chantierHref = item.chantierId ? (`${base}/chantiers/${item.chantierId}` as Route) : null;
  const requestHref = item.requestId ? (`${base}/demandes/${item.requestId}` as Route) : null;
  const s = item.secretary;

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

  const editable =
    canEdit && (item.kind === "visite" || item.kind === "chantier" || item.kind === "creneau");
  return (
    <div className={`flex flex-col gap-4 ${inline ? "p-5" : ""}`}>
      {inline && (
        <div className="flex items-center justify-between gap-3">
          <span className={`rounded-[0.375rem] px-2 py-1 text-xs font-bold ${look.chip}`}>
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
        {s && (
          <a href={`tel:${s.callerPhone}`} className={action}>
            <Phone aria-hidden="true" className="size-5" />
            {tp.call}
          </a>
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

      {item.kind === "propose" && (
        <p className="text-sm text-muted-foreground">{tp.proposedText}</p>
      )}
      {item.kind === "occupe" && <p className="text-sm text-muted-foreground">{tp.busyText}</p>}
      {item.kind === "demarrage" && <p className="text-sm text-muted-foreground">{tp.startText}</p>}

      {error && <Alert tone="error">{error}</Alert>}

      {editable ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" onClick={() => onEdit(item)} className="flex-1">
            <CalendarDays aria-hidden="true" className="size-4" />
            {tp.edit}
          </Button>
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
