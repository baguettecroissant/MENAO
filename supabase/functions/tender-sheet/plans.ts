// Lecture des plans d'un appel d'offres (F-140, F-392) : première lecture, plan ajouté après coup,
// et suite d'un long dossier. Un passage lit en détail six pages au plus (notes, symboles, tracés) ;
// le navigateur en demande un autre tant qu'il en reste. Tout est enregistré avec le jeton de
// l'utilisateur : la base décide de l'accès. Aucune donnée personnelle dans les journaux.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type CadSheet,
  cadSymbols,
  cadTraces,
  keptTraces,
} from "../../../packages/core/src/cad-sheet.ts";
import {
  existingPages,
  addsLevel,
  followCounts,
  knownRoomsText,
  mergeAddedCounts,
  mergeAddedRooms,
  mergeAddedWorks,
  PLAN_PAGES_PER_PASS,
  type PlanPagePlace,
  pagesToRead,
  planCoverage,
} from "../../../packages/core/src/plan-additions.ts";
import {
  completeFromDrawing,
  estimatesFromTraces,
  type PlanTrace,
  traceTargets,
} from "../../../packages/core/src/plan-measure.ts";
import {
  DEMOLITION_LOT,
  idleLots,
  isWrittenWork,
  type PlanNoteImage,
  planNoteWorks,
  planPageRole,
  planRoomNotes,
  projectPages,
} from "../../../packages/core/src/plan-notes.ts";
import {
  countsFromPages,
  finishesToAdd,
  type PlanPageLabel,
  type SymbolPageEntry,
  type SymbolPageRead,
  symbolsAfterPass,
} from "../../../packages/core/src/plan-pass.ts";
import {
  type DrawnBlocks,
  ELECTRICAL_SYMBOLS,
  type FoundSymbol,
  imageSize,
  normalizeSymbols,
  type PlanSymbol,
} from "../../../packages/core/src/plan-symbols.ts";
import { MAX_PLAN_WORKS } from "../../../packages/core/src/plan-works.ts";
import { json } from "../_shared/artisan.ts";
import { TRACE_TIMEOUT_MS, tracePlan } from "./contours.ts";
import { NOTES_TIMEOUT_MS, readPlanNotes } from "./notes.ts";
import { readPlans } from "./plan.ts";
import {
  loadDrawings,
  loadPlanFiles,
  loadPlanImages,
  type PlanEntry,
  planEntries,
  type PlanImage,
  planJpeg,
  type PlanZone,
} from "./plan-files.ts";
import { readPlanSymbols, SYMBOLS_TIMEOUT_MS } from "./symbols.ts";

/** Lectures de PDF par le modèle : plus coûteuses, limitées à part. */
export const MAX_PDF_PER_HOUR = 20;
/** Passages de suite par heure : cinq suffisent au plus long dossier. */
const MAX_PASSES_PER_HOUR = 40;
/** Durée laissée à une lecture, sous la limite d'une Edge Function (150 s). */
const FUNCTION_BUDGET_MS = 140_000;
/** En dessous, la seconde lecture des symboles sur les zones agrandies n'est pas lancée. */
const MIN_ZONE_MS = 45_000;
/** En dessous, il ne reste pas le temps de tracer : le relevé est rendu sans estimation. */
const MIN_TRACE_MS = 35_000;

type Clients = { admin: SupabaseClient; supabase: SupabaseClient; userId: string };
type TenderRow = {
  id: string;
  source_kind: string | null;
  plan_files: unknown;
  plan_trades: unknown;
};

const same = (a: PlanPagePlace, b: PlanPagePlace) => a.file === b.file && a.page === b.page;
const list = <T>(value: unknown) => (Array.isArray(value) ? value : []) as T[];
const refused = (code: string) =>
  json(
    { status: code === "42501" ? "forbidden" : code === "40001" ? "busy" : "error" },
    code === "42501" ? 403 : code === "40001" ? 409 : 500,
  );

/** Métiers de l'appel d'offres, sans le lot « Démolition » : il n'est pas proposé à la lecture. */
const readTrades = (value: unknown) =>
  list<unknown>(value).filter(
    (c): c is string =>
      typeof c === "string" && /^[a-z0-9-]{1,60}$/.test(c) && c !== DEMOLITION_LOT,
  );

