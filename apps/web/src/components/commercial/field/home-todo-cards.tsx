import type { CommercialMoneyTodo } from "@menao/core";
import { Award, ChevronRight, Wallet } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { fr } from "@/i18n/fr";

const t = fr.commercialProspects.day.todo;

const euros = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} €`;

/**
 * En tête de l'accueil (ADR 0452) : l'argent qui attend une action du conseiller (RIB,
 * informations de facturation, puis facture du relevé), et « Bien démarrer » tant que le badge
 * n'est pas obtenu.
 */
export function HomeTodoCards({
  money,
  start,
}: {
  money: CommercialMoneyTodo | null;
  start: { done: number; total: number } | null;
}) {
  if (!money && !start) return null;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {money && (
        <Link
          href={
            (money.kind === "infos"
              ? "/commercial/demarrer"
              : `/commercial/resultats/releve/${money.statementId}`) as Route
          }
          className="flex items-center gap-3 rounded-card border border-warning/30 bg-warning-soft px-4 py-3.5 text-foreground sm:col-span-2"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-surface text-warning">
            <Wallet aria-hidden="true" className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <b className="text-[0.96875rem]">{t.moneyTitle(euros(money.amountCents))}</b>
            <span className="text-[0.8125rem] text-label">
              {money.kind === "infos"
                ? t.moneyMissing(money.missing.map((m) => t.missing[m]).join(t.and))
                : t.moneyInvoice}
            </span>
          </span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </Link>
      )}
      {start && (
        <Link
          href={"/commercial/demarrer" as Route}
          className="flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-3.5 sm:col-span-2"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary-strong">
            <Award aria-hidden="true" className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="flex items-baseline justify-between gap-3">
              <b className="text-[0.96875rem]">{t.startTitle}</b>
              <span className="text-[0.8125rem] text-muted-foreground tabular-nums">
                {t.startCount(start.done, start.total)}
              </span>
            </span>
            <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-background">
              <span
                className="block h-full rounded-full bg-primary"
                style={{ width: `${Math.round((start.done / Math.max(1, start.total)) * 100)}%` }}
              />
            </span>
          </span>
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </Link>
      )}
    </div>
  );
}
