/**
 * Reprise des données (F-519, ADR 0676) : ce que l'IA lit dans les PDF et les photos d'un autre
 * logiciel. L'IA relève, le code calcule et signale ce qui ne tombe pas juste, l'artisan vérifie.
 * Montants en centimes, quantités en millièmes.
 */
// Autonome (aucun import) : fichier lu tel quel par la fonction Deno data-import.

const UNITS = ["u", "h", "jour", "m", "ml", "m2", "m3", "kg", "l", "forfait"] as const;
export type ReadUnit = (typeof UNITS)[number];

// ——— Premier tri : quels documents dans ce fichier ?
export const SORTED_TYPES = [
  "devis",
  "facture",
  "avoir",
  "facture_achat",
  "liste_prix",
  "liste_clients",
  "autre",
] as const;
export type SortedType = (typeof SORTED_TYPES)[number];
export type SortedDocument = {
  type: SortedType;
  /** Première et dernière page dans le fichier (1 = la première). */
  from: number;
  to: number;
  numero: string | null;
  issuedOn: string | null;
  clientName: string | null;
  title: string | null;
  totalTtcCents: number | null;
};

/** Seulement pour les nombres : une sortie structurée compte seize types « ou null » au plus. */
const nullable = (type: string, description?: string) => ({
  type: [type, "null"],
  ...(description ? { description } : {}),
});

export function sortJsonSchema(): Record<string, unknown> {
  return {
    type: "object",
    properties: {
      documents: {
        type: "array",
        items: {
          type: "object",
          properties: {
            type: { type: "string", enum: [...SORTED_TYPES] },
            page_debut: { type: "integer" },
            page_fin: { type: "integer" },
            suite: { type: "boolean" },
            numero: { type: "string" },
            date: { type: "string", description: "AAAA-MM-JJ, ou vide" },
            client: { type: "string" },
            objet: { type: "string" },
            total_ttc: nullable("number"),
          },
          required: [
            "type",
            "page_debut",
            "page_fin",
            "suite",
            "numero",
            "date",
            "client",
            "objet",
            "total_ttc",
          ],
          additionalProperties: false,
        },
      },
    },
    required: ["documents"],
    additionalProperties: false,
  };
}

const text = (value: unknown, max: number): string | null => {
  if (typeof value !== "string") return null;
  const clean = value.replace(/\s+/g, " ").trim();
  return clean ? clean.slice(0, max) : null;
};
/** Date réelle, ni avant 1990 ni plus d'un an dans le futur ; null sinon. */
export function readDate(value: unknown, today?: string): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  const limit = Number((today ?? new Date().toISOString()).slice(0, 4)) + 1;
  const year = date.getUTCFullYear();
  return year >= 1990 && year <= limit ? value : null;
}
const cents = (value: unknown, max = 1_000_000_000): number | null =>
  typeof value === "number" && Number.isFinite(value) && Math.abs(value) * 100 <= max
    ? Math.round(Number((value * 100).toFixed(4)))
    : null;
const positive = (value: number | null) => (value !== null && value >= 0 ? value : null);

/** Une lecture de 20 pages : ses documents, recalés sur la page de départ. */
export function normalizeSort(
  raw: unknown,
  offset: number,
  pages: number,
): (SortedDocument & { suite: boolean })[] {
  const list = (raw as { documents?: unknown } | null)?.documents;
  if (!Array.isArray(list)) return [];
  return list.flatMap((item) => {
    const d = item as Record<string, unknown>;
    if (!SORTED_TYPES.includes(d.type as SortedType)) return [];
    const page = (v: unknown, fallback: number) =>
      typeof v === "number" && Number.isInteger(v) ? Math.min(Math.max(v, 1), pages) : fallback;
    const from = page(d.page_debut, 1);
    const total = cents(d.total_ttc);
    return [
      {
        type: d.type as SortedType,
        suite: d.suite === true,
        from: from + offset,
        to: Math.max(from, page(d.page_fin, from)) + offset,
        numero: text(d.numero, 60),
        issuedOn: readDate(d.date),
        clientName: text(d.client, 160),
        title: text(d.objet, 200),
        // Un avoir s'imprime parfois en négatif : le signe est dans son type.
        totalTtcCents: total === null ? null : Math.abs(total),
      },
    ];
  });
}

