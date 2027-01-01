/**
 * Mémoire des écrans sur l'appareil (F-506, ADR 0665) : ce que les écrans du menu ont lu en dernier,
 * gardé dans le navigateur pour s'afficher aussitôt à la prochaine ouverture, pendant que la vraie
 * lecture se fait derrière. Ici les règles seules (quoi, combien, combien de temps) ; le navigateur
 * fournit son stockage.
 */

/** Ce dont on se sert de `localStorage`. */
export type ReadStorage = {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

/** Une lecture gardée ; `at` : date de la vraie lecture. */
export type SavedRead = { key: readonly unknown[]; data: unknown; at: number };

/** Compte connecté et version du site : autre compte ou autre version, rien n'est repris. */
export type SavedReadsOwner = { owner: string; build: string };

const META = "menao.lectures";
const ENTRY = "menao.lecture.";
/** Forme du rangement : à augmenter si elle change. */
const FORMAT = 1;
const DAY_MS = 86_400_000;

export const SAVED_READS_MAX_AGE_MS = 4 * DAY_MS;
/** Caractères gardés au plus, par lecture et en tout (`localStorage` s'arrête vers 5 millions). */
export const SAVED_READ_MAX_CHARS = 300_000;
export const SAVED_READS_MAX_CHARS = 2_000_000;

/**
 * Écrans gardés, par début de clé : tout le reste n'est jamais écrit. Absents exprès : administration,
 * éditeurs et aperçus de devis, fiches, signalements, courriers et carnet de clients (adresses),
 * notes (saisie), logement, tournée (positions sur une carte), factures du conseiller et ses pièces.
 */
const SAVED: readonly (readonly string[])[] = [
  ["pro", "accueil"],
  ["pro", "activite"],
  ["pro", "demandes"],
  ["pro", "chantiers-cartes"],
  ["pro", "agenda"],
  ["pro", "conversations"],
  ["pro", "secretaire"],
  ["pro", "vitrine"],
  ["pro", "entreprise"],
  ["pro", "bibliotheque"],
  ["pro", "equipe"],
  ["pro", "suivi-inclus"],
  ["pro", "argent", "ensemble"],
  ["pro", "argent", "devis"],
  ["pro", "argent", "relances"],
  ["pro", "argent", "factures"],
  ["pro", "argent", "depenses"],
  ["client", "accueil"],
  ["client", "messages"],
  ["client", "documents"],
  ["client", "artisans"],
  ["commercial", "accueil"],
  ["commercial", "journee"],
  ["commercial", "planning"],
  ["commercial", "inscriptions"],
  ["commercial", "artisans"],
  ["commercial", "resultats"],
  ["commercial", "semaine"],
  ["commercial", "outils"],
];

/** Lecture d'un écran du menu, à garder sur l'appareil ? */
export const isSavedRead = (key: readonly unknown[]): boolean =>
  SAVED.some((start) => start.every((part, i) => key[i] === part));

/** Jamais écrits : coordonnées bancaires, adresses et adresses e-mail. */
const PRIVATE =
  /^(iban|bic|adresse|address|street|rue|email)$|_(iban|adresse|address|email)$|^adresse_ligne/i;

const isPlain = (value: object) => {
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};
/** Adresse e-mail dans un texte (« Chaque mois · compta@exemple.fr »), avec ce qui l'y relie. */
const EMAIL = /(?: · )?[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,4}/g;

const COORDINATE = /^(lat|lng|lon)$/;
/** Objet fait seulement de coordonnées : retiré en entier. */
const isPlace = (value: unknown) =>
  typeof value === "object" &&
  value !== null &&
  "lat" in value &&
  Object.keys(value).every((name) => COORDINATE.test(name));

/** Valeur impossible à ranger telle quelle (date, table, fonction…) : la lecture n'est pas gardée. */
class NotSavable extends Error {}

function strip(value: unknown): unknown {
  if (value === null || typeof value === "boolean") return value;
  if (typeof value === "string")
    return value.includes("@") && !value.includes("://") ? value.replace(EMAIL, "") : value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new NotSavable();
    return value;
  }
  if (Array.isArray(value)) return value.map(strip);
  if (typeof value !== "object" || !isPlain(value)) throw new NotSavable();
  const out: Record<string, unknown> = {};
  for (const [name, item] of Object.entries(value)) {
    if (item === undefined || isPlace(item)) continue;
    if (COORDINATE.test(name)) out[name] = null;
    else out[name] = PRIVATE.test(name) ? (typeof item === "string" ? "" : null) : strip(item);
  }
  return out;
}

/** Données à garder, sans adresse, position ni coordonnées bancaires ; undefined : ne pas garder. */
export function savableData(data: unknown): unknown {
  if (data === undefined) return undefined;
  try {
    return strip(data);
  } catch (error) {
    if (error instanceof NotSavable) return undefined;
    throw error;
  }
}

