"use client";

import {
  daysBetween,
  parisToday,
  retentionsTotalCents,
  type MoneyRetentionItem,
} from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CalendarDays, Check, Clock, MessageCircle } from "lucide-react";
import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { ExampleLock } from "@/components/pro/examples";
import { Card, buttonClasses, focusRing, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import {
  claimRetention,
  liftRetentionReserve,
  setRetentionReception,
} from "@/lib/artisan/money-actions";
import { formatDay, formatDayMonth, formatDayMonthAbbr } from "@/lib/format";
import { reachServer } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.moneyOverview.retentions;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);

type Tone = "gold" | "danger" | "neutral";
const TILE: Record<Tone, string> = {
  gold: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  neutral: "bg-background text-label",
};
const TEXT: Record<Tone, string> = {
  gold: "text-warning",
  danger: "text-danger",
  neutral: "text-muted-foreground",
};

/** Sous-ligne et couleur d'une retenue selon son état (maquette P114Alerte). */
function rowState(item: MoneyRetentionItem, today: string): { text: string; tone: Tone } {
  switch (item.state) {
    case "bloquee":
      return {
        text: t.reserveOn(item.reserve ? formatDayMonthAbbr(item.reserve.at) : ""),
        tone: "danger",
      };
    case "reclamee":
      return { text: t.claimedOn(formatDayMonthAbbr(item.claimedAt ?? today)), tone: "gold" };
    case "liberable":
      return {
        text:
          item.releaseOn === today || !item.releaseOn
            ? t.releaseToday
            : t.releaseSince(formatDayMonth(item.releaseOn)),
        tone: "gold",
      };
    case "a_venir": {
      const days = item.releaseOn ? daysBetween(today, item.releaseOn) : null;
      return days !== null && item.releaseOn && days <= 30
        ? { text: t.releaseIn(formatDayMonth(item.releaseOn), days), tone: "gold" }
        : { text: item.releaseOn ? t.releaseOn(formatDay(item.releaseOn)) : "", tone: "neutral" };
    }
    default:
      return { text: t.afterReception, tone: "neutral" };
  }
}

/**
 * « Retenues de garantie » dans Argent (lot 114, F-299, ADR 0492, maquette P114Alerte) : chaque
 * retenue pas encore payée, sa date de libération et son état ; « Réclamer » une fois libérable
 * (le client reçoit le lien pour payer), « Voir la réserve » quand le client en signale une.
 */
export function MoneyRetentions({
  retentions,
  base = "/pro",
  example = false,
  titled = true,
}: {
  retentions: readonly MoneyRetentionItem[];
  base?: string;
  example?: boolean;
  /** Titre et total ; absents dans une ligne qui les porte déjà. */
  titled?: boolean;
}) {
  const [today] = useState(() => parisToday());
  if (retentions.length === 0) return null;
  return (
    <Card className="flex flex-col gap-1.5">
      {titled && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <h2 className="text-lg font-semibold">{t.title}</h2>
          <span className="text-[0.8125rem] text-label">
            {t.total(money(retentionsTotalCents(retentions)), retentions.length)}
          </span>
        </div>
      )}
      <ul className="flex flex-col">
        {retentions.map((item) => (
          <RetentionRow
            key={item.chantierId}
            item={item}
            today={today}
            base={base}
            example={example}
          />
        ))}
      </ul>
    </Card>
  );
}