/** Un document coupé entre deux lectures redevient un seul. */
export function mergeSorted(
  parts: readonly (SortedDocument & { suite: boolean })[],
): SortedDocument[] {
  const out: SortedDocument[] = [];
  for (const { suite, ...doc } of [...parts].sort((a, b) => a.from - b.from)) {
    const last = out[out.length - 1];
    const same =
      last &&
      ((doc.numero !== null && doc.numero === last.numero && doc.type === last.type) ||
        (suite && doc.numero === null && doc.from > last.from));
    if (last && same) {
      last.to = Math.max(last.to, doc.to);
      last.totalTtcCents = doc.totalTtcCents ?? last.totalTtcCents;
      last.clientName ??= doc.clientName;
      last.issuedOn ??= doc.issuedOn;
      last.title ??= doc.title;
    } else out.push(doc);
  }
  return out;
}

/** Pages d'un fichier que n'occupe aucun vrai document, regroupées. */
function loosePages(
  docs: readonly SortedDocument[],
  pages: number,
): { from: number; to: number }[] {
  const real = docs.filter((d) => d.type !== "autre");
  const out: { from: number; to: number }[] = [];
  for (let page = 1; page <= pages; page++) {
    if (real.some((d) => d.from <= page && page <= d.to)) continue;
    const last = out[out.length - 1];
    if (last && last.to === page - 1) last.to = page;
    else out.push({ from: page, to: page });
  }
  return out;
}

/**
 * Pages à relire à part : au milieu d'un grand PDF, l'IA en oublie parfois une, ou la met dans
 * « autre ». Rien à relire quand le fichier ne contient aucun vrai document.
 */
export function pagesToReread(
  docs: readonly SortedDocument[],
  pages: number,
  size: number,
): { from: number; to: number }[] {
  if (!docs.some((d) => d.type !== "autre")) return [];
  return loosePages(docs, pages).flatMap(({ from, to }) =>
    Array.from({ length: Math.ceil((to - from + 1) / size) }, (_, i) => ({
      from: from + i * size,
      to: Math.min(to, from + (i + 1) * size - 1),
    })),
  );
}

/**
 * Les vrais documents d'un fichier, sans perdre une page : celles que personne ne reconnaît restent
 * avec le document qui les précède (le premier, pour une page de garde).
 */
export function keepEveryPage(docs: readonly SortedDocument[], pages: number): SortedDocument[] {
  const real = docs.filter((d) => d.type !== "autre").map((d) => ({ ...d }));
  for (const { from, to } of loosePages(real, pages)) {
    const before = real.filter((d) => d.to < from).sort((a, b) => b.to - a.to)[0];
    if (before) before.to = to;
    else if (real[0]) real[0].from = from;
  }
  return real;
}

// ——— Devis en cours
export type QuoteDoubt = "quantite" | "prix" | "tva";
export type ReadLine = {
  section: string | null;
  designation: string;
  description: string | null;
  quantityMilli: number | null;
  unit: ReadUnit;
  unitLabel: string | null;
  unitPriceHtCents: number | null;
  vatRateBp: number | null;
  /** Total imprimé sur la ligne : sert à vérifier, jamais repris tel quel. */
  printedTotalCents: number | null;
  isOption: boolean;
  doubt: QuoteDoubt | null;
};
export type ReadQuote = {
  numero: string | null;
  issuedOn: string | null;
  title: string | null;
  client: {
    companyName: string | null;
    firstName: string | null;
    lastName: string | null;
    siren: string | null;
    email: string | null;
    phone: string | null;
    adresse: string | null;
    codePostal: string | null;
    ville: string | null;
  };
  site: { adresse: string | null; codePostal: string | null; ville: string | null } | null;
  lines: ReadLine[];
  discountCents: number;
  /** Totaux imprimés sur l'original. */
  printed: { ht: number | null; tva: number | null; ttc: number | null };
  signed: boolean;
  signedOn: string | null;
  /** Acompte marqué reçu sur l'original. */
  depositCents: number;
  depositRef: string | null;
};

