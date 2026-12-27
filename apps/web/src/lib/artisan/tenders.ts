import "server-only";
import {
  buildingMeasures,
  ELECTRICAL_SYMBOLS,
  MAX_PLAN_FILES,
  normalizePlanCounts,
  parseAiAgents,
  parseSavedBuilding,
  planCoverage,
  proposedFinishes,
  savedMarks,
  SYMBOL_KINDS,
  symbolCounts,
  tenderCardProgress,
  type DpgfRevision,
  type PlanSymbol,
  type SavedMark,
  type StoredMark,
  type TakeoffRoom,
  type TenderLineAmounts,
  type TenderLotLine,
} from "@menao/core";
import type { createClient } from "@/lib/supabase/server";
import type { PlanFileLink, PlanPageNames } from "@/components/pro/plan-viewer";
import type { ControlPlans } from "@/components/pro/tender-control";
import { mustRead } from "@/lib/supabase/must-read";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Appels d'offres inclus dans la formule de l'entreprise (ADR 0287). */
export async function tendersIncluded(supabase: Client): Promise<boolean> {
  const { data } = await supabase.rpc("my_ai_agents");
  return parseAiAgents(data).agents.tenders;
}

export type TenderRow = {
  id: string;
  name: string;
  client_name: string | null;
  due_on: string | null;
  status: string;
  created_at: string;
  /** Lot 103 (ADR 0445) : origine du DPGF, avancement et total HT, pour les cartes de la liste. */
  source_kind?: "xlsx" | "pdf" | "plan" | null;
  /** DPGF relié aux plans du projet (F-387) : un seul dossier dans la liste. */
  with_plans?: boolean;
  progress?: { posts: number; priced: number; totalHtCents: number; lots: string[] };
};

const LINES_PAGE = 1000;
const MAX_LISTED_LINES = 20_000;

/** Appels d'offres de l'entreprise, les plus récents d'abord (lecture : RLS). */
export async function listTenders(supabase: Client): Promise<TenderRow[]> {
  const [{ data }, { data: links }] = await Promise.all([
    supabase
      .from("tenders")
      .select("id, name, client_name, due_on, status, created_at, source_kind, vat_rate_bp")
      .order("created_at", { ascending: false })
      .limit(100),
    // Lus à part : la colonne arrive avec la migration de F-387.
    supabase.from("tenders").select("id, plan_tender_id").not("plan_tender_id", "is", null),
  ]);
  const withPlans = new Set((links ?? []).map((l) => l.id));
  // Le relevé des plans d'un DPGF s'ouvre depuis ce DPGF : il ne compte pas comme un autre dossier.
  const attached = new Set((links ?? []).map((l) => l.plan_tender_id));
  const rows = ((data ?? []) as (TenderRow & { vat_rate_bp: number })[]).filter(
    (r) => !attached.has(r.id),
  );
  if (rows.length === 0) return [];
  // Lignes des dossiers listés (lecture : RLS) pour l'avancement, le total et les lots de chaque carte.
  // Par pages : la base rend 1 000 lignes au plus par lecture, un seul gros DPGF les atteint (F-384).
  const ids = rows.map((r) => r.id);
  const page = (from: number) =>
    supabase
      .from("tender_lines")
      .select("id, tender_id, kind, lot, code, designation, quantity_milli, unit_price_ht_cents")
      .in("tender_id", ids)
      .order("tender_id")
      .order("position")
      .range(from, from + LINES_PAGE - 1);
  const chosen = getOptions(supabase, ids);
  const lines: NonNullable<Awaited<ReturnType<typeof page>>["data"]> = [];
  for (let from = 0; from < MAX_LISTED_LINES; from += LINES_PAGE) {
    const { data: part } = await page(from);
    lines.push(...(part ?? []));
    if (!part || part.length < LINES_PAGE) break;
  }
  const options = await chosen;
  const byTender = new Map<string, (TenderLineAmounts & TenderLotLine)[]>();
  for (const l of lines) {
    const list = byTender.get(l.tender_id) ?? [];
    list.push({
      kind: l.kind === "titre" ? "titre" : "poste",
      lot: l.lot,
      code: l.code,
      designation: l.designation,
      option: options?.get(l.id),
      quantityMilli: l.quantity_milli,
      architectQuantityMilli: null,
      unitPriceHtCents: l.unit_price_ht_cents,
    });
    byTender.set(l.tender_id, list);
  }
  return rows.map(({ vat_rate_bp, ...r }) => ({
    ...r,
    with_plans: withPlans.has(r.id),
    progress: tenderCardProgress(byTender.get(r.id) ?? [], vat_rate_bp),
  }));
}

