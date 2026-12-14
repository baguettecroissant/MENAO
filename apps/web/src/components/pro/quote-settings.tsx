"use client";

import { formatEurosInput, parseEuros } from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { LibrarySettingsForm } from "@/components/pro/library-settings-form";
import { QuoteRemindersCard } from "@/components/pro/clients/quote-reminders-card";
import { QuotePresentation } from "@/components/pro/quote-presentation";
import { Alert, Button, Card, CardTitle, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { QUOTE_SETTINGS_KEY } from "@/lib/artisan/quote-settings-queries";
import { saveStandardLines, setAutoDraft } from "@/lib/artisan/quote-settings-actions";
import type { QuoteSettingsView, StandardDraftLine } from "@/lib/artisan/quote-settings-view";

const t = fr.pro.quoteSettings;
const MAX_LINES = 10;

/** Interrupteur « Préparer un brouillon dès que j'accepte une demande ». */
function AutoDraftSwitch({ allowed, initial }: { allowed: boolean; initial: boolean }) {
  const queryClient = useQueryClient();
  const [on, setOn] = useState(allowed && initial);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  function toggle(next: boolean) {
    setOn(next);
    startTransition(async () => {
      const result = await setAutoDraft(next);
      if (result.ok) setMessage({ tone: "success", text: t.autoSaved(next) });
      else {
        setOn(!next);
        setMessage({ tone: "error", text: result.error });
      }
      await queryClient.invalidateQueries({ queryKey: QUOTE_SETTINGS_KEY });
    });
  }
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="brouillon-auto" className="text-lg">
            {t.autoTitle}
          </h2>
          <p className="text-sm text-muted-foreground">{t.autoText}</p>
        </div>
        <label className="relative inline-flex shrink-0 cursor-pointer items-center">
          <input
            type="checkbox"
            role="switch"
            checked={on}
            disabled={pending || !allowed}
            aria-labelledby="brouillon-auto"
            onChange={(event) => toggle(event.currentTarget.checked)}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className="h-[1.625rem] w-11 rounded-full bg-border-strong transition-colors peer-checked:bg-success peer-focus-visible:ring-4 peer-focus-visible:ring-primary/20 peer-disabled:opacity-60"
          />
          <span
            aria-hidden="true"
            className="absolute top-[3px] left-[3px] size-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-[18px] motion-reduce:transition-none"
          />
        </label>
      </div>
      {!allowed && (
        <p className="text-sm">
          {t.autoLocked}{" "}
          <Link
            href={"/pro/onboarding/formule" as Route}
            className="font-semibold text-primary-strong hover:underline"
          >
            {t.plans}
          </Link>
        </p>
      )}
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
    </Card>
  );
}

type EditableLine = StandardDraftLine & { key: number; price: string };

