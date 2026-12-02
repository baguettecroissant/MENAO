/**
 * Relevé automatique des dépenses publicitaires (F-225, ADR 0424) : lecture des chiffres donnés
 * par la régie (Meta), rattachement d'une campagne de la régie à une campagne de la tour de
 * contrôle et explication d'un échec. Aucun appel réseau ici : l'Edge Function `ads-sync` lit la
 * régie, ce module transforme la réponse.
 */

/** Régies relevées automatiquement. */
export const AD_SYNC_NETWORKS = ["meta"] as const;
export type AdSyncNetwork = (typeof AD_SYNC_NETWORKS)[number];

export const AD_SYNC_STATUSES = ["ok", "erreur", "non_configure"] as const;
export type AdSyncStatus = (typeof AD_SYNC_STATUSES)[number];

export const AD_SYNC = {
  /** Jours relus à chaque relevé, aujourd'hui compris (la régie corrige ses chiffres après coup). */
  windowDays: 7,
  /** Campagnes de la régie sans campagne dans la tour : nombre gardé pour l'écran. */
  maxUnlinked: 20,
  /** Devise attendue du compte publicitaire. */
  currency: "EUR",
  /** Identifiant d'une campagne chez la régie. */
  externalId: /^[0-9]{5,25}$/,
} as const;

/** Campagne telle que la régie la nomme. */
export type AdNetworkCampaign = { id: string; name: string };

/** Dépense d'un jour pour une campagne de la régie (centimes). */
export type AdNetworkDay = { id: string; day: string; spend: number; clicks: number | null };

/** Campagne de la tour de contrôle, vue par le relevé. */
export type AdSyncTarget = { id: string; code: string; externalId: string | null };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

/**
 * Montant donné par la régie (« 12.34 », dans la devise du compte) en centimes entiers, sans
 * passer par un nombre flottant. Null si le texte n'est pas un montant positif.
 */
export function networkAmountToCents(value: unknown): number | null {
  const raw = typeof value === "number" ? String(value) : text(value);
  if (raw === null) return null;
  const match = /^(\d{1,9})(?:\.(\d+))?$/.exec(raw);
  if (!match) return null;
  const decimals = `${match[2] ?? ""}000`;
  const cents = Number(match[1]) * 100 + Number(decimals.slice(0, 2));
  // Troisième décimale : arrondi au centime le plus proche.
  return cents + (Number(decimals[2]) >= 5 ? 1 : 0);
}

/** Nombre entier positif donné en texte ou en nombre (clics), sinon null. */
function count(value: unknown): number | null {
  const raw = typeof value === "number" ? String(value) : text(value);
  if (raw === null || !/^\d{1,9}$/.test(raw)) return null;
  return Number(raw);
}

/** Période relue : les `days` derniers jours, `today` (AAAA-MM-JJ) compris. */
export function adSyncWindow(
  today: string,
  days: number = AD_SYNC.windowDays,
): { since: string; until: string } {
  const end = Date.parse(`${today}T00:00:00Z`);
  const since = new Date(end - (Math.max(1, days) - 1) * DAY_MS).toISOString().slice(0, 10);
  return { since, until: today };
}

/** Liste des campagnes du compte (`/act_<id>/campaigns?fields=id,name`). */
export function parseMetaCampaigns(rows: unknown): AdNetworkCampaign[] {
  if (!Array.isArray(rows)) return [];
  const seen = new Set<string>();
  const out: AdNetworkCampaign[] = [];
  for (const row of rows) {
    const r = record(row);
    const id = text(r?.id);
    if (!id || !AD_SYNC.externalId.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name: (text(r?.name) ?? "").slice(0, 200) });
  }
  return out;
}

/**
 * Dépenses par campagne et par jour (`/act_<id>/insights`, `level=campaign`, `time_increment=1`).
 * Les lignes illisibles sont comptées, jamais devinées. `currency` : devise du compte, si la
 * régie la donne.
 */
export function parseMetaInsights(rows: unknown): {
  days: AdNetworkDay[];
  campaigns: AdNetworkCampaign[];
  currency: string | null;
  skipped: number;
} {
  const days = new Map<string, AdNetworkDay>();
  const campaigns = new Map<string, AdNetworkCampaign>();
  let currency: string | null = null;
  let skipped = 0;
  for (const row of Array.isArray(rows) ? rows : []) {
    const r = record(row);
    const id = text(r?.campaign_id);
    const day = text(r?.date_start);
    const spend = networkAmountToCents(r?.spend ?? "0");
    if (!id || !AD_SYNC.externalId.test(id) || !day || !DAY.test(day) || spend === null) {
      skipped += 1;
      continue;
    }
    currency ??= text(r?.account_currency);
    if (!campaigns.has(id)) {
      campaigns.set(id, { id, name: (text(r?.campaign_name) ?? "").slice(0, 200) });
    }
    // Clics sur le lien de l'annonce ; à défaut, tous les clics.
    const clicks = count(r?.inline_link_clicks) ?? count(r?.clicks);
    days.set(`${id}:${day}`, { id, day, spend, clicks });
  }
  return { days: [...days.values()], campaigns: [...campaigns.values()], currency, skipped };
}

