import { monthGroups } from "@menao/core";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Fold, FoldGroup, FoldLines } from "@/components/pro/fold";
import { fr } from "@/i18n/fr";
import { formatCentsMinus, formatMonthName } from "@/lib/format";
import { theme } from "@/ui/theme";

const { colors, font, spacing } = theme;

/**
 * Factures ou dépenses rangées par mois, avec le total du mois (F-455, comme F-454 sur le site,
 * ADR 0616) : les derniers mois ouverts, les précédents en une ligne. Un mois où quelque chose
 * attend (`pendingOf`) le dit et reste ouvert.
 */
export function MonthLists<T>({
  rows,
  dateOf,
  centsOf,
  countOf,
  pendingOf,
  open = 2,
  children,
}: {
  rows: readonly T[];
  /** Jour de la ligne, AAAA-MM-JJ. */
  dateOf: (row: T) => string;
  centsOf: (row: T) => number;
  /** « 3 factures ». */
  countOf: (rows: readonly T[]) => string;
  /** « 1 à encaisser » ; null quand rien n'attend dans le mois. */
  pendingOf?: (rows: readonly T[]) => string | null;
  /** Nombre de mois ouverts à l'arrivée. */
  open?: number;
  /** Une ligne de la liste (`ListRow`), avec sa clé. */
  children: (row: T) => ReactNode;
}) {
  return (
    <View style={styles.months}>
      {monthGroups(rows, dateOf, centsOf).map((group, i) => {
        const pending = pendingOf?.(group.rows) ?? null;
        return (
          <FoldGroup key={group.month}>
            <Fold
              strong
              title={fr.proLists.month(formatMonthName(group.month), group.month.slice(0, 4))}
              detail={countOf(group.rows)}
              alert={pending}
              open={i < open || pending !== null}
              flush
              trailing={<Text style={styles.total}>{formatCentsMinus(group.cents)}</Text>}
            >
              <FoldLines>{group.rows.map(children)}</FoldLines>
            </Fold>
          </FoldGroup>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  months: { gap: spacing(3) },
  total: {
    fontFamily: font.display,
    fontSize: 18,
    letterSpacing: -0.4,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
});
