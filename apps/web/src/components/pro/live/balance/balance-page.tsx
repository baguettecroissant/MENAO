"use client";

import {
  type BalancePayout,
  balanceTotalCents,
  type ConnectBalance,
  parisToday,
} from "@menao/core";
import {
  ArrowLeft,
  BellRing,
  CalendarClock,
  CircleAlert,
  Landmark,
  Lock,
  Receipt,
} from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { type ObjectName, RealObject } from "@/components/objects/objects";
import { FoldGroup, FoldLine, FoldRow } from "@/components/pro/fold";
import { Button, buttonClasses, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { settingsHref } from "@/lib/artisan/settings-paths";
import { formatMonthName } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { availableHint, dayOf, euros, pendingHint } from "./balance-text";
import { BANK_PAGE, type BalanceActions, ManageDrawer } from "./manage-drawer";
import { Transfers } from "./transfers";

const t = fr.proLive.balance;
const CARD = "rounded-card border border-border bg-surface shadow-card";

/** Cadre de la page : retour vers Argent et titre. */
export function BalanceFrame({ children }: { children: ReactNode }) {
  return (
    <main className="@container flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 pt-6 pb-10 sm:px-6 sm:pt-8">
        <div className="flex flex-col gap-1">
          <Link
            href={"/pro/argent" as AnyRoute}
            className={`inline-flex min-h-touch items-center gap-1.5 self-start rounded-chip text-[0.9375rem] font-semibold hover:text-ink ${focusRing}`}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t.back}
          </Link>
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
        </div>
        {children}
      </div>
    </main>
  );
}

/**
 * « Mon solde » (F-498, ADR 0658) : où est l'argent des clients, les virements et ce qu'ils
 * contiennent, et de quoi les gérer sans quitter MENAO.
 */
export function BalancePage({
  balance,
  payouts,
  onOlder,
  loadingOlder,
  alerts,
  onAlerts,
  actions,
}: {
  balance: ConnectBalance;
  payouts: readonly BalancePayout[];
  onOlder?: () => void;
  loadingOlder: boolean;
  alerts: boolean;
  onAlerts: (enabled: boolean) => void;
  actions: BalanceActions;
}) {
  const [open, setOpen] = useState(false);
  const manage = () => setOpen(true);
  const { schedule, refused } = balance;
  return (
    <BalanceFrame>
      {refused ? (
        <Warning
          title={t.refusedTitle(euros(refused.amountCents))}
          text={t.refusedText}
          action={t.checkIban}
          href={BANK_PAGE}
        />
      ) : (
        !balance.payoutsEnabled && (
          <Warning
            title={t.stoppedTitle}
            text={t.stoppedText}
            action={t.stoppedAction}
            href={settingsHref("paiements")}
          />
        )
      )}
      <div className="grid grid-cols-1 items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_23.25rem] @4xl:gap-6">
        <div className="flex min-w-0 flex-col gap-5 @4xl:gap-6">
          <Path balance={balance} />
          <Bank balance={balance} className="@4xl:hidden" onManage={manage} />
          <Transfers payouts={payouts} onOlder={onOlder} loadingOlder={loadingOlder} />
        </div>
        <div className="flex min-w-0 flex-col gap-5 @4xl:gap-6">
          <Bank balance={balance} className="@max-4xl:hidden" onManage={manage} />
          <FoldGroup>
            <FoldRow
              icon={CalendarClock}
              title={t.auto}
              detail={t.interval[schedule?.interval ?? "daily"]}
              onClick={manage}
            />
            <FoldLine
              icon={Receipt}
              title={t.monthFees(formatMonthName(parisToday().slice(0, 7)))}
              detail={t.monthFeesDetail}
              trailing={<b className="tabular-nums">{euros(balance.feesThisMonthCents)}</b>}
            />
            <FoldLine
              icon={BellRing}
              title={t.alerts}
              detail={alerts ? t.alertsOn : t.alertsOff}
              trailing={<Switch checked={alerts} label={t.alerts} onChange={onAlerts} />}
            />
          </FoldGroup>
        </div>
      </div>
      <ManageDrawer
        balance={balance}
        open={open}
        onClose={() => setOpen(false)}
        actions={actions}
      />
    </BalanceFrame>
  );
}

