/**
 * Note technique d'un devis (F-470, ADR 0633) : ce que l'artisan et son équipe lisent pour faire le
 * travail, jamais le client. Le modèle ne donne que le savoir du métier (gestes, outillage, temps,
 * séchages, fournitures d'une ligne sans ouvrage connu) ; quantités, conditionnements entiers, temps
 * et totaux sont calculés ici. Aucun prix ne vient du modèle, aucun n'est dans la note : ils sont à
 * part (`NoteMoney`), pour ceux qui voient l'argent. Quantités en millièmes, montants en centimes.
 */
import { searchText } from "./catalogue-search";
import { toBuyMilli } from "./plan-chat-price";
import type { PurchaseWork } from "./purchase-list";

export const NOTE_LIMITS = {
  lines: 200,
  steps: 8,
  tools: 12,
  watch: 5,
  materials: 25,
  textLength: 240,
  freeNoteLength: 3000,
  hoursMilli: 5_000_000,
  people: 12,
} as const;

/** Où une fourniture s'achète, quand l'artisan n'a pas déjà son fournisseur. */
export const NOTE_SHOPS = {
  materiaux: { label: "Négoce de matériaux", chains: "Point.P, Gedimat, BigMat" },
  sanitaire: { label: "Sanitaire et chauffage", chains: "Cedeo, Richardson" },
  electricite: { label: "Fournitures électriques", chains: "Rexel, Sonepar, Yesss" },
  carrelage: { label: "Carrelage", chains: "Point.P, Porcelanosa, Leroy Merlin" },
  peinture: { label: "Peinture et décoration", chains: "Zolpan, Tollens, Seigneurie" },
  bois: { label: "Bois et menuiserie", chains: "Dispano, Panofrance, Lapeyre" },
  climatisation: { label: "Climatisation et froid", chains: "Clim+, Pecomark, Rexel" },
  couverture: { label: "Couverture et étanchéité", chains: "Point.P, Larivière" },
  jardin: { label: "Jardin et extérieur", chains: "Point.P, Gamm Vert, Jardiland" },
  quincaillerie: { label: "Quincaillerie et fixations", chains: "Foussier, Würth, Prolians" },
  bricolage: { label: "Grande surface de bricolage", chains: "Leroy Merlin, Castorama" },
  location: { label: "Location et évacuation", chains: "Kiloutou, Loxam" },
} as const;
export type NoteShop = keyof typeof NOTE_SHOPS;
const SHOPS = Object.keys(NOTE_SHOPS) as NoteShop[];

/** Ligne du devis, avec l'ouvrage dont elle vient quand il est connu. */
export type NoteLine = {
  designation: string;
  description: string | null;
  unit: string;
  quantityMilli: number;
  section: string | null;
  isOption: boolean;
  /** Calcul ou supposition gardé avec la ligne (« 2,4 × 2,5 »). */
  quantityNote: string | null;
  /** Temps déjà estimé pour fixer son prix, pour toute la ligne (millièmes d'heure). */
  hoursMilli: number | null;
  work: PurchaseWork | null;
};

export type NoteMaterial = {
  key: string;
  name: string;
  unit: string;
  /** Pour toute la ligne, chutes comprises. */
  quantityMilli: number;
  /** Conditionnement : « sac de 25 kg » contient 25 kg. */
  pack: { label: string; sizeMilli: number } | null;
  shop: NoteShop;
  supplier: string | null;
  reference: string | null;
  /** Vient d'un ouvrage de bibliothèque ; faux : estimée par l'assistante, à vérifier. */
  known: boolean;
};

export type NotePost = {
  key: string;
  /** Texte de la ligne quand le poste a été écrit : s'il change, le poste est refait. */
  text: string;
  title: string;
  section: string | null;
  isOption: boolean;
  unit: string;
  quantityMilli: number;
  calculation: string | null;
  steps: string[];
  materials: NoteMaterial[];
  tools: string[];
  /** Heures de travail pour toute la ligne, toutes personnes comprises. */
  hoursMilli: number;
  people: number;
  drying: string | null;
  watch: string[];
  /** Relu et changé par l'artisan : plus jamais réécrit par l'assistante. */
  corrected: boolean;
};

