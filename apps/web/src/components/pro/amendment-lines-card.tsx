"use client";

import {
  AMENDMENT_MAX_LINES,
  type AmendmentDirection,
  type AmendmentLine,
  amendmentLineHtCents,
} from "@menao/core";
import type { QuoteLineInput } from "@menao/validation";
import { Mic, Minus, Plus, Trash2, Undo2 } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { SheetChip } from "@/components/pro/sheet";
import { fr } from "@/i18n/fr";
import { signedEuros } from "@/lib/amendments/view";
import type { QuoteWork } from "@/lib/artisan/quote-articles-query";
import { type AfterLine, type LineFormHandle, QuoteLineForm } from "./quote-line-form";
import { type PastLines, Segmented, money, quantityText } from "./quote-ui";
import type { QuoteShelf } from "./use-menao-catalogue";

const t = fr.pro.amendment;
const tq = fr.pro.quote;

export type KeyedAmendmentLine = AmendmentLine & { key: string };

/** Formulaire ouvert : sur une ligne (`key`), ou pour une nouvelle (`id` : à chaque ouverture). */
export type OpenedAmendmentLine = {
  key: string | null;
  id: number;
  direction: AmendmentDirection;
};

const COLUMNS = "@2xl:grid-cols-[6.25rem_minmax(0,1fr)_5.5rem_6.25rem_6.75rem_2.25rem]";

/** Ligne d'avenant telle que la lit le formulaire partagé avec le devis. */
const formLine = (line: AmendmentLine): QuoteLineInput => ({
  type: line.type,
  designation: line.designation,
  description: line.description ?? "",
  quantityMilli: line.quantityMilli,
  unit: line.unit,
  unitPriceHtCents: line.unitPriceHtCents,
  vatRateBp: line.vatRateBp,
});

/**
 * « Ce qui change » (F-295, maquette P112Avenant), avec les gestes du devis (F-377) : toute la
 * rangée s'ouvre sur place dans le même formulaire, les lignes se tapent d'affilée et les articles
 * déjà chiffrés se proposent. Sur téléphone, les lignes se lisent sans défiler de côté.
 */
export function AmendmentLinesCard({
  lines,
  editable,
  opened,
  handleRef,
  rates,
  defaultVat,
  works,
  past,
  menao,
  onOpen,
  onAdd,
  onDirection,
  onSubmit,
  onDelete,
  onCancel,
  onTake,
  onDictate,
}: {
  lines: readonly KeyedAmendmentLine[];
  editable: boolean;
  opened: OpenedAmendmentLine | null;
  handleRef: Ref<LineFormHandle>;
  rates: readonly number[];
  defaultVat: number;
  works: readonly QuoteWork[];
  past: PastLines;
  menao: QuoteShelf | null;
  onOpen: (line: KeyedAmendmentLine) => void;
  onAdd: (direction: AmendmentDirection) => void;
  onDirection: (direction: AmendmentDirection) => void;
  onSubmit: (line: QuoteLineInput, after: AfterLine) => void;
  onDelete: (key: string) => void;
  onCancel: () => void;
  /** « Reprendre une ligne » ; absent : le devis signé n'a pas de ligne à reprendre. */
  onTake?: (() => void) | undefined;
  /** Absent une fois l'avenant dicté : « Redicter » accompagne alors le texte dicté. */
  onDictate?: () => void;
}) {
  const full = lines.length >= AMENDMENT_MAX_LINES;
  const form = (line: KeyedAmendmentLine | null) =>
    opened && (
      <div className="p-2 sm:p-3">
        <QuoteLineForm
          key={opened.key ?? `nouvelle-${opened.id}`}
          kind="amendment"
          title={line ? tq.editLine : tq.addLine}
          header={
            <Segmented
              label={t.lineForm.direction}
              options={(["plus", "moins"] as const).map((value) => ({
                value,
                label: t.directions[value],
              }))}
              value={opened.direction}
              onChange={onDirection}
            />
          }
          initial={line ? formLine(line) : null}
          rates={rates}
          defaultVat={defaultVat}
          works={works}
          past={past}
          menao={menao}
          handleRef={handleRef}
          onSubmit={(next, _cost, after) => onSubmit(next, after)}
          onDelete={line ? () => onDelete(line.key) : undefined}
          onCancel={onCancel}
        />
      </div>
    );

  return (
    <section
      aria-labelledby="avenant-lignes"
      className="@container rounded-card border border-border bg-surface shadow-card"
    >
      <div className="flex items-baseline gap-4 px-4 pt-4 pb-3.5 sm:px-5">
        <h2 id="avenant-lignes" className="text-lg sm:text-xl">
          {t.lines}
        </h2>
        {lines.length > 0 && (
          <span className="text-sm text-muted-foreground">{tq.lineCount(lines.length)}</span>
        )}
        {onDictate && (
          <button
            type="button"
            disabled={full}
            onClick={onDictate}
            className="-my-1.5 ml-auto inline-flex min-h-9 items-center gap-1.5 self-center rounded-pill px-3 text-sm font-semibold text-primary-strong hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-50"
          >
            <Mic aria-hidden="true" className="size-4" />
            {t.dictate}
          </button>
        )}
      </div>
      {lines.length > 0 && (
        <div
          aria-hidden="true"
          className={`hidden gap-x-3 border-y border-border bg-background px-5 py-2 text-xs font-semibold text-muted-foreground @2xl:grid ${COLUMNS}`}
        >
          <span>{t.columns.type}</span>
          <span>{t.columns.designation}</span>
          <span className="text-right">{t.columns.quantity}</span>
          <span className="text-right">{t.columns.unitPrice}</span>
          <span className="text-right">{t.columns.total}</span>
        </div>
      )}
      <ul className={lines.length > 0 ? "border-t border-border @2xl:border-t-0" : ""}>
        {lines.map((line) => (
          <li key={line.key} className="border-t border-border first:border-t-0">
            {opened?.key === line.key ? (
              form(line)
            ) : (
              <AmendmentLineRow
                line={line}
                onOpen={editable ? () => onOpen(line) : undefined}
                onDelete={editable ? () => onDelete(line.key) : undefined}
              />
            )}
          </li>
        ))}
      </ul>
      {opened?.key === null ? (
        <div className="border-t border-border">{form(null)}</div>
      ) : (
        editable && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border p-3 sm:px-4">
            <AddButton
              main
              icon={<Plus aria-hidden="true" className="size-4" strokeWidth={2.6} />}
              disabled={full}
              onClick={() => onAdd("plus")}
            >
              {t.addPlus}
            </AddButton>
            <AddButton
              icon={<Minus aria-hidden="true" className="size-4" />}
              disabled={full}
              onClick={() => onAdd("moins")}
            >
              {t.addMinus}
            </AddButton>
            {onTake && (
              <AddButton
                icon={<Undo2 aria-hidden="true" className="size-4" />}
                disabled={full}
                onClick={onTake}
              >
                {t.takeLine}
              </AddButton>
            )}
          </div>
        )
      )}
    </section>
  );
}

