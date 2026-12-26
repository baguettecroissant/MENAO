import { expenseStatus, formatQuantity } from "@menao/core";
import { unit as unitLabel } from "@menao/documents";
import { Check, ExternalLink, FileCode, Pencil, ReceiptText, Trash2, Zap } from "lucide-react";
import type { Route } from "next";
import { Alert, Button, ButtonLink, StatusBadge, TextLink, buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { deleteExpense, setExpensePaid } from "@/lib/artisan/expense-actions";
import type { ExpenseDetail } from "@/lib/artisan/expenses";
import type { ExpensePriceChanges } from "@/lib/artisan/library-invoices";
import { formatCentsSigned, formatDay } from "@/lib/format";
import { EXPENSE_STATUS_TONE } from "./expense-list";
import {
  SheetChip,
  SheetColumns,
  SheetFirst,
  SheetHeader,
  SheetPage,
  SheetRow,
  sheetCard,
} from "./sheet";

const CHIP_TONE: Record<string, "neutral" | "primary" | "success" | "warning" | "danger"> = {
  success: "success",
  danger: "danger",
  warning: "warning",
  primary: "primary",
  neutral: "neutral",
};

const t = fr.pro.expenses;
const d = t.detail;
const pc = fr.pro.library.invoices.expense;
const r = t.received;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/**
 * Fiche d'une dépense (F-62) : statut, pièce (URL signée), informations, totaux et lignes lues ;
 * « Marquer comme payée », « Modifier » et « Supprimer la dépense ».
 */
export function ExpenseDetailView({
  expense,
  documentUrl,
  today,
  documentFailed,
  priceChanges = null,
  originalUrl = null,
}: {
  expense: ExpenseDetail;
  documentUrl: string | null;
  today: string;
  documentFailed: boolean;
  /** Prix d'achat que cette facture permet de mettre à jour (F-149, lot 44). */
  priceChanges?: ExpensePriceChanges | null;
  /** Facture électronique (lot 119) : URL signée du fichier reçu du fournisseur. */
  originalUrl?: string | null;
}) {
  const received = expense.origin === "facture_electronique";
  const negative = expense.total_ttc_cents < 0;
  const status = expenseStatus(expense, today);
  const isImage = expense.document_mime?.startsWith("image/") ?? false;
  const when =
    status === "paye" && expense.paid_on
      ? d.paidOn(formatDay(expense.paid_on))
      : status === "en_retard" && expense.due_on
        ? d.overdueSince(formatDay(expense.due_on))
        : expense.due_on
          ? d.dueOn(formatDay(expense.due_on))
          : null;
  // Refonte « Nette » (ADR 0253) : en-tête à grand titre et actions, la pièce à gauche, le total
  // et les détails à droite.
  return (
    <SheetPage>
      {documentFailed && <Alert tone="error">{d.documentFailed}</Alert>}
      <SheetHeader
        backHref="/pro/depenses"
        backLabel={d.back}
        chips={
          <>
            {received && (
              <SheetChip tone="primary">
                <Zap aria-hidden="true" className="size-3" />
                {r.badge}
              </SheetChip>
            )}
            {expense.category && <SheetChip>{t.categories[expense.category]}</SheetChip>}
            <SheetChip tone={CHIP_TONE[EXPENSE_STATUS_TONE[status]] ?? "neutral"} dot>
              {/* « À payer » se complète d'une échéance ; « Payée le… » se suffit. */}
              {when && status !== "a_payer"
                ? when
                : [t.statuses[status], when].filter(Boolean).join(" · ")}
            </SheetChip>
          </>
        }
        title={expense.title}
        meta={
          [expense.supplier_name, expense.reference, formatDay(expense.issued_on)]
            .filter(Boolean)
            .join(" · ") || undefined
        }
        aside={
          <div className="flex flex-wrap gap-2">
            <ButtonLink
              href={`/pro/depenses/${expense.id}/modifier` as Route}
              variant="secondary"
              block={false}
            >
              <Pencil aria-hidden="true" className="size-4" />
              {d.edit}
            </ButtonLink>
            <form action={setExpensePaid.bind(null, expense.id, status !== "paye")}>
              <Button
                type="submit"
                variant={status === "paye" ? "secondary" : "primary"}
                block={false}
              >
                {status !== "paye" && <Check aria-hidden="true" className="size-4" />}
                {status === "paye" ? d.markUnpaid : d.markPaid}
              </Button>
            </form>
          </div>
        }
      />
      <SheetColumns
        main={
          <>
            {priceChanges && (
              <section
                aria-labelledby="prix-changes"
                className="flex flex-col gap-2.5 rounded-card bg-primary-soft p-4 sm:flex-row sm:items-center sm:gap-4"
              >
                <div className="flex flex-1 flex-col gap-1">
                  <h2
                    id="prix-changes"
                    className="flex items-center gap-2.5 text-[0.9375rem] font-bold text-primary-strong"
                  >
                    <ReceiptText aria-hidden="true" className="size-[1.1875rem] shrink-0" />
                    {pc.title(priceChanges.count)}
                  </h2>
                  <p className="text-[0.84375rem] leading-[1.45] text-label">
                    {pc.text(priceChanges.names, priceChanges.count, priceChanges.trend)}
                  </p>
                </div>
                <ButtonLink
                  href={"/pro/bibliotheque/prix-factures" as Route}
                  size="sm"
                  block={false}
                  className="self-start sm:self-center"
                >
                  {pc.button}
                </ButtonLink>
              </section>
            )}
            <section aria-labelledby="piece" className={sheetCard}>
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="piece" className="text-lg">
                  {d.document}
                </h2>
                <span className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  {originalUrl && (
                    <a
                      href={originalUrl}
                      target="_blank"
                      rel="noopener"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-strong hover:underline"
                    >
                      <FileCode aria-hidden="true" className="size-4" />
                      {r.original}
                    </a>
                  )}
                  {documentUrl && (
                    <a
                      href={documentUrl}
                      target="_blank"
                      rel="noopener"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-strong hover:underline"
                    >
                      <ExternalLink aria-hidden="true" className="size-4" />
                      {d.openDocument}
                    </a>
                  )}
                </span>
              </div>
              {documentUrl ? (
                isImage && (
                  <a href={documentUrl} target="_blank" rel="noopener">
                    {/* eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire, sans optimisation Vercel (spec §4.4) */}
                    <img
                      src={documentUrl}
                      alt={d.documentAlt(expense.title)}
                      className="max-h-[32rem] w-full rounded-xl border border-border bg-background object-contain"
                    />
                  </a>
                )
              ) : (
                <p className="text-sm text-muted-foreground">{d.noDocument}</p>
              )}
            </section>
            {expense.lines.length > 0 && (
              <section className={sheetCard}>
                <h2 className="text-lg">{d.lines}</h2>
                <ul className="flex flex-col divide-y divide-border">
                  {expense.lines.map((line, index) => (
                    <li key={index} className="flex items-start justify-between gap-3 py-2">
                      <span className="flex min-w-0 flex-col">
                        <span className="text-sm">{line.designation}</span>
                        <span className="text-xs text-muted-foreground">
                          {[
                            line.quantityMilli !== null &&
                              d.lineQuantity(
                                formatQuantity(line.quantityMilli),
                                line.unit ? unitLabel(line.unit) : null,
                              ),
                            line.unitPriceHtCents !== null &&
                              euros.format(line.unitPriceHtCents / 100),
                            line.reference,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      {line.totalHtCents !== null && (
                        <span className="shrink-0 text-sm">
                          {formatCentsSigned(line.totalHtCents)}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        }
        aside={
          <>
            {/* Le montant d'abord sur téléphone : la pièce manque souvent. */}
            <SheetFirst>
              <section aria-labelledby="total-depense" className={sheetCard}>
                <div className="flex flex-col gap-1">
                  <h2 id="total-depense" className="font-sans text-sm font-semibold text-label">
                    {d.totals.ttc}
                  </h2>
                  <span
                    className={`font-display text-[2.25rem] leading-none font-bold tracking-[-0.03em] tabular-nums ${negative ? "text-danger" : ""}`}
                  >
                    {formatCentsSigned(expense.total_ttc_cents)}
                  </span>
                </div>
                <dl>
                  <SheetRow label={d.totals.ht}>
                    {formatCentsSigned(expense.total_ht_cents)}
                  </SheetRow>
                  <SheetRow label={d.totals.tva}>
                    {formatCentsSigned(expense.total_tva_cents)}
                  </SheetRow>
                </dl>
              </section>
            </SheetFirst>
            <section aria-labelledby="infos-depense" className={sheetCard}>
              <h2 id="infos-depense" className="text-lg">
                {d.info}
              </h2>
              <dl>
                {expense.supplier_name && (
                  <SheetRow label={d.rows.supplier}>{expense.supplier_name}</SheetRow>
                )}
                {expense.reference && (
                  <SheetRow label={d.rows.reference}>{expense.reference}</SheetRow>
                )}
                <SheetRow label={d.rows.chantier}>
                  {expense.chantier_id && expense.chantier_title ? (
                    <TextLink href={`/pro/chantiers/${expense.chantier_id}` as Route}>
                      {expense.chantier_title}
                    </TextLink>
                  ) : (
                    <StatusBadge tone="warning">{t.toClassify}</StatusBadge>
                  )}
                </SheetRow>
                <SheetRow label={d.rows.issuedOn}>{formatDay(expense.issued_on)}</SheetRow>
                {expense.due_on && (
                  <SheetRow label={d.rows.dueOn}>{formatDay(expense.due_on)}</SheetRow>
                )}
                <SheetRow label={d.rows.kind}>{t.kinds[expense.kind]}</SheetRow>
                {expense.category && (
                  <SheetRow label={d.rows.category}>{t.categories[expense.category]}</SheetRow>
                )}
                {expense.notes && <SheetRow label={d.rows.notes}>{expense.notes}</SheetRow>}
              </dl>
            </section>
            <details className="group pb-10">
              <summary
                className={`${buttonClasses({ variant: "danger-text", block: false })} cursor-pointer list-none`}
              >
                <Trash2 aria-hidden="true" className="size-4" />
                {d.delete}
              </summary>
              <div className={`${sheetCard} mt-3`}>
                <p className="text-sm">{d.deleteConfirm}</p>
                <form action={deleteExpense.bind(null, expense.id)}>
                  <Button type="submit" variant="danger" block={false}>
                    {d.deleteSubmit}
                  </Button>
                </form>
              </div>
            </details>
          </>
        }
      />
    </SheetPage>
  );
}