export type QuoteNote = {
  posts: NotePost[];
  /** Ordre des travaux : chaque étape et les postes qu'elle réunit. */
  order: { title: string; keys: string[] }[];
  /** Personnes sur le chantier. */
  crew: number;
  /** Ce que l'artisan ajoute lui-même. */
  free: string | null;
};

/** Prix d'une fourniture, pour ceux qui voient l'argent de l'entreprise. */
export type NotePrice = {
  unitCents: number;
  /** Prix de l'entreprise ; faux : milieu des prix publics. */
  own: boolean;
  /** Dernier achat retrouvé dans ses factures. */
  lastPaidCents: number | null;
  lastPaidOn: string | null;
};
export type NoteMoney = {
  prices: Record<string, NotePrice>;
  /** Travaux HT, remise déduite, options exclues. */
  saleCents: number;
  /** Coût des lignes où il est connu, ce qu'elles rapportent, et combien n'en ont pas. */
  costCents: number;
  marginCents: number | null;
  costless: number;
};

// ---------------------------------------------------------------------------
// Lignes
// ---------------------------------------------------------------------------

const textOf = (line: Pick<NoteLine, "designation" | "description" | "unit">) =>
  searchText(`${line.designation} ${line.description ?? ""} ${line.unit}`);

/** Clé d'une ligne : son nom et son unité ; deux lignes du même nom restent deux postes. */
export function noteKeys(lines: readonly Pick<NoteLine, "designation" | "unit">[]): string[] {
  const seen = new Map<string, number>();
  return lines.map((line) => {
    const name = `${searchText(line.designation).slice(0, 180)}|${line.unit}`;
    const rank = (seen.get(name) ?? 0) + 1;
    seen.set(name, rank);
    return rank === 1 ? name : `${name}#${rank}`;
  });
}

/** Empreinte du devis : elle change dès qu'une ligne, une quantité ou l'ordre change. */
export function noteFingerprint(
  lines: readonly Pick<
    NoteLine,
    "designation" | "description" | "unit" | "quantityMilli" | "section" | "isOption"
  >[],
): string {
  let a = 5381;
  let b = 52711;
  const text = JSON.stringify(
    lines.map((l) => [
      l.designation,
      l.description ?? "",
      l.unit,
      l.quantityMilli,
      l.section ?? "",
      l.isOption,
    ]),
  );
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = ((a * 33) ^ code) >>> 0;
    b = ((b * 31) ^ code) >>> 0;
  }
  return `${a.toString(36)}${b.toString(36)}${lines.length}`;
}

/** Temps gardé avec un prix estimé (« 12 h et 300 € de fournitures »), en millièmes d'heure. */
export function estimatedHours(priceRef: string | null | undefined): number | null {
  const said = /^([\d\s\u00a0\u202f]+(?:,\d+)?)\s*h(?:\s|$)/.exec(priceRef ?? "")?.[1];
  if (!said) return null;
  const hours = Number(said.replace(/[\s\u00a0\u202f]/g, "").replace(",", "."));
  return hours > 0 ? Math.round(hours * 1000) : null;
}

/** Le poste écrit pour 10 m² vaut encore pour 12 : seules ses quantités et ses heures suivent. */
function rescaled(post: NotePost, line: NoteLine): NotePost {
  const same = { ...post, section: line.section, isOption: line.isOption };
  if (post.quantityMilli === line.quantityMilli || post.quantityMilli <= 0) return same;
  const by = line.quantityMilli / post.quantityMilli;
  return {
    ...same,
    quantityMilli: line.quantityMilli,
    // Le calcul écrit donnait l'ancienne quantité.
    calculation: line.quantityNote,
    hoursMilli: Math.round(post.hoursMilli * by),
    materials: post.materials.map((m) => ({
      ...m,
      quantityMilli: Math.max(1, Math.round(m.quantityMilli * by)),
    })),
  };
}