function AddButton({
  icon,
  main = false,
  disabled,
  onClick,
  children,
}: {
  icon: ReactNode;
  /** Le geste le plus courant : fond bleu clair, toute la largeur sur téléphone. */
  main?: boolean;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-input text-sm font-semibold focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-50 ${
        main
          ? "w-full bg-primary-soft px-5 text-primary-strong transition-colors hover:bg-primary hover:text-surface @xl:w-auto"
          : "flex-1 px-3.5 whitespace-nowrap text-label hover:bg-background hover:text-foreground @xl:flex-none"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

/** Ligne d'avenant : son sens, ce qui change et son total signé. */
function AmendmentLineRow({
  line,
  onOpen,
  onDelete,
}: {
  line: KeyedAmendmentLine;
  onOpen?: (() => void) | undefined;
  onDelete?: (() => void) | undefined;
}) {
  const minus = line.direction === "moins";
  const total = amendmentLineHtCents(line);
  const quantity = `${minus ? "−" : "+"}${quantityText(line)}`;
  return (
    <div
      className={`group/line relative grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1.5 px-4 py-3.5 sm:px-5 @2xl:py-2.5 ${onOpen ? "transition-colors hover:bg-background/60" : ""} ${COLUMNS}`}
    >
      <span className="col-span-2 @2xl:col-span-1">
        <SheetChip tone={minus ? "danger" : "success"}>{t.directions[line.direction]}</SheetChip>
      </span>
      <div className="col-span-2 min-w-0 @2xl:col-span-1">
        {onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            aria-label={t.editLine(line.designation)}
            className="block rounded-md text-left text-base leading-snug font-semibold wrap-anywhere before:absolute before:inset-0 hover:text-primary-strong focus-visible:outline-none focus-visible:before:rounded-lg focus-visible:before:ring-4 focus-visible:before:ring-primary/25 @2xl:text-[0.9375rem]"
          >
            {line.designation}
          </button>
        ) : (
          <p className="text-base leading-snug font-semibold wrap-anywhere @2xl:text-[0.9375rem]">
            {line.designation}
          </p>
        )}
        {line.description && (
          <p className="mt-0.5 text-sm whitespace-pre-line text-muted-foreground">
            {line.description}
          </p>
        )}
      </div>
      <p className="text-sm text-label @2xl:hidden">
        {tq.lineAmount(quantityText(line), money(line.unitPriceHtCents))}
      </p>
      <p className="hidden text-right text-[0.9375rem] whitespace-nowrap tabular-nums @2xl:block">
        {quantity}
      </p>
      <p className="hidden text-right text-[0.9375rem] whitespace-nowrap tabular-nums @2xl:block">
        {money(line.unitPriceHtCents)}
      </p>
      <p
        className={`text-right font-semibold whitespace-nowrap tabular-nums @2xl:text-[0.9375rem] ${minus ? "text-danger" : "text-success"}`}
      >
        {signedEuros(minus ? -total : total)}
      </p>
      {onDelete && (
        <button
          type="button"
          onClick={onDelete}
          aria-label={tq.remove(line.designation)}
          className="relative hidden size-9 items-center justify-center self-start justify-self-end rounded-full text-subtle-foreground hover:bg-danger-soft hover:text-danger focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none @2xl:-my-1 @2xl:inline-flex"
        >
          <Trash2 aria-hidden="true" className="size-4" />
        </button>
      )}
    </div>
  );
}
