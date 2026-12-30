"use client";

import {
  CASH_COSTS_MAX,
  CASH_LABEL_MAX,
  CASH_RHYTHMS,
  CASH_SUGGESTED,
  type CashDraft,
  cashDrafts,
  type CashFacts,
  newCashDraft,
  parisToday,
  readCashDrafts,
} from "@menao/core";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import { Drawer, DrawerFooter } from "@/components/drawer";
import { Alert, Button, Field, focusRing, inputClasses, Select } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { saveCash } from "@/lib/artisan/cash-data";
import { createClient } from "@/lib/supabase/client";

const t = fr.proLive.cash.form;

/** Solde du jour et charges (F-486) : une minute la première fois, dix secondes ensuite. */
export function CashForm({
  facts,
  onClose,
  onSaved,
}: {
  facts: CashFacts;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const today = parisToday();
  const [known, setKnown] = useState(() => ({ facts, ...cashDrafts(facts, today) }));
  const [balance, setBalance] = useState(known.balance);
  const [costs, setCosts] = useState(known.costs);
  // Des chiffres plus frais arrivent (Manon, un autre appareil) : ils prennent la place, sauf saisie.
  if (known.facts !== facts && balance === known.balance && costs === known.costs) {
    const fresh = { facts, ...cashDrafts(facts, today) };
    setKnown(fresh);
    setBalance(fresh.balance);
    setCosts(fresh.costs);
  }
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const change = (key: number, next: Partial<CashDraft>) =>
    setCosts((list) => list.map((c) => (c.key === key ? { ...c, ...next } : c)));
  const left = CASH_SUGGESTED.filter((s) => !costs.some((c) => c.label.trim() === s.label));

  const save = async () => {
    const read = readCashDrafts(balance, costs);
    if ("error" in read) return setError(t.errors[read.error] ?? t.failed);
    setBusy(true);
    const saved = await saveCash(createClient(), read.balanceCents, read.costs);
    if (!saved) {
      setBusy(false);
      return setError(t.failed);
    }
    await onSaved();
    onClose();
  };

  return (
    <Drawer open onClose={onClose} title={t.title} backLabel={t.close} side="wide">
      <form
        noValidate
        className="flex flex-1 flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Field
          label={t.balance}
          name="solde"
          id="tresorerie-solde"
          inputMode="text"
          autoComplete="off"
          placeholder={t.balancePlaceholder}
          hint={t.balanceHint}
          value={balance}
          onChange={(event) => setBalance(event.target.value)}
          className="text-lg! font-semibold tabular-nums"
        />
        <section aria-labelledby="tresorerie-charges" className="flex flex-col gap-3">
          <div>
            <h3 id="tresorerie-charges" className="font-sans! text-base! font-bold">
              {t.costs}
            </h3>
            <p className="text-sm text-muted-foreground">{t.costsHint}</p>
          </div>
          {costs.length > 0 && (
            <ul className="flex flex-col gap-3">
              {costs.map((c) => (
                <li
                  key={c.key}
                  className="grid grid-cols-2 gap-2.5 rounded-xl bg-background p-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_2.5rem] sm:items-center"
                >
                  <input
                    aria-label={t.label}
                    placeholder={t.label}
                    maxLength={CASH_LABEL_MAX}
                    value={c.label}
                    onChange={(event) => change(c.key, { label: event.target.value })}
                    className={`${inputClasses} px-3! max-sm:col-span-2 max-sm:col-start-1 max-sm:row-start-1 max-sm:pr-11!`}
                  />
                  <input
                    aria-label={t.amount(c.label)}
                    placeholder={t.amountPlaceholder}
                    inputMode="decimal"
                    autoComplete="off"
                    autoFocus={!c.amount}
                    value={c.amount}
                    onChange={(event) => change(c.key, { amount: event.target.value })}
                    className={`${inputClasses} px-3! tabular-nums`}
                  />
                  <Select
                    aria-label={t.rhythm(c.label)}
                    value={c.rhythm}
                    onChange={(event) =>
                      change(c.key, {
                        rhythm: CASH_RHYTHMS.find((r) => r === event.target.value) ?? "mois",
                      })
                    }
                  >
                    {CASH_RHYTHMS.map((r) => (
                      <option key={r} value={r}>
                        {t.rhythms[r]}
                      </option>
                    ))}
                  </Select>
                  <label className="flex flex-col gap-1 text-sm text-muted-foreground max-sm:col-span-2 max-sm:flex-row max-sm:items-center max-sm:justify-between">
                    <span className="sm:sr-only">{t.next}</span>
                    <input
                      type="date"
                      value={c.on}
                      onChange={(event) => change(c.key, { on: event.target.value })}
                      className={`${inputClasses} px-3! text-foreground max-sm:w-auto!`}
                    />
                  </label>
                  <button
                    type="button"
                    aria-label={t.remove(c.label)}
                    onClick={() => setCosts((list) => list.filter((x) => x.key !== c.key))}
                    className={`grid size-10 place-items-center justify-self-end rounded-full text-muted-foreground hover:bg-surface max-sm:col-start-2 max-sm:row-start-1 max-sm:self-center ${focusRing}`}
                  >
                    <X aria-hidden="true" className="size-5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {costs.length < CASH_COSTS_MAX && (
            <div className="flex flex-wrap gap-2">
              {[...left, { label: "", rhythm: "mois" as const }].map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() =>
                    setCosts((list) => [
                      ...list,
                      newCashDraft(list, parisToday(), s.label, s.rhythm),
                    ])
                  }
                  className={`inline-flex min-h-10 items-center gap-1.5 rounded-pill border border-border-strong bg-surface px-3.5 text-sm font-semibold hover:bg-background ${focusRing}`}
                >
                  <Plus aria-hidden="true" className="size-4" />
                  {s.label || t.other}
                </button>
              ))}
            </div>
          )}
        </section>
        <DrawerFooter>
          <div className="flex flex-col gap-3">
            {error && <Alert tone="error">{error}</Alert>}
            <Button type="submit" size="lg" disabled={busy}>
              {busy ? t.saving : t.save}
            </Button>
          </div>
        </DrawerFooter>
      </form>
    </Drawer>
  );
}
