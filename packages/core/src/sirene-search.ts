/**
 * Secours de la recherche d'entreprise (F-340, ADR 0523) : quand l'annuaire de l'État ne répond
 * pas, la même recherche est faite dans l'API Sirene de l'INSEE (v3.11, GET /siret?q=…), et sa
 * réponse est remise au format de l'annuaire, que le site et l'application savent déjà lire.
 * Fichier autonome (aucun import) : il est aussi importé par l'Edge Function `company-search`.
 */

/** Établissements demandés à l'INSEE, puis rangés ici : ses « commence par » n'ont pas de score. */
export const SIRENE_SEARCH_FETCHED = 20;
export const SIRENE_SEARCH_RESULTS = 5;
export const SIRENE_SEARCH_MIN_LENGTH = 3;
export const SIRENE_SEARCH_MAX_LENGTH = 120;
const MAX_WORDS = 6;

/** Mots sans intérêt pour retrouver une entreprise : liaisons et formes juridiques. */
const IGNORED = new Set(
  (
    "AU AUX AVEC DANS DE DES DU EN ET LA LE LES OU PAR POUR SUR UN UNE D L " +
    "SARL SARLU SAS SASU EURL EI EIRL SA SNC SCI SCOP SOCIETE STE ETS ETABLISSEMENTS ENTREPRISE"
  ).split(" "),
);

/** « Éts Côté-Sud » → « ETS COTE SUD » : lettres et chiffres seulement, sans accent. */
function plain(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/œ/gi, "oe")
    .replace(/æ/gi, "ae")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

function searchWords(query: string): string[] {
  const words = plain(query).split(" ").filter(Boolean);
  const useful = words.filter((word) => !IGNORED.has(word));
  return (useful.length ? useful : words).slice(0, MAX_WORDS);
}

const NAME_FIELDS = [
  "raisonSociale",
  "nomUniteLegale",
  "nomUsageUniteLegale",
  "prenomUsuelUniteLegale",
] as const;

/**
 * Requête `q` de l'INSEE : le siège des entreprises en activité dont le nom contient chaque mot.
 * À partir du deuxième mot, la commune ou le code postal conviennent aussi (« plomberie nice »).
 * Un SIREN ou un SIRET complet retrouve l'entreprise, même fermée. `null` : rien à chercher.
 * Les mots ne contiennent que des lettres et des chiffres : aucun opérateur ne peut s'y glisser.
 */
export function sireneSearchQuery(query: string): string | null {
  if (query.length > SIRENE_SEARCH_MAX_LENGTH) return null;
  const digits = query.replace(/[\s.]/g, "");
  if (/^(\d{9}|\d{14})$/.test(digits)) {
    return `siren:${digits.slice(0, 9)} AND etablissementSiege:true`;
  }
  const words = searchWords(query);
  if (words.join("").length < SIRENE_SEARCH_MIN_LENGTH) return null;
  const clauses = words.map((word, index) => {
    const fields = [
      // Le mot entier d'abord : l'INSEE le classe avant les noms qui commencent seulement par lui.
      `raisonSociale:${word}`,
      ...(word.length >= 2 ? NAME_FIELDS.map((field) => `${field}:${word}*`) : []),
    ];
    if (index > 0) {
      fields.push(
        /^\d{5}$/.test(word)
          ? `codePostalEtablissement:${word}`
          : `libelleCommuneEtablissement:${word}*`,
      );
    }
    return `(${fields.join(" OR ")})`;
  });
  return [...clauses, "etablissementSiege:true", "etatAdministratifUniteLegale:A"].join(" AND ");
}