export type NotePlan = {
  keys: string[];
  /** Postes gardés, à l'échelle de la nouvelle quantité ; null : à écrire. */
  kept: (NotePost | null)[];
  /** Rang des lignes à faire écrire. */
  ask: number[];
};

/** Ce qui reste à écrire : les lignes nouvelles, et celles dont le texte a changé. */
export function notePlan(lines: readonly NoteLine[], before: QuoteNote | null): NotePlan {
  const keys = noteKeys(lines);
  const known = new Map((before?.posts ?? []).map((post) => [post.key, post]));
  const kept = lines.map((line, at) => {
    const post = known.get(keys[at] ?? "");
    if (!post || (!post.corrected && post.text !== textOf(line))) return null;
    return { ...rescaled(post, line), title: line.designation };
  });
  return { keys, kept, ask: kept.flatMap((post, at) => (post ? [] : [at])) };
}

// ---------------------------------------------------------------------------
// Réponse du modèle
// ---------------------------------------------------------------------------

const list = (items: Record<string, unknown>) => ({ type: "array", items });
const object = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const text = { type: "string" };
const maybe = { type: ["string", "null"] };
const amount = { type: "number" };

/** Postes demandés au modèle, quelques lignes à la fois. */
export const notePostsSchema = () =>
  object({
    postes: list(
      object({
        ligne: { type: "integer" },
        calcul: maybe,
        etapes: list(text),
        conditionnements: list(
          object({ fourniture: { type: "integer" }, libelle: text, contenance: amount }),
        ),
        rayon: { type: "string", enum: SHOPS },
        fournitures: list(
          object({
            nom: text,
            quantite: amount,
            unite: { type: "string", enum: ["u", "m", "m2", "m3", "kg", "l"] },
            conditionnement: maybe,
            contenance: { type: ["number", "null"] },
            rayon: { type: "string", enum: SHOPS },
          }),
        ),
        outillage: list(text),
        heures: amount,
        personnes: { type: "integer" },
        sechage: maybe,
        attention: list(text),
      }),
    ),
  });

/** Ordre des travaux, demandé une fois pour tout le devis. */
export const noteOrderSchema = () =>
  object({
    equipe: { type: "integer" },
    ordre: list(object({ titre: text, lignes: list({ type: "integer" }) })),
  });

type Raw = Record<string, unknown>;
const rows = (value: unknown): Raw[] =>
  Array.isArray(value) ? value.filter((v): v is Raw => !!v && typeof v === "object") : [];
/** « malaxeur » et « Malaxeur » se lisent pareil dans une liste. */
const capital = (value: string) => value.charAt(0).toLocaleUpperCase("fr") + value.slice(1);
const said = (value: unknown, max: number = NOTE_LIMITS.textLength): string | null =>
  typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) || null : null;
const texts = (value: unknown, max: number): string[] =>
  [
    ...new Set(
      (Array.isArray(value) ? value : []).flatMap((v) => {
        const one = said(v);
        return one ? [capital(one)] : [];
      }),
    ),
  ].slice(0, max);
const positive = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
const between = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const HIRED = /\b(?:location|benne|evacuation|mise en decharge|transport)\b/;

function packOf(label: unknown, size: unknown): NoteMaterial["pack"] {
  const named = said(label, 60);
  const holds = positive(size);
  return named && holds ? { label: named, sizeMilli: Math.round(holds * 1000) } : null;
}