export function quoteJsonSchema(): Record<string, unknown> {
  const place = {
    adresse: { type: "string" },
    code_postal: { type: "string" },
    ville: { type: "string" },
  };
  const closed = (properties: Record<string, unknown>) => ({
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  });
  return closed({
    lisible: { type: "boolean" },
    numero: { type: "string" },
    date: { type: "string", description: "AAAA-MM-JJ, ou vide" },
    objet: { type: "string" },
    client: closed({
      societe: { type: "string" },
      prenom: { type: "string" },
      nom: { type: "string" },
      siren: { type: "string" },
      email: { type: "string" },
      telephone: { type: "string" },
      ...place,
    }),
    chantier: closed(place),
    lignes: {
      type: "array",
      items: closed({
        partie: { type: "string" },
        designation: { type: "string" },
        detail: { type: "string" },
        quantite: nullable("number"),
        unite: { type: "string", enum: [...UNITS, "autre"] },
        unite_ecrite: { type: "string" },
        prix_unitaire_ht: nullable("number"),
        tva: nullable("number", "Taux en pourcentage : 5.5, 10 ou 20"),
        total_ht: nullable("number"),
        option: { type: "boolean" },
        douteux: { type: "string", enum: ["non", "quantite", "prix", "tva"] },
      }),
    },
    remise_ht: nullable("number"),
    total_ht: nullable("number"),
    total_tva: nullable("number"),
    total_ttc: nullable("number"),
    signe: { type: "boolean" },
    signe_le: { type: "string", description: "AAAA-MM-JJ, ou vide" },
    acompte_recu: nullable("number"),
    acompte_reference: { type: "string" },
  });
}

/** quantité × prix, arrondi comme le fait un devis MENAO. */
export const readLineTotal = (quantityMilli: number, unitPriceHtCents: number) =>
  Math.round((quantityMilli * unitPriceHtCents) / 1000);

const VAT: readonly number[] = [0, 550, 1000, 2000];

/** Ce qui ne tombe pas juste sur une ligne, une fois les corrections faites. */
function doubtOf(
  line: Pick<ReadLine, "quantityMilli" | "unitPriceHtCents" | "vatRateBp" | "printedTotalCents">,
  flagged: QuoteDoubt | null,
): QuoteDoubt | null {
  if (line.quantityMilli === null) return "quantite";
  if (line.unitPriceHtCents === null) return "prix";
  if (line.vatRateBp === null) return "tva";
  const total = readLineTotal(line.quantityMilli, line.unitPriceHtCents);
  // Un centime d'arrondi par ligne selon les logiciels.
  if (line.printedTotalCents !== null && Math.abs(total - line.printedTotalCents) > 1) {
    return flagged ?? "quantite";
  }
  // Ligne qui tombe juste : la quantité et le prix se confirment l'un l'autre.
  return line.printedTotalCents !== null && flagged !== "tva" ? null : flagged;
}