// ---------------------------------------------------------------------------------------------
// Relevé enregistré
// ---------------------------------------------------------------------------------------------

type RoomRow = {
  id: string;
  position: number;
  level: string | null;
  name: string;
  area_cm2: number | null;
  perimeter_mm: number | null;
  height_mm: number | null;
  source: string;
  uncertain: boolean;
  file_index: number | null;
  page: number | null;
  floor: string | null;
  walls: string | null;
  ceiling: string | null;
  tile_height_mm: number | null;
  floor_note: string | null;
  walls_note: string | null;
  ceiling_note: string | null;
};
type WorkRow = {
  id: string;
  name: string;
  quantity_milli: number | null;
  source: string;
  trade_code: string | null;
  room: string | null;
  removal: boolean;
  file_index: number | null;
};

/** Relevé tel que la base l'a : ce qu'un passage complète. */
async function loadSurvey(supabase: SupabaseClient, tenderId: string) {
  const [tender, rooms, works] = await Promise.all([
    supabase
      .from("tenders")
      .select(
        "plan_files_read, plan_trades, plan_lots_idle, plan_counts, plan_pages, plan_traces, plan_symbols, plan_symbol_legend, plan_page_labels",
      )
      .eq("id", tenderId)
      .maybeSingle(),
    supabase
      .from("tender_rooms")
      .select(
        "id, position, level, name, area_cm2, perimeter_mm, height_mm, source, uncertain, file_index, page, floor, walls, ceiling, tile_height_mm, floor_note, walls_note, ceiling_note",
      )
      .eq("tender_id", tenderId)
      .order("position"),
    supabase
      .from("tender_works")
      .select("id, name, quantity_milli, source, trade_code, room, removal, file_index")
      .eq("tender_id", tenderId)
      .order("position"),
  ]);
  const t = tender.data;
  if (!t || rooms.error || works.error) return null;
  return {
    filesRead: t.plan_files_read as number,
    trades: list<string>(t.plan_trades),
    idle: list<string>(t.plan_lots_idle),
    counts: (t.plan_counts ?? {}) as Record<string, number | null>,
    pages: list<PlanPagePlace & { type: string }>(t.plan_pages),
    traces: list<PlanTrace>(t.plan_traces),
    symbols: list<PlanSymbol>(t.plan_symbols),
    symbolPages: list<SymbolPageEntry>(t.plan_symbol_legend),
    labels: list<PlanPageLabel>(t.plan_page_labels),
    rooms: (rooms.data ?? []) as RoomRow[],
    works: (works.data ?? []) as WorkRow[],
  };
}
type Survey = NonNullable<Awaited<ReturnType<typeof loadSurvey>>>;

// ---------------------------------------------------------------------------------------------
// Lecture en détail
// ---------------------------------------------------------------------------------------------

/** Symboles d'une page : le plan entier, puis ses zones agrandies pour un plan d'électricité. */
async function readPageSymbols(
  admin: SupabaseClient,
  image: PlanImage,
  allZones: readonly PlanZone[],
  drawn: DrawnBlocks | undefined,
  timeLeft: () => number,
): Promise<SymbolPageRead | null> {
  const size = imageSize(image.bytes);
  if (!size) return null;
  const { file, page } = image;
  const raw = await readPlanSymbols(
    admin,
    image.bytes,
    image.mediaType,
    size.width,
    size.height,
    Math.min(SYMBOLS_TIMEOUT_MS, FUNCTION_BUDGET_MS - 25_000),
  ).catch(() => null);
  // Lecture manquée : le dessin suffit à compter ses blocs.
  if (!raw) return drawn ? { file, page, ...size, found: [], zoneFound: null, legend: [] } : null;
  const found = normalizeSymbols(raw, size.width, size.height);
  // Seconde lecture sur les zones agrandies (ADR 0338) : seulement pour un plan qui porte des
  // symboles électriques, que son dessin ne nomme pas, et s'il reste le temps de la faire.
  const zones = allZones.filter((z) => same(z, image));
  const named = (drawn?.blocks ?? [])
    .filter((b) => (ELECTRICAL_SYMBOLS as readonly (string | null)[]).includes(b.type))
    .reduce((n, b) => n + b.at.length, 0);
  const left = timeLeft() - 10_000;
  let zoneFound: FoundSymbol[] | null = null;
  if (
    zones.length > 0 &&
    left >= MIN_ZONE_MS &&
    named < 5 &&
    found.filter((f) => ELECTRICAL_SYMBOLS.includes(f.type)).length >= 5
  ) {
    const read = await Promise.all(
      zones.map(async (z) => {
        const bytes = await planJpeg(admin, z.path);
        const zoneSize = bytes ? imageSize(bytes) : null;
        if (!bytes || !zoneSize) return null;
        const zoneRaw = await readPlanSymbols(
          admin,
          bytes,
          "image/jpeg",
          zoneSize.width,
          zoneSize.height,
          Math.min(SYMBOLS_TIMEOUT_MS, left),
        ).catch(() => null);
        return zoneRaw
          ? normalizeSymbols(zoneRaw, zoneSize.width, zoneSize.height, {
              x: z.x,
              y: z.y,
              scale: zoneSize.width / z.w,
            })
          : null;
      }),
    );
    // Une zone manquante fausserait la fusion : la seconde lecture ne compte que complète.
    if (read.every((r) => r !== null)) zoneFound = read.flat();
  }
  return {
    file,
    page,
    ...size,
    found,
    zoneFound,
    legend: list<unknown>(raw.legende)
      .filter((l): l is string => typeof l === "string")
      .map((l) => l.trim().slice(0, 160))
      .filter(Boolean)
      .slice(0, 12),
  };
}