function postOf(raw: Raw | undefined, line: NoteLine, key: string): NotePost {
  const { work } = line;
  const quantity = line.quantityMilli / 1000;
  const shop = SHOPS.find((s) => s === raw?.rayon) ?? "materiaux";
  // Ouvrage connu : ses fournitures et son temps font foi, le modèle n'y touche pas.
  const packs = new Map(
    rows(raw?.conditionnements).map((p) => [p.fourniture, packOf(p.libelle, p.contenance)]),
  );
  const materials: NoteMaterial[] = work?.parts.length
    ? work.parts.map((part, at) => ({
        key: part.key,
        name: part.designation,
        unit: part.unit,
        quantityMilli: Math.max(1, Math.round(part.quantityMilli * quantity)),
        pack: packs.get(at + 1) ?? null,
        shop: HIRED.test(searchText(part.designation)) ? "location" : shop,
        supplier: part.supplier,
        reference: part.reference,
        known: true,
      }))
    : rows(raw?.fournitures).flatMap((item): NoteMaterial[] => {
        const name = said(item.nom, 160);
        const count = positive(item.quantite);
        const unit = said(item.unite, 10) ?? "u";
        if (!name || !count) return [];
        return [
          {
            key: `n:${searchText(name)}|${unit}`,
            name: capital(name),
            unit,
            quantityMilli: Math.max(1, Math.round(count * 1000)),
            pack: packOf(item.conditionnement, item.contenance),
            shop: SHOPS.find((s) => s === item.rayon) ?? shop,
            supplier: null,
            reference: null,
            known: false,
          },
        ];
      });
  const hours =
    (work && work.hoursMilli > 0 ? Math.round(work.hoursMilli * quantity) : null) ??
    line.hoursMilli ??
    Math.round((positive(raw?.heures) ?? 0) * 1000);
  return {
    key,
    // Sans réponse du modèle, le poste sera redemandé la prochaine fois.
    text: raw ? textOf(line) : "",
    title: line.designation,
    section: line.section,
    isOption: line.isOption,
    unit: line.unit,
    quantityMilli: line.quantityMilli,
    calculation: line.quantityNote ?? said(raw?.calcul),
    steps: texts(raw?.etapes, NOTE_LIMITS.steps),
    materials: materials.slice(0, NOTE_LIMITS.materials),
    tools: texts(raw?.outillage, NOTE_LIMITS.tools),
    hoursMilli: between(hours, 0, NOTE_LIMITS.hoursMilli),
    people: between(Math.round(positive(raw?.personnes) ?? 1), 1, NOTE_LIMITS.people),
    drying: said(raw?.sechage),
    watch: texts(raw?.attention, NOTE_LIMITS.watch),
    corrected: false,
  };
}

/**
 * Note complète : postes gardés et postes écrits. `posts` : réponses du modèle, chacune citant ses
 * lignes par leur numéro ; `order` : null quand le devis garde les mêmes lignes.
 */
export function buildQuoteNote(input: {
  lines: readonly NoteLine[];
  plan: NotePlan;
  posts: readonly unknown[];
  order: unknown;
  before: QuoteNote | null;
}): QuoteNote {
  const { lines, plan, before } = input;
  const written = new Map(
    input.posts
      .flatMap((answer) => rows((answer as Raw | null)?.postes))
      .map((post) => [post.ligne, post]),
  );
  const posts = lines.map(
    (line, at) => plan.kept[at] ?? postOf(written.get(at + 1), line, plan.keys[at] ?? String(at)),
  );
  const raw = (input.order ?? null) as Raw | null;
  const left = new Set(plan.keys);
  const order = (
    raw
      ? rows(raw.ordre).map((step) => ({
          title: said(step.titre, 120) ?? "",
          keys: (Array.isArray(step.lignes) ? step.lignes : []).flatMap((n) =>
            typeof n === "number" ? (plan.keys[n - 1] ?? []) : [],
          ),
        }))
      : (before?.order ?? [])
  ).flatMap((step) => {
    // Une ligne, une étape : la première qui la cite.
    const keys = step.keys.filter((key) => left.delete(key));
    return step.title && keys.length ? [{ title: step.title, keys }] : [];
  });
  // Une ligne oubliée garde sa place, sous le nom de sa partie.
  posts.forEach((post) => {
    if (!left.delete(post.key)) return;
    const title = post.section ?? post.title;
    const same = order.find((step) => step.title === title);
    if (same) same.keys.push(post.key);
    else order.push({ title, keys: [post.key] });
  });
  return {
    posts,
    order,
    crew: between(Math.round(positive(raw?.equipe) ?? before?.crew ?? 1), 1, NOTE_LIMITS.people),
    free: before?.free ?? null,
  };
}