/** Champs utiles seulement : la réponse complète de l'INSEE est dix fois plus lourde. */
const FIELDS = [
  "siren",
  "siret",
  "etatAdministratifUniteLegale",
  "denominationUniteLegale",
  "nomUniteLegale",
  "nomUsageUniteLegale",
  "prenom1UniteLegale",
  "prenomUsuelUniteLegale",
  "categorieJuridiqueUniteLegale",
  "activitePrincipaleUniteLegale",
  "dateCreationUniteLegale",
  "numeroVoieEtablissement",
  "indiceRepetitionEtablissement",
  "typeVoieEtablissement",
  "libelleVoieEtablissement",
  "codePostalEtablissement",
  "libelleCommuneEtablissement",
  "codeCommuneEtablissement",
  "coordonneeLambertAbscisseEtablissement",
  "coordonneeLambertOrdonneeEtablissement",
  "dateDebut",
  "dateFin",
  "etatAdministratifEtablissement",
].join(",");

export function sireneSearchUrl(baseUrl: string, query: string): string | null {
  const q = sireneSearchQuery(query);
  if (!q) return null;
  const params = new URLSearchParams({
    q,
    nombre: String(SIRENE_SEARCH_FETCHED),
    champs: FIELDS,
    masquerValeursNulles: "true",
  });
  return `${baseUrl.replace(/\/+$/, "")}/siret?${params}`;
}

/** Une entreprise au format de l'annuaire de l'État (champs lus par `parseCompanySearch`). */
export type AnnuaireCompany = {
  siren: string;
  nom_raison_sociale: string | null;
  nom_complet: string | null;
  nature_juridique: string | null;
  etat_administratif: string | null;
  activite_principale: string | null;
  date_creation: string | null;
  siege: {
    siret: string;
    etat_administratif: string | null;
    adresse: string | null;
    code_postal: string | null;
    libelle_commune: string | null;
    commune: string | null;
    latitude: number | null;
    longitude: number | null;
  };
  dirigeants: { type_dirigeant: string; nom: string; prenoms: string; qualite: string | null }[];
};

type Obj = Record<string, unknown>;