/**
 * Lance la lecture en détail de quelques pages : ouvrages écrits (ADR 0330) et symboles (ADR 0336),
 * une lecture par image, en même temps que le reste pour tenir dans le temps de la fonction. Une
 * lecture en échec ne retire que ce qu'elle aurait donné.
 */
function startDetails(
  { admin }: Clients,
  images: readonly PlanImage[],
  zones: readonly PlanZone[],
  blocks: readonly DrawnBlocks[],
  started: number,
) {
  const notes = Promise.all(
    images.map((image) =>
      readPlanNotes(
        admin,
        image.bytes,
        image.mediaType,
        Math.min(NOTES_TIMEOUT_MS, FUNCTION_BUDGET_MS - 25_000),
      )
        .then((raw): PlanNoteImage | null =>
          raw ? { file: image.file, page: image.page, raw } : null,
        )
        .catch(() => null),
    ),
  ).then((read) => read.filter((n) => n !== null));
  const symbols = Promise.all(
    images.map((image) =>
      readPageSymbols(
        admin,
        image,
        zones,
        blocks.find((b) => same(b, image)),
        () => FUNCTION_BUDGET_MS - (Date.now() - started),
      ),
    ),
  ).then((read) => read.filter((r) => r !== null));
  return { notes, symbols };
}

/** Pièces tracées sur les plans de niveau de ce passage (ADR 0326) ; une page en échec manque. */
async function tracePages(
  { admin }: Clients,
  targets: readonly PlanImage[],
  rooms: readonly RoomRow[],
  budget: number,
): Promise<PlanTrace[]> {
  if (budget < MIN_TRACE_MS) return [];
  const traced = await Promise.all(
    targets.map((image) =>
      tracePlan(
        admin,
        image.bytes,
        image.file,
        image.page,
        Math.min(TRACE_TIMEOUT_MS, budget - 5_000),
        // Pièces relevées sur cette image (photo : page 1) : le tracé les cherche par leur nom.
        [
          ...new Set(
            rooms
              .filter((r) => r.file_index === image.file && (r.page ?? 1) === image.page)
              .map((r) => r.name),
          ),
        ],
      ).catch(() => null),
    ),
  );
  return traced.filter((trace) => trace !== null);
}

const rolesOf = (notes: readonly PlanNoteImage[]) =>
  notes.map((n) => ({ file: n.file, page: n.page, role: planPageRole(n.raw.type_plan) }));

/** Ce qu'un passage a lu, prêt à compléter le relevé. */
type PassReading = {
  notes: PlanNoteImage[];
  symbols: SymbolPageRead[];
  blocks: DrawnBlocks[];
  traces: PlanTrace[];
};

/**
 * Complète le relevé avec un passage, en un seul enregistrement : estimations à l'échelle, symboles,
 * appareils comptés, ouvrages et revêtements écrits. `first` : première lecture du dossier, dont le
 * dernier passage écarte les lots que les plans ne mentionnent pas (ADR 0333).
 */
