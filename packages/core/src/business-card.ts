/**
 * Carte de visite de l'artisan (ADR 0191, lot 39) : ligne des métiers, la même sur le site et dans
 * l'application (test de A à Z, point 131 : la carte ne montrait que le premier métier).
 */

/** Place d'une ligne de carte (85 mm) : au-delà, la ligne serait coupée. */
export const CARD_TRADES_MAX_LENGTH = 34;

/**
 * Métiers de l'entreprise sur la carte, dans l'ordre reçu (celui de la fiche), séparés par « · »
 * (« Plaquiste · Climaticien ») ; doublons et vides retirés. Trop longs pour la ligne : les premiers
 * qui tiennent, puis « +N » pour les autres. Un seul métier trop long reste entier (la carte le
 * coupe). Null sans métier.
 */
export function cardTrades(
  labels: readonly string[],
  maxLength: number = CARD_TRADES_MAX_LENGTH,
): string | null {
  const seen = new Set<string>();
  const trades: string[] = [];
  for (const label of labels) {
    const value = label.trim();
    const key = value.toLocaleLowerCase("fr");
    if (!value || seen.has(key)) continue;
    seen.add(key);
    trades.push(value);
  }
  if (trades.length === 0) return null;
  const all = trades.join(" · ");
  if (all.length <= maxLength) return all;

  const shown: string[] = [];
  for (const [index, trade] of trades.entries()) {
    const rest = trades.length - index - 1;
    const candidate = [...shown, trade].join(" · ") + (rest > 0 ? ` · +${rest}` : "");
    if (shown.length > 0 && candidate.length > maxLength) break;
    shown.push(trade);
  }
  const hidden = trades.length - shown.length;
  return hidden > 0 ? `${shown.join(" · ")} · +${hidden}` : shown.join(" · ");
}