export type TenderLine = {
  id: string;
  kind: "titre" | "poste";
  lot: string | null;
  code: string | null;
  designation: string;
  unit_label: string | null;
  architect_quantity_milli: number | null;
  quantity_milli: number | null;
  unit_price_ht_cents: number | null;
  price_source: "devis" | "manuel" | "bibliotheque" | "menao" | null;
  price_reference: string | null;
  /** DPGF créé depuis les plans (ADR 0292) : origine et calcul de la quantité. */
  quantity_source?:
    | "plan"
    | "calcul"
    | "photo"
    | "manque"
    | "saisi"
    | "estime"
    | "trace"
    | "partiel"
    | "compte"
    | "compte_verif"
    | null;
  quantity_detail?: string | null;
  /** Tracés de l'artisan sur les plans, d'où vient la quantité (F-404). */
  quantity_marks?: unknown;
  /** Poste ajouté par l'artisan dans un DPGF reçu (F-388) : lui seul se retire. */
  added?: boolean;
  /** Choix de l'artisan : en option ou dans l'offre de base (F-414) ; sinon les titres décident. */
  option?: boolean | null;
  /** Ce que la dernière version de l'architecte a changé (F-396). */
  revision?: DpgfRevision;
};

/** Dernière version du DPGF, tant que l'artisan n'a pas dit « C'est vu » (F-396). */
export type TenderVersion = {
  at: string;
  /** Total HT avant le remplacement. */
  totalHtCents: number | null;
  removed: {
    code: string | null;
    designation: string;
    unitLabel: string | null;
    quantityMilli: number | null;
    unitPriceHtCents: number | null;
  }[];
};

/** Pièce relevée sur les plans (F-140, ADR 0291) : surface en cm², périmètre et hauteur en mm. */
export type TenderRoom = {
  id: string;
  level: string | null;
  name: string;
  area_cm2: number | null;
  perimeter_mm: number | null;
  height_mm: number | null;
  wet: boolean;
  habitable: boolean;
  source: "plan" | "cotes" | "photo" | "saisi" | "estime" | "trace";
  file_index: number | null;
  page: number | null;
  uncertain: boolean;
  floor:
    | "carrelage"
    | "parquet"
    | "sol_souple"
    | "existant_nettoyer"
    | "parquet_poncer"
    | "aucun"
    | null;
  walls: "peinture" | "faience" | "aucun" | null;
  ceiling: "peinture" | "plaque" | "aucun" | null;
  tile_height_mm: number | null;
  /** Ce que le plan écrit pour le sol, les murs et le plafond de la pièce (F-159 lot 6, PR B). */
  floor_note: string | null;
  walls_note: string | null;
  ceiling_note: string | null;
  /** Ce que dit un plan ajouté après coup (F-392) ; surface null : la pièce n'y est plus. */
  revision?: RoomRevision | null;
};

/** Ouvrage mesuré relevé sur les plans (F-158, ADR 0322) : quantité en millièmes de l'unité. */
export type TenderWork = {
  id: string;
  name: string;
  kind: "surface" | "lineaire" | "volume" | "nombre";
  quantity_milli: number | null;
  source: "plan" | "calcul" | "compte" | "photo" | "saisi" | "trace" | "unite";
  detail: string | null;
  trade_code: string | null;
  file_index: number | null;
  page: number | null;
  uncertain: boolean;
  /** Ouvrage écrit sur le plan (F-159 lot 6) : la pièce où il se trouve, et s'il s'agit d'une dépose. */
  room: string | null;
  removal: boolean;
  /** Quantité écrite sur un plan ajouté après coup (F-392). */
  revision?: WorkRevision | null;
  /** Poste tiré du contour du bâtiment (F-434). */
  building?: string | null;
};