async function saveDetails(
  { supabase }: Clients,
  tenderId: string,
  entries: readonly PlanEntry[],
  survey: Survey,
  pass: PassReading,
  { first, fresh }: { first: boolean; fresh: boolean },
) {
  const { rooms } = survey;
  // Nouvelle lecture complète : rien d'une lecture précédente ne compte.
  const known = {
    labels: fresh ? [] : survey.labels,
    traces: fresh ? [] : survey.traces,
    symbols: fresh ? [] : survey.symbols,
    pages: fresh ? [] : survey.symbolPages,
  };
  const labels: PlanPageLabel[] = [
    ...known.labels.filter((l) => !pass.notes.some((n) => same(l, n))),
    ...pass.notes.map((n) => ({
      file: n.file,
      page: n.page,
      label: typeof n.raw.type_plan === "string" ? n.raw.type_plan : "",
      role: planPageRole(n.raw.type_plan),
    })),
  ].sort((a, b) => a.file - b.file || a.page - b.page);

  // Tracés gardés et pièces sans surface estimées ; un plan de l'existant (démolition) n'estime rien.
  const traces = [
    ...known.traces.filter((t) => !pass.traces.some((x) => same(x, t))),
    ...projectPages(pass.traces, labels),
  ].sort((a, b) => a.file - b.file || a.page - b.page);
  const estimates = estimatesFromTraces(
    rooms.map((r) => ({ name: r.name, file: r.file_index, page: r.page, areaCm2: r.area_cm2 })),
    traces,
  );

  const symbols = symbolsAfterPass({
    current: known,
    read: pass.symbols,
    blocks: pass.blocks,
    labels,
    traces,
  });
  // Portes, menuiseries et appareils sanitaires (ADR 0339) : les étages s'additionnent, et un
  // compte corrigé par l'artisan reste.
  const places = rooms.map((r) => ({ level: r.level, file: r.file_index, page: r.page }));
  const counted = labels.map((l) => ({
    ...l,
    counts: symbols.counts.find((c) => same(c, l))?.counts ?? l.counts,
  }));
  const unnamed = symbols.counts.filter((c) => !counted.some((l) => same(l, c)));
  const counts = followCounts(
    survey.counts,
    countsFromPages(known.labels, known.labels, places),
    countsFromPages([...counted, ...unnamed], counted, places),
  );

  // Ouvrages écrits : quantités tirées des pièces du relevé, estimations comprises.
  const merged = mergeAddedWorks(
    survey.works.map((w) => ({
      id: w.id,
      name: w.name,
      quantityMilli: w.quantity_milli,
      trade: w.trade_code,
      room: w.room,
      removal: w.removal,
    })),
    planNoteWorks(
      pass.notes,
      rooms.map((r, i) => ({
        name: r.name,
        areaCm2: r.area_cm2 ?? estimates.find((e) => e.position === i + 1)?.areaCm2 ?? null,
        estimated: r.area_cm2 === null || r.source === "photo" || r.uncertain,
      })),
    ),
  );
  const works = merged.works.slice(0, Math.max(0, MAX_PLAN_WORKS - survey.works.length));
  // Une autre quantité n'est proposée que si elle vient d'un plan ajouté après le premier.
  const revisions = merged.revisions.filter(
    (r) => (r.file ?? 0) > (survey.works.find((w) => w.id === r.id)?.file_index ?? 0),
  );

  const coverage = planCoverage(entries, entries.length, labels);
  const power = symbols.symbols.length > 0 ? ["electricien"] : [];
  const { error } = await supabase.rpc("artisan_add_plan_details", {
    p_tender_id: tenderId,
    p_details: {
      pagesRead: survey.labels.length,
      traces: keptTraces(traces),
      estimates: estimates.flatMap((e) => {
        const room = rooms[e.position - 1];
        return room ? [{ ...e, position: room.position }] : [];
      }),
      symbols: symbols.symbols,
      legend: symbols.pages,
      labels: counted,
      counts,
      works,
      workRevisions: revisions,
      // Un lot écarté revient quand un plan le montre.
      lots: power.filter((code) => survey.idle.includes(code)),
      idle:
        first && coverage.left === 0
          ? idleLots(
              readTrades(survey.trades),
              [
                ...survey.works
                  .filter(isWrittenWork)
                  .map((w) => ({ trade: w.trade_code, removal: w.removal })),
                ...works,
              ],
              labels.map((l) => l.label),
              power,
            )
          : [],
      finishes: finishesToAdd(
        rooms.map((r) => ({
          position: r.position,
          floor: r.floor,
          walls: r.walls,
          ceiling: r.ceiling,
          tileHeightMm: r.tile_height_mm,
          floorNote: r.floor_note,
          wallsNote: r.walls_note,
          ceilingNote: r.ceiling_note,
        })),
        planRoomNotes(pass.notes, rooms),
      ),
    },
  });
  if (error) console.error("tender-sheet : lecture en détail refusée", error.code);
  return {
    error: error?.code ?? null,
    coverage: error ? planCoverage(entries, entries.length, known.labels) : coverage,
    estimated: error ? 0 : estimates.length,
    works: error ? 0 : works.length,
    revisions: error ? 0 : revisions.length,
    symbols: error ? 0 : symbols.symbols.length,
  };
}