// ---------------------------------------------------------------------------
// Correction par l'artisan
// ---------------------------------------------------------------------------

export type NoteCorrection = {
  steps?: string[];
  tools?: string[];
  watch?: string[];
  hoursMilli?: number;
  people?: number;
  drying?: string | null;
  materials?: {
    key: string | null;
    name: string;
    quantityMilli: number;
    unit: string;
    supplier: string | null;
  }[];
};

/** Poste changé par l'artisan ; ce qu'il ne touche pas reste. Null : poste introuvable. */
export function correctNotePost(
  note: QuoteNote,
  key: string,
  change: NoteCorrection,
): QuoteNote | null {
  const post = note.posts.find((p) => p.key === key);
  if (!post) return null;
  const old = new Map(post.materials.map((m) => [m.key, m]));
  const hours = change.hoursMilli;
  const next: NotePost = {
    ...post,
    corrected: true,
    ...(change.steps ? { steps: texts(change.steps, NOTE_LIMITS.steps) } : {}),
    ...(change.tools ? { tools: texts(change.tools, NOTE_LIMITS.tools) } : {}),
    ...(change.watch ? { watch: texts(change.watch, NOTE_LIMITS.watch) } : {}),
    ...(change.drying !== undefined ? { drying: said(change.drying) } : {}),
    ...(typeof hours === "number" && Number.isFinite(hours)
      ? { hoursMilli: between(Math.round(hours), 0, NOTE_LIMITS.hoursMilli) }
      : {}),
    ...(positive(change.people)
      ? { people: between(Math.round(change.people ?? 1), 1, NOTE_LIMITS.people) }
      : {}),
    ...(change.materials
      ? {
          materials: change.materials
            .flatMap((m): NoteMaterial[] => {
              const name = said(m.name, 160);
              const count = positive(m.quantityMilli);
              if (!name || !count) return [];
              const was = m.key ? old.get(m.key) : undefined;
              const unit = said(m.unit, 10) ?? "u";
              // Renommée ou comptée autrement : une autre fourniture, sans l'ancien prix.
              const same = was && was.name === name && was.unit === unit ? was : null;
              return [
                {
                  key: same?.key ?? `n:${searchText(name)}|${unit}`,
                  name,
                  unit,
                  quantityMilli: Math.round(count),
                  pack: same?.pack ?? null,
                  shop: was?.shop ?? "materiaux",
                  supplier: said(m.supplier, 120),
                  reference: same?.reference ?? null,
                  known: true,
                },
              ];
            })
            .slice(0, NOTE_LIMITS.materials),
        }
      : {}),
  };
  return { ...note, posts: note.posts.map((p) => (p === post ? next : p)) };
}

export const withFreeNote = (note: QuoteNote, free: string | null): QuoteNote => ({
  ...note,
  free: free?.trim().slice(0, NOTE_LIMITS.freeNoteLength) || null,
});

// ---------------------------------------------------------------------------
// Ce que la note montre
// ---------------------------------------------------------------------------

/** À acheter : le conditionnement entier, sinon la quantité arrondie au-dessus. */
export function materialToBuy({
  quantityMilli,
  unit,
  pack,
}: Pick<NoteMaterial, "quantityMilli" | "unit" | "pack">): {
  /** Conditionnements entiers ; null quand la fourniture s'achète à la mesure. */
  packs: number | null;
  /** Quantité achetée, dans l'unité de la fourniture. */
  quantityMilli: number;
} {
  if (!pack) return { packs: null, quantityMilli: toBuyMilli(quantityMilli, unit) };
  const packs = Math.max(1, Math.ceil(quantityMilli / pack.sizeMilli - 1e-6));
  return { packs, quantityMilli: packs * pack.sizeMilli };
}

