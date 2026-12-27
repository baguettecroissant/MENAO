// Dossier d'un appel d'offres pour « Demander à MENAO » (F-388, ADR 0557) : relevé des plans, DPGF
// et son contrôle, écrits en texte court pour le modèle, et gardés en données pour les calculs et
// les changements proposés. Lu avec le jeton de l'utilisateur ; ni nom de client ni nom de projet.
import type { SupabaseClient } from "@supabase/supabase-js";
import { type ChatCctp, chatCctp } from "../../../packages/core/src/cctp-chat.ts";
import type { DpgfUnit } from "../../../packages/core/src/dpgf.ts";
import { markOptions } from "../../../packages/core/src/dpgf-options.ts";
import { planCoverage } from "../../../packages/core/src/plan-additions.ts";
import type { ActionLine, ActionRoom } from "../../../packages/core/src/plan-chat-actions.ts";
import { PLAN_ADDED_UNITS } from "../../../packages/core/src/plan-chat-dpgf.ts";
import type { MeasuredRoom } from "../../../packages/core/src/plan-chat-rooms.ts";
import { buildingMeasures, parseSavedBuilding } from "../../../packages/core/src/plan-building.ts";
import { planControl } from "../../../packages/core/src/plan-control.ts";
import { headingsOf } from "../../../packages/core/src/plan-place.ts";
import { normalizePlanCounts } from "../../../packages/core/src/plan-reading.ts";
import {
  ELECTRICAL_SYMBOLS,
  type PlanSymbol,
  symbolCounts,
} from "../../../packages/core/src/plan-symbols.ts";
import { proposedFinishes } from "../../../packages/core/src/plan-takeoff.ts";

export type PlanFileRef = {
  path: string;
  name: string;
  kind: string;
  pages: { path: string; page: number }[];
  tiles: { path: string; col: number; row: number; cols: number; rows: number }[];
  symbolZones: { path: string; page: number; x: number; y: number; w: number; h: number }[];
};

export type Dossier = {
  /** Relevé fait depuis des plans, ou DPGF reçu de l'architecte. */
  kind: "plan" | "dpgf";
  artisanId: string;
  /** Métiers de l'appel d'offres (dossier de plans). */
  trades: string[];
  lines: ActionLine[];
  /** Pièces que ce dossier peut changer : celles de ses propres plans. */
  rooms: ActionRoom[];
  /** Pièces mesurées, sur ses plans ou sur ceux du même projet. */
  measured: MeasuredRoom[];
  windows: number | null;
  lots: { key: string; label: string }[];
  units?: DpgfUnit[];
  files: PlanFileRef[];
  /** Cahier des charges déposé, s'il y en a un (F-391). */
  cctp: ChatCctp | null;
  /** Le dossier en texte, pour le modèle. */
  text: string;
};

/** Longueur de la liste des postes ; au-delà, `lire_postes` relit le reste. */
const MAX_LINES_CHARS = 60_000;
const MAX_NAME = 140;

const n = (value: number, digits = 2) =>
  value.toLocaleString("fr-FR", { maximumFractionDigits: digits }).replace(/[\u202f\u00a0]/g, " ");
const euros = (cents: number) =>
  `${(cents / 100)
    .toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    .replace(/[\u202f\u00a0]/g, " ")} €`;
const cut = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
const amount = (line: ActionLine) =>
  line.quantityMilli === null || line.unitPriceCents === null
    ? null
    : Math.round((line.quantityMilli * line.unitPriceCents) / 1000);

type LineRow = ActionLine & {
  kind: "titre" | "poste";
  architectMilli: number | null;
  priceSource: string | null;
  quantitySource: string | null;
  /** Option ou variante (F-414) : chiffrée à part, hors du total. */
  isOption: boolean;
  /** Article du cahier des charges qui le décrit. */
  cctp?: string;
};