export type PlanFileEntry = {
  path: string;
  name: string;
  kind: "pdf" | "jpg" | "png";
  /** Pages d'un PDF rendues en images à l'envoi (F-159 lot 4, ADR 0328). */
  pages: { path: string; page: number }[];
  /** Pages du PDF, y compris celles sans image (F-392). */
  pageCount: number | null;
};

/**
 * Symboles comptés sur les plans, tels qu'enregistrés (tenders.plan_symbols, ADR 0336) : la base
 * les a déjà vérifiés ; un élément mal formé est ignoré.
 */
export function planSymbols(value: unknown): PlanSymbol[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => {
    const s = v as Partial<PlanSymbol> | null;
    if (
      !s ||
      typeof s.file !== "number" ||
      typeof s.page !== "number" ||
      typeof s.x !== "number" ||
      typeof s.y !== "number" ||
      !(SYMBOL_KINDS as readonly string[]).includes(String(s.type))
    ) {
      return [];
    }
    return [
      {
        file: s.file,
        page: s.page,
        type: s.type as PlanSymbol["type"],
        x: s.x,
        y: s.y,
        room: typeof s.room === "string" ? s.room : null,
        doubt: s.doubt === true,
      },
    ];
  });
}

/** Page de plan comptée (tenders.plan_symbol_legend) : taille de l'image et convention lue. */
export type PlanSymbolPage = {
  file: number;
  page: number;
  width: number;
  height: number;
  lines: string[];
};

export function planSymbolPages(value: unknown): PlanSymbolPage[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => {
    const p = v as Partial<PlanSymbolPage> | null;
    if (
      !p ||
      typeof p.file !== "number" ||
      typeof p.page !== "number" ||
      typeof p.width !== "number" ||
      typeof p.height !== "number"
    ) {
      return [];
    }
    const lines = Array.isArray(p.lines) ? p.lines.filter((l) => typeof l === "string") : [];
    return [{ file: p.file, page: p.page, width: p.width, height: p.height, lines }];
  });
}

/** Plans déposés, tels qu'enregistrés (tenders.plan_files). */
export function planFiles(value: unknown): PlanFileEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((f: unknown) => {
    const entry = f as (Partial<Omit<PlanFileEntry, "pages">> & { pages?: unknown }) | null;
    return entry &&
      typeof entry.path === "string" &&
      (entry.kind === "pdf" || entry.kind === "jpg" || entry.kind === "png")
      ? [
          {
            path: entry.path,
            name: typeof entry.name === "string" ? entry.name : "Plan",
            kind: entry.kind,
            pageCount: typeof entry.pageCount === "number" ? entry.pageCount : null,
            pages: (Array.isArray(entry.pages) ? entry.pages : []).flatMap((p: unknown) => {
              const item = p as { path?: unknown; page?: unknown } | null;
              return item && typeof item.path === "string" && typeof item.page === "number"
                ? [{ path: item.path, page: item.page }]
                : [];
            }),
          },
        ]
      : [];
  });
}

/**
 * Plans d'un appel d'offres avec leurs liens signés d'une heure (bucket privé, règle 8) : le
 * fichier, puis les pages de PDF rendues en images, en un seul appel. `labels` : nom lu sur chaque
 * page (`plan_page_labels`), pour s'y retrouver dans un dossier de plusieurs pages.
 */
export async function planFileLinks(
  supabase: Client,
  value: unknown,
  labels?: unknown,
): Promise<PlanFileLink[]> {
  const entries = planFiles(value);
  if (entries.length === 0) return [];
  const { data: signed } = await supabase.storage
    .from("tender-files")
    .createSignedUrls(
      [...entries.map((f) => f.path), ...entries.flatMap((f) => f.pages.map((p) => p.path))],
      3600,
    );
  const names = planPageNames(labels);
  let next = entries.length;
  return entries.map((f, i) => ({
    name: f.name,
    kind: f.kind,
    url: signed?.[i]?.signedUrl ?? null,
    pages: f.pages.map((p) => ({
      page: p.page,
      url: signed?.[next++]?.signedUrl ?? null,
      name: names[(i + 1) * 1000 + p.page],
    })),
  }));
}