export type NotePurchase = NoteMaterial & {
  /** Postes qui la demandent. */
  posts: string[];
  buy: ReturnType<typeof materialToBuy>;
  totalCents: number | null;
};
export type NoteShopping = {
  /** Fournisseur de l'artisan, ou type de magasin quand il n'en a pas. */
  supplier: string | null;
  shop: NoteShop;
  items: NotePurchase[];
  totalCents: number | null;
}[];

/** Liste d'achats, options exclues : une fourniture une seule fois, rangée par fournisseur. */
export function noteShopping(note: QuoteNote, money: NoteMoney | null = null): NoteShopping {
  const found = new Map<string, NoteMaterial & { posts: string[] }>();
  for (const post of note.posts) {
    if (post.isOption) continue;
    for (const material of post.materials) {
      const same = found.get(material.key);
      if (!same) {
        found.set(material.key, { ...material, posts: [post.title] });
        continue;
      }
      same.quantityMilli += material.quantityMilli;
      same.pack ??= material.pack;
      same.supplier ??= material.supplier;
      if (!same.posts.includes(post.title)) same.posts.push(post.title);
    }
  }
  const groups = new Map<string, NoteShopping[number]>();
  for (const material of found.values()) {
    const buy = materialToBuy(material);
    const price = money?.prices[material.key];
    const item: NotePurchase = {
      ...material,
      buy,
      totalCents: price ? Math.round((price.unitCents * buy.quantityMilli) / 1000) : null,
    };
    const id = material.supplier ? `f:${searchText(material.supplier)}` : `m:${material.shop}`;
    const group = groups.get(id) ?? {
      supplier: material.supplier,
      shop: material.shop,
      items: [],
      totalCents: null,
    };
    group.items.push(item);
    if (item.totalCents !== null) group.totalCents = (group.totalCents ?? 0) + item.totalCents;
    groups.set(id, group);
  }
  // Ses fournisseurs d'abord ; la location et l'évacuation à la fin.
  const rank = (g: NoteShopping[number]) => (g.supplier ? 0 : g.shop === "location" ? 2 : 1);
  return [...groups.values()].sort((a, b) => rank(a) - rank(b) || b.items.length - a.items.length);
}

/** Matériel à charger dans le camion, sans doublon. */
export function noteTools(note: QuoteNote): string[] {
  const seen = new Map<string, string>();
  for (const post of note.posts) {
    if (post.isOption) continue;
    for (const tool of post.tools) {
      const id = searchText(tool);
      if (!seen.has(id)) seen.set(id, tool);
    }
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, "fr"));
}

/** Journée de travail d'une personne. */
const DAY_MILLI = 7000;

/** Temps de travail, et jours sur place avec l'équipe prévue, à la demi-journée. */
export function noteTime(note: QuoteNote): { hoursMilli: number; days: number } {
  const hoursMilli = note.posts.reduce((sum, p) => sum + (p.isOption ? 0 : p.hoursMilli), 0);
  return {
    hoursMilli,
    days: Math.ceil((hoursMilli / (DAY_MILLI * note.crew)) * 2 - 1e-6) / 2,
  };
}

/**
 * Ce que rapportent les lignes dont le coût est connu ; null tant qu'il manque le coût de plus de
 * la moitié des lignes, ou du prix : le chiffre ne dirait rien du chantier.
 */