// ---------------------------------------------------------------------------------------------
// Première lecture, plan ajouté, suite
// ---------------------------------------------------------------------------------------------

/** Quota du mois (F-233, ADR 0431) et limite par heure ; null : la lecture est permise. */
async function refusal({ admin, supabase, userId }: Clients): Promise<Response | null> {
  const { data: quota, error } = await supabase.rpc("artisan_plan_reading_quota");
  if (error) return refused(error.code);
  const { used, limit } = quota as { used: number; limit: number };
  if (used >= limit) return json({ status: "quota", used, limit });
  const { data: allowed } = await admin.rpc("consume_rate_limit", {
    p_key: `tender-pdf:${userId}`,
    p_max: MAX_PDF_PER_HOUR,
    p_window_seconds: 3600,
  });
  return allowed === true ? null : json({ status: "rate_limited" }, 429);
}

/** Première lecture des plans d'un dossier. */
export async function readTenderPlans(clients: Clients, tender: TenderRow): Promise<Response> {
  const entries = planEntries(tender.plan_files);
  if (tender.source_kind !== "plan" || entries?.length === 0) {
    return json({ status: "no_sheet" }, 422);
  }
  if (!entries) return json({ status: "unreadable" }, 422);
  return (await refusal(clients)) ?? (await readFiles(clients, tender, entries, null));
}

/** Suite de la lecture : les plans ajoutés d'abord, puis les pages pas encore lues en détail. */
export async function readMorePlans(
  clients: Clients,
  tender: TenderRow,
  first: boolean,
): Promise<Response> {
  const entries = planEntries(tender.plan_files);
  if (tender.source_kind !== "plan" || !entries?.length) return json({ status: "no_sheet" }, 422);
  const survey = await loadSurvey(clients.supabase, tender.id);
  if (!survey) return json({ status: "not_found" }, 404);
  if (survey.filesRead === 0) return json({ status: "not_read" }, 409);
  if (survey.filesRead < entries.length) {
    return (await refusal(clients)) ?? (await readFiles(clients, tender, entries, survey));
  }
  return await readNextPages(clients, tender, entries, survey, first);
}

