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
import { ArrowDown, ArrowUp, Check, GripVertical } from "lucide-react";
import { type DragEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { MoreMenu } from "@/components/more-menu";
import { fr } from "@/i18n/fr";
import { type LineCost, LineChip, money, quantityText, unitText, vatLabel } from "./quote-ui";

const t = fr.pro.quote;
const td = fr.pro.quoteDraft;
const te = t.elite;

const iconButton =
  "inline-flex size-10 items-center justify-center rounded-full text-subtle-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-30 disabled:hover:bg-transparent";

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
      size={Math.max(1, (draft ?? (shown || placeholder || "")).length)}
      className={`relative z-10 field-sizing-content min-h-7 max-w-36 rounded-md border bg-transparent px-1 tabular-nums transition-colors outline-none pointer-coarse:min-h-9 pointer-coarse:text-base ${
        wrong
          ? "border-danger bg-danger-soft ring-4 ring-danger/15"
          : missing
            ? "border-danger/50 bg-danger-soft px-2 placeholder:font-semibold placeholder:text-danger hover:border-danger"
            : "border-transparent hover:border-border-strong hover:bg-surface"
      } focus:border-primary focus:bg-surface focus:text-foreground focus:ring-4 focus:ring-primary/15`}
    />
  );
}

/** Mêmes limites que le formulaire : au-delà, la case reste en rouge. */
const within = (quantityMilli: number, unitPriceHtCents: number) =>
  quantityMilli <= QUOTE_LIMITS.maxQuantityMilli &&
  unitPriceHtCents <= QUOTE_LIMITS.maxUnitPriceCents &&
  lineTotalHtCents(quantityMilli, unitPriceHtCents) <= QUOTE_LIMITS.maxLineTotalCents;

/**
 * Ligne du devis (F-377, F-454) : la désignation, le calcul dessous (« 5 h × 55,00 € HT »), le
 * montant à droite. Toucher la ligne l'ouvre ; dans une carte large, la quantité et le prix se
 * corrigent sur place, la poignée la déplace et « … » la duplique, la monte ou la supprime. Une
 * pastille n'apparaît que si elle demande quelque chose.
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

  const place = [
    ...(onMoveUp ? [{ kind: "action" as const, label: te.up, onSelect: onMoveUp }] : []),
    ...(onMoveDown ? [{ kind: "action" as const, label: te.down, onSelect: onMoveDown }] : []),
  ];

  return (
    <div className="relative flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-background/60 sm:px-5 @2xl:gap-3.5 @2xl:pr-3">
      <span
        draggable
        onDragStart={startDrag}
        onDragEnd={onDragEnd}
        title={te.drag(designation)}
        className="relative z-10 -my-3.5 -ml-2 hidden w-6 shrink-0 cursor-grab items-center justify-center self-stretch text-border-strong hover:text-muted-foreground active:cursor-grabbing @2xl:pointer-fine:flex"
      >
        <GripVertical aria-hidden="true" className="size-5" />
      </span>

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <button
          type="button"
          onClick={onOpen}
          disabled={arranging}
          data-line-open=""
          aria-label={t.edit(designation)}
          className={`self-start text-left leading-snug font-semibold wrap-anywhere before:absolute before:inset-0 focus-visible:outline-none focus-visible:before:rounded-lg focus-visible:before:ring-4 focus-visible:before:ring-primary/25 ${line.isOption ? "text-label" : ""}`}
        >
          {designation}
        </button>
        {line.description && (
          <p className="line-clamp-2 text-sm whitespace-pre-line text-muted-foreground">
            {line.description}
          </p>
        )}
        <p className="text-[0.9375rem] text-muted-foreground @2xl:hidden">
          {estimated
            ? t.lineAmount(
                `${quantityText(line)} (${td.estimatedShort})`,
                money(line.unitPriceHtCents),
              )
            : t.lineAmount(quantityText(line), money(line.unitPriceHtCents))}
        </p>
        <div className="-ml-[5px] hidden items-center text-[0.9375rem] text-muted-foreground @2xl:flex">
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
          />
          <span className="max-w-40 truncate">{unitText(line)}</span>
          <span aria-hidden="true" className="ml-1.5">
            ×
          </span>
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
          />
          <span className={blocking ? "ml-1" : ""}>{t.ht}</span>
        </div>
        {chips && (
          <div className="flex flex-wrap gap-1.5 pt-1.5">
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

      <p
        className={`shrink-0 text-right font-display text-[1.0625rem] font-bold whitespace-nowrap tabular-nums @2xl:text-xl ${line.isOption || blocking ? "text-muted-foreground" : ""}`}
      >
        {line.isOption ? `(${total})` : total}
        <span className="sr-only"> {assujettiTva ? t.ttc : t.ht}</span>
      </p>

      {arranging ? (
        <div className="relative z-10 -mr-1.5 flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onMoveUp}
            disabled={!onMoveUp}
            aria-label={te.moveUp(designation)}
            className={`${iconButton} bg-background text-foreground`}
          >
            <ArrowUp aria-hidden="true" className="size-4" />
          </button>
          <button
            type="button"
            onClick={onMoveDown}
            disabled={!onMoveDown}
            aria-label={te.moveDown(designation)}
            className={`${iconButton} bg-background text-foreground`}
          >
            <ArrowDown aria-hidden="true" className="size-4" />
          </button>
        </div>
      ) : (
        <div className="relative z-10 hidden shrink-0 items-center has-aria-expanded:z-20 @2xl:flex">
          {toReview && !blocking && (
            <button
              type="button"
              onClick={onValidate}
              aria-label={t.validateLine(designation)}
              title={t.validate}
              className={`${iconButton} bg-success-soft text-success hover:bg-success hover:text-surface`}
            >
              <Check aria-hidden="true" className="size-4" strokeWidth={2.6} />
            </button>
          )}
          <MoreMenu
            label={t.lineMenu(designation)}
            compact
            anchored
            items={[
              { kind: "action", label: t.duplicate, onSelect: onDuplicate },
              ...place,
              { kind: "action", label: t.removeConfirm, onSelect: onDelete, danger: true },
            ]}
          />
        </div>
      )}
    </div>
  );
}