/** « Ajouté à chaque brouillon » : protection du chantier, déplacement… (dix lignes au plus). */
function StandardLines({ initial }: { initial: StandardDraftLine[] }) {
  const queryClient = useQueryClient();
  const [counter, setCounter] = useState(initial.length);
  const [lines, setLines] = useState<EditableLine[]>(() =>
    initial.map((l, i) => ({ ...l, key: i, price: formatEurosInput(l.unitPriceHtCents) })),
  );
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const update = (key: number, patch: Partial<EditableLine>) =>
    setLines((current) => current.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  function add() {
    setLines((current) => [
      ...current,
      {
        key: counter,
        designation: "",
        type: "autre",
        unit: "forfait",
        quantityMilli: 1000,
        unitPriceHtCents: 0,
        unitCostCents: null,
        active: true,
        price: "",
      },
    ]);
    setCounter((c) => c + 1);
  }

  function save() {
    setMessage(null);
    const payload = lines.map((line) => ({
      designation: line.designation.trim(),
      type: line.type,
      unit: line.unit,
      quantityMilli: line.quantityMilli,
      unitPriceHtCents: parseEuros(line.price) ?? -1,
      unitCostCents: line.unitCostCents,
      active: line.active,
    }));
    if (payload.some((l) => !l.designation || l.unitPriceHtCents < 0)) {
      setMessage({ tone: "error", text: t.linesInvalid });
      return;
    }
    startTransition(async () => {
      const result = await saveStandardLines(payload);
      setMessage(
        result.ok ? { tone: "success", text: t.linesSaved } : { tone: "error", text: result.error },
      );
      if (result.ok) await queryClient.invalidateQueries({ queryKey: QUOTE_SETTINGS_KEY });
    });
  }

  return (
    <Card className="flex flex-col gap-4">
      <CardTitle title={t.linesTitle} description={t.linesText} />
      {lines.length > 0 && (
        <ul className="flex flex-col divide-y divide-border rounded-input border border-border">
          {lines.map((line) => (
            <li key={line.key} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
              <input
                type="checkbox"
                checked={line.active}
                onChange={(e) => update(line.key, { active: e.currentTarget.checked })}
                aria-label={t.lineActive(line.designation || t.lineDesignation)}
                className="size-4.5 accent-primary"
              />
              <input
                value={line.designation}
                maxLength={200}
                onChange={(e) => update(line.key, { designation: e.currentTarget.value })}
                aria-label={t.lineDesignation}
                placeholder={t.lineDesignation}
                className={`${inputClasses} min-w-0 flex-1 basis-48`}
              />
              <span className="flex items-center gap-1.5">
                <input
                  value={line.price}
                  inputMode="decimal"
                  onChange={(e) => update(line.key, { price: e.currentTarget.value })}
                  aria-label={t.linePrice}
                  placeholder="0,00"
                  className={`${inputClasses} w-28 text-right tabular-nums`}
                />
                <span className="text-sm text-muted-foreground">€</span>
              </span>
              <button
                type="button"
                onClick={() => setLines((current) => current.filter((l) => l.key !== line.key))}
                aria-label={t.lineRemove(line.designation || t.lineDesignation)}
                className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {lines.length < MAX_LINES ? (
        <button
          type="button"
          onClick={add}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-input border-[1.5px] border-dashed border-border-strong text-[0.9375rem] font-semibold text-primary-strong hover:bg-background"
        >
          <Plus aria-hidden="true" className="size-4" />
          {t.addLine}
        </button>
      ) : (
        <p className="text-sm text-muted-foreground">{t.max}</p>
      )}
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <Button type="button" onClick={save} disabled={pending} block={false} className="self-start">
        {t.saveLines}
      </Button>
    </Card>
  );
}

const TABS = ["brouillon", "chiffrage", "presentation"] as const;
type Tab = (typeof TABS)[number];

/**
 * « Mes réglages de devis » (F-235, ADR 0433 ; onglets du lot 95, F-236, ADR 0434) : brouillon
 * automatique, chiffrage, présentation du devis.
 */
export function QuoteSettings({ view }: { view: QuoteSettingsView }) {
  const id = useId();
  const [tab, setTab] = useState<Tab>("brouillon");
  return (
    <div className="flex flex-col gap-5">
      <div
        role="tablist"
        aria-label={t.tabsLabel}
        className="grid grid-cols-3 gap-1 self-start rounded-pill border border-border bg-surface p-1 max-sm:w-full"
      >
        {TABS.map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            id={`${id}-${value}`}
            aria-selected={tab === value}
            aria-controls={`${id}-panneau`}
            onClick={() => setTab(value)}
            className="min-h-10 rounded-pill px-4 text-sm font-medium whitespace-nowrap hover:bg-background aria-selected:bg-foreground aria-selected:font-semibold aria-selected:text-surface max-sm:px-2 max-sm:text-[0.8125rem] max-sm:whitespace-normal"
          >
            {t.tabs[value]}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panneau`} aria-labelledby={`${id}-${tab}`}>
        {tab === "brouillon" && (
          <div className="flex max-w-3xl min-w-0 flex-col gap-5">
            <AutoDraftSwitch allowed={view.allowed} initial={view.autoDraft} />
            <Card className="flex flex-col gap-4">
              <CardTitle title={t.orderTitle} />
              <ol className="flex flex-col gap-3">
                {t.order.map((step, i) => (
                  <li key={step.title} className="flex items-start gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary-strong">
                      {i + 1}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="font-semibold">{step.title}</span>
                      <span className="text-sm text-muted-foreground">
                        {"text" in step ? step.text : t.works(view.works)}
                      </span>
                    </span>
                    {i === 0 ? (
                      <Link
                        href={"/pro/bibliotheque" as Route}
                        className="shrink-0 rounded-chip bg-primary-soft px-2 py-0.5 text-xs font-bold text-primary-strong hover:underline"
                      >
                        {step.chip}
                      </Link>
                    ) : (
                      <span
                        className={`shrink-0 rounded-chip px-2 py-0.5 text-xs font-bold ${
                          i === 3
                            ? "bg-danger-soft text-danger"
                            : "bg-primary-soft text-primary-strong"
                        }`}
                      >
                        {step.chip}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </Card>
            <StandardLines initial={view.standard} />
          </div>
        )}
        {tab === "chiffrage" && (
          <div className="max-w-xl">
            <LibrarySettingsForm
              hourCostCents={view.settings.hourCostCents}
              hourPriceCents={view.settings.hourPriceCents}
              coef={view.settings.coef}
              alertBp={view.settings.alertBp}
            />
          </div>
        )}
        {tab === "presentation" && (
          <div className="flex flex-col gap-5">
            <QuotePresentation initial={view.presentation} />
            <QuoteRemindersCard initial={view.reminders} />
          </div>
        )}
      </div>
    </div>
  );
}
