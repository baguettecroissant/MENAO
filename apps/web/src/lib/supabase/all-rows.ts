/** Lignes rendues au plus par une lecture de la base (`max_rows`, supabase/config.toml). */
const PAGE = 1000;

/**
 * Toutes les lignes d'une lecture, page après page. Sans cela, une grande bibliothèque perdait ses
 * dernières lignes sans rien dire : compositions coupées, prix faux (F-378). La lecture donnée doit
 * avoir un ordre complet (terminé par une colonne unique).
 */
export async function allRows<T>(
  read: (from: number, to: number) => PromiseLike<{ data: T[] | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data } = await read(from, from + PAGE - 1);
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return rows;
  }
}