/**
 * Rattache les campagnes de la régie à celles de la tour de contrôle :
 * 1. par l'identifiant déjà enregistré sur la campagne ;
 * 2. sinon par le code du lien écrit dans le nom de la campagne chez la régie
 *    (« Demandes – Plombier – Nice · meta-plombier-nice ») : le code le plus long l'emporte.
 * Une campagne de la tour n'est rattachée qu'à une campagne de la régie, et inversement.
 */
export function linkAdCampaigns(
  network: readonly AdNetworkCampaign[],
  targets: readonly AdSyncTarget[],
): {
  /** Identifiant de la campagne de la régie → campagne de la tour. */
  byExternalId: Map<string, string>;
  /** Rattachements trouvés par le nom, à enregistrer. */
  discovered: { campaign: string; externalId: string }[];
  unlinked: AdNetworkCampaign[];
} {
  const byExternalId = new Map<string, string>();
  const taken = new Set<string>();
  for (const target of targets) {
    if (target.externalId && !byExternalId.has(target.externalId)) {
      byExternalId.set(target.externalId, target.id);
      taken.add(target.id);
    }
  }
  const free = targets
    .filter((target) => !target.externalId)
    .sort((a, b) => b.code.length - a.code.length || a.code.localeCompare(b.code));
  const discovered: { campaign: string; externalId: string }[] = [];
  const unlinked: AdNetworkCampaign[] = [];
  for (const campaign of network) {
    if (byExternalId.has(campaign.id)) continue;
    const name = campaign.name.toLowerCase();
    const match = free.find((target) => !taken.has(target.id) && nameHasCode(name, target.code));
    if (match) {
      byExternalId.set(campaign.id, match.id);
      taken.add(match.id);
      discovered.push({ campaign: match.id, externalId: campaign.id });
    } else {
      unlinked.push(campaign);
    }
  }
  return { byExternalId, discovered, unlinked };
}

/** Le code figure dans le nom, sans être un morceau d'un code plus long. */
function nameHasCode(name: string, code: string): boolean {
  let from = 0;
  for (;;) {
    const at = name.indexOf(code, from);
    if (at === -1) return false;
    const before = name[at - 1];
    const after = name[at + code.length];
    const edge = (c: string | undefined) => c === undefined || !/[a-z0-9-]/.test(c);
    if (edge(before) && edge(after)) return true;
    from = at + 1;
  }
}

export const AD_SYNC_ERROR_KINDS = [
  "jeton",
  "permission",
  "compte",
  "limite",
  "devise",
  "indisponible",
] as const;
export type AdSyncErrorKind = (typeof AD_SYNC_ERROR_KINDS)[number];

/**
 * Code court d'un échec de la régie, gardé en base et dans les journaux (jamais le message, qui
 * peut citer le compte) : `meta:<code>` pour une erreur de l'API, `http:<statut>` sinon.
 */
export function metaErrorCode(body: unknown, httpStatus: number): string {
  const error = record(record(body)?.error);
  const code = count(error?.code);
  return code === null ? `http:${httpStatus}` : `meta:${code}`;
}

/** Famille d'un échec, pour l'expliquer à l'écran. */
export function adSyncErrorKind(code: string | null): AdSyncErrorKind {
  if (code === "devise") return "devise";
  const meta = /^meta:(\d+)$/.exec(code ?? "");
  if (!meta) return "indisponible";
  const n = Number(meta[1]);
  // 190 : jeton invalide ou expiré ; 102 : session ; 2500 : jeton absent.
  if (n === 190 || n === 102 || n === 2500) return "jeton";
  // 10, 200-299 : permission ; 3 : application sans la capacité.
  if (n === 10 || n === 3 || (n >= 200 && n <= 299)) return "permission";
  // 100 : compte ou paramètre inconnu ; 803 : objet introuvable.
  if (n === 100 || n === 803) return "compte";
  // 4, 17, 32, 613, 80000-80014 : limites d'appels.
  if (n === 4 || n === 17 || n === 32 || n === 613 || (n >= 80000 && n <= 80014)) return "limite";
  return "indisponible";
}
