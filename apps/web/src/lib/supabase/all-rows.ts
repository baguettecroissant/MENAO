/** Lignes rendues au plus par une lecture de la base (`max_rows`, supabase/config.toml). */
const PAGE = 1000;

/**
 * Toutes les lignes d'une lecture, page après page. Sans cela, une grande bibliothèque perdait ses
 * dernières lignes sans rien dire : compositions coupées, prix faux (F-378). Une page manquée est
 * une erreur, jamais une liste plus courte. La lecture donnée doit avoir un ordre complet (terminé
 * par une colonne unique).
 */
export async function allRows<T>(
  read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await read(from, from + PAGE - 1);
    if (error || !data) throw new Error("Lecture incomplète.", { cause: error });
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}
