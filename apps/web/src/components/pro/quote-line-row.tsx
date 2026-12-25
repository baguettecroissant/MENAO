"use client";

import {
  QUOTE_LIMITS,
  belowMarginAlert,
  formatEurosInput,
  formatQuantity,
  formatRateBp,
  isBlockingDraftLine,
  lineCostCents,
  lineTotalHtCents,
  lineTtcCents,
  markupRateBp,
  parseEuros,
  parseQuantity,
} from "@menao/core";
import type { QuoteLineInput } from "@menao/validation";
import { ArrowDown, ArrowUp, Check, Copy, GripVertical, Trash2 } from "lucide-react";
import { type DragEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { fr } from "@/i18n/fr";
import { type LineCost, LineChip, money, quantityText, unitText, vatLabel } from "./quote-ui";

const t = fr.pro.quote;
const td = fr.pro.quoteDraft;
const te = t.elite;

/** Colonnes du tableau, les mêmes pour l'en-tête et chaque ligne ; au doigt, sans les icônes. */
const COLUMNS =
  "@2xl:grid-cols-[minmax(0,1fr)_7rem_6.5rem_6.25rem] @2xl:pointer-fine:grid-cols-[minmax(0,1fr)_7rem_6.5rem_6.25rem_4.25rem]";
const COLUMNS_ARRANGING = "@2xl:grid-cols-[minmax(0,1fr)_7rem_6.5rem_6.25rem_5.25rem]";
const iconButton =
  "inline-flex size-8 items-center justify-center rounded-full text-subtle-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-30 disabled:hover:bg-transparent";

/** En-tête des colonnes : le « HT » et le « TTC » ne se répètent plus à chaque ligne. */
export function QuoteLinesHead({
  assujettiTva,
  arranging,
}: {
  assujettiTva: boolean;
  arranging: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className={`hidden gap-x-3 border-y border-border bg-background px-5 py-2 text-xs font-semibold text-muted-foreground @2xl:grid ${arranging ? COLUMNS_ARRANGING : COLUMNS}`}
    >
      <span>{t.designation}</span>
      <span className="text-right">{t.quantity}</span>
      <span className="text-right">{t.unitPrice}</span>
      <span className="text-right">{assujettiTva ? t.totalTtc : t.totalHt}</span>
    </div>
  );
}

/**
 * Case modifiable sur place, comme dans un tableur (F-377) : tout est sélectionné en entrant,
 * Entrée ou les flèches enregistrent et changent de ligne, Échap rend la valeur d'avant. Une valeur
 * incomprise reste en rouge ; quitter la case sans la corriger ne change rien.
 */
function Cell({
  column,
  label,
  value,
  shown,
  placeholder,
  parse,
  onCommit,
  className = "",
}: {
  column: "quantity" | "price";
  label: string;
  /** Texte à modifier : « 22,00 ». */
  value: string;
  /** Texte au repos : « 22,00 € ». */
  shown: string;
  placeholder?: string;
  parse: (text: string) => number | null;
  onCommit: (value: number) => void;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const cancelled = useRef(false);
  const editing = draft !== null;
  const changed = draft !== null && draft.trim() !== value;
  const missing = !editing && shown === "";

  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    const { key, currentTarget: cell } = event;
    if (key === "Escape") {
      cancelled.current = true;
      cell.blur();
      return;
    }
    if (key !== "Enter" && key !== "ArrowDown" && key !== "ArrowUp") return;
    event.preventDefault();
    if (changed && parse(draft) === null) {
      setWrong(true);
      return;
    }
    const cells = [
      ...(cell.closest("ul")?.querySelectorAll<HTMLElement>(`[data-cell="${column}"]`) ?? []),
    ];
    const next = cells[cells.indexOf(cell) + (key === "ArrowUp" ? -1 : 1)];
    if (next) next.focus();
    else if (key === "Enter") cell.blur();
  }

  return (
    <input
      ref={input}
      data-cell={column}
      aria-label={label}
      aria-invalid={wrong || undefined}
      value={draft ?? shown}
      placeholder={placeholder}
      inputMode="decimal"
      autoComplete="off"
      onMouseDown={(event) => {
        // Premier clic : la case s'ouvre tout entière sélectionnée, sans que le clic la désélectionne.
        if (document.activeElement === event.currentTarget) return;
        event.preventDefault();
        event.currentTarget.focus();
      }}
      onFocus={() => setDraft(value)}
      onChange={(event) => {
        setDraft(event.target.value);
        setWrong(false);
      }}
      onBlur={() => {
        const next = changed && !cancelled.current ? parse(draft) : null;
        cancelled.current = false;
        setDraft(null);
        setWrong(false);
        if (next !== null) onCommit(next);
      }}
      onKeyDown={onKeyDown}
      className={`min-h-9 min-w-0 rounded-lg border bg-transparent px-2 text-right text-[0.9375rem] tabular-nums transition-colors outline-none pointer-coarse:text-base ${
        wrong
          ? "border-danger bg-danger-soft ring-4 ring-danger/15"
          : missing
            ? "border-danger/50 bg-danger-soft placeholder:font-semibold placeholder:text-danger hover:border-danger"
            : "border-transparent group-hover/line:border-border hover:border-border-strong"
      } focus:border-primary focus:bg-surface focus:ring-4 focus:ring-primary/15 ${className}`}
    />
  );
}

/** Mêmes limites que le formulaire : au-delà, la case reste en rouge. */
const within = (quantityMilli: number, unitPriceHtCents: number) =>
  quantityMilli <= QUOTE_LIMITS.maxQuantityMilli &&
  unitPriceHtCents <= QUOTE_LIMITS.maxUnitPriceCents &&
  lineTotalHtCents(quantityMilli, unitPriceHtCents) <= QUOTE_LIMITS.maxLineTotalCents;

/**
 * Ligne du devis (F-377). Dans une carte large, une rangée de tableau : la désignation ouvre la
 * ligne, la quantité et le prix se corrigent sur place. Sur téléphone, toute la rangée ouvre la
 * ligne. Une pastille n'apparaît que si elle demande quelque chose.
 */
export function QuoteLineRow({
  line,
  toReview,
  assujettiTva,
  otherVat,
  marginAlertBp,
  arranging,
  onOpen,
  onQuantity,
  onPrice,
  onValidate,
  onDuplicate,
  onDelete,
  onMoveUp,
  onMoveDown,
  onDragStart,
  onDragEnd,
}: {
  line: QuoteLineInput & Partial<LineCost>;
  /** Ligne proposée, pas encore relue. */
  toReview: boolean;
  assujettiTva: boolean;
  /** Taux différent de la TVA du devis (F-236) : affiché sur la ligne. */
  otherVat: boolean;
  /** Seuil d'alerte de l'entreprise ; undefined : marge masquée. */
  marginAlertBp: number | null | undefined;
  /** « Ranger » : les flèches remplacent les autres gestes. */
  arranging: boolean;
  onOpen: () => void;
  onQuantity: (milli: number) => void;
  onPrice: (cents: number) => void;
  onValidate: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMoveUp?: (() => void) | undefined;
  onMoveDown?: (() => void) | undefined;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const { designation, origin } = line;
  const blocking = isBlockingDraftLine(line);
  const cost = lineCostCents(line.unitCostCents ?? null, line.quantityMilli);
  const rate =
    marginAlertBp === undefined || cost === null
      ? null
      : markupRateBp(lineTotalHtCents(line.quantityMilli, line.unitPriceHtCents), cost);
  const loss = rate !== null && rate < 0;
  const low = rate !== null && !loss && belowMarginAlert(rate, marginAlertBp ?? null);
  const estimated = toReview && Boolean(origin?.estimated);
  // Pas encore de prix : pas encore de total, plutôt qu'un « 0,00 € ».
  const total = blocking ? t.none : money(lineTtcCents(line));
  const chips = line.isOption || otherVat || toReview || loss || low;

  function startDrag(event: DragEvent<HTMLElement>) {
    const row = event.currentTarget.closest("li");
    event.dataTransfer.effectAllowed = "move";
    // Toute la ligne suit la souris, pas seulement la poignée.
    if (row) event.dataTransfer.setDragImage(row, 16, 24);
    onDragStart();
  }

  return (
    <div
      className={`group/line relative grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 px-4 py-3.5 transition-colors hover:bg-background/60 sm:px-5 @2xl:py-2 ${arranging ? `${COLUMNS_ARRANGING} pr-24 @2xl:pr-5` : COLUMNS}`}
    >
      <span
        draggable
        onDragStart={startDrag}
        onDragEnd={onDragEnd}
        title={te.drag(designation)}
        className={`absolute inset-y-0 left-0 hidden w-5 cursor-grab items-center justify-center text-subtle-foreground hover:text-foreground active:cursor-grabbing @2xl:pointer-fine:flex ${arranging ? "" : "opacity-0 group-hover/line:opacity-100"}`}
      >
        <GripVertical aria-hidden="true" className="size-4" />
      </span>

      <div className="col-span-2 min-w-0 @2xl:relative @2xl:col-span-1">
        <button
          type="button"
          onClick={onOpen}
          disabled={arranging}
          data-line-open=""
          aria-label={t.edit(designation)}
          className={`block rounded-md text-left text-base leading-snug font-semibold wrap-anywhere before:absolute before:inset-0 focus-visible:outline-none focus-visible:before:rounded-lg focus-visible:before:ring-4 focus-visible:before:ring-primary/25 enabled:hover:text-primary-strong @2xl:text-[0.9375rem] ${line.isOption ? "text-label" : ""}`}
        >
          {designation}
        </button>
        {line.description && (
          <p className="mt-0.5 line-clamp-3 text-sm whitespace-pre-line text-muted-foreground">
            {line.description}
          </p>
        )}
      </div>

      <p className="text-sm text-label @2xl:hidden">
        {estimated
          ? t.lineAmount(
              `${quantityText(line)} (${td.estimatedShort})`,
              money(line.unitPriceHtCents),
            )
          : t.lineAmount(quantityText(line), money(line.unitPriceHtCents))}
      </p>

      <div className="hidden min-w-0 items-baseline justify-end gap-1 @2xl:flex">
        <Cell
          column="quantity"
          label={t.articles.quantity(designation)}
          value={formatQuantity(line.quantityMilli)}
          shown={formatQuantity(line.quantityMilli)}
          parse={(text) => {
            const milli = parseQuantity(text);
            return milli !== null && within(milli, line.unitPriceHtCents) ? milli : null;
          }}
          onCommit={onQuantity}
          className="w-16 flex-1"
        />
        <span
          title={unitText(line)}
          className={`max-w-14 shrink-0 truncate text-[0.8125rem] text-muted-foreground ${unitText(line).length < 3 ? "w-5" : ""}`}
        >
          {unitText(line)}
        </span>
      </div>
      <div className="hidden min-w-0 @2xl:block">
        <Cell
          column="price"
          label={t.priceOf(designation)}
          value={blocking ? "" : formatEurosInput(line.unitPriceHtCents)}
          shown={blocking ? "" : money(line.unitPriceHtCents)}
          placeholder={td.sources.a_chiffrer}
          parse={(text) => {
            const cents = parseEuros(text);
            return cents !== null && within(line.quantityMilli, cents) ? cents : null;
          }}
          onCommit={onPrice}
          className="w-full"
        />
      </div>

      <p
        className={`text-right font-semibold whitespace-nowrap tabular-nums @2xl:text-[0.9375rem] ${line.isOption || blocking ? "text-muted-foreground" : ""}`}
      >
        {line.isOption ? `(${total})` : total}
        <span className="sr-only"> {assujettiTva ? t.ttc : t.ht}</span>
      </p>

      {arranging ? (
        <div className="absolute inset-y-0 right-3 flex items-center gap-1 @2xl:static @2xl:mt-0.5 @2xl:justify-end @2xl:gap-0.5 @2xl:self-start">
          <button
            type="button"
            onClick={onMoveUp}
            disabled={!onMoveUp}
            aria-label={te.moveUp(designation)}
            className={`${iconButton} pointer-coarse:size-10 pointer-coarse:text-foreground @max-2xl:size-10 @max-2xl:bg-background @max-2xl:text-foreground`}
          >
            <ArrowUp aria-hidden="true" className="size-4" />
          </button>
          <button
            type="button"
            onClick={onMoveDown}
            disabled={!onMoveDown}
            aria-label={te.moveDown(designation)}
            className={`${iconButton} pointer-coarse:size-10 pointer-coarse:text-foreground @max-2xl:size-10 @max-2xl:bg-background @max-2xl:text-foreground`}
          >
            <ArrowDown aria-hidden="true" className="size-4" />
          </button>
        </div>
      ) : (
        <div className="mt-0.5 hidden justify-end gap-0.5 self-start @2xl:pointer-fine:flex">
          {toReview && !blocking ? (
            <button
              type="button"
              onClick={onValidate}
              aria-label={t.validateLine(designation)}
              title={t.validate}
              className={`${iconButton} bg-success-soft text-success hover:bg-success hover:text-surface`}
            >
              <Check aria-hidden="true" className="size-4" strokeWidth={2.6} />
            </button>
          ) : (
            <button
              type="button"
              onClick={onDuplicate}
              aria-label={t.duplicateLine(designation)}
              title={t.duplicate}
              className={iconButton}
            >
              <Copy aria-hidden="true" className="size-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onDelete}
            aria-label={t.remove(designation)}
            title={t.removeConfirm}
            className={`${iconButton} hover:bg-danger-soft hover:text-danger focus-visible:ring-danger/20`}
          >
            <Trash2 aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}

      {chips && (
        <div className="col-span-2 flex flex-wrap gap-1.5 pt-0.5 @2xl:col-span-full @2xl:pb-1">
          {line.isOption && <LineChip tone="violet">{te.optionBadge}</LineChip>}
          {blocking && (
            <span className="contents @2xl:hidden">
              <LineChip tone="danger">{td.sources.a_chiffrer}</LineChip>
            </span>
          )}
          {toReview && !blocking && (
            <LineChip tone="warning" dot>
              {t.toReview}
            </LineChip>
          )}
          {toReview && origin && origin.source !== "a_chiffrer" && (
            <LineChip tone="primary">{td.sources[origin.source]}</LineChip>
          )}
          {estimated && (
            <span className="hidden @2xl:contents">
              <LineChip tone="warning">
                {t.quantity} {td.estimatedShort}
              </LineChip>
            </span>
          )}
          {otherVat && (
            <LineChip tone="violet">
              {t.vat} {vatLabel(line.vatRateBp)}
              <span className="sr-only"> : {t.quoteVat.lineOther}</span>
            </LineChip>
          )}
          {loss && <LineChip tone="danger">{t.library.loss}</LineChip>}
          {low && rate !== null && (
            <LineChip tone="warning">{t.library.lineMargin(formatRateBp(rate))}</LineChip>
          )}
        </div>
      )}
    </div>
  );
}
