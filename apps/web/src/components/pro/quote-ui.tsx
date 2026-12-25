"use client";

import { type LineOrigin, type QuoteUnit, QUOTE_UNITS, formatQuantity } from "@menao/core";
import type { QuoteLineInput } from "@menao/validation";
import type { LucideIcon } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { fr } from "@/i18n/fr";

/** Petites briques communes à l'éditeur de devis, à l'avenant et à la facture libre (F-377). */
const t = fr.pro.quote;
const td = fr.pro.quoteDraft;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

export const money = (cents: number) => euros.format(cents / 100);
export const vatLabel = (bp: number) => `${(bp / 100).toLocaleString("fr-FR")}\u00a0%`;

/**
 * Coût privé d'une ligne (bibliothèque d'ouvrages, ADR 0294) et origine d'une ligne du brouillon
 * préparé par MENAO (ADR 0433) : jamais montrés au client.
 */
export type LineCost = {
  unitCostCents: number | null;
  workId: string | null;
  origin?: LineOrigin | null;
};

/** Devis déjà envoyés, lus par les propositions et par « Mes articles ». */
export type PastLines = readonly { sentOn: string; lines: readonly QuoteLineInput[] }[];

export const knownUnit = (unit: string): unit is QuoteUnit =>
  (QUOTE_UNITS as readonly string[]).includes(unit);

/** « m² », « forfait », ou l'unité libre de l'artisan (« le lot »). */
export const unitText = (line: { unit: string; unitLabel?: string | undefined }) =>
  line.unitLabel || (knownUnit(line.unit) ? t.unitsShort[line.unit] : line.unit);

/** « 32 m² », « 1 forfait ». */
export const quantityText = (
  line: Pick<QuoteLineInput, "quantityMilli" | "unit"> & { unitLabel?: string | undefined },
) => `${formatQuantity(line.quantityMilli)}\u00a0${unitText(line)}`;

/** Choix en pastilles (type, TVA, sens d'un avenant). */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-pill bg-background p-1">
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="min-h-9 flex-1 rounded-pill px-3 text-[0.8125rem] font-medium whitespace-nowrap text-muted-foreground hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none aria-pressed:bg-surface aria-pressed:font-semibold aria-pressed:text-primary-strong aria-pressed:shadow-card"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Raccourci pour créer des lignes : dictée, Manon, articles, modèles. */
export function QuickTile({
  icon: Icon,
  title,
  hint,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  /** Montré tant que le devis est vide : ensuite, le nom suffit. */
  hint: string | null;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-15 w-full items-center gap-3 rounded-card border border-border bg-surface px-3 py-2.5 text-left shadow-card transition-colors hover:border-primary/40 hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-strong">
        <Icon aria-hidden="true" className="size-[1.125rem]" />
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-[0.9375rem] leading-tight font-semibold">{title}</span>
        {hint && (
          <span className="hidden text-[0.8125rem] leading-snug text-muted-foreground first-letter:uppercase sm:block">
            {hint}
          </span>
        )}
      </span>
    </button>
  );
}

/** Où le prix et la quantité d'une ligne ont été pris (brouillon de MENAO, ADR 0433). */
export function LineOriginNote({ line, origin }: { line: QuoteLineInput; origin: LineOrigin }) {
  const unit = t.unitsShort[line.unit];
  const price = td.pricePer(money(line.unitPriceHtCents), td.perUnit[line.unit] ?? unit);
  return (
    <ul
      aria-label={td.originShow}
      className="flex flex-col gap-1.5 rounded-input bg-primary-softer px-3.5 py-3 text-sm text-label"
    >
      {origin.extract && <li>{td.originRequest(origin.extract)}</li>}
      {origin.estimated && (
        <li>
          {td.originQuantity(
            `${formatQuantity(line.quantityMilli)}\u00a0${unit}`,
            origin.quantityNote,
          )}
        </li>
      )}
      <li>
        {origin.source === "a_chiffrer" || line.unitPriceHtCents === 0
          ? td.originNoPrice
          : td.originPrice[origin.source](origin.priceRef ?? line.designation, price)}
      </li>
    </ul>
  );
}

/** Pastille d'une ligne : seulement quand elle demande quelque chose. */
export function LineChip({
  tone,
  dot = false,
  children,
}: {
  tone: "warning" | "danger" | "primary" | "violet";
  dot?: boolean;
  children: ReactNode;
}) {
  const tones = {
    warning: "bg-warning-soft text-warning",
    danger: "bg-danger-soft text-danger",
    primary: "bg-primary-soft text-primary-strong",
    violet: "bg-violet-soft text-violet",
  } as const;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-chip px-2 py-0.5 text-xs font-bold ${tones[tone]}`}
    >
      {dot && <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

/** Message court en bas de l'écran : ce qui vient de se passer, et « Annuler » si c'est possible. */
export type QuoteNotice = { id: number; text: string; undo?: () => void };

const NOTICE_MS = 6000;

/**
 * Un seul message à la fois, qui s'efface tout seul (F-377) : la page ne bouge plus sous la souris
 * comme avec un bandeau au-dessus des lignes.
 */
export function QuoteToast({
  notice,
  onClose,
  inside = false,
}: {
  notice: QuoteNotice | null;
  onClose: () => void;
  /** Dans le bas d'un tiroir (`DrawerFooter`) : juste au-dessus, pas au milieu de la page. */
  inside?: boolean;
}) {
  const id = notice?.id;
  useEffect(() => {
    if (id === undefined) return;
    const timer = window.setTimeout(onClose, NOTICE_MS);
    return () => window.clearTimeout(timer);
    // Seul un nouveau message relance le délai.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return (
    <div
      aria-live="polite"
      className={`pointer-events-none z-40 flex justify-center px-4 ${
        inside
          ? "absolute inset-x-0 bottom-full pb-3"
          : "fixed inset-x-0 bottom-[calc(7rem+env(safe-area-inset-bottom))] min-[83rem]:bottom-6"
      }`}
    >
      {notice && (
        <p
          key={notice.id}
          className="pointer-events-auto flex max-w-xl items-center gap-4 rounded-card bg-foreground px-4 py-3 text-sm font-medium text-surface shadow-raised animate-menao-fade-up"
        >
          <span className="min-w-0">{notice.text}</span>
          {notice.undo && (
            <button
              type="button"
              onClick={() => {
                notice.undo?.();
                onClose();
              }}
              className="shrink-0 rounded-md font-bold text-primary-soft hover:underline focus-visible:ring-4 focus-visible:ring-primary/40 focus-visible:outline-none"
            >
              {t.undo}
            </button>
          )}
        </p>
      )}
    </div>
  );
}
