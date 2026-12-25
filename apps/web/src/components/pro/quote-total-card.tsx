"use client";

import { type quoteTotals, formatPercentBp } from "@menao/core";
import { ArrowRight, CircleAlert, Save } from "lucide-react";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { QuoteTerms } from "./quote-editor-elite";
import { money, vatLabel } from "./quote-ui";

const t = fr.pro.quote;
const te = t.elite;

const row = "flex justify-between gap-3 border-t border-border py-2 text-[0.9375rem]";

/**
 * Total du devis et ses deux boutons : à droite des lignes sur un écran large, en barre collée en
 * bas de l'écran sinon (un seul bloc, déplacé en CSS). Une erreur d'enregistrement s'affiche ici,
 * toujours sous les yeux.
 */
export function QuoteTotalCard({
  totals,
  withOptions,
  terms,
  empty,
  assujettiTva,
  blocking,
  error,
  unsaved,
  failed,
  saving,
  generating,
  tucked,
  onSave,
  onGenerate,
  onPrice,
}: {
  totals: ReturnType<typeof quoteTotals>;
  /** Total si le client prend toutes les options ; null : aucune option. */
  withOptions: ReturnType<typeof quoteTotals> | null;
  terms: QuoteTerms;
  /** Aucune ligne encore. */
  empty: boolean;
  assujettiTva: boolean;
  /** Lignes à 0 € qui retiennent l'envoi. */
  blocking: number;
  error: string | null;
  unsaved: boolean;
  /** L'enregistrement automatique a échoué : à refaire à la main. */
  failed: boolean;
  saving: boolean;
  generating: boolean;
  /** Une ligne est ouverte : la barre du bas lui laisse la place. */
  tucked: boolean;
  onSave: () => void;
  onGenerate: () => void;
  /** Ouvre la première ligne à chiffrer. */
  onPrice: () => void;
}) {
  const label = assujettiTva ? t.totalTtc : t.totalHt;
  return (
    <aside
      aria-label={label}
      className={`sticky bottom-0 z-20 order-last -mx-4 mt-auto border-t border-border bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10 @5xl/page:static @5xl/page:order-none @5xl/page:mx-0 @5xl/page:mt-0 @5xl/page:flex @5xl/page:flex-col @5xl/page:gap-4 @5xl/page:rounded-card @5xl/page:border @5xl/page:bg-surface @5xl/page:p-5 @5xl/page:shadow-card @5xl/page:backdrop-blur-none ${tucked ? "@max-5xl/page:hidden" : ""}`}
    >
      {error && (
        <div className="mb-3 @5xl/page:mb-0">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      <div className="flex items-center gap-4 @5xl/page:flex-col @5xl/page:items-stretch @5xl/page:gap-3">
        <div className="flex min-w-0 flex-1 flex-col @5xl/page:gap-3">
          <dl className="flex flex-col @5xl/page:gap-1">
            <dt className="text-[0.8125rem] text-muted-foreground @5xl/page:text-sm @5xl/page:font-semibold @5xl/page:text-label">
              {label}
            </dt>
            <dd className="font-display text-2xl leading-tight font-bold tracking-[-0.02em] whitespace-nowrap tabular-nums @5xl/page:text-[2.125rem] @5xl/page:leading-none @5xl/page:tracking-[-0.03em]">
              {empty ? t.none : money(totals.totalTtcCents)}
            </dd>
          </dl>
          <dl className="hidden flex-col @5xl/page:flex">
            {totals.discountHtCents > 0 && (
              <>
                <div className={row}>
                  <dt className="text-muted-foreground">{te.linesTotal}</dt>
                  <dd className="font-semibold tabular-nums">{money(totals.grossHtCents)}</dd>
                </div>
                <div className={`${row} text-primary-strong`}>
                  <dt>
                    {te.discountLine(
                      terms.discountPercentBp ? formatPercentBp(terms.discountPercentBp) : null,
                    )}
                  </dt>
                  <dd className="font-semibold tabular-nums">{money(-totals.discountHtCents)}</dd>
                </div>
              </>
            )}
            {assujettiTva && (
              <div className={row}>
                <dt className="text-muted-foreground">{t.totalHt}</dt>
                <dd className="font-semibold tabular-nums">
                  {empty ? t.none : money(totals.totalHtCents)}
                </dd>
              </div>
            )}
            {assujettiTva &&
              totals.vat.map((v) => (
                <div key={v.rateBp} className={row}>
                  <dt className="text-muted-foreground">
                    {t.vat} {vatLabel(v.rateBp)}
                  </dt>
                  <dd className="font-semibold tabular-nums">{money(v.tvaCents)}</dd>
                </div>
              ))}
            {withOptions && (
              <div className={`${row} text-[0.8125rem] text-violet`}>
                <dt>{te.withOptions}</dt>
                <dd className="font-semibold whitespace-nowrap tabular-nums">
                  {money(withOptions.totalTtcCents)} {assujettiTva ? t.ttc : t.ht}
                </dd>
              </div>
            )}
          </dl>
        </div>
        <div className="flex shrink-0 items-center gap-2 @5xl/page:flex-col @5xl/page:items-stretch">
          <button
            type="button"
            onClick={onSave}
            disabled={!unsaved || saving || generating}
            className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-pill border border-border-strong bg-surface px-3 text-sm font-semibold text-foreground hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:text-subtle-foreground disabled:hover:bg-surface sm:px-4 @5xl/page:order-last ${failed ? "" : "max-sm:hidden"}`}
          >
            <Save aria-hidden="true" className="size-4" />
            <span className="sr-only sm:not-sr-only">{t.save}</span>
          </button>
          <Button
            type="button"
            size="lg"
            block={false}
            className="@5xl/page:w-full"
            onClick={onGenerate}
            disabled={empty || blocking > 0 || generating}
          >
            {generating ? t.generating : t.generate}
          </Button>
        </div>
      </div>
      {blocking > 0 && (
        <button
          type="button"
          onClick={onPrice}
          className="mt-2 flex w-full items-start gap-2 rounded-input bg-danger-soft px-3 py-2 text-left text-[0.8125rem] text-danger transition-shadow hover:ring-2 hover:ring-danger/30 focus-visible:ring-4 focus-visible:ring-danger/25 focus-visible:outline-none @5xl/page:mt-0"
        >
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span className="flex-1">{fr.pro.quoteDraft.blocked(blocking)}</span>
          <ArrowRight aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        </button>
      )}
      {!assujettiTva && (
        <p className="hidden text-xs text-muted-foreground @5xl/page:block">{t.vatExempt}</p>
      )}
      <p className="hidden text-[0.8125rem] text-muted-foreground @5xl/page:block">
        {fr.pro.sheet.quick.nextSteps}
      </p>
    </aside>
  );
}
