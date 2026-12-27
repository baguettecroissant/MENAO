import {
  BUILDING_TRADES,
  buildingFromReading,
  buildingPages,
  DEMOLITION_LOT,
  drawingGaps,
  ELECTRICAL_SYMBOLS,
  formatPlanMeasure,
  isWrittenWork,
  joineryParts,
  measuredInDrawing,
  normalizePlanCounts,
  noteLots,
  parseSavedBuilding,
  planNoteFigures,
  planPageTypes,
  planReadingFigures,
  planVerifyPoints,
  planWorksFigures,
  symbolCounts,
  traceControl,
  verifyProgress,
  type PlanPage,
  type PlanTrace,
} from "@menao/core";
import { CheckCircle2, Ruler, TriangleAlert } from "lucide-react";
import type { PlanStep } from "@/components/pro/plan-steps";
import type { PlanFileLink } from "@/components/pro/plan-viewer";
import { fr } from "@/i18n/fr";
import {
  planSymbolPages,
  planSymbols,
  tenderMarks,
  type getPlanDossier,
  type TenderRoom,
  type TenderWork,
} from "@/lib/artisan/tenders";

const t = fr.pro.tenders;

/** Ce qu'un appel d'offres garde de la lecture de ses plans. */
export type PlanTender = {
  plan_trades: string[];
  plan_lots_idle: string[];
  plan_symbols: unknown;
  plan_symbol_legend: unknown;
  plan_page_labels: unknown;
  plan_checks: unknown;
  plan_counts: unknown;
  plan_scale: string | null;
  plan_pages: unknown;
  plan_levels: unknown;
  plan_traces: unknown;
  plan_marks: unknown;
};

/**
 * Tout ce que montrent les écrans d'un appel d'offres tiré de plans : pièces, ouvrages, résumé de la
 * lecture, points à vérifier, lots. Sans lecture en base : le dossier d'exemple (F-420) s'en sert
 * aussi.
 */
