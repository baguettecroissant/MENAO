/**
 * Reprise des données d'un autre logiciel (F-519, ADR 0676) : d'où vient l'artisan, ce qu'est chaque
 * fichier déposé, et la lecture de ses clients (colonnes, fiches à compléter, fiches déjà là).
 * Logique pure, partagée par la fonction de lecture et les écrans.
 */
// Autonome (aucun import) : fichier lu tel quel par la fonction Deno data-import.

export type SheetCell = string | number | null;

/** Logiciels proposés, dans l'ordre de l'écran ; leurs noms et leurs chemins sont dans les textes. */
export const IMPORT_SOURCES = [
  "obat",
  "tolteck",
  "batappli",
  "ebp",
  "vertuoza",
  "costructor",
  "batigest",
  "progbat",
  "henrri",
  "excel",
  "autre",
] as const;
export type ImportSource = (typeof IMPORT_SOURCES)[number];
export const isImportSource = (value: unknown): value is ImportSource =>
  typeof value === "string" && (IMPORT_SOURCES as readonly string[]).includes(value);

/** Les quatre piles. */
export const IMPORT_PILES = ["clients", "prix", "devis", "factures"] as const;
export type ImportPile = (typeof IMPORT_PILES)[number];
export type ImportFileKind = ImportPile | "autre";
/** Pourquoi un fichier n'est pas repris ; le texte est à l'écran. */
export const IMPORT_REJECTIONS = [
  "illisible",
  "achat",
  "liste",
  "prix_pdf",
  "clients_pdf",
  "trop_de_pages",
  "decoupe",
  "autre",
] as const;
export type ImportRejection = (typeof IMPORT_REJECTIONS)[number];

// ——— Fichiers déposés
export const IMPORT_MAX_FILE_BYTES = 15 * 1024 * 1024;
/** Une archive complète : plusieurs années de factures. */
export const IMPORT_MAX_FILES = 1500;
/** Pages lues au plus dans un même PDF (toutes les factures d'un coup). */
export const IMPORT_MAX_PDF_PAGES = 300;
/** Pages lues à la fois. */
export const IMPORT_PAGES_PER_READ = 20;

export const IMPORT_FILE_TYPES = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  pdf: "application/pdf",
  jpg: "image/jpeg",
  png: "image/png",
} as const;
export type ImportExtension = keyof typeof IMPORT_FILE_TYPES;

/** Extension gardée pour un fichier choisi ; null s'il n'est pas lisible ici. */
export function importExtension(name: string): ImportExtension | "zip" | null {
  const ext = /\.([a-z0-9]+)$/i.exec(name.trim())?.[1]?.toLowerCase();
  if (ext === "zip") return "zip";
  if (ext === "jpeg") return "jpg";
  if (ext === "txt" || ext === "tsv") return "csv";
  return ext && ext in IMPORT_FILE_TYPES ? (ext as ImportExtension) : null;
}

/** Fichiers cachés d'une archive (macOS, Windows) : jamais montrés. */
export const isHiddenEntry = (path: string) =>
  path.endsWith("/") ||
  /(^|\/)(__MACOSX\/|\.)/.test(path) ||
  /(^|\/)(thumbs\.db|desktop\.ini)$/i.test(path);

// ——— Texte
export const foldText = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
const compact = (value: string) => foldText(value).replace(/[^a-z0-9]/g, "");
export const sheetText = (cell: SheetCell | undefined): string =>
  cell === null || cell === undefined ? "" : String(cell).replace(/\s+/g, " ").trim();

// ——— Colonnes des clients
export const CLIENT_ROLES = [
  "nom",
  "prenom",
  "societe",
  "tel",
  "mail",
  "adresse",
  "cp",
  "ville",
  "siren",
  "note",
  "non",
] as const;
export type ClientRole = (typeof CLIENT_ROLES)[number];
/** Deux colonnes peuvent se compléter : fixe et portable, adresse et complément. */
const REPEATED: readonly ClientRole[] = ["tel", "adresse", "note"];