/** Nom de chaque plan lu (« Plan de niveau RDC »), rangé comme les images du métré à la main. */
export function planPageNames(value: unknown): PlanPageNames {
  const labels = (Array.isArray(value) ? value : []) as {
    file?: number;
    page?: number | null;
    label?: string;
  }[];
  return Object.fromEntries(
    labels.flatMap(({ file, page, label }) =>
      file && label?.trim()
        ? [[file * 1000 + (page ?? 1), label.trim().replace(/^./, (c) => c.toUpperCase())]]
        : [],
    ),
  );
}

/** Mesure donnée par un plan ajouté, à garder ou non (F-392) ; `file` : numéro du plan. */
type Revision = { file: number | null; page: number | null };
export type RoomRevision = Revision & { areaCm2: number | null };
export type WorkRevision = Revision & { quantityMilli: number };

/**
 * Où en est la lecture d'un dossier de plans (F-392) : plans pas encore lus, pages lues en détail et
 * celles qui restent, mesures qu'un plan ajouté contredit. null tant que la base n'a pas la
 * migration : rien ne s'affiche alors en plus.
 */
export async function getPlanDossier(
  supabase: Client,
  tender: { id: string; plan_files: unknown; plan_page_labels: unknown },
) {
  const [{ data: read, error }, rooms, works] = await Promise.all([
    supabase.from("tenders").select("plan_files_read").eq("id", tender.id).maybeSingle(),
    supabase
      .from("tender_rooms")
      .select("id, revision")
      .eq("tender_id", tender.id)
      .not("revision", "is", null),
    supabase
      .from("tender_works")
      .select("id, revision")
      .eq("tender_id", tender.id)
      .not("revision", "is", null),
  ]);
  if (error || !read || read.plan_files_read === 0) return null;
  const files = planFiles(tender.plan_files);
  const labels = (Array.isArray(tender.plan_page_labels) ? tender.plan_page_labels : []) as {
    file: number;
    page: number;
  }[];
  const pages = planCoverage(files, read.plan_files_read, labels);
  return {
    pages,
    unread: pages.unread.map((n) => files[n - 1]?.name ?? "Plan"),
    /** Plans qu'on peut encore ajouter. */
    room: Math.max(0, MAX_PLAN_FILES - files.length),
    rooms: new Map((rooms.data ?? []).map((r) => [r.id, r.revision as RoomRevision])),
    works: new Map((works.data ?? []).map((w) => [w.id, w.revision as WorkRevision])),
  };
}

/** Pièces relevées d'un appel d'offres créé depuis les plans (lecture : RLS). */
export async function getTenderRooms(supabase: Client, id: string): Promise<TenderRoom[]> {
  const data = await mustRead(() =>
    supabase
      .from("tender_rooms")
      .select(
        "id, level, name, area_cm2, perimeter_mm, height_mm, wet, habitable, source, file_index, page, uncertain, floor, walls, ceiling, tile_height_mm, floor_note, walls_note, ceiling_note",
      )
      .eq("tender_id", id)
      .order("position"),
  );
  return (data ?? []) as TenderRoom[];
}

/** Ouvrages mesurés d'un appel d'offres créé depuis les plans (lecture : RLS). */
export async function getTenderWorks(supabase: Client, id: string): Promise<TenderWork[]> {
  const [data, { data: fromBuilding }] = await Promise.all([
    mustRead(() =>
      supabase
        .from("tender_works")
        .select(
          "id, name, kind, quantity_milli, source, detail, trade_code, file_index, page, uncertain, room, removal",
        )
        .eq("tender_id", id)
        .order("position"),
    ),
    // Lus à part : la colonne arrive avec la migration de F-434.
    supabase
      .from("tender_works")
      .select("id, building")
      .eq("tender_id", id)
      .not("building", "is", null),
  ]);
  const building = new Map((fromBuilding ?? []).map((w) => [w.id, w.building]));
  return ((data ?? []) as TenderWork[]).map((w) => ({
    ...w,
    building: building.get(w.id) ?? null,
  }));
}

/** Bâtiment enregistré (F-434) ; undefined tant que la base n'a pas la colonne. */
export async function getPlanBuilding(supabase: Client, id: string): Promise<unknown> {
  const { data, error } = await supabase
    .from("tenders")
    .select("plan_building")
    .eq("id", id)
    .maybeSingle();
  return error ? undefined : (data?.plan_building ?? null);
}

