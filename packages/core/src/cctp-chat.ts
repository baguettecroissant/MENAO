/**
 * Le cahier des charges pour « Demander à MENAO » (F-391, ADR 0560) : son sommaire est joint au
 * dossier, ses articles se lisent à la demande, mot pour mot. Lu tel quel par les fonctions Deno.
 */
import {
  articleFamily,
  type CctpArticle,
  cctpArticles,
  cctpForPosts,
  type CctpPost,
  cctpReminders,
  cctpWithoutPost,
  searchCctp,
} from "./cctp";

export type CctpFile = {
  pages: readonly string[];
  /** Faux pour un document Word : ses pages changent d'un ordinateur à l'autre. */
  paged: boolean;
};

export type CctpFound = {
  article: string;
  lot?: string;
  page?: number;
  /** Plusieurs pièces déposées : laquelle. */
  piece?: number;
  texte: string;
  a_ne_pas_oublier?: string[];
};

export type ChatCctp = {
  /** Sommaire et ouvrages sans poste, pour le dossier. */
  summary: string;
  /** « 5.2, p. 14 » par poste du DPGF. */
  refs: ReadonlyMap<string, string>;
  read: (texts: readonly string[], postId: string | null) => CctpFound[];
};

const SUMMARY_CHARS = 9_000;
const ARTICLE_CHARS = 2_400;
const PER_SEARCH = 3;
const MAX_FOUND = 8;
const KINDS = {
  compris: "compris dans le prix",
  exclu: "exclu ou à un autre lot",
  impose: "imposé",
};

const nameOf = (a: CctpArticle) => [a.code, a.title].filter(Boolean).join(" ") || "sans titre";

export function chatCctp(files: readonly CctpFile[], posts: readonly CctpPost[]): ChatCctp | null {
  const found = files.flatMap((file, piece) =>
    cctpArticles(file.pages).map((article) => ({ article, piece, paged: file.paged })),
  );
  if (found.length === 0) return null;
  const articles = found.map((f) => f.article);
  const matches = cctpForPosts(posts, articles);
  const page = (at: number) => (found[at]?.paged ? `p. ${found[at]?.article.page}` : null);

  const refs = new Map(
    [...matches].flatMap(([id, { at, sure }]): [string, string][] => {
      const article = articles[at];
      if (!article) return [];
      const said = [article.code ?? article.title, page(at), sure ? null : "à vérifier"];
      return [[id, said.filter(Boolean).join(", ")]];
    }),
  );

  const lines: string[] = [];
  let size = 0;
  let lot: string | null = null;
  for (const [at, article] of articles.entries()) {
    const title = article.lot !== lot && article.lot ? `— ${article.lot}\n` : "";
    lot = article.lot;
    const line = `${title}${[nameOf(article), page(at)].filter(Boolean).join(", ")}`;
    if (size + line.length > SUMMARY_CHARS) break;
    lines.push(line);
    size += line.length + 1;
  }
  const hidden = articles.length - lines.length;
  const alone = cctpWithoutPost(articles, matches).slice(0, 40);
  const summary = [
    `CAHIER DES CHARGES (CCTP) : ${articles.length} articles, dont voici les titres ; leur texte se lit avec chercher_cctp.\n${lines.join("\n")}${
      hidden > 0 ? `\n(${hidden} articles de plus : utilise chercher_cctp)` : ""
    }`,
    alone.length > 0
      ? `OUVRAGES DU CCTP SANS POSTE AU DPGF (rapprochés par leurs mots, à vérifier)\n${alone
          .flatMap((at) => (articles[at] ? [nameOf(articles[at])] : []))
          .join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const describe = (at: number): CctpFound[] => {
    const hit = found[at];
    if (!hit) return [];
    const family = articleFamily(articles, at);
    const text = family
      .map((a, i) => (i === 0 ? a.text : `${nameOf(a)}\n${a.text}`))
      .filter(Boolean)
      .join("\n");
    const reminders = family
      .flatMap((a) => cctpReminders(a.text))
      .map((r) => `${KINDS[r.kind]} : ${r.text}`);
    return [
      {
        article: nameOf(hit.article),
        ...(hit.article.lot ? { lot: hit.article.lot } : {}),
        ...(hit.paged ? { page: hit.article.page } : {}),
        ...(files.length > 1 ? { piece: hit.piece + 1 } : {}),
        texte: text.length > ARTICLE_CHARS ? `${text.slice(0, ARTICLE_CHARS - 1)}…` : text,
        ...(reminders.length > 0 ? { a_ne_pas_oublier: reminders.slice(0, 6) } : {}),
      },
    ];
  };

  return {
    summary,
    refs,
    read: (texts, postId) => {
      const mine = postId === null ? undefined : matches.get(postId)?.at;
      const asked = texts.flatMap((text) =>
        searchCctp(articles, text, PER_SEARCH).map((a) => articles.indexOf(a)),
      );
      const wanted = [...new Set([...(mine === undefined ? [] : [mine]), ...asked])];
      return wanted.slice(0, MAX_FOUND).flatMap(describe);
    },
  };
}