export function planView({
  tender,
  rooms,
  works,
  dossier,
  files,
  trades,
  building,
}: {
  tender: PlanTender;
  rooms: TenderRoom[];
  works: TenderWork[];
  dossier: Awaited<ReturnType<typeof getPlanDossier>>;
  files: PlanFileLink[];
  /** Tous les métiers : un ouvrage écrit peut demander un lot qui n'est pas encore coché. */
  trades: { code: string; label: string }[];
  /** Bâtiment enregistré (F-434) ; undefined si la base ne sait pas encore le garder. */
  building?: unknown;
}) {
  const figures = planReadingFigures(
    rooms.map((r) => ({
      areaCm2: r.area_cm2,
      perimeterMm: r.perimeter_mm,
      heightMm: r.height_mm,
      source: r.source,
      uncertain: r.uncertain,
    })),
  );
  // Ouvrages mesurés (F-158) : types de pages reconnus, altitudes lues, origine des quantités.
  const pages = (Array.isArray(tender.plan_pages) ? tender.plan_pages : []) as PlanPage[];
  const levels = (Array.isArray(tender.plan_levels) ? tender.plan_levels : []) as {
    name: string;
    altitudeMm: number;
  }[];
  // Ouvrages écrits sur les plans (F-159 lot 6) : comptés à part des ouvrages mesurés.
  const written = works.filter(isWrittenWork);
  const noted = planNoteFigures(
    written.map((x) => ({ quantityMilli: x.quantity_milli, source: x.source, room: x.room })),
  );
  const writtenLots = noteLots(written.map((x) => ({ trade: x.trade_code, removal: x.removal })));
  const joinery = written.filter((x) => joineryParts(x.name) !== null).length;
  // Type de chaque plan lu et son rôle, existant ou projet (ADR 0340).
  const pageLabels = (Array.isArray(tender.plan_page_labels) ? tender.plan_page_labels : [])
    .filter(
      (p): p is { label: string; role: string } =>
        !!p && typeof p.label === "string" && p.label !== "" && typeof p.role === "string",
    )
    .filter((p, i, all) => all.findIndex((x) => x.label === p.label) === i);
  // Symboles électriques comptés sur les plans (ADR 0336).
  const symbolTotals = symbolCounts(
    planSymbols(tender.plan_symbols).filter((x) => ELECTRICAL_SYMBOLS.includes(x.type)),
  );
  const counted = Object.entries(symbolTotals).map(([kind, c]) => [kind, c?.total ?? 0] as const);
  const symbolDoubt = Object.values(symbolTotals).some((c) => c?.doubt);
  const measured = planWorksFigures(
    works
      .filter((x) => !isWrittenWork(x))
      .map((x) => ({
        quantityMilli: x.quantity_milli,
        source: x.source,
        uncertain: x.uncertain,
      })),
  );
  const tw = t.plan.works;
  // Mesure à l'échelle (F-159, lot 2) : tracés, pièces estimées, écart avec les pièces cotées.
  const traces = (Array.isArray(tender.plan_traces) ? tender.plan_traces : []) as PlanTrace[];
  const percent = new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    signDisplay: "exceptZero",
  });
  const m2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const tenth = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
  const toTrace = rooms.map((r) => ({
    name: r.name,
    file: r.file_index,
    page: r.page,
    areaCm2: r.area_cm2,
    source: r.source,
  }));
  const gaps = traceControl(toTrace, traces);
  // Surfaces écrites que le dessin AutoCAD contredit : points à vérifier (F-385).
  const contradicted = drawingGaps(toTrace, traces);
  const control = gaps.map((g) => ({
    name: g.name,
    measured: m2.format(g.areaCm2 / 10_000),
    traced: m2.format(g.tracedCm2 / 10_000),
    gap: `${percent.format(g.gapBp / 100)} %`,
    // Au-delà de 5 %, l'écart est signalé : le contour ou la cote est à regarder.
    wide: Math.abs(g.gapBp) > 500,
  }));
  const controlMean = gaps.length
    ? `${tenth.format(gaps.reduce((sum, g) => sum + Math.abs(g.gapBp), 0) / gaps.length / 100)} %`
    : "";
  // Plans AutoCAD (F-385) : leurs mesures viennent du dessin, sans échelle à caler.
  const drawnPages = traces.filter((x) => x.origin === "dwg");
  const drawnRooms = drawnPages.reduce((sum, x) => sum + x.rooms.length, 0);
  const fromDrawing = toTrace.filter((r) => measuredInDrawing(r, traces)).length;
  const calculated = figures.computed - fromDrawing;
  const widest = traces.reduce((max, x) => Math.max(max, x.spreadBp), 0);
  const anchorCount = traces.reduce((sum, x) => sum + x.anchors.length, 0);
  const ok = { icon: CheckCircle2, tone: "text-success" };
  const warn = { icon: TriangleAlert, tone: "text-warning" };
  const ruler = { icon: Ruler, tone: "text-primary-strong" };
  const summary = [
    works.length && pages.length
      ? {
          ...ok,
          text: tw.summary.pages(
            pages.length,
            planPageTypes(pages)
              .map((type) => tw.pageTypes[type] ?? type)
              .join(", "),
          ),
        }
      : null,
    tender.plan_scale ? { ...ok, text: t.plan.summary.scale(tender.plan_scale) } : null,
    measured.written ? { ...ok, text: tw.summary.written(measured.written) } : null,
    works.length && levels.length
      ? {
          ...ok,
          text: tw.summary.levels(
            levels
              .map((l) => `${l.name.toLowerCase()} ${formatPlanMeasure(l.altitudeMm)}`)
              .join(", "),
          ),
        }
      : null,
    measured.computed ? { ...ruler, text: tw.summary.computed(measured.computed) } : null,
    measured.counted ? { ...ok, text: tw.summary.counted(measured.counted) } : null,
    measured.toCheck ? { ...warn, text: tw.summary.toCheck(measured.toCheck) } : null,
    measured.missing ? { ...warn, text: tw.summary.missing(measured.missing) } : null,
    pageLabels.length
      ? {
          ...ok,
          text: tw.roles.summary(
            pageLabels
              .map((p) => (p.role === "existant" ? tw.roles.existing(p.label) : p.label))
              .join(", "),
          ),
        }
      : null,
    pageLabels.some((p) => p.role === "existant") && pageLabels.some((p) => p.role === "projet")
      ? { ...ok, text: tw.roles.kept }
      : null,
    written.length
      ? { ...ok, text: tw.notes.summary.written(written.length, writtenLots.length) }
      : null,
    joinery ? { ...ok, text: tw.notes.summary.joinery(joinery) } : null,
    noted.fromRooms ? { ...ruler, text: tw.notes.summary.fromRooms(noted.fromRooms) } : null,
    noted.toMeasure ? { ...warn, text: tw.notes.summary.toMeasure(noted.toMeasure) } : null,
    counted.length
      ? {
          ...(symbolDoubt ? warn : ok),
          text: tw.symbols.summary(
            counted.map(([kind, n]) => tw.symbols.kinds[kind]?.(n) ?? `${n} ${kind}`).join(", "),
            symbolDoubt,
          ),
        }
      : null,
    figures.read ? { ...ok, text: t.plan.summary.read(figures.read) } : null,
    drawnRooms ? { ...ruler, text: t.plan.measure.summaryDrawing(drawnRooms, fromDrawing) } : null,
    calculated > 0
      ? {
          icon: Ruler,
          tone: "text-primary-strong",
          text: t.plan.summary.computed(calculated),
        }
      : null,
    traces.length > drawnPages.length
      ? {
          ...ok,
          text: t.plan.measure.summaryScale(anchorCount, tenth.format(widest / 100)),
        }
      : null,
    figures.estimated
      ? {
          icon: Ruler,
          tone: "text-warning",
          text: t.plan.measure.summaryEstimated(figures.estimated),
        }
      : null,
    figures.toCheck ? { ...warn, text: t.plan.summary.toCheck(figures.toCheck) } : null,
    figures.missing ? { ...warn, text: t.plan.summary.missing(figures.missing) } : null,
    dossier?.pages.beyond ? { ...warn, text: t.plan.dossier.beyond(dossier.pages.beyond) } : null,
  ].filter((x): x is { icon: typeof CheckCircle2; tone: string; text: string } => x !== null);
  const counts =
    tender.plan_counts && typeof tender.plan_counts === "object"
      ? (tender.plan_counts as Record<string, number | null>)
      : {};
  const labels = new Map(trades.map((tr) => [tr.code, tr.label]));
  labels.set(DEMOLITION_LOT, tw.notes.demolition);
  const lot = (code: string) => ({ code, label: labels.get(code) ?? code });
  // Lots à cocher : ceux de l'appel d'offres, puis ceux que les ouvrages écrits demandent.
  // Points à vérifier (lot 56, ADR 0343) : calculés par packages/core, validés en base.
  const verifyPoints = planVerifyPoints({
    rooms: rooms.map((r, i) => ({ ...r, drawnCm2: contradicted[i] ?? null })),
    works,
    symbols: symbolTotals,
    checks:
      tender.plan_checks &&
      typeof tender.plan_checks === "object" &&
      !Array.isArray(tender.plan_checks)
        ? (tender.plan_checks as Record<string, number | null>)
        : {},
    lotOrder: tender.plan_trades,
  });
  const lotChoices = [
    ...new Set([...tender.plan_trades, ...writtenLots, ...tender.plan_lots_idle]),
  ].map((code) => ({
    ...lot(code),
    checked: tender.plan_trades.includes(code),
  }));
  const marks = tenderMarks(tender.plan_marks, rooms, works);
  // Dans l'ordre du chantier : la terre, les murs, puis le reste.
  const buildingTrades = BUILDING_TRADES.filter((code) => tender.plan_trades.includes(code)).map(
    lot,
  );
  return {
    dossier,
    rooms,
    works,
    traces,
    control,
    controlMean,
    // Mesures déjà prises à la main (F-399), à revoir et corriger sur le plan.
    marks,
    // Le bâtiment (F-434) : son contour donne les postes de ces métiers.
    building:
      building === undefined || buildingTrades.length === 0
        ? null
        : {
            trades: buildingTrades,
            saved: parseSavedBuilding(building),
            pages: buildingPages({
              traces,
              marks,
              rooms: rooms.map((r) => ({ file: r.file_index, page: r.page })),
            }),
            known: buildingFromReading({
              rooms: rooms.map((r) => ({ name: r.name, level: r.level, heightMm: r.height_mm })),
              windows: normalizePlanCounts(tender.plan_counts).fenetres,
              levels,
            }),
          },
    // Plan métré (F-386) : au moins une pièce, un symbole ou une mesure placés sur un plan.
    hasSheet:
      traces.some((x) => x.rooms.length > 0) ||
      counted.length > 0 ||
      (Array.isArray(tender.plan_marks) && tender.plan_marks.length > 0),
    // Surfaces écrites comparées au dessin AutoCAD, et non à un tracé fait par l'IA.
    controlDrawn: drawnPages.length > 0 && drawnPages.length === traces.length,
    pages,
    files,
    counts,
    summary,
    trades: tender.plan_trades.map(lot),
    // Parcours guidé (lot 56) : surface totale, ouvrages à compléter et points à vérifier.
    areaM2: formatPlanMeasure(
      Math.round(rooms.reduce((sum, r) => sum + (r.area_cm2 ?? 0), 0) / 10),
    ),
    worksMissing: works.filter((w) => w.quantity_milli === null && w.trade_code).length,
    // Pièces avec une mesure à compléter (surface, périmètre ou hauteur), comme le résumé.
    roomsToComplete: figures.missing,
    verifyPoints,
    points: verifyProgress(verifyPoints).open,
    lotLabels: Object.fromEntries(labels),
    symbolTotals: Object.fromEntries(
      Object.entries(symbolTotals).map(([kind, c]) => [kind, c?.total ?? 0]),
    ) as Record<string, number>,
    // Symboles électriques comptés et pages comptées (ADR 0336).
    symbols: planSymbols(tender.plan_symbols).filter((x) => ELECTRICAL_SYMBOLS.includes(x.type)),
    symbolPages: planSymbolPages(tender.plan_symbol_legend),
    // Métiers possibles d'un ouvrage : tous les métiers, sans le lot « Démolition ».
    workTrades: trades.map((tr) => ({ code: tr.code, label: tr.label })),
    lotChoices,
  };
}

