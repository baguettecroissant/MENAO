/** Lignes rendues au plus par une lecture de la base (`max_rows`, supabase/config.toml). */
const PAGE = 1000;

/**
 * Toutes les lignes d'une lecture, page après page, comme sur le site (F-378). Null si une page
 * manque : une bibliothèque lue à moitié donnerait des prix faux sans rien dire. La lecture donnée
 * doit avoir un ordre complet (terminé par une colonne unique).
 */
export async function allRows<T>(
  read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[] | null> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await read(from, from + PAGE - 1);
    if (error || !data) return null;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}