/** Image vide, à la place d'une photo dont le lien a expiré. */
export const EMPTY_IMAGE =
  "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
const SIGNED_LINK = /\/storage\/v1\/(?:object|render\/image)\/sign\//;
/** Un lien tout près de sa fin ne sert plus. */
const LINK_MARGIN_MS = 60_000;

/** Fin de validité d'un lien signé (lue dans son jeton) ; 0 si elle est illisible. */
function linkEnd(url: string): number {
  const payload = /[?&]token=[^.&]+\.([^.&]+)\./.exec(url)?.[1];
  if (!payload) return 0;
  try {
    const { exp } = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as {
      exp?: unknown;
    };
    return typeof exp === "number" ? exp * 1000 : 0;
  } catch {
    return 0;
  }
}

/** Liens de photos expirés remplacés par une image vide : jamais d'image cassée à l'écran. */
export function withoutDeadLinks(data: unknown, now: number): unknown {
  if (typeof data === "string") {
    return SIGNED_LINK.test(data) && linkEnd(data) < now + LINK_MARGIN_MS ? EMPTY_IMAGE : data;
  }
  if (Array.isArray(data)) return data.map((item) => withoutDeadLinks(item, now));
  if (typeof data !== "object" || data === null) return data;
  return Object.fromEntries(
    Object.entries(data).map(([name, item]) => [name, withoutDeadLinks(item, now)]),
  );
}

const entryNames = (storage: ReadStorage) =>
  Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(
    (name): name is string => name?.startsWith(ENTRY) ?? false,
  );

const metaOf = ({ owner, build }: SavedReadsOwner) => JSON.stringify([FORMAT, build, owner]);

/** Efface tout : déconnexion, page de connexion, autre compte. Ne lève jamais d'erreur. */
export function forgetSavedReads(storage: ReadStorage): void {
  try {
    storage.removeItem(META);
    for (const name of entryNames(storage)) storage.removeItem(name);
  } catch {
    // Stockage refusé par le navigateur : rien n'y a été écrit.
  }
}

/**
 * Lectures gardées pour ce compte et cette version du site. Celles d'un autre compte ou d'une autre
 * version sont effacées, comme celles qui sont trop vieilles ou illisibles.
 */
export function openSavedReads(
  storage: ReadStorage,
  who: SavedReadsOwner,
  now: number,
): SavedRead[] {
  try {
    if (storage.getItem(META) !== metaOf(who)) {
      forgetSavedReads(storage);
      storage.setItem(META, metaOf(who));
      return [];
    }
    return entryNames(storage).flatMap((name) => {
      const read = parseEntry(name, storage.getItem(name));
      if (read && isSavedRead(read.key) && read.at <= now && now - read.at < SAVED_READS_MAX_AGE_MS)
        return [{ ...read, data: withoutDeadLinks(read.data, now) }];
      storage.removeItem(name);
      return [];
    });
  } catch {
    return [];
  }
}

function parseEntry(name: string, text: string | null): SavedRead | null {
  try {
    const key = JSON.parse(name.slice(ENTRY.length)) as unknown;
    const entry = JSON.parse(text ?? "null") as { at?: unknown; data?: unknown } | null;
    if (!Array.isArray(key) || typeof entry?.at !== "number" || entry.data === undefined)
      return null;
    return { key, data: entry.data, at: entry.at };
  } catch {
    return null;
  }
}

/**
 * Range ces lectures. Sans effet si la mémoire a été effacée ou reprise par un autre compte depuis
 * l'ouverture (déconnexion dans un autre onglet). Au-delà du plafond, les plus anciennes partent.
 */
export function saveReads(
  storage: ReadStorage,
  who: SavedReadsOwner,
  reads: readonly SavedRead[],
): void {
  try {
    if (storage.getItem(META) !== metaOf(who)) return;
    for (const { key, data, at } of reads) {
      if (!isSavedRead(key)) continue;
      const name = ENTRY + JSON.stringify(key);
      const kept = savableData(data);
      const text = kept === undefined ? null : JSON.stringify({ at, data: kept });
      if (text === null || text.length > SAVED_READ_MAX_CHARS) storage.removeItem(name);
      else storage.setItem(name, text);
    }
    trim(storage);
  } catch {
    // Plus de place : on repart de zéro plutôt que de garder une mémoire à moitié à jour.
    forgetSavedReads(storage);
  }
}

function trim(storage: ReadStorage) {
  const entries = entryNames(storage).map((name) => {
    const text = storage.getItem(name) ?? "";
    return {
      name,
      size: name.length + text.length,
      at: Number(/^\{"at":(\d+)/.exec(text)?.[1] ?? 0),
    };
  });
  let total = entries.reduce((sum, e) => sum + e.size, 0);
  for (const entry of entries.sort((a, b) => a.at - b.at)) {
    if (total <= SAVED_READS_MAX_CHARS) return;
    storage.removeItem(entry.name);
    total -= entry.size;
  }
}
