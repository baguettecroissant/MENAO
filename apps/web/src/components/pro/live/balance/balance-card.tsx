import { balanceTotalCents, type ConnectBalance } from "@menao/core";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { RealObject } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { dayOf, euros } from "./balance-text";

const t = fr.proLive.balance;
const FRAME = "flex flex-col gap-4 rounded-card bg-ink px-5 py-5 text-surface shadow-card sm:px-6";

/** Ce qui arrive ensuite, en une ligne : un refus d'abord, puis le prochain virement. */
function Next({ balance: b }: { balance: ConnectBalance }) {
  if (b.refused) return <b>{t.card.refused}</b>;
  const [cents, text] =
    b.arrivesOn && b.nextCents > 0
      ? [b.nextCents, t.card.arrives(dayOf(b.arrivesOn))]
      : b.availableCents > 0
        ? [b.availableCents, t.card.ready]
        : b.pendingCents > 0 && b.pendingOn
          ? [b.pendingCents, t.card.waiting(dayOf(b.pendingOn))]
          : [null, t.card.empty];
  return (
    <>
      {cents !== null && <b className="tabular-nums">{euros(cents)}</b>}
      {text}
    </>
  );
}

/** « Mon solde » dans la vue d'ensemble d'Argent (F-498). `null` : le solde se charge. */
export function BalanceCard({
  balance,
  className = "",
}: {
  balance: ConnectBalance | null;
  className?: string;
}) {
  if (!balance) {
    return (
      <div role="status" className={`${FRAME} ${className}`}>
        <span className="sr-only">{t.card.loading}</span>
        <span className="flex h-[3.875rem] flex-col justify-between">
          <span className="text-[0.9375rem] text-surface/85">{t.title}</span>
          <span className="h-8 w-40 animate-pulse rounded-md bg-surface/25 motion-reduce:animate-none" />
        </span>
        <span className="border-t border-surface/20 pt-3.5">
          <span className="my-0.5 block h-5 w-56 max-w-full animate-pulse rounded-md bg-surface/20 motion-reduce:animate-none" />
        </span>
      </div>
    );
  }
  return (
    <Link
      href={"/pro/argent/solde" as AnyRoute}
      className={`group ${FRAME} focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none ${className}`}
    >
      <span className="flex items-start justify-between gap-3">
        <span className="flex flex-col">
          <span className="text-[0.9375rem] text-surface/85">{t.title}</span>
          <span className="font-display text-[2.125rem] leading-tight font-bold tracking-[-0.03em] tabular-nums">
            {euros(balanceTotalCents(balance))}
          </span>
        </span>
        <RealObject name="recu" className="size-14 rotate-6" />
      </span>
      <span className="flex items-center gap-3 border-t border-surface/20 pt-3.5 text-[0.9375rem]">
        <span className="min-w-0 flex-1 text-pretty">
          <Next balance={balance} />
        </span>
        <ArrowRight
          aria-hidden="true"
          className="size-5 shrink-0 transition-transform group-hover:translate-x-0.5"
        />
      </span>
    </Link>
  );
}
