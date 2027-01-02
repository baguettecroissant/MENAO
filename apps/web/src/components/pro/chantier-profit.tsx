import type { ChantierProfit, ExpenseRecordKind } from "@menao/core";
import { CircleAlert, CircleCheck, FileText, Lock } from "lucide-react";
import Link from "next/link";
import { fr } from "@/i18n/fr";
import { formatDayMonthAbbr } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.sheet.profit;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
/** « 4 155,90 € », « − 240,00 € » (vrai signe moins, comme la maquette). */
export const profitEuro = (cents: number) =>
  cents < 0 ? `− ${euros.format(-cents / 100)}` : euros.format(cents / 100);

const card = "rounded-card border border-border bg-surface shadow-card";

/** Dépense rattachée au chantier (liste de l'onglet « Argent »). */
export type ChantierExpenseItem = {
  id: string;
  title: string;
  supplier_name: string | null;
  kind: ExpenseRecordKind;
  issued_on: string;
  total_ht_cents: number;
};

/** Couleur du pourcentage sur la tuile sombre « Marge réelle ». */
const TONE_ON_DARK = { good: "text-[#9fe3b8]", low: "text-[#fdba74]", loss: "text-[#fca5a5]" };

/**
 * « Rentabilité du chantier » (lot 115 B, F-301, ADR 0494, maquette P115Chantier) : devis signé HT,
 * dépenses HT, marge réelle, puis les achats prévus au devis face aux achats réels quand le devis
 * a des coûts saisis. Calculs de @menao/core (chantierProfit) ; ici, la mise en forme.
 */