function RetentionRow({
  item,
  today,
  base,
  example,
}: {
  item: MoneyRetentionItem;
  today: string;
  base: string;
  example: boolean;
}) {
  const id = useId();
  const queryClient = useQueryClient();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [reserveOpen, setReserveOpen] = useState(false);
  const [receptionOpen, setReceptionOpen] = useState(false);
  const [receivedOn, setReceivedOn] = useState(today);
  const { text, tone } = rowState(item, today);
  const Icon = tone === "danger" ? AlertTriangle : tone === "gold" ? Clock : CalendarDays;

  const run = (action: () => Promise<{ ok: true } | { ok: false; error: string }>) =>
    startTransition(async () => {
      setError(null);
      const result = await reachServer(action());
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setReserveOpen(false);
      setReceptionOpen(false);
      void queryClient.invalidateQueries({ queryKey: PRO_KEY });
    });

  const small = `inline-flex min-h-9 items-center gap-1.5 rounded-pill px-3.5 text-sm font-semibold disabled:opacity-60 ${focusRing}`;
  return (
    <li className="flex flex-col gap-2.5 border-t border-border py-3.5">
      <div className="flex items-center gap-3 sm:gap-3.5">
        <span
          aria-hidden="true"
          className={`grid size-[2.375rem] shrink-0 place-items-center rounded-xl ${TILE[tone]}`}
        >
          <Icon className="size-[1.1875rem]" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <Link
            href={`${base}/chantiers/${item.chantierId}` as AnyRoute}
            className="truncate text-[0.9375rem] font-semibold hover:underline"
          >
            {t.item(item.client, item.chantier)}
          </Link>
          {text && <span className={`text-[0.8125rem] ${TEXT[tone]}`}>{text}</span>}
          {item.state === "en_cours" && !receptionOpen && (
            <ExampleLock locked={example}>
              <button
                type="button"
                onClick={() => setReceptionOpen(true)}
                className="self-start text-[0.8125rem] font-semibold text-primary-strong hover:underline"
              >
                {t.receptionAsk}
              </button>
            </ExampleLock>
          )}
        </span>
        <span className="shrink-0 text-right text-[0.9375rem] font-bold whitespace-nowrap tabular-nums sm:w-28">
          {money(item.totalCents)}
        </span>
        <span className="hidden shrink-0 justify-end sm:flex sm:w-40">
          <RowAction
            item={item}
            example={example}
            pending={pending}
            reserveOpen={reserveOpen}
            onClaim={() => run(() => claimRetention(item.chantierId))}
            onReserve={() => setReserveOpen((open) => !open)}
          />
        </span>
      </div>
      <div className="flex sm:hidden">
        <RowAction
          item={item}
          example={example}
          pending={pending}
          reserveOpen={reserveOpen}
          onClaim={() => run(() => claimRetention(item.chantierId))}
          onReserve={() => setReserveOpen((open) => !open)}
        />
      </div>
      {receptionOpen && (
        <form
          className="flex flex-wrap items-end gap-2 sm:pl-[3.25rem]"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => setRetentionReception(item.chantierId, receivedOn));
          }}
        >
          <span className="flex flex-col gap-1">
            <label htmlFor={`${id}-reception`} className="text-[0.8125rem] text-label">
              {t.receptionLabel}
            </label>
            <input
              id={`${id}-reception`}
              type="date"
              required
              max={today}
              value={receivedOn}
              onChange={(e) => setReceivedOn(e.target.value)}
              className={`${inputClasses} min-h-10 w-44`}
            />
          </span>
          <button
            type="submit"
            disabled={pending}
            className={`${small} bg-primary text-primary-foreground hover:opacity-90`}
          >
            {t.receptionSave}
          </button>
        </form>
      )}
      {reserveOpen && item.reserve && (
        <div className="flex flex-col gap-2.5 rounded-card border border-border bg-surface p-4 shadow-card sm:ml-[3.25rem]">
          <span className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className={`grid size-9 shrink-0 place-items-center rounded-xl ${TILE.danger}`}
            >
              <AlertTriangle className="size-[1.125rem]" />
            </span>
            <b className="text-[0.9375rem]">{t.reserveBy(item.client)}</b>
          </span>
          <p className="text-[0.875rem] leading-relaxed text-label">
            {t.reserveQuote(item.reserve.text, formatDayMonthAbbr(item.reserve.at))}
          </p>
          <ExampleLock locked={example}>
            <span className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => liftRetentionReserve(item.chantierId))}
                className={`${small} bg-primary text-primary-foreground hover:opacity-90`}
              >
                <Check aria-hidden="true" className="size-4" />
                {t.lift}
              </button>
              <Link
                href={`${base}/chantiers/${item.chantierId}` as AnyRoute}
                className={`${small} border border-border-strong bg-surface text-foreground hover:bg-background`}
              >
                <MessageCircle aria-hidden="true" className="size-4" />
                {t.answer}
              </Link>
            </span>
          </ExampleLock>
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </li>
  );
}

/** « Réclamer » (libérable) ou « Voir la réserve » (bloquée) ; rien sinon. */
function RowAction({
  item,
  example,
  pending,
  reserveOpen,
  onClaim,
  onReserve,
}: {
  item: MoneyRetentionItem;
  example: boolean;
  pending: boolean;
  reserveOpen: boolean;
  onClaim: () => void;
  onReserve: () => void;
}) {
  if (item.state === "liberable") {
    return (
      <ExampleLock locked={example}>
        <button
          type="button"
          disabled={pending}
          onClick={onClaim}
          className={buttonClasses({ size: "sm", block: false })}
        >
          {t.claim}
        </button>
      </ExampleLock>
    );
  }
  if (item.state === "bloquee" && item.reserve) {
    return (
      <button
        type="button"
        aria-expanded={reserveOpen}
        onClick={onReserve}
        className={buttonClasses({ variant: "secondary", size: "sm", block: false })}
      >
        {t.seeReserve}
      </button>
    );
  }
  return null;
}