/**
 * Plans reliés à un DPGF (F-387, ADR 0556) : le relevé choisi, sinon ceux que l'entreprise a déjà
 * faits. Null tant que la base n'a pas la colonne : le contrôle n'est alors pas proposé.
 */
export async function getTenderPlans(
  supabase: Client,
  id: string,
): Promise<{ plans: ControlPlans | null; readings: { id: string; name: string }[] } | null> {
  const { data: link, error } = await supabase
    .from("tenders")
    .select("plan_tender_id")
    .eq("id", id)
    .maybeSingle();
  if (error || !link) return null;
  if (!link.plan_tender_id) {
    const { data } = await supabase
      .from("tenders")
      .select("id, name")
      .eq("source_kind", "plan")
      .order("created_at", { ascending: false })
      .limit(50);
    return { plans: null, readings: data ?? [] };
  }
  const [{ data: plan }, rooms, drawn] = await Promise.all([
    supabase
      .from("tenders")
      .select("id, plan_counts, plan_symbols")
      .eq("id", link.plan_tender_id)
      .maybeSingle(),
    getTenderRooms(supabase, link.plan_tender_id),
    getPlanBuilding(supabase, link.plan_tender_id),
  ]);
  if (!plan) return { plans: null, readings: [] };
  const saved = parseSavedBuilding(drawn);
  const counts = normalizePlanCounts(plan.plan_counts);
  const symbols = symbolCounts(
    planSymbols(plan.plan_symbols).filter((x) => ELECTRICAL_SYMBOLS.includes(x.type)),
  );
  return {
    readings: [],
    plans: {
      id: plan.id,
      read:
        rooms.length > 0 ||
        saved !== null ||
        Object.values(counts).some((n) => n !== null) ||
        Object.keys(symbols).length > 0,
      rooms: rooms.map((r) => takeoffRoom(r)),
      counts,
      symbols,
      floorsKnown: rooms.length > 0 && rooms.every((r) => !r.habitable || r.floor !== null),
      building: saved ? buildingMeasures(saved.building) : drawn === undefined ? undefined : null,
    },
  };
}

/** Pièce du relevé pour le métré : revêtements choisis, sinon proposés par MENAO. */
function takeoffRoom(r: TenderRoom): TakeoffRoom {
  return {
    name: r.name,
    level: r.level,
    areaCm2: r.area_cm2,
    perimeterMm: r.perimeter_mm,
    heightMm: r.height_mm,
    wet: r.wet,
    habitable: r.habitable,
    source: r.source,
    uncertain: r.uncertain,
    sloped: /rampant/i.test(r.ceiling_note ?? ""),
    finishes: proposedFinishes({
      ...r,
      tileHeightMm: r.tile_height_mm,
      noted: !!(r.floor_note || r.walls_note || r.ceiling_note),
    }),
  };
}

/** Plans d'un appel d'offres : les siens, ou ceux du relevé relié à un DPGF reçu (F-387). */
export async function getChatPlans(supabase: Client, id: string) {
  const { data: link } = await supabase
    .from("tenders")
    .select("plan_tender_id")
    .eq("id", id)
    .maybeSingle();
  const { data } = await supabase
    .from("tenders")
    .select("plan_files, plan_traces, plan_page_labels")
    .eq("id", link?.plan_tender_id ?? id)
    .maybeSingle();
  return data;
}

/** DPGF auxquels un relevé de plans est relié (F-387) ; aucun tant que la base n'a pas le lien. */
export async function getLinkedDpgf(supabase: Client, planId: string) {
  const { data } = await supabase
    .from("tenders")
    .select("id, name")
    .eq("plan_tender_id", planId)
    .order("created_at");
  return data ?? [];
}

/** Mesures déjà prises à la main sur les plans (F-399), à revoir et corriger. */
export const tenderMarks = (
  marks: unknown,
  rooms: readonly TenderRoom[],
  works: readonly TenderWork[],
): SavedMark[] =>
  savedMarks({
    marks: (Array.isArray(marks) ? marks : []) as StoredMark[],
    rooms: rooms.map((r) => ({
      id: r.id,
      name: r.name,
      areaCm2: r.area_cm2,
      perimeterMm: r.perimeter_mm,
      source: r.source,
    })),
    works: works.map((w) => ({
      name: w.name,
      kind: w.kind,
      quantityMilli: w.quantity_milli,
      source: w.source,
      tradeCode: w.trade_code,
      file: w.file_index,
      page: w.page,
    })),
  });

