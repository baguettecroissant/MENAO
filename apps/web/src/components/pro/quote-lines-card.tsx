"use client";

import { isBlockingDraftLine, quoteRows, quoteSections } from "@menao/core";
import type { QuoteLineInput } from "@menao/validation";
import { Check, ChevronDown, FileText, Undo2 } from "lucide-react";
import { type DragEvent, type ReactNode, useId, useState } from "react";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { SectionHeader } from "./quote-editor-elite";
import { QuoteLineRow } from "./quote-line-row";
import { type LineCost, money, vatLabel } from "./quote-ui";

const t = fr.pro.quote;
const td = fr.pro.quoteDraft;
const te = t.elite;

/** `generated` : ligne proposée (dictée, Manon, ancien devis), pas encore relue. */
export type EditorLine = QuoteLineInput & { key: string; generated?: boolean } & Partial<LineCost>;

/** Formulaire ouvert : une ligne du devis, ou une nouvelle, dans une partie ou en option. */
export type OpenedLine =
  { key: string; cost?: boolean } | { key: null; id: number; section: string; isOption: boolean };

/** Ligne encore « À vérifier » : proposée, ou préparée par MENAO, et pas relue. */
export const toReview = (l: EditorLine) =>
  Boolean(l.generated) || (l.origin ? !l.origin.verified : false);

/** Repères du retour au clavier, une fois le formulaire refermé. */
export const ADD_LINE_ID = "ajouter-une-ligne";
export const LINES_ID = "lignes-du-devis";
export const lineId = (key: string) => `ligne-${key}`;

const sectionOf = (line: { section?: string | undefined } | undefined) => line?.section?.trim();

/**
 * Lignes du devis (F-377, F-454) : une liste, dont on corrige la quantité et le prix sur place
 * quand il y a la place, et que l'on touche sur téléphone. Le formulaire s'ouvre à la place de la
 * ligne, ou là où la nouvelle ligne ira. L'ordre se change en glissant la poignée, par le menu de
 * la ligne, ou au doigt avec les flèches de « Ranger ».
 */
