/**
 * Questions proposées au début d'une conversation avec MENAO (F-408) : celles du métier du dossier
 * prennent la place des questions générales, un couvreur n'a que faire des litres de peinture.
 */
export function chatIdeas<T>(
  base: { common: readonly T[]; general: readonly T[] },
  trades: readonly string[],
  byTrade: Readonly<Record<string, readonly T[]>>,
): T[] {
  const known = [...new Set(trades)].flatMap((trade) => {
    const own = byTrade[trade];
    return own ? [own] : [];
  });
  const [only] = known;
  const own = known.length === 1 && only ? only : known.flatMap((ideas) => ideas.slice(0, 1));
  const first = own.length > 0 ? own.slice(0, base.general.length) : base.general;
  return [...first, ...base.common];
}