/** Réponse de l'IA nettoyée ; null si aucun poste n'a pu être lu. */
export function normalizeQuote(raw: unknown, vatExempt: boolean): ReadQuote | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (r.lisible === false || !Array.isArray(r.lignes)) return null;
  const record = (v: unknown) => (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const client = record(r.client);
  const site = record(r.chantier);
  const siren = (text(client.siren, 30) ?? "").replace(/\D/g, "").slice(0, 9);
  const lines: ReadLine[] = [];
  // Taux commun du devis : total de TVA ÷ total HT, quand il est écrit une seule fois en bas.
  const ht = cents(r.total_ht);
  const tva = cents(r.total_tva);
  const common = ht && tva !== null ? Math.round((tva * 10000) / ht) : null;
  const commonRate =
    common === null ? null : (VAT.find((rate) => Math.abs(rate - common) <= 3) ?? null);
  let discountCents = Math.abs(cents(r.remise_ht) ?? 0);
  for (const item of r.lignes.slice(0, 500)) {
    const l = record(item);
    const designation = text(l.designation, 2000);
    if (!designation) continue;
    const printed = cents(l.total_ht);
    const price = cents(l.prix_unitaire_ht, 100_000_000);
    // « Remise : −200 € » écrite comme une ligne : c'est une remise, pas un ouvrage.
    if ((printed !== null && printed < 0) || (price !== null && price < 0)) {
      discountCents += Math.abs(printed ?? price ?? 0);
      continue;
    }
    const quantity =
      typeof l.quantite === "number" && Number.isFinite(l.quantite) && l.quantite > 0
        ? Math.round(l.quantite * 1000)
        : null;
    let quantityMilli = quantity !== null && quantity <= 100_000_000 ? quantity : null;
    let unitPriceHtCents = positive(price);
    // Forfait : seul le total est imprimé.
    if (quantityMilli === null && printed !== null && (price === null || price === printed)) {
      quantityMilli = 1000;
      unitPriceHtCents = printed;
    } else if (unitPriceHtCents === null && printed !== null && quantityMilli !== null) {
      const unit = Math.round((printed * 1000) / quantityMilli);
      if (Math.abs(readLineTotal(quantityMilli, unit) - printed) <= 1) unitPriceHtCents = unit;
    }
    const rate =
      typeof l.tva === "number"
        ? Math.round((l.tva > 0 && l.tva < 1 ? l.tva * 100 : l.tva) * 100)
        : null;
    const vatRateBp = vatExempt
      ? 0
      : rate !== null && rate > 0 && VAT.includes(rate)
        ? rate
        : commonRate || null;
    const line = {
      section: text(l.partie, 80),
      designation: designation.slice(0, 200),
      // Désignation trop longue pour une ligne : la suite passe dans le détail.
      description:
        [designation.slice(200), text(l.detail, 1000)].filter(Boolean).join("\n").slice(0, 1000) ||
        null,
      quantityMilli,
      unit: UNITS.includes(l.unite as ReadUnit) ? (l.unite as ReadUnit) : ("u" as const),
      unitLabel: UNITS.includes(l.unite as ReadUnit) ? null : text(l.unite_ecrite, 20),
      unitPriceHtCents,
      vatRateBp,
      printedTotalCents: positive(printed),
      isOption: l.option === true,
    };
    const flagged = ["quantite", "prix", "tva"].includes(l.douteux as string)
      ? (l.douteux as QuoteDoubt)
      : null;
    lines.push({ ...line, doubt: doubtOf(line, flagged) });
  }
  if (lines.length === 0) return null;
  const place = (v: Record<string, unknown>) => ({
    adresse: text(v.adresse, 300),
    codePostal: text(v.code_postal, 10),
    ville: text(v.ville, 100),
  });
  const where = place(site);
  return {
    numero: text(r.numero, 60),
    issuedOn: readDate(r.date),
    title: text(r.objet, 200),
    client: {
      companyName: text(client.societe, 160),
      firstName: text(client.prenom, 80),
      lastName: text(client.nom, 80),
      siren: siren.length === 9 ? siren : null,
      email: text(client.email, 254)?.toLowerCase() ?? null,
      phone: text(client.telephone, 30),
      ...place(client),
    },
    site: where.adresse || where.ville || where.codePostal ? where : null,
    lines,
    discountCents,
    printed: { ht, tva, ttc: cents(r.total_ttc) },
    signed: r.signe === true,
    signedOn: readDate(r.signe_le),
    depositCents: positive(cents(r.acompte_recu)) ?? 0,
    depositRef: text(r.acompte_reference, 60),
  };
}

// ——— Relecture par l'artisan
export type QuoteState = "attente" | "signe";
export type LineEdit = { quantityMilli?: number; unitPriceHtCents?: number; vatRateBp?: number };
/** Ce que l'artisan a répondu sur un devis ; gardé pour finir plus tard. */
export type QuoteAnswer = {
  state?: QuoteState;
  /** Ligne par son rang dans la lecture. */
  edits?: Record<string, LineEdit>;
  depositCents?: number;
  depositRef?: string;
  siren?: string;
  /** Nom du client, quand l'original ne le dit pas. */
  clientName?: string;
  /** Un vieux devis, repris quand même. */
  include?: boolean;
  checked?: boolean;
};

/** Lignes corrigées : une ligne touchée par l'artisan n'est plus douteuse. */
export function editedLines(lines: readonly ReadLine[], answer: QuoteAnswer): ReadLine[] {
  return lines.map((line, i) => {
    const edit = answer.edits?.[String(i)];
    if (!edit) return line;
    const next = { ...line, ...edit };
    return {
      ...next,
      doubt:
        next.quantityMilli === null
          ? ("quantite" as const)
          : next.unitPriceHtCents === null
            ? ("prix" as const)
            : next.vatRateBp === null
              ? ("tva" as const)
              : null,
    };
  });
}

/** État proposé : signé si une signature a été vue sur l'original. */
export const quoteState = (quote: ReadQuote, answer: QuoteAnswer): QuoteState =>
  answer.state ?? (quote.signed ? "signe" : "attente");

/** Écart toléré avec le total imprimé : les arrondis d'un autre logiciel. */
export const QUOTE_TOTAL_TOLERANCE_CENTS = 5;

/** Écart avec l'original, en centimes ; 0 si les arrondis l'expliquent ou si rien n'est imprimé. */
export function quoteGapCents(printedTtc: number | null, computedTtc: number): number {
  if (printedTtc === null) return 0;
  const gap = computedTtc - printedTtc;
  return Math.abs(gap) <= QUOTE_TOTAL_TOLERANCE_CENTS ? 0 : gap;
}