const SOURCES: Record<string, string> = {
  plan: "lu sur le plan",
  cotes: "calculé des cotes",
  photo: "lu sur une photo",
  saisi: "saisi par l'artisan",
  estime: "ESTIMÉ",
  trace: "tracé à l'échelle",
};

/** Un poste en une ligne ; `full` : sans abréger sa désignation. */
export function lineText(line: LineRow, full = false): string {
  const unit = line.unitLabel ?? line.unit ?? "";
  const total = amount(line);
  return [
    `#${line.rank}`,
    line.code ?? "",
    full ? line.designation : cut(line.designation, MAX_NAME),
    line.architectMilli !== null && line.architectMilli !== line.quantityMilli
      ? `architecte ${n(line.architectMilli / 1000)} ${unit}`
      : "",
    line.quantityMilli === null ? "SANS QUANTITÉ" : `${n(line.quantityMilli / 1000)} ${unit}`,
    line.unitPriceCents === null ? "SANS PRIX" : euros(line.unitPriceCents),
    total === null ? "" : euros(total),
    line.isOption ? "OPTION, hors du total" : "",
    line.cctp ? `CCTP ${line.cctp}` : "",
  ]
    .filter(Boolean)
    .join(" | ");
}

/** Pièces écrites de l'appel d'offres et des plans reliés ; rien tant que la base n'a pas la table. */
async function readCctp(
  asUser: SupabaseClient,
  tenderIds: string[],
  posts: readonly LineRow[],
): Promise<ChatCctp | null> {
  const { data } = await asUser
    .from("tender_documents")
    .select("kind, pages")
    .in("tender_id", tenderIds)
    .order("created_at");
  if (!data?.length) return null;
  return chatCctp(
    data.map((d) => ({ pages: d.pages as string[], paged: d.kind === "pdf" })),
    posts.map(({ id, code, designation, lot }) => ({ id, code, designation, lot })),
  );
}

