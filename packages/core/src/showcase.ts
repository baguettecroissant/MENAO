/**
 * L'avant et l'après d'un chantier fini, sur la fiche de l'artisan (F-490, ADR 0651). Rien ne se voit
 * sans l'accord du client ; la base refait tous ces contrôles.
 */
import type { ChantierStatus } from "./chantier-state";

export const SHOWCASE_TITLE_MIN = 3;
export const SHOWCASE_TITLE_MAX = 80;
export const SHOWCASE_BODY_MAX = 400;

/** Travaux finis : il y a un « après ». */
export const SHOWCASE_CHANTIER_STATUSES = [
  "travaux_termines",
  "reserves_a_lever",
  "receptionne",
  "cloture",
] as const satisfies readonly ChantierStatus[];

export const canShowcase = (status: ChantierStatus) =>
  (SHOWCASE_CHANTIER_STATUSES as readonly ChantierStatus[]).includes(status);

/**
 * `demandee` : le client n'a pas répondu ; `accordee` : photos à copier sur la fiche ; `retiree` :
 * par l'un ou par l'autre.
 */
export type ShowcaseStatus = "demandee" | "accordee" | "publiee" | "refusee" | "retiree";

export type Showcase = {
  id: string;
  title: string;
  body: string | null;
  before: string | null;
  after: string;
  status: ShowcaseStatus;
  /** Retirée après l'accord du client : elle ne se redemande pas. */
  answered: boolean;
  /** Client du carnet : l'artisan a certifié son accord. */
  declared: boolean;
};

export type ShowcaseRow = {
  id: string;
  title: string;
  body: string | null;
  before_path: string | null;
  after_path: string;
  status: string;
  answered_at: string | null;
  declared: boolean;
};
export const SHOWCASE_COLUMNS =
  "id, title, body, before_path, after_path, status, answered_at, declared";

const STATUSES: readonly string[] = ["demandee", "accordee", "publiee", "refusee", "retiree"];

export const showcaseOf = (row: ShowcaseRow | null | undefined): Showcase | null =>
  row && STATUSES.includes(row.status)
    ? {
        id: row.id,
        title: row.title,
        body: row.body,
        before: row.before_path,
        after: row.after_path,
        status: row.status as ShowcaseStatus,
        answered: row.answered_at !== null,
        declared: row.declared,
      }
    : null;

/** L'artisan peut demander : jamais fait, ou retirée avant toute réponse de son client. */
export const canAskShowcase = (showcase: Showcase | null) =>
  showcase === null || (showcase.status === "retiree" && (showcase.declared || !showcase.answered));

/** Photo du chantier, prise à la visite ou pendant les travaux. */
export type ShowcasePhoto = { path: string; at: string };

/** Photos dans l'ordre des travaux, et celles proposées d'office : la première et la dernière. */
export function showcasePhotos<P extends ShowcasePhoto>(
  photos: readonly P[],
): {
  all: P[];
  before: string | null;
  after: string | null;
} {
  const all = [...photos].sort((a, b) => a.at.localeCompare(b.at));
  const after = all.at(-1)?.path ?? null;
  const before = all[0]?.path ?? null;
  return { all, before: before === after ? null : before, after };
}

/** Titre proposé : celui du chantier, sans « à repeindre » (c'est fait), tenu dans la place. */
export function showcaseTitle(title: string): string {
  const asked = title.trim().replace(/\s+/g, " ");
  const done = asked.replace(/ à [a-zà-ÿ]+(?:er|ir|re)$/i, "");
  const clean = done.length >= SHOWCASE_TITLE_MIN ? done : asked;
  if (clean.length <= SHOWCASE_TITLE_MAX) return clean;
  const cut = clean.slice(0, SHOWCASE_TITLE_MAX - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 40)).replace(/[\s,;:]+$/, "")}…`;
}

export type ShowcaseError = "photo" | "titre" | "texte" | "accord";

/** Ce qui manque avant de demander ; `null` : prêt. */
export function showcaseError(draft: {
  title: string;
  body: string;
  before: string | null;
  after: string | null;
  /** Client du carnet, sans espace : l'artisan certifie son accord. */
  declares: boolean;
  agreed: boolean;
}): ShowcaseError | null {
  const title = draft.title.trim().length;
  if (!draft.after || draft.after === draft.before) return "photo";
  if (title < SHOWCASE_TITLE_MIN || title > SHOWCASE_TITLE_MAX) return "titre";
  if (draft.body.trim().length > SHOWCASE_BODY_MAX) return "texte";
  return draft.declares && !draft.agreed ? "accord" : null;
}

/** Message à son client : la question, ce qui se verra, et sa liberté de changer d'avis. */
export const showcaseMessage = (client: string | null) =>
  `Bonjour${client ? ` ${client}` : ""}, votre chantier est réussi et j'aimerais montrer ses photos sur ma page MENAO, l'avant et l'après. Seule votre ville sera écrite, jamais votre nom ni votre adresse. Vous pouvez répondre depuis la page du chantier, et changer d'avis quand vous voulez.`;

/** Réponse du client, écrite dans la conversation. */
export const SHOWCASE_YES = "C'est d'accord, vous pouvez montrer les photos du chantier.";

/** Ce que tout le monde voit sur la fiche : ni nom, ni adresse. */
export type PublicShowcase = {
  id: string;
  title: string;
  body: string | null;
  /** Chemins publics (« portfolio »). */
  before: string | null;
  after: string;
  city: string | null;
};

const said = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v : null);

export function parsePublicShowcases(value: unknown): PublicShowcase[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row: unknown) => {
    const r = (row ?? {}) as Record<string, unknown>;
    const id = said(r.id);
    const title = said(r.titre);
    const after = said(r.apres);
    if (!id || !title || !after) return [];
    return [{ id, title, body: said(r.texte), before: said(r.avant), after, city: said(r.ville) }];
  });
}