function Warning(props: { title: string; text: string; action: string; href: string }) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-4 rounded-card border border-danger/25 bg-danger-soft px-4 py-4 sm:flex-row sm:items-center sm:px-6"
    >
      <CircleAlert aria-hidden="true" className="size-6 shrink-0 text-danger max-sm:hidden" />
      <p className="flex-1 text-[0.9375rem] text-pretty">
        <b className="text-danger">{props.title}</b> {props.text}
      </p>
      <a href={props.href} className={buttonClasses({ size: "sm", block: false })}>
        {props.action}
      </a>
    </div>
  );
}

function Bank({
  balance: { bank },
  className,
  onManage,
}: {
  balance: ConnectBalance;
  className: string;
  onManage: () => void;
}) {
  return (
    <section
      aria-label={t.bankLabel}
      className={`${CARD} flex flex-col gap-4 p-5 sm:p-6 ${className}`}
    >
      <div className="flex items-center gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary-softer text-ink">
          <Landmark aria-hidden="true" className="size-6" />
        </span>
        <div className="flex min-w-0 flex-col">
          <h2 className="font-sans! text-base! font-semibold! tracking-normal!">
            {bank?.name ?? t.noBank}
          </h2>
          {bank && (
            <span className="text-[0.9375rem] text-muted-foreground tabular-nums">
              {t.account(bank.last4)}
            </span>
          )}
        </div>
      </div>
      <Button type="button" onClick={onManage}>
        {t.manage}
      </Button>
      <p className="flex items-start gap-2 text-sm text-pretty text-muted-foreground">
        <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        {t.never}
      </p>
    </section>
  );
}

/** Le chemin de l'argent : payé par le client, disponible, en route vers la banque. */
function Path({ balance: b }: { balance: ConnectBalance }) {
  const stops: { object: ObjectName; label: string; cents: number; hint: string }[] = [
    { object: "terminal", label: t.paid, cents: b.pendingCents, hint: pendingHint(b) },
    { object: "recu", label: t.available, cents: b.availableCents, hint: availableHint(b) },
    {
      object: "lettre",
      label: t.onTheWay,
      cents: b.onTheWayCents,
      hint: b.arrivesOn ? t.arrives(dayOf(b.arrivesOn)) : t.nothingOnTheWay,
    },
  ];
  return (
    <section aria-labelledby="chemin" className={`${CARD} @container px-4 py-5 sm:px-6 sm:py-6`}>
      <h2
        id="chemin"
        className="font-sans! text-[0.9375rem]! font-normal! tracking-normal! text-label @md:text-base!"
      >
        {t.soon}
      </h2>
      <p className="font-display text-[2.375rem] leading-tight font-bold tracking-[-0.03em] tabular-nums @md:text-[2.875rem]">
        {euros(balanceTotalCents(b))}
      </p>
      <ol className="mt-6 grid gap-6 @xl:grid-cols-3 @xl:gap-4">
        {stops.map((s, i) => (
          <li key={s.label} className="relative flex gap-4 @xl:flex-col @xl:gap-3">
            {i < 2 && (
              <span
                aria-hidden="true"
                className="absolute top-14 bottom-[-1.25rem] left-6 border-l-2 border-dashed border-primary/35 @xl:top-6 @xl:right-1 @xl:bottom-auto @xl:left-16 @xl:border-t-2 @xl:border-l-0"
              />
            )}
            <RealObject name={s.object} className="size-12 shrink-0" />
            <div className="flex min-w-0 flex-1 flex-col max-@xl:pt-0.5">
              <span className="text-[0.9375rem] font-semibold">{s.label}</span>
              <span className="font-display text-[1.375rem] font-bold tabular-nums">
                {euros(s.cents)}
              </span>
              <span
                className={`text-sm ${i === 2 && b.arrivesOn ? "font-semibold text-success" : "text-muted-foreground"}`}
              >
                {s.hint}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Switch({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="relative inline-flex shrink-0 cursor-pointer items-center">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        aria-label={label}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="h-[1.625rem] w-11 rounded-full bg-border-strong transition-colors peer-checked:bg-success peer-focus-visible:ring-4 peer-focus-visible:ring-primary/20"
      />
      <span
        aria-hidden="true"
        className="absolute top-[3px] left-[3px] size-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-[18px] motion-reduce:transition-none"
      />
    </label>
  );
}