export type QuoteBlocker = QuoteDoubt | "client" | "total" | "siren" | "acompte" | "original";
/**
 * Ce qui empêche de valider un devis. Un devis signé engage : son total doit être celui de
 * l'original, son client identifié, et l'original un PDF ou une photo.
 */
export function quoteBlocker(input: {
  lines: readonly ReadLine[];
  state: QuoteState;
  gapCents: number;
  totalTtcCents: number;
  depositCents: number;
  hasClient: boolean;
  needsSiren: boolean;
  hasOriginal: boolean;
}): QuoteBlocker | null {
  const doubt = input.lines.find((l) => l.doubt)?.doubt;
  if (doubt) return doubt;
  if (!input.hasClient) return "client";
  if (input.state === "attente") return null;
  if (!input.hasOriginal) return "original";
  if (input.gapCents !== 0) return "total";
  if (input.needsSiren) return "siren";
  if (input.depositCents < 0 || input.depositCents > input.totalTtcCents) return "acompte";
  return null;
}

/**
 * Un long devis se lit par paquets de pages : les lignes se suivent, l'en-tête vient du premier
 * paquet, les totaux et la signature du dernier qui les porte.
 */
export function joinQuoteParts(parts: readonly unknown[]): Record<string, unknown> | null {
  const read = parts.filter(
    (p): p is Record<string, unknown> =>
      !!p && typeof p === "object" && Array.isArray((p as { lignes?: unknown }).lignes),
  );
  const [first] = read;
  if (!first || read.length !== parts.length) return null;
  const last = (key: string) =>
    [...read].reverse().find((p) => p[key] !== null && p[key] !== undefined && p[key] !== "")?.[
      key
    ] ?? null;
  return {
    ...first,
    lisible: read.some((p) => p.lisible !== false),
    lignes: read.flatMap((p) => p.lignes as unknown[]),
    signe: read.some((p) => p.signe === true),
    ...Object.fromEntries(
      [
        "remise_ht",
        "total_ht",
        "total_tva",
        "total_ttc",
        "signe_le",
        "acompte_recu",
        "acompte_reference",
      ].map((key) => [key, last(key)]),
    ),
  };
}

// ——— Tableur dont les titres ne disent rien : l'IA dit ce que c'est
export const SHEET_TYPES = [
  "clients",
  "ouvrages",
  "fournitures",
  "devis",
  "liste",
  "autre",
] as const;
const SHEET_ROLES = [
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
  "designation",
  "unit",
  "price",
  "vat",
  "description",
  "reference",
  "supplier",
  "non",
] as const;
export function sheetJsonSchema(): Record<string, unknown> {
  return {
    type: "object",
    properties: {
      type: { type: "string", enum: [...SHEET_TYPES] },
      ligne_titres: { type: "integer" },
      colonnes: { type: "array", items: { type: "string", enum: [...SHEET_ROLES] } },
    },
    required: ["type", "ligne_titres", "colonnes"],
    additionalProperties: false,
  };
}
/** Réponse nettoyée : un rôle par colonne, « non » quand il ne va pas avec le type. */
export function normalizeSheet(
  raw: unknown,
  width: number,
): { type: (typeof SHEET_TYPES)[number]; headerRow: number; roles: string[] } | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const type = SHEET_TYPES.find((t) => t === r.type);
  if (!type || !Array.isArray(r.colonnes)) return null;
  const allowed: readonly string[] =
    type === "clients" ? SHEET_ROLES.slice(0, 10) : SHEET_ROLES.slice(10, 17);
  const seen = new Set<string>();
  const columns = r.colonnes as unknown[];
  const roles = Array.from({ length: width }, (_, i) => {
    const role = String(columns[i] ?? "non");
    const again = seen.has(role) && !["tel", "adresse", "note"].includes(role);
    if (!allowed.includes(role) || again) return "non";
    seen.add(role);
    return role;
  });
  const row = r.ligne_titres;
  const headerRow =
    typeof row === "number" && Number.isInteger(row) && row >= -1 && row < 20 ? row : -1;
  const usable =
    type === "clients"
      ? seen.has("nom") || seen.has("societe")
      : type === "ouvrages" || type === "fournitures"
        ? seen.has("designation") && seen.has("price")
        : true;
  return usable ? { type, headerRow, roles } : null;
}
