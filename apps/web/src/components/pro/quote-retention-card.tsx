"use client";

import {
  RETENTION_DEFAULT_PERCENT,
  RETENTION_MAX_PERCENT,
  RETENTION_MIN_PERCENT,
  type QuoteRetention,
  retentionOf,
} from "@menao/core";
import { ShieldCheck, X } from "lucide-react";
import { useId, useState } from "react";
import { inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";

/**
 * « Retenue de garantie » de l'éditeur de devis (lot 114, F-299 ; F-390 : ouverte par un lien,
 * comme la remise et la note) : retenue sur les factures (1 à 5 %, proposée à 5 %) ou remplacée par
 * une caution bancaire. Le montant affiché vient de @menao/core ; la base refait le calcul sur
 * chaque facture.
 */
const t = fr.pro.quote.retention;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

export function RetentionFields({
  retention,
  totalTtcCents,
  onChange,
}: {
  retention: NonNullable<QuoteRetention>;
  totalTtcCents: number;
  onChange: (retention: QuoteRetention) => void;
}) {
  const id = useId();
  const [percent, setPercent] = useState(
    String(retention.mode === "retenue" ? retention.percent : RETENTION_DEFAULT_PERCENT),
  );
  const valid = (value: string) => {
    const n = Number(value);
    return Number.isInteger(n) && n >= RETENTION_MIN_PERCENT && n <= RETENTION_MAX_PERCENT
      ? n
      : null;
  };

  function choose(mode: "retenue" | "caution") {
    onChange(
      mode === "caution"
        ? { mode }
        : { mode, percent: valid(percent) ?? RETENTION_DEFAULT_PERCENT },
    );
  }

  const radio = (mode: "retenue" | "caution", title: string, hint: string) => {
    const checked = retention.mode === mode;
    return (
      <label
        className={`flex cursor-pointer items-start gap-2.5 rounded-input px-3 py-2.5 text-[0.875rem] ${
          checked ? "border-2 border-primary bg-primary-soft" : "border border-border"
        }`}
      >
        <input
          type="radio"
          name={`${id}-mode`}
          checked={checked}
          onChange={() => choose(mode)}
          className="mt-0.5 size-[1.125rem] flex-none accent-primary"
        />
        <span className="flex flex-col">
          <b className="font-semibold">{title}</b>
          <span className="text-label">{hint}</span>
        </span>
      </label>
    );
  };

  return (
    <section aria-label={t.title} className="flex flex-col gap-3 border-t border-border pt-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <ShieldCheck aria-hidden="true" className="size-4 text-primary-strong" />
            {t.title}
          </h2>
          <p className="text-[0.8125rem] text-label">{t.hint}</p>
        </div>
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label={t.remove}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      <div role="radiogroup" aria-label={t.title} className="flex flex-col gap-3">
        {radio("retenue", t.onInvoices, t.onInvoicesHint)}
        {retention.mode === "retenue" && (
          <div className="flex items-center gap-2.5 pl-7">
            <div className="relative w-20">
              <label htmlFor={`${id}-percent`} className="sr-only">
                {t.percent}
              </label>
              <input
                id={`${id}-percent`}
                type="number"
                inputMode="numeric"
                min={RETENTION_MIN_PERCENT}
                max={RETENTION_MAX_PERCENT}
                step={1}
                value={percent}
                onChange={(e) => {
                  setPercent(e.target.value);
                  const n = valid(e.target.value);
                  if (n !== null) onChange({ mode: "retenue", percent: n });
                }}
                aria-invalid={valid(percent) === null || undefined}
                className={`${inputClasses} min-h-9 pr-8 font-bold`}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground"
              >
                %
              </span>
            </div>
            <span className="text-[0.8125rem] text-muted-foreground">{t.percentMax}</span>
          </div>
        )}
        {radio("caution", t.caution, t.cautionHint)}
      </div>
      {retention.mode === "retenue" && (
        <dl className="flex flex-col gap-1.5 border-t border-border pt-2 text-[0.875rem]">
          <div className="flex justify-between gap-3">
            <dt className="text-label">{t.amount}</dt>
            <dd className="font-bold tabular-nums">
              {euros.format(retentionOf(totalTtcCents, retention.percent) / 100)}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-label">{t.release}</dt>
            <dd>{t.releaseWhen}</dd>
          </div>
        </dl>
      )}
    </section>
  );
}