export function noteProfit(
  money: NoteMoney | null,
  note: QuoteNote,
): { leftCents: number; bp: number } | null {
  if (!money || money.marginCents === null) return null;
  const sale = money.marginCents + money.costCents;
  const billed = note.posts.filter((post) => !post.isOption).length;
  if (money.costless * 2 > billed || sale * 2 < money.saleCents) return null;
  return {
    leftCents: money.marginCents,
    bp: sale > 0 ? Math.round((money.marginCents * 10_000) / sale) : 0,
  };
}

/** Magasins autour du chantier : une recherche sur la carte, jamais une adresse inventée. */
export function shopMapUrl(shop: NoteShop, city: string | null): string {
  const words = [NOTE_SHOPS[shop].label, city].filter(Boolean).join(" ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(words)}`;
}

// ---------------------------------------------------------------------------
// Lecture de la base
// ---------------------------------------------------------------------------

const strings = (value: unknown) =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
const count = (value: unknown) => (typeof value === "number" && value >= 0 ? value : 0);

export function parseQuoteNote(value: unknown): QuoteNote | null {
  const note = value as Raw | null;
  if (!note || typeof note !== "object" || !Array.isArray(note.posts)) return null;
  return {
    posts: rows(note.posts).flatMap((p): NotePost[] => {
      const key = said(p.key, 400);
      const title = said(p.title, 200);
      if (!key || !title) return [];
      return [
        {
          key,
          text: typeof p.text === "string" ? p.text : "",
          title,
          section: said(p.section),
          isOption: p.isOption === true,
          unit: said(p.unit, 10) ?? "u",
          quantityMilli: count(p.quantityMilli),
          calculation: said(p.calculation, 300),
          steps: strings(p.steps),
          materials: rows(p.materials).flatMap((m): NoteMaterial[] => {
            const id = said(m.key, 400);
            const name = said(m.name, 200);
            const pack = m.pack as Raw | null;
            if (!id || !name) return [];
            return [
              {
                key: id,
                name,
                unit: typeof m.unit === "string" ? m.unit : "u",
                quantityMilli: count(m.quantityMilli),
                pack:
                  pack && typeof pack.label === "string" && count(pack.sizeMilli) > 0
                    ? { label: pack.label, sizeMilli: count(pack.sizeMilli) }
                    : null,
                shop: SHOPS.find((s) => s === m.shop) ?? "materiaux",
                supplier: said(m.supplier),
                reference: said(m.reference),
                known: m.known === true,
              },
            ];
          }),
          tools: strings(p.tools),
          hoursMilli: count(p.hoursMilli),
          people: Math.max(1, count(p.people)),
          drying: said(p.drying),
          watch: strings(p.watch),
          corrected: p.corrected === true,
        },
      ];
    }),
    order: rows(note.order).map((o) => ({ title: said(o.title) ?? "", keys: strings(o.keys) })),
    crew: Math.max(1, count(note.crew)),
    free: typeof note.free === "string" ? note.free : null,
  };
}

export function parseNoteMoney(value: unknown): NoteMoney | null {
  const money = value as Raw | null;
  if (!money || typeof money !== "object") return null;
  const prices = Object.entries((money.prices ?? {}) as Record<string, Raw>).flatMap(
    ([key, p]): [string, NotePrice][] =>
      typeof p?.unitCents === "number"
        ? [
            [
              key,
              {
                unitCents: p.unitCents,
                own: p.own === true,
                lastPaidCents: typeof p.lastPaidCents === "number" ? p.lastPaidCents : null,
                lastPaidOn: said(p.lastPaidOn, 10),
              },
            ],
          ]
        : [],
  );
  return {
    prices: Object.fromEntries(prices),
    saleCents: count(money.saleCents),
    costCents: count(money.costCents),
    marginCents: typeof money.marginCents === "number" ? money.marginCents : null,
    costless: count(money.costless),
  };
}

// ---------------------------------------------------------------------------
// Achats déjà faits
// ---------------------------------------------------------------------------

export type PastPurchase = {
  designation: string;
  reference: string | null;
  unitPriceCents: number;
  supplier: string | null;
  on: string;
};

const words = (value: string) =>
  searchText(value)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 || /\d/.test(w));

