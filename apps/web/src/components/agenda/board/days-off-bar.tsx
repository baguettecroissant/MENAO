"use client";

import { DAY_PARTS, absenceOn, parisDateTime, type DayPart } from "@menao/core";
import { X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AgendaAbsence, AgendaItem } from "@/lib/artisan/agenda";

const t = fr.pro.agenda.board.daysOff;
const CHIP =
  "inline-flex min-h-10 items-center rounded-pill border border-border bg-background px-3.5 text-sm font-medium hover:border-primary/50 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none aria-pressed:border-primary aria-pressed:bg-primary-softer aria-pressed:text-primary-strong";

/** Jours choisis dans le mois (F-469) : les bloquer, en entier ou à moitié, ou les libérer. */
export function DaysOffBar({
  days,
  absences,
  items,
  busy,
  onBlock,
  onFree,
  onClose,
}: {
  days: readonly string[];
  absences: readonly AgendaAbsence[];
  items: readonly AgendaItem[];
  busy: boolean;
  onBlock: (part: DayPart, label: string) => void;
  onFree: () => void;
  onClose: () => void;
}) {
  const [part, setPart] = useState<DayPart>("journee");
  const [label, setLabel] = useState("");
  const [other, setOther] = useState(false);
  const free = days.filter((d) => !absenceOn(absences, d));
  const planned = items.filter((i) => free.includes(parisDateTime(new Date(i.start)).date)).length;
  const toFree = days.length > free.length;
  return (
    <section
      aria-label={t.start}
      className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface p-4 shadow-raised"
    >
      <div aria-live="polite" className="min-w-0 flex-1">
        <p className="text-[1.0625rem] font-bold">
          {days.length > 0 ? t.picked(days.length) : t.pickHint}
        </p>
        {days.length === 1 && <p className="text-[0.9375rem] text-muted-foreground">{t.addMore}</p>}
        {planned > 0 && (
          <p className="text-[0.9375rem] text-muted-foreground">{t.planned(planned)}</p>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={t.stop}
        className="-mr-2 xl:order-2 inline-flex size-11 shrink-0 items-center justify-center self-start rounded-full hover:bg-background focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
      >
        <X aria-hidden="true" className="size-5" />
      </button>
      {free.length > 0 && (
        <div className="flex w-full flex-wrap items-center gap-3 xl:order-3">
          <div
            role="group"
            aria-label={t.partLabel}
            className="grid grid-cols-3 gap-1 rounded-pill bg-border/45 p-1 max-sm:w-full"
          >
            {DAY_PARTS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={part === p}
                onClick={() => setPart(p)}
                className="inline-flex min-h-10 items-center justify-center rounded-pill px-4 text-[0.9375rem] font-semibold text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none aria-pressed:bg-surface aria-pressed:text-foreground aria-pressed:shadow-card max-sm:px-2"
              >
                {t.parts[p]}
              </button>
            ))}
          </div>
          <div role="group" aria-label={t.label} className="flex flex-wrap gap-1.5">
            {t.suggestions.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={!other && label === s}
                onClick={() => {
                  setLabel(!other && label === s ? "" : s);
                  setOther(false);
                }}
                className={CHIP}
              >
                {s}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={other}
              onClick={() => {
                setLabel("");
                setOther(!other);
              }}
              className={CHIP}
            >
              {t.other}
            </button>
          </div>
          {other && (
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={80}
              autoFocus
              aria-label={t.otherLabel}
              placeholder={t.otherLabel}
              className="min-h-11 w-full rounded-input border border-border-strong bg-surface px-3.5 text-base focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none sm:w-60"
            />
          )}
        </div>
      )}
      {days.length > 0 && (
        <div className="flex flex-wrap gap-2 max-xl:w-full xl:order-1">
          {free.length > 0 && (
            <Button
              type="button"
              block={false}
              disabled={busy}
              onClick={() => onBlock(part, label)}
              className="max-sm:w-full"
            >
              {t.block}
            </Button>
          )}
          {toFree && (
            <Button
              type="button"
              block={false}
              variant={free.length > 0 ? "secondary" : "primary"}
              disabled={busy}
              onClick={onFree}
              className="max-sm:w-full"
            >
              {t.free}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