/** Lit des plans en entier (pièces, ouvrages, comptes), et leurs premières pages en détail. */
async function readFiles(
  clients: Clients,
  tender: TenderRow,
  entries: readonly PlanEntry[],
  /** Relevé que ces plans complètent ; null : première lecture. */
  before: Survey | null,
): Promise<Response> {
  const { admin, supabase } = clients;
  const from = before?.filesRead ?? 0;
  const loaded = await loadPlanFiles(admin, entries, from);
  if (!("files" in loaded)) return json({ status: loaded.status }, loaded.http);
  const { files } = loaded;
  const started = Date.now();
  const numbered = files.map((file, i) => ({ ...file, number: from + i + 1 }));
  const drawings = new Map<number, CadSheet>(
    numbered.flatMap((f) => (f.drawing ? [[f.number, f.drawing] as const] : [])),
  );

  // Pages lues en détail tout de suite, et toutes celles d'un dessin AutoCAD, dont les mesures et
  // les symboles sont connus sans lecture.
  const all = pagesToRead(entries, before?.labels ?? []).filter((p) => p.file > from);
  const now = all.slice(0, PLAN_PAGES_PER_PASS);
  const images = await loadPlanImages(
    admin,
    entries,
    all.filter((p) => now.includes(p) || drawings.has(p.file)),
    new Map(numbered.flatMap((f) => (f.kind === "pdf" ? [] : [[f.number, f.bytes] as const]))),
  );
  const sizes = images.flatMap(({ file, page, bytes }) => {
    const size = imageSize(bytes);
    return size ? [{ file, page, ...size }] : [];
  });
  const blocks = [...drawings].flatMap(([file, sheet]) => cadSymbols(sheet, file, sizes));
  const detailed = images.filter((i) => now.some((p) => same(p, i)));
  const details = startDetails(
    clients,
    detailed,
    entries.flatMap((e) => e.symbolZones),
    blocks,
    started,
  );

  const trades = readTrades(tender.plan_trades);
  const reading = await readPlans(
    admin,
    files,
    trades,
    before ? knownRoomsText(before.rooms) : null,
  );
  if (reading.status !== "ok") {
    return json({ status: reading.status }, reading.status === "unavailable" ? 503 : 422);
  }
  const shift = <T extends { file: number | null }>(item: T): T => ({
    ...item,
    file: item.file === null ? null : item.file + from,
  });
  const pages = existingPages(
    reading.pages.map((p) => ({ ...p, file: p.file + from })),
    entries,
  );
  // Pièces mesurées dans le dessin AutoCAD : exactes, elles remplissent les surfaces non écrites.
  const drawn = [...drawings].flatMap(([file, sheet]) => cadTraces(sheet, file, sizes));
  const rooms = completeFromDrawing(reading.rooms.map(shift), drawn);
  const works = reading.works.map(shift);

  let added = { rooms: rooms.length, works: works.length, revisions: 0 };
  if (before) {
    const byRoom = mergeAddedRooms(
      before.rooms.map((r) => ({
        id: r.id,
        level: r.level,
        name: r.name,
        areaCm2: r.area_cm2,
        perimeterMm: r.perimeter_mm,
        heightMm: r.height_mm,
        file: r.file_index,
        page: r.page,
      })),
      rooms,
    );
    const byWork = mergeAddedWorks(
      before.works.map((w) => ({
        id: w.id,
        name: w.name,
        quantityMilli: w.quantity_milli,
        trade: w.trade_code,
        room: w.room,
        removal: w.removal,
      })),
      works,
    );
    const { error } = await supabase.rpc("artisan_add_plan_reading", {
      p_tender_id: tender.id,
      p_reading: {
        filesRead: from,
        rooms: byRoom.rooms,
        fills: byRoom.fills,
        roomRevisions: byRoom.revisions,
        works: byWork.works,
        workRevisions: byWork.revisions,
        counts: mergeAddedCounts(before.counts, reading.counts, addsLevel(before.rooms, rooms)),
        scale: reading.scale,
        pages,
        levels: reading.levels,
      },
    });
    if (error) {
      console.error("tender-sheet : plan ajouté refusé", error.code);
      return refused(error.code);
    }
    added = {
      rooms: byRoom.rooms.length,
      works: byWork.works.length,
      revisions: byRoom.revisions.length + byWork.revisions.length,
    };
  } else {
    const { error } = await supabase.rpc("artisan_import_plan_reading", {
      p_tender_id: tender.id,
      p_rooms: rooms,
      p_counts: reading.counts,
      p_scale: reading.scale,
      p_works: works,
      p_pages: pages,
      p_levels: reading.levels,
    });
    if (error) {
      console.error("tender-sheet : relevé refusé", error.code);
      return refused(error.code);
    }
  }
  // Lecture réussie : comptée dans le mois (une lecture qui échoue ne l'est pas).
  const { error: countError } = await supabase.rpc("artisan_record_plan_reading", {
    p_tender_id: tender.id,
  });
  if (countError) console.error("tender-sheet : lecture non comptée", countError.code);

  const survey = await loadSurvey(supabase, tender.id);
  if (!survey) return json({ status: "error" }, 500);
  // Mesure à l'échelle (ADR 0326, 0328) : les pages reconnues comme plans de niveau sont tracées,
  // dans le temps que la lecture a laissé. Existant et projet (ADR 0340) : le type de chaque plan
  // vient de la lecture des notes, attendue au plus 10 s de plus.
  const early = await Promise.race([
    details.notes,
    new Promise<PlanNoteImage[]>((resolve) => setTimeout(() => resolve([]), 10_000)),
  ]);
  const roles = rolesOf(early);
  const drawnPages = projectPages(drawn, roles);
  const traced = await tracePages(
    clients,
    // Une page dont le dessin donne déjà les pièces n'est pas tracée par l'IA.
    traceTargets(projectPages(detailed, roles), pages).filter(
      (image) => !drawnPages.some((t) => t.rooms.length > 0 && same(t, image)),
    ),
    survey.rooms,
    FUNCTION_BUDGET_MS - (Date.now() - started),
  );
  const symbols = await details.symbols;
  const saved = await saveDetails(
    clients,
    tender.id,
    entries,
    survey,
    {
      notes: await details.notes,
      // Pages d'un dessin pas encore lues : ses blocs suffisent à les compter.
      symbols: [
        ...symbols,
        ...sizes
          .filter((s) => blocks.some((b) => same(b, s)) && !detailed.some((i) => same(i, s)))
          .map((s) => ({ ...s, found: [], zoneFound: null, legend: [] })),
      ],
      blocks,
      traces: [...drawnPages.filter((t) => !traced.some((x) => same(x, t))), ...traced],
    },
    { first: before === null, fresh: before === null },
  );
  return json({
    status: "ok",
    estimated: saved.estimated,
    rooms: added.rooms,
    works: added.works + saved.works,
    revisions: added.revisions + saved.revisions,
    symbols: saved.symbols,
    warnings: reading.warnings,
    pages: saved.coverage,
  });
}

