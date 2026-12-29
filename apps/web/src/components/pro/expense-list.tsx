import {
  EXPENSE_FILTERS,
  expenseMonthFigures,
  expenseStatus,
  expensesSummary,
  matchesExpenseFilter,
  matchesExpenseQuery,
  type ExpenseFilter,
  type ExpenseRow,
  type ExpenseStatus,
  type EInvoiceConnectionView,
} from "@menao/core";
import { FolderOpen, Search } from "lucide-react";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/empty-state";
import { ListHeader, ListPanel, ListRow, type ListTone } from "@/components/list-kit";
import { MoreMenu } from "@/components/more-menu";
import { MiniSheet } from "@/components/objects/sheet";
import { fr } from "@/i18n/fr";
import { formatCentsSigned, formatDayMonthAbbr } from "@/lib/format";
import { ExampleBadge, ExampleLock } from "./examples";
import { FoldGroup, FoldRow } from "./fold";
import { MonthLists } from "./month-lists";
import { SubmitSelect } from "./submit-select";

const t = fr.pro.expenses;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const roundEuros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

/** Couleur du statut ; l'orangé reste à « À classer », qui demande une action. */
export const EXPENSE_STATUS_TONE: Record<ExpenseStatus, ListTone> = {
  paye: "success",
  en_retard: "danger",
  a_payer: "neutral",
};

/**
 * Dépenses de l'artisan (F-62 ; F-454, ADR 0616) : ce qui reste à payer d'abord (la plus proche
 * échéance en tête), les dépenses à classer en une ligne, puis les dépenses payées par mois. Avec
 * un filtre ou une recherche : la liste simple.
 * « Ajouter » seul en bouton principal ; exporter, envoi au comptable et factures électroniques
 * dans « … ». Exemples (ADR 0184) : pastille « Exemple », actions inactives, lignes sans lien.
 */