/**
 * Dernier achat d'une fourniture dans les factures de l'entreprise : même référence, ou un nom dont
 * tous les mots se retrouvent dans l'autre. Dans le doute, rien.
 */
export function lastPurchase(
  material: { name: string; reference: string | null },
  past: readonly PastPurchase[],
): PastPurchase | null {
  const asked = words(material.name);
  const reference = searchText(material.reference ?? "");
  let best: PastPurchase | null = null;
  for (const bought of past) {
    if (best && best.on >= bought.on) continue;
    const named = words(bought.designation);
    const [short, long] = asked.length <= named.length ? [asked, named] : [named, asked];
    const same =
      (reference !== "" && reference === searchText(bought.reference ?? "")) ||
      (short.length >= 2 && short.every((w) => long.includes(w)));
    if (same) best = bought;
  }
  return best;
}

// ---------------------------------------------------------------------------
// En texte
// ---------------------------------------------------------------------------

const FIGURE = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
const UNIT_NAMES: Record<string, string> = {
  m2: "m²",
  m3: "m³",
  ml: "m",
  forfait: "forfait",
  jour: "jours",
};
export const noteQuantity = (quantityMilli: number, unit: string): string =>
  `${FIGURE.format(quantityMilli / 1000)}${unit === "u" || !unit ? "" : `\u00a0${UNIT_NAMES[unit] ?? unit}`}`;

/** « 2 × sac de 25 kg », ou la quantité quand la fourniture s'achète à la mesure. */
export function noteToBuy(material: Pick<NoteMaterial, "quantityMilli" | "unit" | "pack">): string {
  const { packs, quantityMilli } = materialToBuy(material);
  return packs !== null && material.pack
    ? `${packs} × ${material.pack.label.replace(/ (?=\S+$)/, "\u00a0")}`
    : noteQuantity(quantityMilli, material.unit);
}
export const noteHours = (hoursMilli: number): string => {
  const minutes = Math.round((hoursMilli * 60) / 1000 / 5) * 5;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
};

/** La note en texte simple : pour l'assistante, et pour l'envoyer à un équipier. Sans montant. */
export function noteAsText(note: QuoteNote): string {
  const { hoursMilli, days } = noteTime(note);
  const posts = new Map(note.posts.map((p) => [p.key, p]));
  const block = (title: string, items: readonly string[]) =>
    items.length ? [`${title} :`, ...items.map((i) => `- ${i}`)] : [];
  return [
    `Temps : ${noteHours(hoursMilli)} de travail, environ ${FIGURE.format(days)} jour${days >= 2 ? "s" : ""} à ${note.crew}.`,
    ...(note.free ? ["", `À savoir : ${note.free}`] : []),
    "",
    "ACHATS",
    ...noteShopping(note).flatMap((group) =>
      block(
        group.supplier ?? NOTE_SHOPS[group.shop].label,
        group.items.map(
          (i) => `${i.name} : ${noteToBuy(i)}${i.reference ? ` (réf. ${i.reference})` : ""}`,
        ),
      ),
    ),
    "",
    ...block("À CHARGER", noteTools(note)),
    ...note.order.flatMap((step) => [
      "",
      step.title.toUpperCase(),
      ...step.keys.flatMap((key) => {
        const post = posts.get(key);
        if (!post) return [];
        return [
          `${post.title}${post.isOption ? " (option)" : ""} : ${noteQuantity(post.quantityMilli, post.unit)}, ${noteHours(post.hoursMilli)}${post.people > 1 ? ` à ${post.people}` : ""}`,
          ...(post.calculation ? [`  Calcul : ${post.calculation}`] : []),
          ...post.steps.map((s) => `  - ${s}`),
          ...(post.drying ? [`  Attente : ${post.drying}`] : []),
          ...post.watch.map((w) => `  Attention : ${w}`),
        ];
      }),
    ]),
  ].join("\n");
}