export type PlanView = ReturnType<typeof planView>;

/**
 * Écran ouvert d'un dossier de plans. Parcours guidé (maquette du lot 56) : mes pièces, ce qu'il y a
 * à faire, revêtements, mon prix ; par défaut, l'étape la plus avancée. Plan de terrain (lot 52) :
 * des ouvrages sans pièces, donc ni « Mes pièces » ni « Revêtements ».
 */
export function planStage(plan: PlanView, hasDpgf: boolean, asked: string | undefined) {
  const withRooms = plan.rooms.length > 0;
  const building = asked === "batiment" && plan.building !== null;
  const step: PlanStep =
    asked === "revetements" && withRooms
      ? "revetements"
      : asked === "ouvrages" || building || (!withRooms && (asked === "releve" || !hasDpgf))
        ? "ouvrages"
        : asked === "releve" || asked === "mesure" || !hasDpgf
          ? "releve"
          : "dpgf";
  const reachable: PlanStep[] = [
    ...(withRooms ? (["releve"] as const) : []),
    "ouvrages",
    ...(withRooms ? (["revetements"] as const) : []),
    ...(hasDpgf ? (["dpgf"] as const) : []),
  ];
  return {
    step,
    reachable,
    withRooms,
    // Lecture manquée, ou plans sans rien à relever : ne jamais dire « lu » ni « vérifié ».
    bare: !withRooms && plan.works.length === 0 && plan.symbols.length === 0 && !hasDpgf,
    // Métré à la main (F-159 lot 3) : un écran du relevé, sur les photos de plans.
    measuring: asked === "mesure",
    // Le bâtiment en un contour (F-434) : un écran de l'étape « Ce qu'il y a à faire ».
    building,
    // Vérifier point par point (lot 56, ADR 0343) : un écran à part, sans les étapes.
    verifying: asked === "verifier",
    canMeasure: plan.files.some((f) =>
      f.kind === "pdf" ? (f.pages ?? []).some((p) => p.url) : !!f.url,
    ),
  };
}

export type PlanStage = ReturnType<typeof planStage>;