export function ChantierProfitCard({ profit }: { profit: ChantierProfit }) {
  const { planned } = profit;
  const share =
    profit.tone === "loss"
      ? t.loss
      : profit.marginPercent !== null
        ? t.marginShare(profit.marginPercent)
        : null;
  return (
    <section
      aria-labelledby="rentabilite-chantier"
      className={`${card} @container flex flex-col gap-3.5 px-5 py-5 sm:px-[1.375rem]`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="rentabilite-chantier" className="font-sans text-base font-bold tracking-normal">
          {t.title}
        </h2>
        <span className="inline-flex items-center gap-1 text-[0.78125rem] text-muted-foreground">
          <Lock aria-hidden="true" className="size-3" />
          {t.onlyYou}
        </span>
      </div>
      {/* Carte étroite (téléphone, iPad couché) : une ligne par chiffre, tous lisibles. */}
      <dl className="flex flex-col gap-2 @lg:flex-row @lg:gap-3.5">
        <Tile
          label={t.signedHt}
          value={profitEuro(profit.signedHtCents)}
          className="bg-primary-soft"
        />
        <Tile
          label={t.expensesHt(profit.expenseCount)}
          value={profitEuro(profit.expensesHtCents)}
          className="bg-[#eceae4]"
        />
        <Tile
          label={t.margin}
          value={profitEuro(profit.marginCents)}
          className="bg-ink text-surface"
          labelClassName="text-[#c7cbe0]"
          note={share}
          noteClassName={TONE_ON_DARK[profit.tone]}
        />
      </dl>
      {planned && (
        <div className="flex flex-col gap-1.5">
          <p className="flex justify-between gap-3 text-sm">
            <span className="text-label">{t.planned}</span>
            <span className="tabular-nums">{profitEuro(planned.plannedCents)}</span>
          </p>
          <Bar share={planned.plannedShare} className="bg-[#c9c4b6]" />
          <p className="flex justify-between gap-3 text-sm">
            <span className="text-label">{t.actual}</span>
            <b
              className={`tabular-nums ${
                planned.direction === "over"
                  ? "text-warning"
                  : planned.direction === "under"
                    ? "text-success"
                    : ""
              }`}
            >
              {profitEuro(planned.actualCents)}
            </b>
          </p>
          <Bar
            share={planned.actualShare}
            className={planned.direction === "over" ? "bg-warning" : "bg-success"}
          />
          {planned.direction === "over" && (
            <p className="flex items-center gap-2 text-[0.8125rem] font-semibold text-warning">
              <CircleAlert aria-hidden="true" className="size-[0.9375rem] shrink-0" />
              {t.over(profitEuro(planned.gapCents))}
            </p>
          )}
          {planned.direction === "under" && (
            <p className="flex items-center gap-2 text-[0.8125rem] font-semibold text-success">
              <CircleCheck aria-hidden="true" className="size-[0.9375rem] shrink-0" />
              {t.under(profitEuro(planned.gapCents))}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function Tile({
  label,
  value,
  className,
  labelClassName = "text-label",
  note = null,
  noteClassName = "",
}: {
  label: string;
  value: string;
  className: string;
  labelClassName?: string;
  note?: string | null;
  noteClassName?: string;
}) {
  return (
    <div
      className={`flex flex-1 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 rounded-2xl px-4 py-3 @lg:flex-col @lg:items-start @lg:justify-start @lg:py-3.5 ${className}`}
    >
      <dt className={`text-[0.78125rem] ${labelClassName}`}>{label}</dt>
      <dd className="font-display text-[1.375rem] leading-tight font-extrabold @lg:text-[1.625rem] tracking-[-0.03em] tabular-nums">
        {value}
      </dd>
      {note && (
        <dd
          className={`basis-full text-right text-[0.78125rem] font-semibold @lg:basis-auto @lg:text-left ${noteClassName}`}
        >
          {note}
        </dd>
      )}
    </div>
  );
}

function Bar({ share, className }: { share: number; className: string }) {
  return (
    <span aria-hidden="true" className="block h-2.5 overflow-hidden rounded-[5px] bg-[#ece8df]">
      <span
        className={`block h-full rounded-[5px] ${className}`}
        style={{ width: `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%` }}
      />
    </span>
  );
}

/**
 * « Dépenses du chantier » (maquette P115Chantier) : les pièces rattachées, montants HT comme le
 * total de la carte du dessus, et « Ajouter une dépense » pré-remplie sur ce chantier.
 */
export function ChantierExpensesCard({
  chantierId,
  expenses,
}: {
  chantierId: string;
  expenses: readonly ChantierExpenseItem[];
}) {
  return (
    <section
      aria-labelledby="depenses-chantier"
      className={`${card} @container flex flex-col px-5 pt-[1.125rem] pb-1.5 sm:px-[1.375rem]`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
        <h2 id="depenses-chantier" className="font-sans text-base font-bold tracking-normal">
          {t.expensesTitle}
        </h2>
        <Link
          href={`/pro/depenses/nouvelle?chantier=${chantierId}` as AnyRoute}
          className="inline-flex h-10 items-center rounded-pill border border-border bg-surface px-4 text-sm font-semibold whitespace-nowrap hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
        >
          {t.addExpense}
        </Link>
      </div>
      {expenses.length === 0 ? (
        <p className="border-t border-border py-4 text-sm text-muted-foreground">{t.noExpenses}</p>
      ) : (
        <ul className="flex flex-col">
          {expenses.map((expense) => {
            const name = expense.supplier_name ?? expense.title;
            const date = formatDayMonthAbbr(expense.issued_on);
            return (
              <li key={expense.id} className="border-t border-border">
                <Link
                  href={`/pro/depenses/${expense.id}` as AnyRoute}
                  aria-label={t.openExpense(expense.title)}
                  className="-mx-2 flex items-center gap-3.5 rounded-input px-2 py-3 hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#eceae4] text-label">
                    <FileText aria-hidden="true" className="size-[1.125rem]" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b className="truncate text-[0.90625rem]">{name}</b>
                    <span className="truncate text-[0.8125rem] text-muted-foreground">
                      {expense.supplier_name ? `${expense.title} · ${date}` : date}
                    </span>
                  </span>
                  <span className="hidden shrink-0 rounded-pill bg-[#eceae4] px-2.5 py-1 text-[0.78125rem] font-bold whitespace-nowrap text-label @lg:inline-flex">
                    {fr.pro.expenses.kinds[expense.kind]}
                  </span>
                  <b className="w-[6.25rem] shrink-0 text-right text-[0.90625rem] tabular-nums">
                    {profitEuro(expense.total_ht_cents)}
                  </b>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
