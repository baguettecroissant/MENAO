import { type BalanceLine, type BalancePayout, payoutsByMonth } from "@menao/core";
import { ChevronDown, ChevronRight } from "lucide-react";
import Link from "next/link";
import { DayLeaf } from "@/components/objects/objects";
import { StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { euros, payoutTitle } from "./balance-text";

const t = fr.proLive.balance;
const TONE = {
  pending: "primary",
  in_transit: "primary",
  paid: "success",
  failed: "danger",
  canceled: "neutral",
} as const;

/** « Mes virements », par mois ; chaque ligne s'ouvre sur les clients qu'elle contient. */
export function Transfers({
  payouts,
  onOlder,
  loadingOlder,
}: {
  payouts: readonly BalancePayout[];
  /** Absent : tout est affiché. */
  onOlder?: () => void;
  loadingOlder: boolean;
}) {
  // Le virement en route s'ouvre tout seul : c'est celui qu'on vient voir.
  const next = [...payouts]
    .reverse()
    .find((p) => (p.status === "pending" || p.status === "in_transit") && p.lines?.length);
  return (
    <section
      aria-labelledby="virements"
      className="overflow-hidden rounded-card border border-border bg-surface shadow-card"
    >
      <h2 id="virements" className="px-4 pt-5 pb-3 text-[1.375rem] sm:px-6">
        {t.transfers}
      </h2>
      {payouts.length === 0 && (
        <p className="px-4 pb-6 text-pretty text-muted-foreground sm:px-6">{t.none}</p>
      )}
      {payoutsByMonth(payouts).map(({ month, payouts: list }) => (
        <div key={month}>
          <h3 className="border-t border-border bg-background/70 px-4 py-2 font-sans! text-sm! font-semibold tracking-normal! text-muted-foreground first-letter:uppercase sm:px-6">
            {monthYear.format(new Date(`${month}-15T12:00:00Z`))}
          </h3>
          <ul className="divide-y divide-border">
            {list.map((payout) => (
              <Transfer key={payout.id} payout={payout} open={payout.id === next?.id} />
            ))}
          </ul>
        </div>
      ))}
      {onOlder && (
        <div className="border-t border-border">
          <button
            type="button"
            onClick={onOlder}
            disabled={loadingOlder}
            className="flex min-h-14 w-full items-center justify-center px-4 font-semibold text-ink hover:bg-background focus-visible:bg-background focus-visible:outline-none disabled:text-muted-foreground"
          >
            {loadingOlder ? t.olderLoading : t.older}
          </button>
        </div>
      )}
    </section>
  );
}
const monthYear = new Intl.DateTimeFormat("fr-FR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function Transfer({ payout, open }: { payout: BalancePayout; open: boolean }) {
  const { title, detail } = payoutTitle(payout);
  const total =
    payout.status === "paid" ? t.received : payout.status === "failed" ? t.returned : t.receive;
  return (
    <li>
      <details open={open} className="group/t">
        <summary className="flex cursor-pointer list-none items-center gap-3.5 px-4 py-3.5 hover:bg-background focus-visible:bg-background focus-visible:outline-none sm:px-6 [&::-webkit-details-marker]:hidden">
          <DayLeaf iso={`${payout.arrivalDate}T12:00:00Z`} className="w-11 shrink-0" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-semibold">{title}</span>
            {detail && <span className="truncate text-sm text-muted-foreground">{detail}</span>}
          </span>
          <span className="flex shrink-0 items-center gap-x-4 gap-y-1 max-sm:flex-col max-sm:items-end">
            <StatusBadge tone={TONE[payout.status]}>{t.status[payout.status]}</StatusBadge>
            <b className="font-display text-lg tabular-nums sm:min-w-28 sm:text-right">
              {euros(payout.amountCents)}
            </b>
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-5 shrink-0 text-subtle-foreground transition-transform group-open/t:rotate-180"
          />
        </summary>
        <div className="px-4 pb-5 sm:pr-6 sm:pl-[5.125rem]">
          {payout.lines?.length ? (
            <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-input border border-border">
              {payout.lines.map((line, i) => (
                <li key={i}>
                  <Line line={line} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 text-[0.9375rem] text-pretty text-muted-foreground">
              {payout.automatic ? t.unknownText : t.askedText}
            </p>
          )}
          <dl className="mt-3 flex flex-col gap-1.5 px-4 text-[0.9375rem]">
            {payout.feesCents > 0 && (
              <div className="flex justify-between gap-3 text-muted-foreground">
                <dt>{t.fees}</dt>
                <dd className="tabular-nums">{euros(-payout.feesCents)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt className="font-semibold">{total}</dt>
              <dd className="font-bold tabular-nums">{euros(payout.amountCents)}</dd>
            </div>
          </dl>
        </div>
      </details>
    </li>
  );
}

function Line({ line }: { line: BalanceLine }) {
  const kind = t.line[line.kind]!;
  const what = line.kind === "paiement" ? line.tranche && t.tranche[line.tranche] : kind;
  const detail = [line.client || line.kind === "paiement" ? what : null, line.title]
    .filter(Boolean)
    .join(" · ");
  const body = (
    <>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold">{line.client ?? kind}</span>
        {detail && <span className="text-sm text-muted-foreground">{detail}</span>}
      </span>
      <span className="shrink-0 font-semibold tabular-nums">{euros(line.amountCents)}</span>
    </>
  );
  const row = "flex items-center gap-3 px-4 py-3";
  return line.chantierId ? (
    <Link
      href={`/pro/chantiers/${line.chantierId}` as AnyRoute}
      className={`${row} hover:bg-background focus-visible:bg-background focus-visible:outline-none`}
    >
      {body}
      <ChevronRight aria-hidden="true" className="-mr-1 size-4 shrink-0 text-subtle-foreground" />
    </Link>
  ) : (
    <div className={row}>{body}</div>
  );
}