/** Postes mesurés sur les plans (F-404) ; null tant que la base n'a pas la colonne. */
export async function getLineMarks(
  supabase: Client,
  id: string,
): Promise<Map<string, unknown> | null> {
  const { data, error } = await supabase
    .from("tender_lines")
    .select("id, quantity_marks")
    .eq("tender_id", id)
    .not("quantity_marks", "is", null);
  return error ? null : new Map(data.map((l) => [l.id, l.quantity_marks]));
}

/**
 * Chantier déjà créé pour ce projet (F-415) : « Créer le devis » lui donne le nom de l'appel
 * d'offres. Renommé depuis, il n'est pas retrouvé et un autre devis reste possible.
 */
export async function getTenderChantier(
  supabase: Client,
  artisanId: string,
  name: string,
): Promise<string | null> {
  const { data } = await supabase
    .from("chantiers")
    .select("id")
    .eq("artisan_id", artisanId)
    .eq("origin", "client")
    .eq("title", name)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}

/** Options choisies par l'artisan (F-414) ; null tant que la base n'a pas la colonne. */
export async function getOptions(
  supabase: Client,
  ids: readonly string[],
): Promise<Map<string, boolean> | null> {
  const { data, error } = await supabase
    .from("tender_lines")
    .select("id, option")
    .in("tender_id", ids)
    .not("option", "is", null);
  return error ? null : new Map(data.map((l) => [l.id, l.option === true]));
}

export async function getTender(supabase: Client, id: string) {
  const [tender, lines, { data: added }, revised, marks, options] = await Promise.all([
    mustRead(() =>
      supabase
        .from("tenders")
        .select(
          "id, artisan_id, name, client_name, due_on, status, source_kind, source_name, vat_rate_bp, imported_at, sheet, plan_files, plan_trades, plan_lots_idle, plan_symbols, plan_symbol_legend, plan_page_labels, plan_checks, plan_counts, plan_scale, plan_pages, plan_levels, plan_traces, plan_marks, quantities_checked_at",
        )
        .eq("id", id)
        .maybeSingle(),
    ),
    mustRead(() =>
      supabase
        .from("tender_lines")
        .select(
          "id, kind, lot, code, designation, unit_label, architect_quantity_milli, quantity_milli, unit_price_ht_cents, price_source, price_reference, quantity_source, quantity_detail",
        )
        .eq("tender_id", id)
        .order("position"),
    ),
    // Lus à part : la colonne arrive avec la migration de F-388.
    supabase.from("tender_lines").select("id").eq("tender_id", id).eq("added", true),
    // De même pour la nouvelle version du DPGF (F-396).
    supabase
      .from("tenders")
      .select("dpgf_version, tender_lines(id, revision)")
      .eq("id", id)
      .not("tender_lines.revision", "is", null)
      .maybeSingle(),
    getLineMarks(supabase, id),
    getOptions(supabase, [id]),
  ]);
  if (!tender) return null;
  const mine = new Set((added ?? []).map((l) => l.id));
  const revisions = new Map(
    (revised.data?.tender_lines ?? []).map((l) => [l.id, l.revision as DpgfRevision]),
  );
  return {
    tender,
    lines: ((lines ?? []) as TenderLine[]).map((l) => ({
      ...l,
      ...(mine.has(l.id) && { added: true }),
      ...(options?.has(l.id) && { option: options.get(l.id) }),
      revision: revisions.get(l.id),
      ...(marks?.has(l.id) && { quantity_marks: marks.get(l.id) }),
    })),
    /** La base sait garder une quantité mesurée sur les plans (F-404). */
    measurable: marks !== null,
    /** La base garde les options choisies par l'artisan (F-414). */
    optionable: options !== null,
    /** La base sait ajouter un poste et appliquer un changement du chat (F-388). */
    editable: added !== null,
    /** La base sait remplacer le DPGF par sa nouvelle version (F-396). */
    replaceable: !revised.error,
    version: (revised.data?.dpgf_version ?? null) as TenderVersion | null,
  };
}