export function ExpenseList({
  expenses,
  filter,
  query,
  today,
  base = "/pro",
  example = false,
  accounting = true,
  inbox,
  einvoice = null,
}: {
  expenses: readonly ExpenseRow[];
  filter: ExpenseFilter;
  query: string;
  today: string;
  base?: string;
  example?: boolean;
  /** Export et envoi au comptable : le patron seulement (ADR 0241). */
  accounting?: boolean;
  /** Dépôt groupé et pièces « À vérifier » (F-302, ADR 0495), sous le titre ; absent des exemples. */
  inbox?: ReactNode;
  /** Raccordement à la facture électronique (lot 120, ADR 0504) : responsable seulement. */
  einvoice?: EInvoiceConnectionView | null;
}) {
  const rows = expenses.filter(
    (e) => matchesExpenseFilter(e, filter, today) && matchesExpenseQuery(e, query),
  );
  const summary = expensesSummary(expenses, today);
  // Sans filtre ni recherche : ce qui reste à payer d'abord, puis les dépenses payées, par mois.
  const grouped = filter === "toutes" && !query;
  const toPay = expenses
    .filter((e) => !e.paid_on)
    .sort((x, y) => (x.due_on ?? "9999").localeCompare(y.due_on ?? "9999"));
  const paid = expenses.filter((e) => e.paid_on);
  const toClassify = expenses.filter((e) => matchesExpenseFilter(e, "a_classer", today)).length;
  const month = expenseMonthFigures(
    expenses.map((e) => ({
      issuedOn: e.issued_on,
      totalTtcCents: e.total_ttc_cents,
      totalTvaCents: e.total_tva_cents,
    })),
    today,
  );

  const row = (expense: ExpenseRow) => {
    const status = expenseStatus(expense, today);
    const chantier = expense.chantier_title ?? (
      <span className="whitespace-nowrap text-warning">{t.toClassify}</span>
    );
    return (
      <ListRow
        key={expense.id}
        href={example ? undefined : `/pro/depenses/${expense.id}`}
        label={t.open(expense.title)}
        visual={<MiniSheet kind={expense.document_mime || example ? "ticket" : "sans_piece"} />}
        title={expense.title}
        badge={example ? <ExampleBadge /> : undefined}
        detail={
          <>
            {[formatDayMonthAbbr(expense.issued_on), expense.supplier_name]
              .filter(Boolean)
              .join(" · ")}
            <span className="md:hidden"> · {chantier}</span>
          </>
        }
        context={chantier}
        value={
          expense.total_ttc_cents < 0 ? (
            <span className="text-danger">{formatCentsSigned(expense.total_ttc_cents)}</span>
          ) : (
            euros.format(expense.total_ttc_cents / 100)
          )
        }
        // Dans « À payer » et « Payées », le titre du groupe le dit déjà : seul un retard s'écrit.
        {...(!grouped || status === "en_retard"
          ? { status: { text: t.statuses[status], tone: EXPENSE_STATUS_TONE[status] } }
          : {})}
      />
    );
  };

  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 pt-5 pb-10 sm:px-6">
        <ListHeader
          level={2}
          title={t.title}
          detail={
            expenses.length === 0
              ? undefined
              : month.monthCount > 0
                ? t.monthLine(
                    roundEuros.format(Math.round(month.monthCents / 100)),
                    roundEuros.format(Math.round(month.monthTvaCents / 100)),
                  )
                : t.nothingYet
          }
          actions={
            <ExampleLock locked={example}>
              <div className="flex items-center gap-2">
                <MoreMenu
                  label={fr.pro.lists.more}
                  items={[
                    // Export et envoi au comptable : le patron seulement (ADR 0241).
                    ...(accounting && expenses.length > 0
                      ? [
                          {
                            kind: "download" as const,
                            href: "/pro/depenses/export",
                            label: t.export,
                          },
                        ]
                      : []),
                    ...(accounting
                      ? [
                          {
                            kind: "link" as const,
                            href: "/pro/comptable",
                            label: fr.pro.accountant.link,
                          },
                        ]
                      : []),
                    // « Bientôt » tant que la réception est fermée ; ensuite l'état du
                    // raccordement, réglé dans Mon entreprise (lot 120, ADR 0504).
                    einvoice?.open
                      ? {
                          kind: "link" as const,
                          href: "/pro/entreprise#facture-electronique",
                          label:
                            einvoice.status === "reliee" ? t.einvoice.linked : t.einvoice.toConnect,
                        }
                      : {
                          kind: "soon" as const,
                          label: t.einvoice.button,
                          soon: t.einvoice.soon,
                          note: t.einvoice.text,
                        },
                  ]}
                />
              </div>
            </ExampleLock>
          }
        />
        {inbox}

        {expenses.length === 0 ? (
          <EmptyState illustration="documents">{t.empty}</EmptyState>
        ) : (
          <>
            <form role="search" action={`${base}/depenses`} className="flex items-center gap-2.5">
              <span className="relative min-w-0 flex-1">
                <label htmlFor="expense-search" className="sr-only">
                  {t.searchLabel}
                </label>
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-5 size-5 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  id="expense-search"
                  type="search"
                  name="q"
                  defaultValue={query}
                  placeholder={fr.pro.lists.search}
                  className="h-12 w-full rounded-pill border border-border bg-surface pr-4 pl-12 text-base text-foreground placeholder:text-muted-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                />
              </span>
              <SubmitSelect
                name="statut"
                label={t.filtersLabel}
                value={filter}
                options={EXPENSE_FILTERS.map((value) => ({ value, label: t.filters[value] }))}
              />
              <button type="submit" className="sr-only">
                {t.searchSubmit}
              </button>
            </form>
            {!grouped ? (
              rows.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t.noResults}</p>
              ) : (
                <ListPanel label={t.filters[filter]}>{rows.map(row)}</ListPanel>
              )
            ) : (
              <>
                {toPay.length > 0 && (
                  <section aria-labelledby="depenses-a-payer" className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-0.5">
                      <h2 id="depenses-a-payer" className="text-[1.3125rem] leading-tight">
                        {t.filters.a_payer}
                      </h2>
                      {summary.overdueCount > 0 && (
                        <span className="text-sm font-semibold text-danger">
                          {t.overdue(euros.format(summary.overdueCents / 100))}
                        </span>
                      )}
                      <span className="ml-auto font-display text-[1.3125rem] font-bold tabular-nums">
                        {euros.format(summary.toPayCents / 100)}
                      </span>
                    </div>
                    <ListPanel label={t.filters.a_payer}>{toPay.map(row)}</ListPanel>
                  </section>
                )}
                {toClassify > 0 && (
                  <FoldGroup>
                    <FoldRow
                      href={`${base}/depenses?statut=a_classer`}
                      icon={FolderOpen}
                      title={t.filters.a_classer}
                      detail={t.toClassifyLine(toClassify)}
                    />
                  </FoldGroup>
                )}
                {paid.length > 0 && (
                  <section aria-labelledby="depenses-payees" className="flex flex-col gap-3">
                    <h2 id="depenses-payees" className="px-0.5 text-[1.3125rem] leading-tight">
                      {t.filters.paye}
                    </h2>
                    <MonthLists
                      rows={paid}
                      dateOf={(e) => e.issued_on}
                      centsOf={(e) => e.total_ttc_cents}
                      countOf={(list) => t.countLine(list.length)}
                      open={1}
                    >
                      {row}
                    </MonthLists>
                  </section>
                )}
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}