/** Ce que dit le titre d'une colonne de clients ; null s'il ne dit rien. */
export function clientRoleOfHeader(title: string): ClientRole | null {
  const c = compact(title);
  if (!c) return null;
  // Adresse de chantier ou de livraison : pas celle du client.
  if (/chantier|livraison|intervention/.test(c)) return null;
  if (/mail|courriel/.test(c)) return "mail";
  if (/^(tel|telephone|mobile|portable|gsm|numerodetelephone|phone|fixe)/.test(c)) return "tel";
  if (/^(cp|codepostal|postal|zip|codepost)/.test(c)) return "cp";
  if (/^(ville|commune|localite|city)/.test(c)) return "ville";
  if (/^(siren|siret|nsiren|nsiret|numerosiren|numerosiret)/.test(c)) return "siren";
  if (/^(adresse|adr|rue|voie|complement|address|ligneadresse)/.test(c)) return "adresse";
  if (/^(prenom|firstname)/.test(c)) return "prenom";
  if (
    /^(raisonsocialenom|nomraisonsociale|nomousociete|nomsociete|nomouraisonsociale)/.test(c) ||
    /^(nom|client|lastname|name|contact|denomination|intitule|tiers)/.test(c)
  ) {
    // « Client n° », « Code client » : un numéro, pas un nom.
    return /^(clientn|clientnum|clientcode|nomfichier|numero)/.test(c) ? null : "nom";
  }
  if (/^(raisonsociale|societe|entreprise|company|organisation)/.test(c)) {
    // « Raison sociale / Nom » : la colonne du nom, société ou non.
    return /nom/.test(c.replace(/^raisonsociale/, "")) ? "nom" : "societe";
  }
  if (/^(note|commentaire|remarque|observation|memo)/.test(c)) return "note";
  return null;
}

/** En-têtes d'une liste de documents (factures, devis) : rien à reprendre sans les fichiers. */
const LIST_HEADER =
  /^(echeance|dateecheance|totalttc|montantttc|totalht|montantht|restedu|resteapayer|numerofacture|nfacture|numerodevis|ndevis|datefacture|datedevis|statut)/;
const QUANTITY_HEADER = /^(qte|quantite|quantites|qt|nbre|nombre)$/;
const LINE_TOTAL_HEADER =
  /^(total|totalht|montant|montantht|prixtotal|prixtotalht|ptht|pt|totalligne)$/;
const DESIGNATION_HEADER =
  /^(designation|libelle|description|descriptif|ouvrage|prestation|article)/;

const filled = (row: readonly SheetCell[] | undefined) =>
  (row ?? []).filter((c) => sheetText(c) !== "");

/** Ligne de titres des clients, parmi les 15 premières ; -1 si aucune. */
export function clientHeaderRow(grid: readonly (readonly SheetCell[])[]): number {
  let best = -1;
  let score = 1;
  grid.slice(0, 15).forEach((row, r) => {
    const roles = new Set(
      row.flatMap((c) => (typeof c === "string" ? (clientRoleOfHeader(c) ?? []) : [])),
    );
    if (roles.size > score) {
      best = r;
      score = roles.size;
    }
  });
  return best;
}

/**
 * Ce qu'est un tableau, d'après ses titres : une liste de clients, une liste de prix, un devis fait
 * au tableur, une liste de documents ; null s'il faut demander à l'IA. `priceTable` : titres de prix
 * reconnus par l'import du catalogue.
 */
