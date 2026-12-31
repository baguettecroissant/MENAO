/**
 * La réponse dite à mesure qu'elle s'écrit (F-495, ADR 0656) : la première phrase part à la voix
 * pendant que la suite se prépare. Fichier autonome (aucun import) : lu aussi par la fonction Deno.
 */

/** Une phrase finie : sa ponctuation, puis une espace. « M. Fabre » et « 12.5 » restent entiers. */
const END = /(?<!(?:^|[\s(])(?:M|MM|Mme|Mlle|Dr|St|av|bd|ex|env|no))[.!?…]+(?=\s)/gu;

/**
 * Texte d'un appel d'outil encore en train d'arriver (`{"texte":"Demain, vous…`). `null` : ce n'est
 * pas lui qui vient en premier. `closed` : le texte est complet.
 */
export function textSoFar(json: string): { text: string; closed: boolean } | null {
  const start = /^\s*\{\s*"texte"\s*:\s*"/.exec(json);
  if (!start) return null;
  let at = start[0].length;
  const from = at;
  while (at < json.length && json[at] !== '"') {
    // Un caractère échappé tient sur deux signes, ou six (\u00e9) : coupé, il attend la suite.
    const size = json[at] !== "\\" ? 1 : json[at + 1] === "u" ? 6 : 2;
    if (at + size > json.length) break;
    at += size;
  }
  try {
    return {
      text: JSON.parse(`"${json.slice(from, at).replace(/[\n\r\t]/g, " ")}"`) as string,
      closed: json[at] === '"',
    };
  } catch {
    return null;
  }
}

/** Jusqu'où le texte se dit déjà : la fin de sa dernière phrase finie. */
export function sayable(text: string, closed: boolean): number {
  if (closed) return text.length;
  let end = 0;
  for (const match of text.matchAll(END)) end = match.index + match[0].length;
  return end;
}

const letters = (text: string) => text.match(/[\p{L}\p{N}]/gu) ?? [];

/**
 * Ce qui reste à dire d'une réponse dont `said` est déjà parti à la voix. Seules les lettres et les
 * chiffres comptent : la mise en forme finale change des espaces et des tirets. Réponse reprise
 * autrement en route : elle se dit en entier.
 */
export function unsaid(answer: string, said: string): string {
  const before = letters(said);
  if (before.length === 0) return answer;
  let seen = 0;
  for (const match of answer.matchAll(/[\p{L}\p{N}]/gu)) {
    if (match[0] !== before[seen]) return answer;
    seen++;
    if (seen === before.length) {
      return answer.slice(match.index + match[0].length).replace(/^[^\p{L}\p{N}]+/u, "");
    }
  }
  return "";
}
