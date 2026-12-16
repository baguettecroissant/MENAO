/**
 * Rentabilité d'un chantier (F-301, ADR 0494) : marge réelle = devis signé HT (avenants signés
 * compris) − dépenses HT rattachées au chantier. La main-d'œuvre de l'entreprise n'est pas comptée.
 * « Achats prévus au devis » : coûts des fournitures saisis dans le devis (quote_line_costs), s'il y
 * en a, et l'écart avec les achats réels. Les totaux viennent de la base
 * (`artisan_chantier_profits`) ; ici, les règles pures. Montants en centimes entiers.
 */
import { shortChantierTitle } from "./expenses";

/** Sous ce pourcentage du devis, la marge est signalée comme faible. */
export const LOW_MARGIN_PERCENT = 30;

/** Nombre de chantiers de « Marge de mes chantiers ». */
export const PROFIT_LIST_MAX = 6;

/** Totaux d'un chantier lus en base (`artisan_chantier_profits`). */
export type ChantierProfitRow = {
  chantierId: string;
  /** Signature du devis (tri de la liste). */
  signedAt: string | null;
  /** Devis signé HT + avenants signés HT (plus-values et moins-values). */
  signedHtCents: number;
  /** Dépenses HT rattachées au chantier, et leur nombre. */
  expensesHtCents: number;
  expenseCount: number;
  /** Coûts des fournitures saisis dans le devis signé ; null quand aucun n'est saisi. */
  plannedPurchasesCents: number | null;
};

export type ChantierProfitInput = Omit<ChantierProfitRow, "chantierId" | "signedAt">;

/** « good » : marge au moins égale au seuil ; « low » : en dessous ; « loss » : à perte. */
export type ProfitTone = "good" | "low" | "loss";

export type PlannedPurchases = {
  plannedCents: number;
  /** Achats réels à ce jour : les dépenses HT du chantier. */
  actualCents: number;
  /** Écart en valeur absolue, et son sens. */
  gapCents: number;
  direction: "over" | "under" | "equal";
  /** Longueur des deux barres, de 0 à 1 (la plus grande vaut 1). */
  plannedShare: number;
  actualShare: number;
};

export type ChantierProfit = {
  signedHtCents: number;
  expensesHtCents: number;
  expenseCount: number;
  marginCents: number;
  /** Marge en pourcentage entier du devis signé ; null quand le devis signé vaut 0 €. */
  marginPercent: number | null;
  tone: ProfitTone;
  /** Achats prévus au devis et écart ; null quand le devis n'a aucun coût saisi. */
  planned: PlannedPurchases | null;
};

export function chantierProfit(input: ChantierProfitInput): ChantierProfit {
  const { signedHtCents, expensesHtCents, expenseCount } = input;
  const marginCents = signedHtCents - expensesHtCents;
  const marginPercent = signedHtCents > 0 ? Math.round((marginCents * 100) / signedHtCents) : null;
  const tone: ProfitTone =
    marginCents < 0
      ? "loss"
      : marginPercent !== null && marginPercent >= LOW_MARGIN_PERCENT
        ? "good"
        : "low";
  const plannedCents = input.plannedPurchasesCents ?? 0;
  const longest = Math.max(plannedCents, expensesHtCents);
  return {
    signedHtCents,
    expensesHtCents,
    expenseCount,
    marginCents,
    marginPercent,
    tone,
    planned:
      plannedCents > 0
        ? {
            plannedCents,
            actualCents: expensesHtCents,
            gapCents: Math.abs(expensesHtCents - plannedCents),
            direction:
              expensesHtCents > plannedCents
                ? "over"
                : expensesHtCents < plannedCents
                  ? "under"
                  : "equal",
            plannedShare: plannedCents / longest,
            actualShare: expensesHtCents / longest,
          }
        : null,
  };
}

const int = (value: unknown): number | null => {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? Math.round(n) : null;
};

/** Lecture prudente de la réponse de `artisan_chantier_profits` ; les lignes invalides sont écartées. */
export function parseChantierProfits(value: unknown): ChantierProfitRow[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): ChantierProfitRow[] => {
    if (!item || typeof item !== "object") return [];
    const r = item as Record<string, unknown>;
    if (typeof r.chantier_id !== "string" || !r.chantier_id) return [];
    return [
      {
        chantierId: r.chantier_id,
        signedAt: typeof r.signed_at === "string" ? r.signed_at : null,
        signedHtCents: int(r.signed_ht_cents) ?? 0,
        expensesHtCents: int(r.expenses_ht_cents) ?? 0,
        expenseCount: int(r.expense_count) ?? 0,
        plannedPurchasesCents: int(r.planned_purchases_cents),
      },
    ];
  });
}

/** Client d'une ligne : prénom et initiale du nom (« Hélène G. »), ou le seul nom connu. */
export function profitClientName(
  firstName: string | null | undefined,
  lastName: string | null | undefined,
): string | null {
  const first = firstName?.trim();
  const last = lastName?.trim();
  if (first && last) return `${first} ${last.charAt(0).toUpperCase()}.`;
  return first || last || null;
}

export type ChantierProfitLine = ChantierProfit & {
  chantierId: string;
  title: string;
  clientName: string | null;
};

/**
 * « Marge de mes chantiers » (Argent) : les chantiers qui ont au moins une dépense rattachée (sans
 * dépense, la marge vaudrait tout le devis), du devis signé le plus récent au plus ancien.
 */
export function chantierProfitList(
  rows: readonly ChantierProfitRow[],
  chantiers: readonly {
    chantier_id: string;
    title: string;
    client_first_name?: string | null;
    client_last_name?: string | null;
  }[],
  max = PROFIT_LIST_MAX,
): ChantierProfitLine[] {
  const byId = new Map(chantiers.map((c) => [c.chantier_id, c]));
  return rows
    .filter((row) => row.expenseCount > 0)
    .sort((a, b) => (b.signedAt ?? "").localeCompare(a.signedAt ?? ""))
    .flatMap((row) => {
      const chantier = byId.get(row.chantierId);
      return chantier
        ? [
            {
              ...chantierProfit(row),
              chantierId: row.chantierId,
              title: shortChantierTitle(chantier.title),
              clientName: profitClientName(chantier.client_first_name, chantier.client_last_name),
            },
          ]
        : [];
    })
    .slice(0, max);
}