export function gridKind(
  grid: readonly (readonly SheetCell[])[],
  priceTable: boolean,
): "clients" | "prix" | "devis" | "liste" | null {
  const header = clientHeaderRow(grid);
  const roles = new Set(
    (grid[header] ?? []).map((c) => clientRoleOfHeader(sheetText(c))).filter(Boolean),
  );
  const reach = (["tel", "mail", "adresse", "cp", "ville"] as const).filter((r) => roles.has(r));
  const named = roles.has("nom") || roles.has("societe");
  // « Client, N° facture, Échéance, Total TTC » : des documents, pas des personnes.
  const documents = Math.max(
    0,
    ...grid
      .slice(0, 15)
      .map((row) => row.filter((c) => LIST_HEADER.test(compact(sheetText(c)))).length),
  );
  // Un devis au tableur : désignation, quantité et total sur la même ligne.
  for (const row of grid.slice(0, 60)) {
    const cells = row.map((c) => compact(sheetText(c)));
    if (
      cells.some((c) => DESIGNATION_HEADER.test(c)) &&
      cells.some((c) => QUANTITY_HEADER.test(c)) &&
      cells.some((c) => LINE_TOTAL_HEADER.test(c))
    ) {
      return "devis";
    }
  }
  if (documents >= 2) return "liste";
  if (named && reach.length >= 1) return "clients";
  if (priceTable) return "prix";
  return null;
}

/** Colonnes d'une liste de clients : par leurs titres, puis par leur contenu. */
export function recognizeClientColumns(grid: readonly (readonly SheetCell[])[]): {
  headerRow: number;
  roles: ClientRole[];
} {
  const headerRow = clientHeaderRow(grid);
  const width = Math.min(
    40,
    grid.slice(0, 50).reduce((w, row) => Math.max(w, row.length), 0),
  );
  const roles: ClientRole[] = Array.from({ length: width }, () => "non");
  const taken = new Set<ClientRole>();
  const put = (i: number, role: ClientRole) => {
    if (taken.has(role) && !REPEATED.includes(role)) return;
    roles[i] = role;
    taken.add(role);
  };
  (headerRow >= 0 ? grid[headerRow] : [])?.slice(0, width).forEach((cell, i) => {
    const role = clientRoleOfHeader(sheetText(cell));
    if (role) put(i, role);
  });
  const sample = grid.slice(headerRow + 1, headerRow + 51);
  const share = (i: number, test: RegExp) => {
    const cells = filled(sample.map((row) => row[i] ?? null)).map(sheetText);
    return cells.length ? cells.filter((c) => test.test(c)).length / cells.length : 0;
  };
  // Colonnes sans titre, ou au titre inconnu, dont le contenu parle.
  for (let i = 0; i < width; i++) {
    if (roles[i] !== "non") continue;
    if (!taken.has("mail") && share(i, /^\S+@\S+\.\S+$/) > 0.6) put(i, "mail");
    else if (!taken.has("tel") && share(i, /^(\+33|0)?[\s.]*[1-9]([\s.-]*\d{2}){4}$/) > 0.7)
      put(i, "tel");
    else if (!taken.has("cp") && share(i, /^\d{5}$/) > 0.8) put(i, "cp");
  }
  return { headerRow, roles };
}

// ——— Fiches
export type ImportClientFields = {
  kind: "particulier" | "pro";
  firstName: string | null;
  lastName: string | null;
  companyName: string | null;
  siren: string | null;
  email: string | null;
  phone: string | null;
  adresse: string | null;
  codePostal: string | null;
  ville: string | null;
  notes: string | null;
};
export type ImportClient = ImportClientFields & {
  /** Ligne du fichier, comme le tableur la numérote. */
  line: number;
};
export type ClientGap = "nom" | "tel" | "mail";
export type ClientToFix = {
  line: number;
  /** De quoi reconnaître la fiche : son nom, sinon son téléphone ou son e-mail. */
  label: string;
  place: string | null;
  gap: ClientGap;
  value: string;
};
/** Corrections de l'artisan, par ligne du fichier. */
export type ClientFixes = Record<string, Partial<Record<ClientGap, string>>>;

const COMPANY =
  /(^|[\s.(])(sarl|sas|sasu|eurl|sci|scp|scop|selarl|snc|sa|ste|societe|ets|etablissements?|entreprise|copropriete|copro|syndic|syndicat|residence|mairie|commune|association|asso|cabinet|agence|immobiliere?|immo|regie|hotel|restaurant|pharmacie|ecole|college|lycee|clinique|garage|boulangerie|office|conseil|communaute|paroisse|fondation|groupe|holding|gmbh|ltd)([\s.),]|$)/;