function isObj(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Chaîne exploitable : non vide et non masquée (« [ND] » = non diffusible). */
function str(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  return v === "" || v === "[ND]" ? null : v;
}

/**
 * Coordonnées Lambert 93 de l'INSEE → latitude et longitude (projection conique conforme de
 * l'IGN, ellipsoïde GRS 80). Hors de la métropole, l'INSEE utilise d'autres projections : `null`.
 */
export function lambert93ToWgs84(x: number, y: number): { lat: number; lon: number } | null {
  if (!(x > 0 && x < 1_300_000 && y > 6_000_000 && y < 7_200_000)) return null;
  const n = 0.725607765053267;
  const c = 11_754_255.426096;
  const xs = 700_000;
  const ys = 12_655_612.049876;
  const e = 0.0818191910428158;
  const r = Math.hypot(x - xs, y - ys);
  const gamma = Math.atan((x - xs) / (ys - y));
  const isometric = -Math.log(r / c) / n;
  let lat = 2 * Math.atan(Math.exp(isometric)) - Math.PI / 2;
  for (let i = 0; i < 8; i++) {
    const s = e * Math.sin(lat);
    lat = 2 * Math.atan(((1 + s) / (1 - s)) ** (e / 2) * Math.exp(isometric)) - Math.PI / 2;
  }
  const round = (value: number) => Math.round(value * 1e6) / 1e6;
  return { lat: round((lat * 180) / Math.PI), lon: round((gamma / n) * (180 / Math.PI) + 3) };
}

function coordinates(adr: Obj, postcode: string | null) {
  if (postcode && /^9[78]/.test(postcode)) return null;
  const x = Number(str(adr.coordonneeLambertAbscisseEtablissement) ?? NaN);
  const y = Number(str(adr.coordonneeLambertOrdonneeEtablissement) ?? NaN);
  return Number.isFinite(x) && Number.isFinite(y) ? lambert93ToWgs84(x, y) : null;
}

/** Entrepreneur individuel (catégorie 1000) : l'INSEE donne son nom, il est son propre dirigeant. */
const SOLE_TRADER = "1000";

function toAnnuaire(etab: unknown): AnnuaireCompany | null {
  if (!isObj(etab)) return null;
  const siret = str(etab.siret);
  const siren = str(etab.siren);
  if (!siret || !siren) return null;
  const ul = isObj(etab.uniteLegale) ? etab.uniteLegale : {};
  const adr = isObj(etab.adresseEtablissement) ? etab.adresseEtablissement : {};
  const periods = Array.isArray(etab.periodesEtablissement) ? etab.periodesEtablissement : [];
  const period = periods.find((p): p is Obj => isObj(p) && p.dateFin == null) ?? {};

  const legalForm = str(ul.categorieJuridiqueUniteLegale);
  const firstName = str(ul.prenomUsuelUniteLegale) ?? str(ul.prenom1UniteLegale);
  const lastName = str(ul.nomUsageUniteLegale) ?? str(ul.nomUniteLegale);
  const name = str(ul.denominationUniteLegale);
  const fullName = [firstName, lastName].filter(Boolean).join(" ") || null;
  if (!name && !fullName) return null;

  const postcode = str(adr.codePostalEtablissement);
  const city = str(adr.libelleCommuneEtablissement);
  const address = [
    adr.numeroVoieEtablissement,
    adr.indiceRepetitionEtablissement,
    adr.typeVoieEtablissement,
    adr.libelleVoieEtablissement,
    postcode,
    city,
  ]
    .map(str)
    .filter(Boolean)
    .join(" ");
  const point = coordinates(adr, postcode);

  return {
    siren,
    nom_raison_sociale: name,
    nom_complet: name ?? fullName,
    nature_juridique: legalForm,
    etat_administratif: str(ul.etatAdministratifUniteLegale),
    activite_principale:
      str(ul.activitePrincipaleUniteLegale) ?? str(period.activitePrincipaleEtablissement),
    date_creation: str(ul.dateCreationUniteLegale),
    siege: {
      siret,
      etat_administratif: str(period.etatAdministratifEtablissement),
      adresse: address || null,
      code_postal: postcode,
      libelle_commune: city,
      commune: str(adr.codeCommuneEtablissement),
      latitude: point?.lat ?? null,
      longitude: point?.lon ?? null,
    },
    dirigeants:
      legalForm === SOLE_TRADER && firstName && lastName
        ? [
            {
              type_dirigeant: "personne physique",
              nom: lastName,
              prenoms: firstName,
              qualite: null,
            },
          ]
        : [],
  };
}

/** Plus le nom ressemble à la recherche, plus l'entreprise est en haut ; un siège fermé, en bas. */
function closeness(company: AnnuaireCompany, words: string[]): number {
  const name = plain(company.nom_raison_sociale ?? company.nom_complet ?? "");
  const own = name.split(" ").filter((word) => !IGNORED.has(word));
  const wanted = words.join(" ");
  let score = company.siege.etat_administratif === "A" ? 0 : -10_000;
  if (own.join(" ") === wanted) score += 1000;
  else if (own.join(" ").startsWith(wanted)) score += 100;
  for (const word of words) {
    if (own.includes(word)) score += 20;
    else if (own.some((w) => w.startsWith(word))) score += 8;
  }
  // À ressemblance égale : le bâtiment d'abord (divisions 41 à 43), puis le nom le plus court.
  if (/^4[123]/.test(company.activite_principale ?? "")) score += 5;
  return score - Math.min(own.length, 9) / 10;
}

/**
 * Réponse de l'INSEE → entreprises au format de l'annuaire, les plus ressemblantes d'abord.
 * Lecture défensive : une réponse inattendue donne une liste vide, jamais d'exception.
 */
export function sireneSearchResults(body: unknown, query: string): AnnuaireCompany[] {
  const list = isObj(body) && Array.isArray(body.etablissements) ? body.etablissements : [];
  const words = searchWords(query);
  return list
    .flatMap((etab, rank) => {
      const company = toAnnuaire(etab);
      return company ? [{ company, rank, score: closeness(company, words) }] : [];
    })
    .sort((a, b) => b.score - a.score || a.rank - b.rank)
    .slice(0, SIRENE_SEARCH_RESULTS)
    .map(({ company }) => company);
}