/** Lignes du DPGF ; la base en rend 1 000 au plus par lecture, la limite d'un appel d'offres. */
async function readLines(asUser: SupabaseClient, tenderId: string): Promise<LineRow[]> {
  const [{ data }, { data: chosen }] = await Promise.all([
    asUser
      .from("tender_lines")
      .select(
        "id, position, kind, lot, code, designation, unit, unit_label, architect_quantity_milli, quantity_milli, unit_price_ht_cents, price_source, quantity_source",
      )
      .eq("tender_id", tenderId)
      .order("position")
      .limit(1000),
    // Options choisies par l'artisan, lues à part : la colonne arrive avec la migration de F-414.
    asUser
      .from("tender_lines")
      .select("id, option")
      .eq("tender_id", tenderId)
      .not("option", "is", null),
  ]);
  const options = new Map((chosen ?? []).map((l) => [l.id as string, l.option as boolean]));
  return markOptions(
    (data ?? []).map((l) => ({
      id: l.id as string,
      rank: l.position as number,
      kind: l.kind === "titre" ? ("titre" as const) : ("poste" as const),
      lot: l.lot as string | null,
      code: l.code as string | null,
      designation: l.designation as string,
      unit: l.unit as DpgfUnit | null,
      unitLabel: l.unit_label as string | null,
      architectMilli: l.architect_quantity_milli as number | null,
      quantityMilli: l.quantity_milli as number | null,
      unitPriceCents: l.unit_price_ht_cents as number | null,
      priceSource: l.price_source as string | null,
      quantitySource: l.quantity_source as string | null,
      option: options.get(l.id as string),
    })),
  );
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object";
const list = (v: unknown) => (Array.isArray(v) ? v.filter(isObj) : []);

function planFiles(raw: unknown): PlanFileRef[] {
  return list(raw).map((f, i) => ({
    path: String(f.path ?? ""),
    name: typeof f.name === "string" ? f.name : `Plan ${i + 1}`,
    kind: String(f.kind ?? ""),
    pages: list(f.pages).map((p) => ({ path: String(p.path ?? ""), page: Number(p.page) || 1 })),
    tiles: list(f.tiles).map((t) => ({
      path: String(t.path ?? ""),
      col: Number(t.col),
      row: Number(t.row),
      cols: Number(t.cols),
      rows: Number(t.rows),
    })),
    symbolZones: list(f.symbolZones).map((z) => ({
      path: String(z.path ?? ""),
      page: Number(z.page) || 1,
      x: Number(z.x),
      y: Number(z.y),
      w: Number(z.w),
      h: Number(z.h),
    })),
  }));
}

/** Plans d'un relevé : pièces, ouvrages écrits, éléments comptés, symboles. */
async function readPlans(asUser: SupabaseClient, planId: string) {
  const [{ data: tender }, { data: rooms }, { data: works }, added, outline] = await Promise.all([
    asUser
      .from("tenders")
      .select("plan_trades, plan_counts, plan_symbols, plan_page_labels, plan_scale, plan_files")
      .eq("id", planId)
      .maybeSingle(),
    asUser
      .from("tender_rooms")
      .select(
        "id, name, level, area_cm2, perimeter_mm, height_mm, source, uncertain, file_index, page, wet, habitable, floor, walls, ceiling, tile_height_mm, floor_note, walls_note, ceiling_note",
      )
      .eq("tender_id", planId)
      .order("position"),
    asUser
      .from("tender_works")
      .select("name, kind, quantity_milli, source, trade_code, room, removal, file_index, page")
      .eq("tender_id", planId)
      .order("position"),
    readAdditions(asUser, planId),
    // À part : la base n'a pas encore cette colonne partout (F-434).
    asUser.from("tenders").select("plan_building").eq("id", planId).maybeSingle(),
  ]);
  const building = parseSavedBuilding(outline.data?.plan_building)?.building ?? null;
  return tender ? { tender, rooms: rooms ?? [], works: works ?? [], added, building } : null;
}

/** Plans lus et mesures qu'un plan ajouté contredit (F-392) ; null tant que la base ne les a pas. */
async function readAdditions(asUser: SupabaseClient, planId: string) {
  const revised = (table: "tender_rooms" | "tender_works", columns: string) =>
    asUser.from(table).select(columns).eq("tender_id", planId).not("revision", "is", null);
  const [{ data: read }, rooms, works] = await Promise.all([
    asUser.from("tenders").select("plan_files_read").eq("id", planId).maybeSingle(),
    revised("tender_rooms", "name, area_cm2, revision"),
    revised("tender_works", "name, kind, quantity_milli, revision"),
  ]);
  if (!read) return null;
  return {
    filesRead: Number(read.plan_files_read),
    rooms: list(rooms.data),
    works: list(works.data),
  };
}

/** Ce que le relevé ne dit pas encore : pages non lues, mesures à trancher. */
function additionsText({ tender, added }: Plans): string[] {
  if (!added) return [];
  const files = list(tender.plan_files).map((f) => ({
    kind: String(f.kind ?? ""),
    pages: list(f.pages).map((p) => ({ page: Number(p.page) || 1 })),
    pageCount: typeof f.pageCount === "number" ? f.pageCount : null,
  }));
  const seen = list(tender.plan_page_labels).map((l) => ({
    file: Number(l.file),
    page: Number(l.page),
  }));
  const { unread, total, read } = planCoverage(files, added.filesRead, seen);
  const at = (r: Record<string, unknown>) => `plan ${r.file ?? "?"} p.${r.page ?? 1}`;
  const revisions = [
    ...added.rooms.map((r) => {
      const revision = (r.revision ?? {}) as Record<string, unknown>;
      return revision.areaCm2 === null
        ? `${r.name} : absente du ${at(revision)}`
        : `${r.name} : ${r.area_cm2 === null ? "?" : n(Number(r.area_cm2) / 10_000)} m² au relevé, ${n(Number(revision.areaCm2) / 10_000)} m² sur le ${at(revision)}`;
    }),
    ...added.works.map((w) => {
      const revision = (w.revision ?? {}) as Record<string, unknown>;
      const unit = WORK_UNITS[String(w.kind)] ?? "";
      return `${w.name} : ${w.quantity_milli === null ? "?" : n(Number(w.quantity_milli) / 1000)} ${unit} au relevé, ${n(Number(revision.quantityMilli) / 1000)} ${unit} sur le ${at(revision)}`;
    }),
  ];
  return [
    ...(unread.length ? [`PLANS DÉPOSÉS MAIS PAS LUS : ${unread.join(", ")}`] : []),
    ...(read < total
      ? [
          `PAGES LUES EN DÉTAIL : ${read} sur ${total}. Symboles et ouvrages écrits des autres pages ne sont PAS comptés ci-dessous : le dire, ou regarder la page.`,
        ]
      : []),
    ...(revisions.length
      ? [
          `MESURES QU'UN PLAN AJOUTÉ CONTREDIT (l'artisan doit trancher)\n${cut(revisions.join("\n"), 3000)}`,
        ]
      : []),
  ];
}

type Plans = NonNullable<Awaited<ReturnType<typeof readPlans>>>;
const WORK_UNITS: Record<string, string> = {
  surface: "m²",
  lineaire: "ml",
  volume: "m³",
  nombre: "u",
};

function plansText({ tender, rooms, works }: Plans, files: readonly PlanFileRef[]): string[] {
  const out: string[] = [];
  if (files.length > 0) {
    out.push(
      `PLANS (fichier : nom)\n${files
        .map((f, i) => {
          const pages =
            f.pages.length > 1 ? `, pages ${f.pages.map((p) => p.page).join(", ")}` : "";
          return `${i + 1} : ${cut(f.name, 80)}${pages}`;
        })
        .join("\n")}`,
    );
  }
  if (list(tender.plan_page_labels).length > 0) {
    out.push(
      `TYPES DE PLANS\n${cut(
        list(tender.plan_page_labels)
          .map(
            (l) =>
              `${l.file} p.${l.page} : ${l.label || "?"}${l.role === "existant" ? " (existant)" : ""}`,
          )
          .join("\n"),
        2500,
      )}`,
    );
  }
  if (tender.plan_scale) out.push(`ÉCHELLE ÉCRITE : ${tender.plan_scale}`);
  const m = (value: number | null, by: number) => (value === null ? "?" : n(value / by));
  if (rooms.length > 0) {
    out.push(
      `PIÈCES (nom | niveau | sol m² | périmètre ml | hauteur m | sol, murs, plafond prévus | origine de la mesure | plan)\n${rooms
        .map((r) => {
          const finishes = [
            r.floor,
            r.walls === "faience" && r.tile_height_mm
              ? `faience ${n(r.tile_height_mm / 1000)} m`
              : r.walls,
            r.ceiling,
          ];
          const notes = [r.floor_note, r.walls_note, r.ceiling_note].filter(Boolean).join(" ; ");
          return [
            r.name,
            r.level ?? "",
            m(r.area_cm2, 10_000),
            m(r.perimeter_mm, 1000),
            m(r.height_mm, 1000),
            finishes.map((f) => f ?? "à choisir").join(", ") + (notes ? ` (écrit : ${notes})` : ""),
            `${SOURCES[r.source] ?? r.source}${r.uncertain ? ", À VÉRIFIER" : ""}`,
            r.file_index ? `${r.file_index} p.${r.page ?? 1}` : "",
          ].join(" | ");
        })
        .join("\n")}`,
    );
  } else out.push("PIÈCES : aucune relevée.");
  if (works.length > 0) {
    out.push(
      `OUVRAGES ÉCRITS SUR LES PLANS (nom | quantité | lot | pièce | origine | plan)\n${works
        .map((w) =>
          [
            w.name,
            w.quantity_milli === null
              ? "sans quantité"
              : `${n(w.quantity_milli / 1000)} ${WORK_UNITS[w.kind] ?? ""}`,
            w.removal ? "dépose" : (w.trade_code ?? ""),
            w.room ?? "",
            w.source,
            w.file_index ? `${w.file_index} p.${w.page ?? 1}` : "",
          ].join(" | "),
        )
        .join("\n")}`,
    );
  }
  const counts = Object.entries(normalizePlanCounts(tender.plan_counts)).filter(
    ([, count]) => count !== null,
  );
  if (counts.length > 0) {
    out.push(`ÉLÉMENTS COMPTÉS : ${counts.map(([k, v]) => `${k} ${v}`).join(", ")}`);
  }
  const symbols: Record<string, { total: number; doubt: number }> = {};
  for (const s of list(tender.plan_symbols)) {
    const entry = (symbols[String(s.type)] ??= { total: 0, doubt: 0 });
    entry.total += 1;
    if (s.doubt) entry.doubt += 1;
  }
  if (Object.keys(symbols).length > 0) {
    out.push(
      `SYMBOLES COMPTÉS : ${Object.entries(symbols)
        .map(([type, s]) => `${type} ${s.total}${s.doubt ? ` (dont ${s.doubt} à vérifier)` : ""}`)
        .join(", ")}`,
    );
  }
  return out;
}

const CONTROL_STATUS: Record<string, string> = {
  manque: "le DPGF compte MOINS que les plans",
  trop: "le DPGF compte PLUS que les plans",
  absent: "absent du DPGF",
  vide: "case vide dans le DPGF",
};

/** Écarts entre le DPGF et les plans du même projet (F-387), tels que l'écran les montre. */
function controlText(lines: readonly LineRow[], plans: Plans): string[] {
  const rooms = plans.rooms.map((r) => ({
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
  }));
  const headings = headingsOf(lines);
  const { rows } = planControl({
    lines: lines
      .map((l, i) => ({ ...l, heading: headings[i] ?? null }))
      .filter((l) => l.kind === "poste")
      .map((l) => ({
        id: l.id,
        code: l.code,
        designation: l.designation,
        lot: l.lot,
        heading: l.heading,
        unitLabel: l.unitLabel,
        quantityMilli: l.architectMilli,
        unitPriceHtCents: l.unitPriceCents,
        isOption: l.isOption,
      })),
    rooms,
    counts: normalizePlanCounts(plans.tender.plan_counts),
    symbols: symbolCounts(
      (list(plans.tender.plan_symbols) as PlanSymbol[]).filter((s) =>
        ELECTRICAL_SYMBOLS.includes(s.type),
      ),
    ),
    floorsKnown: rooms.length > 0 && plans.rooms.every((r) => !r.habitable || r.floor !== null),
    building: plans.building && buildingMeasures(plans.building),
  });
  const gaps = rows.filter((row) => row.status !== "ok");
  if (rows.length === 0) return [];
  return [
    `CONTRÔLE DU DPGF PAR LES PLANS (calculé par MENAO)\n${
      gaps.length === 0
        ? "Aucun écart sur les ouvrages comparables."
        : gaps
            .map((row) =>
              [
                row.kind.replaceAll("_", " "),
                CONTROL_STATUS[row.status],
                `DPGF ${row.dpgfMilli === null ? "vide" : n(row.dpgfMilli / 1000)}, plans ${n(row.planMilli / 1000)} ${row.unit}`,
                row.valueHtCents === null ? "" : `soit ${euros(row.valueHtCents)}`,
                row.lines.map((l) => l.code ?? cut(l.designation, 40)).join(", "),
              ]
                .filter(Boolean)
                .join(" | "),
            )
            .join("\n")
    }`,
  ];
}

function dpgfText(lines: readonly LineRow[], vatRateBp: number): string[] {
  const posts = lines.filter((l) => l.kind === "poste");
  if (posts.length === 0) return ["DPGF : pas encore créé."];
  const out: string[] = [];
  const sumOf = (rows: readonly LineRow[]) => rows.reduce((sum, l) => sum + (amount(l) ?? 0), 0);
  const options = posts.filter((l) => l.isOption);
  const total = sumOf(posts.filter((l) => !l.isOption));
  const unpriced = posts.filter((l) => l.unitPriceCents === null).length;
  const uncounted = posts.filter((l) => l.quantityMilli === null).length;
  out.push(
    `DPGF : ${posts.length} postes, total ${euros(total)} HT, TVA du dossier ${n(vatRateBp / 100)} %, ${unpriced} sans prix, ${uncounted} sans quantité.`,
  );
  if (options.length > 0) {
    out.push(
      `OPTIONS ET VARIANTES : ${options.length} postes, ${euros(sumOf(options))} HT, en plus du total ci-dessus. L'architecte lit l'offre de base et chaque option séparément : ne les additionne que si l'artisan le demande.`,
    );
  }
  const lots = new Map<
    string,
    { posts: number; total: number; options: number; unpriced: number }
  >();
  for (const l of posts) {
    const lot = lots.get(l.lot ?? "") ?? { posts: 0, total: 0, options: 0, unpriced: 0 };
    lot.posts += 1;
    lot[l.isOption ? "options" : "total"] += amount(l) ?? 0;
    if (l.unitPriceCents === null) lot.unpriced += 1;
    lots.set(l.lot ?? "", lot);
  }
  if (lots.size > 1) {
    out.push(
      `TOTAUX PAR LOT\n${[...lots]
        .map(
          ([name, lot]) =>
            `${name || "Sans lot"} : ${euros(lot.total)} HT, ${lot.posts} postes${lot.options ? `, plus ${euros(lot.options)} en option` : ""}${lot.unpriced ? `, ${lot.unpriced} sans prix` : ""}`,
        )
        .join("\n")}`,
    );
  }
  const shown: string[] = [];
  let size = 0;
  for (const l of lines) {
    const text =
      l.kind === "titre"
        ? `— ${cut([l.code, l.designation].filter(Boolean).join(" "), MAX_NAME)}${l.isOption ? " (OPTION)" : ""}`
        : lineText(l);
    if (size + text.length > MAX_LINES_CHARS) break;
    shown.push(text);
    size += text.length + 1;
  }
  const hidden = lines.length - shown.length;
  out.push(
    `POSTES (#numéro | code | désignation | quantité de l'architecte si différente | quantité retenue | prix unitaire HT | total HT)\n${shown.join("\n")}${
      hidden > 0 ? `\n(${hidden} lignes de plus : utilise lire_postes)` : ""
    }`,
  );
  return out;
}

/** Postes trouvés par leurs mots, leur numéro ou leur lot, en entier. */
export function findPosts(
  lines: readonly LineRow[],
  text: string | null,
  lot: string | null,
): { postes: string[]; total: number } {
  const plain = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const words = plain(text ?? "")
    .split(/[^a-z0-9.#]+/)
    .filter((w) => w.length > 1)
    .map((w) => (w.length > 4 ? w.replace(/[esx]+$/, "") : w));
  const found = lines.filter((l) => {
    if (l.kind !== "poste") return false;
    if (lot && !plain(l.lot ?? "").includes(plain(lot))) return false;
    const all = plain(`#${l.rank} ${l.code ?? ""} ${l.designation}`);
    return words.every((w) => all.includes(w));
  });
  return { postes: found.slice(0, 60).map((l) => lineText(l, true)), total: found.length };
}

/** Lecture du cahier des charges par le chat : par mots, par numéro ou par poste (#). */
export function cctpReader(dossier: Dossier & { rows: LineRow[] }) {
  const { cctp, rows } = dossier;
  if (!cctp) return null;
  return (texts: readonly string[], rank: number | null) =>
    cctp.read(texts, rows.find((l) => l.kind === "poste" && l.rank === rank)?.id ?? null);
}

/** Le dossier, ou null s'il n'est pas à cette entreprise ou n'a encore rien à dire. */
export async function readDossier(
  asUser: SupabaseClient,
  tenderId: string,
): Promise<(Dossier & { rows: LineRow[] }) | null> {
  const [{ data: tender }, { data: link }, rows] = await Promise.all([
    asUser
      .from("tenders")
      .select("artisan_id, source_kind, vat_rate_bp, imported_at, plan_trades")
      .eq("id", tenderId)
      .maybeSingle(),
    // Lu à part : la colonne arrive avec la migration de F-387.
    asUser.from("tenders").select("plan_tender_id").eq("id", tenderId).maybeSingle(),
    readLines(asUser, tenderId),
  ]);
  if (!tender) return null;
  const own = tender.source_kind === "plan";
  const planId = own ? tenderId : ((link?.plan_tender_id as string | null | undefined) ?? null);
  const posts = rows.filter((l) => l.kind === "poste");
  const [plans, cctp] = await Promise.all([
    planId ? readPlans(asUser, planId) : null,
    readCctp(asUser, [...new Set([tenderId, ...(planId ? [planId] : [])])], posts),
  ]);
  for (const post of posts) post.cctp = cctp?.refs.get(post.id);
  if (own ? !plans : rows.length === 0) return null;
  const files = planFiles(plans?.tender.plan_files);
  const trades = (own ? (tender.plan_trades as string[]) : []) ?? [];
  const { data: labels } = trades.length
    ? await asUser.from("trades").select("code, label").in("code", trades)
    : { data: [] };
  const lots = own
    ? (labels ?? []).map((t) => ({ key: t.code as string, label: t.label as string }))
    : [...new Set(posts.map((l) => l.lot ?? ""))].map((lot) => ({
        key: lot,
        label: lot || "DPGF",
      }));
  const text = [
    own
      ? "DOSSIER : relevé fait depuis les plans de l'artisan ; le DPGF en est calculé."
      : `DOSSIER : DPGF reçu de l'architecte${plans ? ", avec les plans du même projet" : ", sans plans reliés"}.`,
    `LOTS OÙ AJOUTER UN OUVRAGE : ${lots.map((l) => l.label).join(" ; ") || "aucun"}`,
    ...(plans ? [...plansText(plans, files), ...additionsText(plans)] : []),
    ...(!own && plans ? controlText(rows, plans) : []),
    ...dpgfText(rows, (tender.vat_rate_bp as number | null) ?? 2000),
    ...(cctp ? [cctp.summary] : []),
  ].join("\n\n");
  return {
    kind: own ? "plan" : "dpgf",
    artisanId: tender.artisan_id as string,
    trades,
    rows,
    lines: posts,
    rooms: own
      ? (plans?.rooms ?? []).map((r) => ({
          id: r.id,
          name: r.name,
          level: r.level,
          areaCm2: r.area_cm2,
          perimeterMm: r.perimeter_mm,
          heightMm: r.height_mm,
          floor: r.floor,
          walls: r.walls,
          ceiling: r.ceiling,
          tileHeightMm: r.tile_height_mm,
        }))
      : [],
    measured: (plans?.rooms ?? []).map((r) => ({
      name: r.name,
      level: r.level,
      areaCm2: r.area_cm2,
      perimeterMm: r.perimeter_mm,
      heightMm: r.height_mm,
      estimated: r.uncertain || r.source === "estime" || r.source === "photo",
    })),
    windows: plans ? normalizePlanCounts(plans.tender.plan_counts).fenetres : null,
    lots,
    ...(own ? { units: Object.keys(PLAN_ADDED_UNITS) as DpgfUnit[] } : {}),
    files,
    cctp,
    text,
  };
}
