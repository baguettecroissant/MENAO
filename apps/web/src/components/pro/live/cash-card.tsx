"use client";

import { agentDay, cashForecast, type CashFacts, type CashMove } from "@menao/core";
import { ChevronRight, Sparkles, Wallet } from "lucide-react";
import { useState } from "react";
import { callAgent } from "@/components/pro/agent/agent";
import { Button, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import { CashChart, cashEuros } from "./cash-chart";
import { CashForm } from "./cash-form";

const t = fr.proLive.cash;
const FRAME =
  "@container flex flex-col gap-5 rounded-card border border-border bg-surface px-4 py-5 shadow-card sm:px-6 sm:py-6";
const MOVES_SHOWN = 6;

const listed = (parts: string[]) =>
  parts.length > 1 ? `${parts.slice(0, -1).join(", ")}${t.and}${parts.at(-1)}` : (parts[0] ?? "");

/**
 * Trésorerie sur trois mois (F-486, ADR 0647) : le jour où ça coince se dit en premier, la courbe
 * ensuite, puis quoi faire. Rien ne vient de la banque : le patron donne son solde et ses charges.
 */
export function CashCard({
  facts,
  now,
  onSaved,
}: {
  facts: CashFacts;
  now: Date;
  /** Absent : espace d'exemples, en lecture seule. */
  onSaved?: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [all, setAll] = useState(false);
  const today = now.toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
  const f = cashForecast(facts, today);
  const form = editing && onSaved && (
    <CashForm facts={facts} onClose={() => setEditing(false)} onSaved={onSaved} />
  );
  if (!f) {
    return (
      <section aria-labelledby="tresorerie" className={FRAME}>
        <div className="flex items-start gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-softer text-ink">
            <Wallet aria-hidden="true" className="size-5.5" />
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id="tresorerie" className="text-xl">
              {t.empty.title}
            </h2>
            <p className="text-[0.9375rem] text-pretty text-muted-foreground">{t.empty.text}</p>
          </div>
        </div>
        {onSaved && (
          <Button
            type="button"
            block={false}
            className="@md:ml-15 @md:self-start"
            onClick={() => setEditing(true)}
          >
            {t.empty.action}
          </Button>
        )}
        {form}
      </section>
    );
  }
  const short = f.shortOn !== null;
  const moves = all ? f.moves : f.moves.slice(0, MOVES_SHOWN);
  const apart = [
    f.undatedCents > 0 && t.undated(cashEuros(f.undatedCents)),
    f.oldCents > 0 && t.old(cashEuros(f.oldCents)),
    f.waitingCents > 0 && t.waiting(cashEuros(f.waitingCents)),
    f.oldBillsCents > 0 && t.oldBills(cashEuros(f.oldBillsCents)),
  ].filter((x): x is string => Boolean(x));
  return (
    <section aria-labelledby="tresorerie" className={FRAME}>
      <div className="flex flex-col gap-1">
        <h2
          id="tresorerie"
          className="font-sans! text-[0.9375rem]! font-normal! tracking-normal! text-label @md:text-base!"
        >
          {t.title}
        </h2>
        <p
          className={`font-display text-[1.75rem] leading-tight font-bold tracking-[-0.03em] text-balance @md:text-[2.125rem] ${short ? "text-danger" : ""}`}
        >
          {frenchSpacing(
            f.shortOn
              ? t.short(agentDay(f.shortOn, today))
              : f.tone === "tendu"
                ? t.tight(agentDay(f.low.on, today))
                : t.good,
          )}
        </p>
        <p className="text-[0.9375rem] text-pretty text-muted-foreground">
          {frenchSpacing(
            short
              ? t.shortText(cashEuros(-f.low.cents))
              : f.tone === "tendu"
                ? t.tightText(cashEuros(f.low.cents))
                : t.goodText(cashEuros(f.low.cents), agentDay(f.low.on, today)),
          )}
        </p>
      </div>
      <div className="grid gap-x-12 gap-y-5 @5xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <CashChart forecast={f} />
          {f.advice.length > 0 && (
            <div className="flex flex-col gap-1">
              <h3 className="font-sans! text-[0.9375rem]! font-bold tracking-normal!">
                {f.tone === "bon" ? t.sleeping : t.advice}
              </h3>
              <ul className="flex flex-col divide-y divide-border">
                {f.advice.map((a) => (
                  <li key={a.text}>
                    <button
                      type="button"
                      disabled={!onSaved}
                      onClick={() => callAgent(a.ask)}
                      className={`flex min-h-12 w-full items-center gap-3 rounded-md py-2.5 text-left text-[0.9375rem] enabled:hover:text-ink ${focusRing}`}
                    >
                      <Sparkles aria-hidden="true" className="size-4.5 shrink-0 text-primary" />
                      <span className="min-w-0 flex-1 text-pretty">{frenchSpacing(a.text)}</span>
                      {onSaved && (
                        <ChevronRight
                          aria-hidden="true"
                          className="size-5 shrink-0 text-subtle-foreground"
                        />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        {moves.length > 0 && (
          <div className="flex flex-col gap-1">
            <h3 className="font-sans! text-[0.9375rem]! font-bold tracking-normal!">{t.moves}</h3>
            <ul className="flex flex-col">
              {moves.map((m, i) => (
                <Move
                  key={`${m.on}-${m.label}-${i}`}
                  move={m}
                  today={today}
                  sameDay={moves[i - 1]?.on === m.on}
                />
              ))}
            </ul>
            {f.moves.length > MOVES_SHOWN && (
              <button
                type="button"
                aria-expanded={all}
                onClick={() => setAll(!all)}
                className={`min-h-10 self-start rounded-sm text-[0.9375rem] font-semibold text-ink ${focusRing}`}
              >
                {all ? t.less : t.more(f.moves.length)}
              </button>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-border pt-4">
        <p className="min-w-0 flex-1 basis-60 text-sm text-pretty text-muted-foreground">
          {facts.balance &&
            t.from(cashEuros(facts.balance.cents), agentDay(facts.balance.on, today))}
          {apart.length > 0 && ` ${t.apart(listed(apart))}`}
          {facts.costs.length === 0 && ` ${t.noCosts}`}
        </p>
        {onSaved && (
          <Button
            type="button"
            variant={f.stale || facts.costs.length === 0 ? "primary" : "secondary"}
            block={false}
            onClick={() => setEditing(true)}
          >
            {t.update}
          </Button>
        )}
      </div>
      {form}
    </section>
  );
}

const SHORT_DAY = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** La date se dit une fois par jour ; les mouvements du même jour s'alignent dessous. */
function Move({ move: m, today, sameDay }: { move: CashMove; today: string; sameDay: boolean }) {
  return (
    <li
      className={`grid grid-cols-[4.25rem_minmax(0,1fr)_auto] items-baseline gap-3 pb-2 text-[0.9375rem] ${sameDay ? "" : "border-t border-border pt-2 first:border-t-0"}`}
    >
      <span className="text-sm text-muted-foreground tabular-nums">
        <span className="sr-only">{agentDay(m.on, today)}</span>
        {!sameDay && (
          <span aria-hidden="true">{SHORT_DAY.format(new Date(`${m.on}T12:00:00Z`))}</span>
        )}
      </span>
      <span className="min-w-0">
        {m.label}
        {m.late && <span className="text-sm text-danger"> · {t.late}</span>}
      </span>
      <b className={`tabular-nums ${m.cents > 0 ? "text-success" : ""}`}>
        {m.cents > 0 ? `+\u202f${cashEuros(m.cents)}` : cashEuros(m.cents)}
      </b>
    </li>
  );
}
