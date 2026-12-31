"use client";

import {
  type ConnectBalance,
  maskedIban,
  PAYOUT_INTERVALS,
  type PayoutInterval,
} from "@menao/core";
import { CircleCheck, Landmark, Lock } from "lucide-react";
import { useRef, useState } from "react";
import { Drawer, DrawerFooter } from "@/components/drawer";
import { Alert, Button, buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { dayOf, euros, weekday } from "./balance-text";

const t = fr.proLive.balance;
const failure = (code: string) => t.errors[code] ?? t.errors.failed!;

/** Page du formulaire Stripe : chargée en entier, ses en-têtes autorisent Stripe (next.config). */
export const BANK_PAGE = "/pro/argent/solde/compte";

export type BalanceActions = {
  send: (
    amountCents: number,
    key: string,
  ) => Promise<{ amountCents: number; arrivesOn: string } | { error: string }>;
  saveInterval: (interval: PayoutInterval) => Promise<{ error: string } | object>;
};

/** « Gérer mes virements » : virer maintenant, choisir le rythme, changer de compte bancaire. */
export function ManageDrawer({
  balance,
  open,
  onClose,
  actions,
}: {
  balance: ConnectBalance;
  open: boolean;
  onClose: () => void;
  actions: BalanceActions;
}) {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ amountCents: number; arrivesOn: string } | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  // La même clé tant que la demande n'a pas abouti : un réseau qui coupe ne vire pas deux fois.
  const key = useRef<string | null>(null);
  const [choice, setChoice] = useState<PayoutInterval | null>(null);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const { schedule, bank } = balance;
  const interval = choice ?? schedule?.interval ?? null;
  const ready = balance.availableCents > 0 && balance.payoutsEnabled;

  async function send() {
    setSending(true);
    setSendError(null);
    key.current ??= crypto.randomUUID();
    const result = await actions.send(balance.availableCents, key.current);
    setSending(false);
    if ("error" in result) {
      // Réponse claire de Stripe : la prochaine demande est une nouvelle demande.
      if (result.error !== "failed" && result.error !== "unavailable") key.current = null;
      setSendError(failure(result.error));
      return;
    }
    key.current = null;
    setSent(result);
  }

  async function choose(next: PayoutInterval) {
    if (choice || next === interval) return;
    setChoice(next);
    setSaved(false);
    setScheduleError(null);
    const result = await actions.saveInterval(next);
    setChoice(null);
    if ("error" in result) setScheduleError(failure(result.error));
    else setSaved(true);
  }

  const detail = (value: PayoutInterval) =>
    value !== schedule?.interval || value !== interval
      ? null
      : value === "weekly"
        ? t.on.weekly(weekday(schedule.weeklyAnchor))
        : value === "monthly"
          ? t.on.monthly(schedule.monthlyAnchor ?? 1)
          : null;

  return (
    <Drawer
      open={open}
      onClose={() => {
        setSent(null);
        setSendError(null);
        setSaved(false);
        setScheduleError(null);
        onClose();
      }}
      title={t.manage}
      backLabel={t.close}
      side
    >
      <div className="flex flex-col gap-3 rounded-card bg-primary-softer p-5">
        <span className="flex flex-col">
          <span className="text-[0.9375rem] text-label">{t.now}</span>
          <b className="font-display text-[2rem] leading-tight tabular-nums">
            {euros(balance.availableCents)}
          </b>
        </span>
        <div role="status" className="empty:hidden">
          {sent && (
            <p className="flex items-start gap-2 font-semibold text-pretty text-success">
              <CircleCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
              {t.sent(euros(sent.amountCents), dayOf(sent.arrivesOn))}
            </p>
          )}
        </div>
        {!sent && (
          <Button type="button" disabled={!ready || sending} onClick={() => void send()}>
            {sending ? t.sending : t.send}
          </Button>
        )}
        {!sent && !ready && (
          <p className="text-sm text-label">
            {balance.availableCents > 0 ? t.availableStep.arrete : t.nothingToSend}
          </p>
        )}
        {sendError && <Alert tone="error">{sendError}</Alert>}
      </div>
      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-2.5 font-semibold">{t.auto}</legend>
        {PAYOUT_INTERVALS.map((value) => (
          <label
            key={value}
            className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-input border px-4 has-focus-visible:ring-4 has-focus-visible:ring-primary/20 ${value === interval ? "border-primary bg-primary-softer font-semibold" : "border-border hover:bg-background"}`}
          >
            <input
              type="radio"
              name="rythme"
              value={value}
              checked={value === interval}
              onChange={() => void choose(value)}
              className="sr-only"
            />
            <span
              aria-hidden="true"
              className={`size-5 shrink-0 rounded-full border-2 ${value === interval ? "border-[6px] border-primary" : "border-border-strong"}`}
            />
            <span className="flex-1">{t.interval[value]}</span>
            {detail(value) && (
              <span className="text-sm font-normal text-label">{detail(value)}</span>
            )}
          </label>
        ))}
        <p role="status" className="sr-only">
          {saved ? t.saved : ""}
        </p>
        {scheduleError && <Alert tone="error">{scheduleError}</Alert>}
      </fieldset>
      <div className="flex flex-col gap-2.5">
        <span className="font-semibold">{t.bank}</span>
        <div className="flex items-center gap-3 rounded-input border border-border px-4 py-3">
          <Landmark aria-hidden="true" className="size-5 shrink-0 text-ink" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-semibold">{bank?.name ?? t.noBank}</span>
            {bank && (
              <span className="text-sm text-muted-foreground tabular-nums">{maskedIban(bank)}</span>
            )}
          </span>
          {/* Lien simple : la page se charge en entier. */}
          <a
            href={BANK_PAGE}
            className={buttonClasses({ variant: "secondary", size: "sm", block: false })}
          >
            {t.change}
          </a>
        </div>
      </div>
      <DrawerFooter>
        <p className="flex items-start gap-2 text-sm text-pretty text-muted-foreground">
          <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {t.secure}
        </p>
      </DrawerFooter>
    </Drawer>
  );
}