/** « SARL Martin », « Copropriété Le Mistral » : une société, même rangée dans la colonne du nom. */
export const looksLikeCompany = (name: string) => COMPANY.test(foldText(name));

const CIVILITY =
  /^(m\.?\s*(et|&|ou)\s*mme\.?|mme\.?\s*(et|&|ou)\s*m\.?|monsieur\s+et\s+madame|m\.?|mr\.?|mme\.?|mlle\.?|monsieur|madame|mademoiselle)\s+/i;
const isUpper = (word: string) =>
  /\p{Lu}/u.test(word) && word === word.toUpperCase() && word.length > 1;
/** « ROUSSEL » devient « Roussel », « LE GOFF » « Le Goff » ; un nom déjà écrit normalement ne bouge pas. */
export const properName = (name: string) =>
  name
    .split(" ")
    .map((w) =>
      isUpper(w)
        ? w
            .toLowerCase()
            .replace(/(^|[-'’])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase())
        : w,
    )
    .join(" ");

/**
 * « ROUSSEL Lucie » : la casse dit lequel est le nom. « Lucie Roussel » ne le dit pas : le tout
 * reste ensemble dans le nom, plutôt que d'inverser sans savoir.
 */
export function splitImportedName(full: string): { firstName: string | null; lastName: string } {
  const name = full.replace(CIVILITY, "").trim();
  const words = name.split(" ").filter(Boolean);
  const last = words.filter(isUpper);
  const first = words.filter((w) => !isUpper(w));
  if (last.length > 0 && first.length > 0) {
    return { firstName: first.join(" "), lastName: properName(last.join(" ")) };
  }
  return { firstName: null, lastName: properName(name) };
}

/**
 * Téléphone : « 0639982140 », « +33 6 39 98 21 40 », « 639982140 » (zéro mangé par le tableur) →
 * « 06 39 98 21 40 ». Étranger gardé tel quel. null s'il est vide, undefined s'il est incomplet.
 */
export function parseImportPhone(raw: string): string | null | undefined {
  const text = raw.trim();
  if (!text) return null;
  let digits = text.replace(/[^\d+]/g, "");
  if (!digits) return undefined;
  if (/^(\+33|0033)/.test(digits)) digits = `0${digits.replace(/^(\+33|0033)0?/, "")}`;
  else if (/^33[1-9]\d{8}$/.test(digits)) digits = `0${digits.slice(2)}`;
  else if (/^\+\d{8,15}$/.test(digits)) return text.slice(0, 20);
  else if (/^[1-9]\d{8}$/.test(digits)) digits = `0${digits}`;
  return /^0[1-9]\d{8}$/.test(digits) ? digits.replace(/(\d{2})(?=\d)/g, "$1 ") : undefined;
}

/** E-mail en minuscules ; null s'il est vide, undefined s'il est incomplet. */
export function parseImportEmail(raw: string): string | null | undefined {
  const text = raw
    .trim()
    .toLowerCase()
    .replace(/^mailto:/, "");
  if (!text) return null;
  const first = text.split(/[\s;,/]+/).find((part) => part.includes("@")) ?? text;
  return /^[^@\s]+@[^@\s]+\.[^@\s.]{2,}$/.test(first) && first.length <= 254 ? first : undefined;
}

/** « Code postal » d'un tableur : le zéro de tête perdu (6200) est remis. */
export function parseImportPostalCode(cell: SheetCell | undefined): string | null {
  const text = sheetText(cell).replace(/\s/g, "");
  if (!text) return null;
  return (/^\d{4}$/.test(text) ? `0${text}` : text).slice(0, 10);
}

const clip = (text: string, max: number) => (text ? text.slice(0, max) : null);

/** Fiches du fichier : prêtes, ou à compléter quand un nom, un téléphone ou un e-mail ne va pas. */
export function buildClients(
  grid: readonly (readonly SheetCell[])[],
  headerRow: number,
  roles: readonly ClientRole[],
  fixes: ClientFixes = {},
): { ready: ImportClient[]; toFix: ClientToFix[] } {
  const ready: ImportClient[] = [];
  const toFix: ClientToFix[] = [];
  const all = (row: readonly SheetCell[], role: ClientRole) =>
    roles.flatMap((r, i) => (r === role ? [sheetText(row[i])] : [])).filter(Boolean);
  grid.slice(headerRow + 1).forEach((row, k) => {
    const line = headerRow + 2 + k;
    const fix = fixes[String(line)] ?? {};
    const one = (role: ClientRole) => all(row, role)[0] ?? "";
    const company = one("societe");
    const name = [one("prenom"), one("nom")].filter(Boolean).join(" ") || fix.nom?.trim() || "";
    const phones = all(row, "tel");
    const rawPhone = fix.tel ?? phones.find((p) => parseImportPhone(p)) ?? phones[0] ?? "";
    // Un portable passe devant le fixe : c'est lui qui reçoit les SMS.
    const mobile = fix.tel
      ? undefined
      : phones.map(parseImportPhone).find((p) => p && /^0[67]/.test(p));
    const phone = mobile ?? parseImportPhone(rawPhone);
    const rawMail = fix.mail ?? one("mail");
    const email = parseImportEmail(rawMail);
    const ville = one("ville");
    // Ligne vide, ou pied de tableau (« Total : 214 ») sans rien pour joindre quelqu'un.
    if (!company && !name && !rawPhone && !rawMail) return;
    if (/^(total|nombre de|page \d)/.test(foldText(name || company)) && !rawPhone && !rawMail)
      return;
    const label = company || name || rawPhone || rawMail;
    const gap = (what: ClientGap, value: string) =>
      toFix.push({ line, label, place: ville || null, gap: what, value });
    if (!company && !name) return void gap("nom", "");
    if (phone === undefined) return void gap("tel", rawPhone);
    if (email === undefined) return void gap("mail", rawMail);

    const siren = one("siren").replace(/\D/g, "").slice(0, 9);
    const pro = Boolean(company) || looksLikeCompany(name) || siren.length === 9;
    const person = one("prenom")
      ? { firstName: properName(one("prenom")), lastName: properName(one("nom")) || null }
      : splitImportedName(one("nom") || fix.nom?.trim() || "");
    ready.push({
      line,
      kind: pro ? "pro" : "particulier",
      // Société rangée dans la colonne du nom : pas de personne à inventer.
      firstName: pro && !company ? null : clip(person.firstName ?? "", 80),
      lastName: pro && !company ? null : clip(person.lastName ?? "", 80),
      companyName: pro ? clip(company || name, 160) : null,
      siren: pro && siren.length === 9 ? siren : null,
      email,
      phone,
      adresse: clip(all(row, "adresse").join(", "), 300),
      codePostal: parseImportPostalCode(one("cp")),
      ville: clip(ville, 100),
      notes: clip(all(row, "note").join("\n"), 1000),
    });
  });
  return { ready, toFix };
}

/** Une fiche déjà dans le carnet. */
export type KnownClient = {
  id: string;
  firstName: string | null;
  lastName: string | null;
  companyName: string | null;
  email: string | null;
  phone: string | null;
  codePostal: string | null;
};
export type ClientMatch = "mail" | "tel" | "nom";

const digits = (phone: string | null) => (phone ?? "").replace(/\D/g, "").replace(/^33/, "0");
/** Les mots du nom, sans ordre : « ROUSSEL Lucie » et « Lucie Roussel » se reconnaissent. */
export const clientNameKey = (...parts: (string | null | undefined)[]) =>
  foldText(parts.filter(Boolean).join(" "))
    .replace(CIVILITY, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .sort()
    .join(" ");
const keyOf = (c: Pick<ImportClientFields, "companyName" | "firstName" | "lastName">) =>
  c.companyName ? clientNameKey(c.companyName) : clientNameKey(c.firstName, c.lastName);

/** La fiche du carnet qui est la même personne : même e-mail, même téléphone et nom proche, ou même nom sans contradiction. */
export function findClient(
  client: Pick<
    ImportClientFields,
    "companyName" | "firstName" | "lastName" | "email" | "phone" | "codePostal"
  >,
  known: readonly KnownClient[],
): { id: string; by: ClientMatch } | null {
  const key = keyOf(client);
  const email = client.email?.toLowerCase();
  const sameName = known.filter((k) => key !== "" && keyOf(k) === key);
  const byMail = email ? known.find((k) => k.email?.toLowerCase() === email) : undefined;
  // Un syndic gère plusieurs copropriétés avec le même e-mail : le nom tranche s'il le peut.
  if (byMail) {
    const exact = sameName.find((k) => k.email?.toLowerCase() === email);
    if (exact) return { id: exact.id, by: "mail" };
    if (!client.companyName || !byMail.companyName) return { id: byMail.id, by: "mail" };
  }
  const phone = digits(client.phone);
  const byPhone = phone ? sameName.find((k) => digits(k.phone) === phone) : undefined;
  if (byPhone) return { id: byPhone.id, by: "tel" };
  const quiet = sameName.filter(
    (k) =>
      (!k.email || !email || k.email.toLowerCase() === email) &&
      (!k.phone || !phone || digits(k.phone) === phone) &&
      (!k.codePostal || !client.codePostal || k.codePostal === client.codePostal),
  );
  return quiet.length === 1 && quiet[0] ? { id: quiet[0].id, by: "nom" } : null;
}

export type ClientPlan = {
  /** Nouvelles fiches. */
  fresh: ImportClient[];
  /** Fiches déjà chez lui : complétées, jamais écrasées. */
  known: { client: ImportClient; id: string; by: ClientMatch }[];
  /** Répétées dans le fichier : comptées une fois. */
  repeated: number;
};

/** Range les fiches du fichier face au carnet ; une fiche répétée complète la première. */
export function planClients(
  clients: readonly ImportClient[],
  carnet: readonly KnownClient[],
): ClientPlan {
  const plan: ClientPlan = { fresh: [], known: [], repeated: 0 };
  const byKey = new Map<string, ImportClient>();
  for (const client of clients) {
    const match = findClient(client, carnet);
    if (match) {
      plan.known.push({ client, ...match });
      continue;
    }
    const key = `${keyOf(client)}|${client.email ?? digits(client.phone)}`;
    const twin = byKey.get(key);
    if (twin) {
      plan.repeated++;
      for (const field of [
        "email",
        "phone",
        "adresse",
        "codePostal",
        "ville",
        "siren",
        "notes",
      ] as const)
        twin[field] ??= client[field];
      continue;
    }
    const kept = { ...client };
    byKey.set(key, kept);
    plan.fresh.push(kept);
  }
  return plan;
}

/** La fiche qui porte ce nom, écrit d'un bloc sur un devis ou une facture ; null si deux l'ont. */
export function clientIdByName(name: string | null, known: readonly KnownClient[]): string | null {
  const key = clientNameKey(name);
  if (!key) return null;
  const found = known.filter(
    (k) => keyOf(k) === key || clientNameKey(k.firstName, k.lastName) === key,
  );
  return found.length === 1 && found[0] ? found[0].id : null;
}

/** Prix d'achat chez un fournisseur, ou prix de vente : d'après les titres et le nom du fichier. */
export function priceListKind(
  titles: readonly SheetCell[],
  fileName: string,
): "ouvrages" | "fournitures" {
  const all = [...titles.map(sheetText), fileName].map(foldText).join(" | ");
  return /achat|fournisseur|fourniture|negoce|tarif grossiste/.test(all)
    ? "fournitures"
    : "ouvrages";
}

/** Un vieux devis n'est plus « en cours » : plus d'un an, il n'est repris que si l'artisan le demande. */
export function isOldQuote(issuedOn: string | null, today: string): boolean {
  if (!issuedOn) return false;
  return issuedOn < `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`;
}