export function QuoteLinesCard({
  lines,
  assujettiTva,
  rates,
  quoteVat,
  onVat,
  marginAlertBp,
  draftFor,
  onValidateAll,
  onClearDraft,
  opened,
  form,
  revealed,
  onRevealed,
  onOpen,
  onAdd,
  onEdit,
  onValidate,
  onDuplicate,
  onDelete,
  onMove,
  onDrop,
  onRenameSection,
  arranging,
  onArranged,
  onUndo,
}: {
  lines: readonly EditorLine[];
  assujettiTva: boolean;
  rates: readonly number[];
  quoteVat: number;
  onVat: (rateBp: number) => void;
  /** Seuil d'alerte de l'entreprise ; undefined : marge masquée. */
  marginAlertBp: number | null | undefined;
  /** Brouillon préparé par MENAO, pas encore relu : prénom du client. */
  draftFor: string | null;
  onValidateAll: () => void;
  onClearDraft: () => void;
  opened: OpenedLine | null;
  /** Formulaire de la ligne ouverte. */
  form: ReactNode;
  /** Lignes qui viennent d'arriver, éclairées un instant. */
  revealed: ReadonlySet<string>;
  onRevealed: () => void;
  onOpen: (key: string) => void;
  onAdd: (preset?: { section?: string; isOption?: boolean }) => void;
  onEdit: (key: string, change: { quantityMilli: number } | { unitPriceHtCents: number }) => void;
  onValidate: (key: string) => void;
  onDuplicate: (key: string) => void;
  onDelete: (key: string) => void;
  onMove: (key: string, direction: -1 | 1) => void;
  /** Places dans `quoteRows` (@menao/core). */
  onDrop: (from: number, to: number) => void;
  onRenameSection: (indexes: readonly number[], name: string) => void;
  /** « Ranger » : des flèches sur chaque ligne, jusqu'à « Terminé ». */
  arranging: boolean;
  onArranged: () => void;
  /** Défait le dernier geste ; absent : rien à défaire. */
  onUndo?: (() => void) | undefined;
}) {
  /** Glisser en cours : place de la ligne prise, et place où elle tomberait. */
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const rows = quoteRows(lines);
  const sections = quoteSections(lines);
  const reviewing = lines.filter((l) => toReview(l) && !isBlockingDraftLine(l)).length;
  const ordering = arranging && lines.length > 1;
  // Brouillon d'avant le lot 111 : les parties du brouillon de MENAO restent en intertitres.
  const legacyGroups = !lines.some((l) => sectionOf(l));
  // Nouvelle ligne : au bas de sa partie, sinon au bas du devis.
  const adding = opened?.key === null ? opened : null;
  const lastOfSection = adding?.section ? lines.map(sectionOf).lastIndexOf(adding.section) : -1;
  const addAfter = lastOfSection >= 0 ? lastOfSection : lines.length - 1;
  const newLine = adding && (
    <li key="nouvelle" className="border-t border-border p-2 first:border-t-0 sm:p-3">
      {form}
    </li>
  );

  /** Le trait bleu ne se montre que là où lâcher la ligne changerait quelque chose. */
  const moves = drag !== null && drag.over !== drag.from && drag.over !== drag.from + 1;

  function overRow(event: DragEvent<HTMLElement>, place: number) {
    if (!drag) return;
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    const over = event.clientY > box.top + box.height / 2 ? place + 1 : place;
    if (over !== drag.over) setDrag({ ...drag, over });
  }

  function drop(event: DragEvent<HTMLElement>) {
    if (!drag) return;
    event.preventDefault();
    setDrag(null);
    if (moves) onDrop(drag.from, drag.over > drag.from ? drag.over - 1 : drag.over);
  }

  const dropMark = (place: number) =>
    moves &&
    (drag.over === place || (place === rows.length - 1 && drag.over === rows.length)) && (
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-primary ${drag.over === place ? "-top-px" : "-bottom-px"}`}
      />
    );

  // Une seule liste à plat : le formulaire garde sa saisie quand des lignes arrivent au-dessus.
  const items = rows.flatMap((row, place) => {
    if (row.kind === "section") {
      const next = rows[place + 1];
      const first = next?.kind === "line" ? next.index : 0;
      const section = sections.find((s) => s.indexes[0] === first);
      // Une partie faite seulement d'options n'a pas de sous-total : elles ne comptent pas encore.
      const subtotal = section?.indexes.some((index) => !lines[index]?.isOption)
        ? section.subtotalHtCents
        : null;
      return [
        <li
          key={`partie-${lines[first]?.key}`}
          onDragOver={(event) => overRow(event, place)}
          onDrop={drop}
          className="relative border-t border-border first:border-t-0"
        >
          {dropMark(place)}
          {row.title === null ? (
            <p className="flex items-center justify-between gap-3 bg-background px-4 py-2 text-sm font-semibold text-muted-foreground sm:px-5">
              {te.noSection}
              {subtotal !== null && (
                <span className="tabular-nums">
                  {money(subtotal)} {t.ht}
                </span>
              )}
            </p>
          ) : (
            <SectionHeader
              title={row.title}
              subtotalHtCents={subtotal}
              onRename={(name) => onRenameSection(section?.indexes ?? [], name)}
              onAddLine={() => onAdd({ section: row.title ?? "" })}
            />
          )}
        </li>,
      ];
    }
    const { index } = row;
    const line = lines[index];
    if (!line) return [];
    const group = legacyGroups ? (line.origin?.group ?? null) : null;
    const newGroup = group !== null && group !== lines[index - 1]?.origin?.group;
    const editing = opened?.key === line.key;
    return [
      <li
        key={line.key}
        id={lineId(line.key)}
        onDragOver={(event) => overRow(event, place)}
        onDrop={drop}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget) onRevealed();
        }}
        className={`relative scroll-mt-28 scroll-mb-36 border-t border-border first:border-t-0 ${drag?.from === place ? "opacity-40" : ""} ${revealed.has(line.key) ? "animate-menao-flash" : ""}`}
      >
        {dropMark(place)}
        {newGroup && (
          <p className="bg-background px-4 py-1.5 text-xs font-bold tracking-[0.06em] text-muted-foreground uppercase sm:px-5">
            {group}
          </p>
        )}
        {editing ? (
          <div className="p-2 sm:p-3">{form}</div>
        ) : (
          <QuoteLineRow
            line={line}
            toReview={toReview(line)}
            assujettiTva={assujettiTva}
            otherVat={rates.length > 1 && line.vatRateBp !== quoteVat}
            marginAlertBp={marginAlertBp}
            arranging={ordering}
            onOpen={() => onOpen(line.key)}
            onQuantity={(quantityMilli) => onEdit(line.key, { quantityMilli })}
            onPrice={(unitPriceHtCents) => onEdit(line.key, { unitPriceHtCents })}
            onValidate={() => onValidate(line.key)}
            onDuplicate={() => onDuplicate(line.key)}
            onDelete={() => onDelete(line.key)}
            onMoveUp={index > 0 ? () => onMove(line.key, -1) : undefined}
            onMoveDown={index < lines.length - 1 ? () => onMove(line.key, 1) : undefined}
            onDragStart={() => setDrag({ from: place, over: place })}
            onDragEnd={() => setDrag(null)}
          />
        )}
      </li>,
      ...(index === addAfter && newLine ? [newLine] : []),
    ];
  });
  if (lines.length === 0 && newLine) items.push(newLine);

  return (
    <section
      aria-labelledby={LINES_ID}
      className="@container rounded-card border border-border bg-surface shadow-card"
    >
      <div className="flex min-h-16 items-center gap-2 px-4 py-2.5 sm:px-6">
        <h2 id={LINES_ID} className="mr-auto scroll-mt-24 text-[1.3125rem]">
          {t.lines}
        </h2>
        {onUndo && (
          <button
            type="button"
            onClick={onUndo}
            aria-label={te.undoLabel}
            title={te.undoLabel}
            className="inline-flex size-10 items-center justify-center rounded-full text-label transition-colors hover:bg-background hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <Undo2 aria-hidden="true" className="size-5" />
          </button>
        )}
        {ordering ? (
          <Button type="button" size="sm" block={false} onClick={onArranged}>
            <Check aria-hidden="true" className="size-4" strokeWidth={2.6} />
            {te.arrangeDone}
          </Button>
        ) : (
          rates.length > 1 && <VatSelect rates={rates} value={quoteVat} onChange={onVat} />
        )}
      </div>

      {reviewing > 0 && (
        <div
          className={`flex flex-col gap-2.5 border-t border-border px-4 py-3 sm:px-5 @2xl:flex-row @2xl:items-center @2xl:gap-5 ${draftFor === null ? "bg-warning-soft/40" : "bg-primary-softer"}`}
        >
          <p className="flex flex-1 items-start gap-2.5 text-sm text-label">
            {draftFor !== null && (
              <FileText aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary-strong" />
            )}
            <span>{draftFor === null ? td.reviewHint(reviewing) : td.banner(draftFor)}</span>
          </p>
          <div className="flex shrink-0 gap-1">
            <Button type="button" size="sm" variant="outline" block={false} onClick={onValidateAll}>
              {td.validateAll}
            </Button>
            {draftFor !== null && (
              <Button type="button" size="sm" variant="ghost" block={false} onClick={onClearDraft}>
                {td.clear}
              </Button>
            )}
          </div>
        </div>
      )}

      {items.length > 0 ? (
        <ul className="border-t border-border">{items}</ul>
      ) : (
        <p className="border-t border-border px-4 py-6 text-muted-foreground sm:px-6">
          {t.emptyLines}
        </p>
      )}
    </section>
  );
}

/** « TVA 10 % » : le taux de tout le devis dans une étiquette, une ligne peut en garder un autre. */
function VatSelect({
  rates,
  value,
  onChange,
}: {
  rates: readonly number[];
  value: number;
  onChange: (rateBp: number) => void;
}) {
  return (
    <span className="relative inline-flex">
      <select
        aria-label={t.quoteVat.title}
        title={t.quoteVat.hint}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="min-h-10 cursor-pointer appearance-none rounded-input bg-ink/7 pr-9 pl-3.5 text-[0.9375rem] font-semibold text-label transition-colors hover:bg-ink/12 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none pointer-coarse:text-base"
      >
        {[...rates].reverse().map((rate) => (
          <option key={rate} value={rate}>
            {t.vat} {vatLabel(rate)}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-label"
      />
    </span>
  );
}

/** « TVA du devis » (F-236) : un taux pour tout le devis, une ligne peut en garder un autre. */
export function VatSwitch({
  rates,
  value,
  onChange,
  title = t.quoteVat.title,
}: {
  rates: readonly number[];
  value: number;
  onChange: (rateBp: number) => void;
  title?: string;
}) {
  const id = useId();
  return (
    <div
      role="radiogroup"
      aria-labelledby={id}
      title={t.quoteVat.hint}
      className="order-last flex w-full items-center justify-between gap-3 @2xl:order-none @2xl:ml-auto @2xl:w-auto"
    >
      <span id={id} className="text-sm font-medium text-label">
        {title}
      </span>
      <span className="grid auto-cols-fr grid-flow-col gap-0.5 rounded-pill bg-background p-1">
        {[...rates].reverse().map((rate) => (
          <label
            key={rate}
            className="relative flex min-h-8 cursor-pointer items-center justify-center rounded-pill px-3 text-[0.8125rem] font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground has-checked:bg-ink has-checked:font-semibold has-checked:text-surface has-focus-visible:ring-4 has-focus-visible:ring-primary/25 pointer-coarse:min-h-10"
          >
            <input
              type="radio"
              name={id}
              value={rate}
              checked={value === rate}
              onChange={() => onChange(rate)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            {vatLabel(rate)}
          </label>
        ))}
      </span>
    </div>
  );
}
