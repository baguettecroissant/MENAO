import { monthGroups } from "@menao/core";
import type { ReactNode } from "react";
import { fr } from "@/i18n/fr";
import { formatCentsSigned, formatMonthName } from "@/lib/format";
import { Fold, FoldGroup } from "./fold";

/**
 * Factures ou dépenses rangées par mois, avec le total du mois (F-454, ADR 0616) : les derniers
 * mois ouverts, les précédents en une ligne.
 */
export function MonthLists<T>({
  rows,
  dateOf,
  centsOf,
  countOf,
  open = 2,
  children,
}: {
  rows: readonly T[];
  /** Jour de la ligne, AAAA-MM-JJ. */
  dateOf: (row: T) => string;
  centsOf: (row: T) => number;
  /** « 3 factures ». */
  countOf: (rows: readonly T[]) => string;
  /** Nombre de mois ouverts à l'arrivée. */
  open?: number;
  /** Une ligne de la liste (`ListRow`). */
  children: (row: T) => ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      {monthGroups(rows, dateOf, centsOf).map((group, i) => {
        const name = fr.pro.lists.month(formatMonthName(group.month), group.month.slice(0, 4));
        return (
          <FoldGroup key={group.month}>
            <Fold
              title={<span className="font-display text-lg">{name}</span>}
              detail={countOf(group.rows)}
              open={i < open}
              flush
              trailing={
                <span className="font-display text-lg font-bold whitespace-nowrap tabular-nums">
                  {formatCentsSigned(group.cents)}
                </span>
              }
            >
              <ul aria-label={name} className="divide-y divide-border">
                {group.rows.map(children)}
              </ul>
            </Fold>
          </FoldGroup>
        );
      })}
    </div>
  );
}