/** Lit en détail les pages suivantes d'un dossier déjà relevé. */
async function readNextPages(
  clients: Clients,
  tender: TenderRow,
  entries: readonly PlanEntry[],
  survey: Survey,
  first: boolean,
): Promise<Response> {
  const { admin, userId } = clients;
  const places = pagesToRead(entries, survey.labels).slice(0, PLAN_PAGES_PER_PASS);
  const done = { estimated: 0, rooms: 0, works: 0, revisions: 0, warnings: [] };
  if (places.length === 0) {
    return json({
      status: "ok",
      ...done,
      symbols: survey.symbols.length,
      pages: planCoverage(entries, entries.length, survey.labels),
    });
  }
  const { data: allowed } = await admin.rpc("consume_rate_limit", {
    p_key: `tender-pages:${userId}`,
    p_max: MAX_PASSES_PER_HOUR,
    p_window_seconds: 3600,
  });
  if (allowed !== true) return json({ status: "rate_limited" }, 429);

  const images = await loadPlanImages(admin, entries, places);
  if (images.length === 0) return json({ status: "not_found" }, 404);
  const drawings = await loadDrawings(
    admin,
    entries,
    places.map((p) => p.file),
  );
  const started = Date.now();
  // Tailles des pages lues et de celles déjà comptées : un symbole du dessin ne compte qu'une fois.
  const sizes = [
    ...images.flatMap(({ file, page, bytes }) => {
      const size = imageSize(bytes);
      return size ? [{ file, page, ...size }] : [];
    }),
    ...survey.symbolPages.filter((p) => !images.some((i) => same(i, p))),
  ];
  const blocks = [...drawings].flatMap(([file, sheet]) => cadSymbols(sheet, file, sizes));
  const details = startDetails(
    clients,
    images,
    entries.flatMap((e) => e.symbolZones),
    blocks,
    started,
  );
  const targets = traceTargets(images, survey.pages).filter(
    (image) => !survey.traces.some((t) => same(t, image)),
  );
  const [traces, notes, symbols] = await Promise.all([
    tracePages(clients, targets, survey.rooms, FUNCTION_BUDGET_MS),
    details.notes,
    details.symbols,
  ]);
  // Aucune page lue : rien à enregistrer, l'artisan pourra relancer.
  if (notes.length === 0) return json({ status: "unavailable" }, 503);
  const saved = await saveDetails(
    clients,
    tender.id,
    entries,
    survey,
    { notes, symbols, blocks, traces },
    { first, fresh: false },
  );
  if (saved.error) return refused(saved.error);
  return json({
    status: "ok",
    ...done,
    estimated: saved.estimated,
    works: saved.works,
    revisions: saved.revisions,
    symbols: saved.symbols,
    pages: saved.coverage,
  });
}
