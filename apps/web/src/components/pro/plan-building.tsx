"use client";

import {
  buildingPosts,
  contourText,
  EMPTY_BUILDING,
  exampleHouseChoices,
  formatPlanMeasure,
  formatQuantity,
  measureMark,
  outlineOfRooms,
  parseQuantity,
  partitionsOf,
  planNameKey,
  rectangleSides,
  sameBuildingWork,
  type Building,
  type BuildingContour,
  type BuildingKey,
  type BuildingNeed,
  type BuildingPost,
  type PlanMarkKind,
  type PlanMarkMeasure,
  type PlanPoint,
  type PlanTrace,
  type SavedMark,
} from "@menao/core";
import { Check, Home, Layers, Ruler, Spline, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useId, useMemo, useState, type ReactNode } from "react";
import {
  CalibrateCard,
  imageOf,
  OUTLINE,
  PlanBoard,
  usePlanBoard,
  type BoardMark,
  type BoardTool,
} from "@/components/pro/plan-board";
import { GuideBar } from "@/components/pro/plan-guide";
import type { PlanFileLink, PlanPageNames } from "@/components/pro/plan-viewer";
import { useTenderAction, useTenderPlace } from "@/components/pro/tender-place";
import { Alert, Button, buttonClasses, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { PlanView } from "@/lib/artisan/plan-view";
import { savePlanBuilding } from "@/lib/artisan/tender-actions";
import type { TenderWork } from "@/lib/artisan/tenders";

const t = fr.pro.tenders.plan.building;
const tm = fr.pro.tenders.plan.measure;

export type PlanBuildingView = NonNullable<PlanView["building"]>;

const TOOLS: { tool: BoardTool; icon: LucideIcon; label?: string }[] = [
  { tool: "echelle", icon: Ruler },
  { tool: "surface", icon: Layers, label: t.tool },
  { tool: "longueur", icon: Spline },
];
const UNITS = { surface: "m²", lineaire: "ml", volume: "m³", nombre: "u" } as const;

/** Aucune pièce n'est « prise » : elles restent discrètes sous le contour. */
const NOTHING: ReadonlySet<string> = new Set();

/** Mesures saisies, telles qu'à l'écran. */
type Typed = Record<
  | "wall"
  | "levels"
  | "facade"
  | "room"
  | "openings"
  | "partitions"
  | "slope"
  | "overhang"
  | "gutters"
  | "trenchWidth"
  | "trenchDepth",
  string
>;

/** Champ à remplir pour chaque mesure qui manque à un poste. */
const FIELD_OF: Record<BuildingNeed, string> = {
  hauteur: "facade",
  hauteur_pieces: "room",
  ouvertures: "openings",
  cloisons: "partitions",
  toiture: "roof",
  pente: "slope",
  pans: "pans",
  gouttieres: "gutters",
  fondations: "trenchWidth",
};

const text = (milli: number | null, per = 1) =>
  milli === null ? "" : formatPlanMeasure(Math.round(milli / per));

/** Valeur saisie en entier (× `factor`) ; null si elle est vide, illisible ou hors bornes. */
function read(value: string, factor: number, max: number): number | null {
  const milli = value.trim() ? parseQuantity(value) : null;
  const whole = milli === null ? 0 : Math.round(milli * factor);
  return whole > 0 && whole <= max ? whole : null;
}

function label(m: PlanMarkMeasure): string {
  if (m.kind === "surface") {
    return tm.live.surface(
      formatPlanMeasure(Math.round(m.areaCm2 / 10)),
      formatPlanMeasure(m.perimeterMm),
    );
  }
  return m.kind === "longueur" ? tm.live.longueur(formatPlanMeasure(m.lengthMm)) : "";
}

/** Carte d'entrée, à l'étape « Ce qu'il y a à faire ». */
export function BuildingEntry({
  building,
  works,
  href,
}: {
  building: PlanBuildingView;
  works: readonly TenderWork[];
  href: string;
}) {
  const { saved } = building;
  const count = works.filter((w) => w.building).length;
  return (
    <section
      aria-label={t.title}
      className="flex flex-col gap-3 rounded-card border border-border bg-surface px-4 py-3.5 shadow-card sm:flex-row sm:items-center sm:px-5"
    >
      <span className="flex min-w-0 flex-1 items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-input bg-primary-soft text-primary-strong"
        >
          <Home className="size-5" />
        </span>
        <span className="flex min-w-0 flex-col">
          <b className="text-[0.9375rem] leading-snug">{saved ? t.title : t.entryTitle}</b>
          <span className="text-sm text-muted-foreground">
            {saved
              ? t.entrySaved(
                  text(saved.building.areaCm2, 10),
                  text(saved.building.perimeterMm),
                  count,
                )
              : t.entryText(building.trades.map((x) => x.label))}
          </span>
        </span>
      </span>
      <Link
        href={href as never}
        className={`${buttonClasses({ variant: saved ? "secondary" : "primary", block: false })} max-sm:ml-13`}
      >
        {saved ? t.entryEdit : t.entryOpen}
      </Link>
    </section>
  );
}

/**
 * Le bâtiment en un contour (F-434, ADR 0601). MENAO propose le contour des murs extérieurs d'après
 * les pièces déjà tracées ; l'artisan déplace un point s'il le faut, donne ses hauteurs et sa
 * toiture, et tous les postes se calculent sous ses yeux. Les calculs sont ceux de packages/core,
 * sans aucun appel au modèle.
 */
export function PlanBuilding({
  tenderId,
  building: view,
  works,
  files,
  traces,
  marks,
  names,
}: {
  tenderId: string;
  building: PlanBuildingView;
  works: readonly TenderWork[];
  files: PlanFileLink[];
  traces: PlanTrace[];
  marks: SavedMark[];
  names: PlanPageNames;
}) {
  const id = useId();
  const { saved, pages, known } = view;
  const { example, tenderHref } = useTenderPlace();
  const [state, formAction, pending] = useTenderAction(savePlanBuilding);
  const has = (...codes: string[]) => view.trades.some((x) => codes.includes(x.code));

  const start = saved?.building ?? EMPTY_BUILDING;
  /** Contour proposé pour une page, avec l'épaisseur des murs donnée. */
  const propose = (file: number, page: number, wallMm: number): BuildingContour | null => {
    const source = pages.find((p) => p.file === file && p.page === page);
    const outline = source && outlineOfRooms(source.contours, source.mmPerPx, wallMm);
    return outline && source
      ? { file, page, mmPerPx: source.mmPerPx, points: outline.outer }
      : null;
  };
  const [contour, setContour] = useState<(BuildingContour & { auto?: boolean }) | null>(() => {
    if (saved) return saved.contour;
    for (const p of pages) {
      const found = propose(p.file, p.page, start.wallMm);
      if (found) return { ...found, auto: true };
    }
    return null;
  });
  const [typed, setTyped] = useState<Typed>(() => {
    const b = saved?.building ?? {
      ...EMPTY_BUILDING,
      ...known,
      partitionsMm: partitionsOf(pages),
    };
    return {
      wall: formatQuantity(b.wallMm * 100),
      levels: String(b.levels),
      facade: text(b.facadeMm),
      room: text(b.roomMm),
      openings: text(b.openingsCm2, 10),
      partitions: text(b.partitionsMm),
      slope: b.slopeValue === null ? "" : formatQuantity(Math.round(b.slopeValue * 1000)),
      overhang: b.overhangMm === null ? "" : formatQuantity(b.overhangMm * 100),
      gutters: text(b.guttersMm),
      trenchWidth: text(b.trenchWidthMm),
      trenchDepth: text(b.trenchDepthMm),
    };
  });
  const [roof, setRoof] = useState(start.roof);
  const [pans, setPans] = useState(start.pans);
  const [slopeUnit, setSlopeUnit] = useState(start.slopeUnit);
  // Surface et périmètre saisis à la main : ils valent tant que le contour ne bouge plus.
  const [sizes, setSizes] = useState<{
    of: readonly PlanPoint[] | null;
    area?: string;
    perimeter?: string;
  }>(() =>
    saved && !saved.contour
      ? { of: null, area: text(start.areaCm2, 10), perimeter: text(start.perimeterMm) }
      : { of: null },
  );
  const [choice, setChoice] = useState<Partial<Record<BuildingKey, boolean>>>(() =>
    Object.fromEntries((saved?.off ?? []).map((key) => [key, false])),
  );
  const [length, setLength] = useState<number | null>(null);

  const board = usePlanBoard({
    files,
    traces,
    saved: marks,
    names,
    initialTool: "surface",
    initialImages: contour ? [imageOf(contour)] : pages.map(imageOf),
    initialOutline: contour?.points,
    knownScale: (file, page) =>
      saved?.contour?.file === file && saved.contour.page === page ? saved.contour.mmPerPx : null,
  });

  // Contour en cours : celui de la planche tant qu'on y touche, sinon le dernier fermé.
  const { file } = board;
  const tracing = board.tool === "surface" && board.points.length > 0 && file !== undefined;
  const live: (BuildingContour & { auto?: boolean }) | null =
    tracing && board.mmPerPx
      ? {
          file: file.file,
          page: file.page,
          mmPerPx: board.mmPerPx,
          points: board.points,
          auto: contour?.auto && board.points === contour.points,
        }
      : contour;
  const measured = live && measureMark("surface", live.points, live.mmPerPx);
  const own: Omit<typeof sizes, "of"> = sizes.of === (live?.points ?? null) ? sizes : {};
  const areaText = own.area ?? (measured?.kind === "surface" ? text(measured.areaCm2, 10) : "");
  const perimeterText =
    own.perimeter ?? (measured?.kind === "surface" ? text(measured.perimeterMm) : "");
  const byContour = own.area === undefined && own.perimeter === undefined;

  const building: Building = {
    areaCm2: read(areaText, 10, 99_999_999) ?? 0,
    perimeterMm: read(perimeterText, 1, 9_999_999) ?? 0,
    sidesMm: live && byContour ? rectangleSides(live.points, live.mmPerPx) : null,
    wallMm: read(typed.wall, 0.01, 1000) ?? EMPTY_BUILDING.wallMm,
    levels: Math.max(1, Math.round((read(typed.levels, 1, 10_000) ?? 1000) / 1000)),
    facadeMm: read(typed.facade, 1, 60_000),
    roomMm: read(typed.room, 1, 9_999),
    openingsCm2: read(typed.openings, 10, 99_999_999),
    partitionsMm: read(typed.partitions, 1, 9_999_999),
    roof,
    slopeValue: (read(typed.slope, 1, 300_000) ?? 0) / 1000 || null,
    slopeUnit,
    pans,
    overhangMm: read(typed.overhang, 0.01, 3000),
    guttersMm: read(typed.gutters, 1, 9_999_999),
    trenchWidthMm: read(typed.trenchWidth, 1, 3000),
    trenchDepthMm: read(typed.trenchDepth, 1, 5000),
  };
  // Deux pans sur un bâtiment en L : la longueur des gouttières ne se déduit pas du contour.
  const askGutters = has("couvreur") && roof === "pente" && pans === 2 && building.sidesMm === null;
  const posts = buildingPosts(
    building,
    view.trades.map((x) => x.code),
  );
  // Un ouvrage écrit sur le plan, ou corrigé à la main, dit déjà ce poste : à l'artisan de choisir.
  const listed = useMemo(
    () =>
      works
        .filter((w) => !w.removal && !(w.building && w.source === "calcul"))
        .map((w) => ({ name: w.name, trade: w.trade_code, work: w })),
    [works],
  );
  const twin = (post: BuildingPost) =>
    listed.find(({ work }) => work.building === post.key)?.work ??
    sameBuildingWork(
      post,
      listed.filter(({ work }) => !work.building),
    )?.work ??
    null;
  const isOn = (post: BuildingPost) =>
    post.quantityMilli !== null && (choice[post.key] ?? twin(post) === null);
  const chosen = posts.filter(isOn);

  /** Contour fermé, prêt à être corrigé sur la planche. */
  function hold(next: BuildingContour & { auto?: boolean }) {
    setContour(next);
    if (next.file === file?.file && next.page === file.page) {
      board.setEditing(OUTLINE);
      board.setPoints(next.points);
    }
  }
  /** Autre outil ou autre page : le contour en cours est gardé, et revient avec son outil. */
  function keep(tool: BoardTool, image: number) {
    setLength(null);
    const kept = tracing && board.editing ? live : contour;
    setContour(kept);
    if (kept && tool === "surface" && image === imageOf(kept)) {
      board.setEditing(OUTLINE);
      board.setPoints(kept.points);
    }
  }
  function finish(kind: PlanMarkKind, points: PlanPoint[]) {
    const done = measureMark(kind, points, board.mmPerPx);
    if (done?.kind === "longueur") setLength(done.lengthMm);
    if (done?.kind === "surface" && file && board.mmPerPx) {
      hold({ file: file.file, page: file.page, mmPerPx: board.mmPerPx, points });
    }
  }
  function type(key: keyof Typed, value: string) {
    setTyped((all) => ({ ...all, [key]: value }));
    // Le contour proposé suit l'épaisseur des murs, tant que l'artisan n'y a pas touché.
    const wallMm = key === "wall" ? read(value, 0.01, 1000) : null;
    if (wallMm && live?.auto) {
      const next = propose(live.file, live.page, wallMm);
      if (next) hold({ ...next, auto: true });
    }
  }
  /** Longueur prise sur le plan : la mesure qu'elle donne. */
  function use(key: "facade" | "room" | "partitions" | "gutters") {
    if (length === null) return;
    const before =
      key === "partitions" || key === "gutters" ? (read(typed[key], 1, 9_999_999) ?? 0) : 0;
    type(key, text(before + length));
    setLength(null);
  }

  function submit(formData: FormData) {
    formData.set("tenderId", tenderId);
    formData.set("next", "ouvrages");
    const row = {
      ...building,
      contour: live && {
        file: live.file,
        page: live.page,
        mmPerPx: live.mmPerPx,
        points: contourText(live.points),
      },
      off: posts.filter((p) => p.quantityMilli !== null && !isOn(p)).map((p) => p.key),
    };
    formData.set("building", JSON.stringify(row));
    if (example) formData.set("choix", exampleHouseChoices(row));
    formData.set(
      "works",
      JSON.stringify(
        chosen.map((p) => ({
          building: p.key,
          name: p.name,
          kind: p.kind,
          quantityMilli: p.quantityMilli,
          source: "calcul",
          detail: p.detail,
          trade: p.trade,
          file: live?.file ?? null,
          page: live?.page ?? null,
        })),
      ),
    );
    formAction(formData);
  }

  // Pièces tracées à la main sur ce plan : visibles sous le contour, comme celles de MENAO.
  const byHand = marks.filter((m) => m.kind === "surface" && imageOf(m) === board.current);
  const drawn: BoardMark[] = [
    ...byHand.map(({ key, kind, name, points }) => ({
      key,
      kind,
      name,
      points,
      saved: true as const,
    })),
    ...(contour && !tracing && imageOf(contour) === board.current
      ? [{ key: "batiment", kind: "surface" as const, name: t.title, points: contour.points }]
      : []),
  ];
  const card = "flex flex-col gap-3.5 rounded-card border border-border bg-surface p-5 shadow-card";
  const input = (key: keyof Typed, name: string, unit?: string, hint?: string) => (
    <Measure
      id={`${id}-${key}`}
      label={name}
      unit={unit}
      hint={hint}
      value={typed[key]}
      onChange={(value) => type(key, value)}
    />
  );
  const back = tenderHref(tenderId, "ouvrages");

  return (
    <form action={submit} className="@container flex flex-col gap-5">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.success && <Alert tone="info">{state.success}</Alert>}
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">{t.title}</h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          {!live ? t.leadDraw : live.auto ? t.leadProposed : t.leadTraced}
        </p>
      </div>
      <div className="grid grid-cols-1 items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_21rem] @7xl:grid-cols-[minmax(0,1fr)_24rem] @min-[94rem]:grid-cols-[minmax(0,1fr)_22rem_minmax(28rem,34rem)]">
        {file ? (
          <PlanBoard
            board={board}
            tools={TOOLS}
            drawn={drawn}
            label={label}
            hint={
              board.tool === "surface"
                ? board.editing
                  ? t.hintEdit
                  : t.hintDraw
                : tm.hints[board.tool]
            }
            hidden={new Set(byHand.map((m) => planNameKey(m.name)))}
            picked={NOTHING}
            onFinish={finish}
            onTool={(tool) => keep(tool, board.current)}
            onShow={(image) => keep(board.tool, image)}
            outline={{ clear: t.clear, onClear: () => setContour(null) }}
            fit
            className="[--board-h:clamp(26rem,calc(100dvh-22rem),60rem)]"
          />
        ) : (
          <Alert tone="info">{t.noImage}</Alert>
        )}

        <aside className="flex w-full min-w-0 flex-col gap-4 @4xl:col-start-2 @4xl:row-span-2 @4xl:row-start-1 @min-[94rem]:row-span-1">
          <CalibrateCard
            board={board}
            next="surface"
            onDone={() => keep("surface", board.current)}
            className={card}
          />
          {length !== null && (
            <section className={card}>
              <h3 className="font-semibold">{t.lengthTitle(formatPlanMeasure(length))}</h3>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["facade", t.fields.facade, has("macon", "facadier")],
                    ["room", t.fields.room, has("plaquiste")],
                    ["partitions", t.lengthPartitions, has("plaquiste")],
                    ["gutters", t.lengthGutters, askGutters],
                  ] as const
                ).map(
                  ([key, name, shown]) =>
                    shown && (
                      <Button
                        key={key}
                        type="button"
                        variant="secondary"
                        size="sm"
                        block={false}
                        onClick={() => use(key)}
                      >
                        {name}
                      </Button>
                    ),
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  block={false}
                  onClick={() => setLength(null)}
                >
                  {t.lengthNone}
                </Button>
              </div>
            </section>
          )}
          <section className={card}>
            <h3 className="font-semibold">{t.sizeTitle}</h3>
            <div className="grid grid-cols-2 gap-3">
              <Measure
                id={`${id}-area`}
                label={t.fields.area}
                unit="m²"
                value={areaText}
                onChange={(area) => setSizes({ ...own, of: live?.points ?? null, area })}
              />
              <Measure
                id={`${id}-perimeter`}
                label={t.fields.perimeter}
                unit="ml"
                value={perimeterText}
                onChange={(perimeter) => setSizes({ ...own, of: live?.points ?? null, perimeter })}
              />
              {has("macon", "plaquiste", "facadier") && input("levels", t.fields.levels)}
              {(has("plaquiste", "etancheur") || live?.auto) && input("wall", t.fields.wall, "cm")}
              {has("macon", "facadier") && input("facade", t.fields.facade, "m")}
              {has("plaquiste") && input("room", t.fields.room, "m")}
              {has("macon", "plaquiste", "facadier") && input("openings", t.fields.openings, "m²")}
              {has("plaquiste") && input("partitions", t.fields.partitions, "ml")}
              {has("terrassier") && (
                <>
                  {input("trenchWidth", t.fields.trenchWidth, "m")}
                  {input("trenchDepth", t.fields.trenchDepth, "m")}
                </>
              )}
            </div>
            {!saved && (known.openingsCm2 !== null || typed.partitions !== "") && (
              <p className="text-[0.8125rem] text-muted-foreground">{t.proposedNote}</p>
            )}
          </section>
          {has("couvreur", "etancheur", "macon", "facadier") && (
            <section className={card}>
              <h3 className="font-semibold">{t.roofTitle}</h3>
              <Choices
                id={`${id}-roof`}
                label={t.roofTitle}
                options={[
                  ["pente", t.roofs.pente],
                  ["terrasse", t.roofs.terrasse],
                ]}
                value={roof}
                onChange={setRoof}
              />
              {roof === "pente" && (
                <>
                  <Choices
                    id={`${id}-pans`}
                    label={t.pansLabel}
                    options={[
                      [2, t.pans(2)],
                      [4, t.pans(4)],
                    ]}
                    value={pans}
                    onChange={setPans}
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <Measure
                      id={`${id}-slope`}
                      label={t.fields.slope}
                      value={typed.slope}
                      onChange={(value) => type("slope", value)}
                      unit={
                        <select
                          value={slopeUnit}
                          aria-label={t.slopeUnit}
                          onChange={(event) =>
                            setSlopeUnit(event.target.value === "degres" ? "degres" : "pourcent")
                          }
                          className="h-9 rounded-input bg-transparent pr-1 font-semibold text-foreground"
                        >
                          <option value="pourcent">%</option>
                          <option value="degres">°</option>
                        </select>
                      }
                    />
                    {has("couvreur") && input("overhang", t.fields.overhang, "cm")}
                    {askGutters && input("gutters", t.fields.gutters, "ml")}
                  </div>
                </>
              )}
            </section>
          )}
        </aside>

        <section
          aria-label={t.resultTitle}
          className="min-w-0 overflow-hidden rounded-card border border-border bg-surface shadow-card @min-[94rem]:col-start-3 @min-[94rem]:row-start-1"
        >
          <h3 className="px-5 pt-4 pb-1 text-lg font-semibold">{t.resultTitle}</h3>
          {posts.length === 0 ? (
            <p className="px-5 pb-5 text-sm text-muted-foreground">{t.resultEmpty}</p>
          ) : (
            view.trades.map((trade) => {
              const own = posts.filter((p) => p.trade === trade.code);
              return (
                own.length > 0 && (
                  <div key={trade.code} role="group" aria-label={trade.label} className="pb-1">
                    <p className="px-5 pt-3 pb-1 text-xs font-bold tracking-wide text-muted-foreground uppercase">
                      {trade.label}
                    </p>
                    <ul>
                      {own.map((post) => (
                        <PostRow
                          key={post.key}
                          post={post}
                          on={isOn(post)}
                          twin={twin(post)}
                          onToggle={(on) => setChoice((all) => ({ ...all, [post.key]: on }))}
                          onMissing={() => {
                            const target = document.getElementById(
                              `${id}-${FIELD_OF[post.needs ?? "hauteur"]}`,
                            );
                            target?.focus();
                            target?.scrollIntoView({ block: "center", behavior: "smooth" });
                          }}
                        />
                      ))}
                    </ul>
                  </div>
                )
              );
            })
          )}
        </section>
      </div>
      <GuideBar
        back={
          <Link href={back} className={buttonClasses({ variant: "secondary", block: false })}>
            {t.back}
          </Link>
        }
      >
        <Button type="submit" block={false} disabled={pending || !(building.areaCm2 > 0)}>
          {pending ? t.saving : t.submit(chosen.length)}
        </Button>
      </GuideBar>
    </form>
  );
}

/** Une mesure à saisir, son unité à droite. */
function Measure({
  id,
  label: name,
  unit,
  hint,
  value,
  onChange,
}: {
  id: string;
  label: string;
  unit?: ReactNode;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col justify-end gap-1">
      <label htmlFor={id} className="text-xs leading-snug font-semibold text-muted-foreground">
        {name}
      </label>
      <span className="relative">
        <input
          id={id}
          value={value}
          inputMode="decimal"
          autoComplete="off"
          title={hint}
          onChange={(event) => onChange(event.target.value)}
          className={`${inputClasses} !min-h-11 !px-3 font-semibold tabular-nums ${unit ? "!pr-11" : ""}`}
        />
        {unit && (
          <span className="absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">
            {unit}
          </span>
        )}
      </span>
    </div>
  );
}

/** Deux choix côte à côte ; un nouvel appui ne change rien. */
function Choices<T extends string | number>({
  id,
  label: name,
  options,
  value,
  onChange,
}: {
  id: string;
  label: string;
  options: readonly (readonly [T, string])[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={name} className="grid grid-cols-2 gap-2">
      {options.map(([key, title], i) => (
        <label
          key={key}
          className="flex min-h-11 cursor-pointer items-center justify-center rounded-input border border-border px-3 text-center text-sm font-semibold has-checked:border-primary has-checked:bg-primary-soft has-checked:text-primary-strong has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
        >
          <input
            type="radio"
            id={i === 0 ? id : undefined}
            name={id}
            checked={value === key}
            onChange={() => onChange(key)}
            className="sr-only"
          />
          {title}
        </label>
      ))}
    </div>
  );
}

/** Un poste calculé : à prendre ou non, son calcul, sa quantité ; ou la mesure qu'il attend. */
function PostRow({
  post,
  on,
  twin,
  onToggle,
  onMissing,
}: {
  post: BuildingPost;
  on: boolean;
  twin: TenderWork | null;
  onToggle: (on: boolean) => void;
  onMissing: () => void;
}) {
  const unit = UNITS[post.kind];
  if (post.quantityMilli === null) {
    return (
      <li className="flex items-center gap-3 border-t border-border px-5 py-3">
        <span
          aria-hidden="true"
          className="size-5 shrink-0 rounded-md border-2 border-dashed border-border"
        />
        <span className="min-w-0 flex-1 text-sm font-semibold text-muted-foreground">
          {post.name}
        </span>
        <button
          type="button"
          onClick={onMissing}
          className="min-h-9 text-right text-sm font-semibold text-primary-strong hover:underline"
        >
          {t.needs[post.needs ?? "hauteur"]}
        </button>
      </li>
    );
  }
  return (
    <li className="border-t border-border">
      <label className="flex cursor-pointer items-center gap-3 px-5 py-3 hover:bg-background/60">
        <span className="relative flex size-5 shrink-0">
          <input
            type="checkbox"
            checked={on}
            onChange={(event) => onToggle(event.target.checked)}
            className="peer size-5 cursor-pointer appearance-none rounded-md border-2 border-border bg-surface checked:border-primary checked:bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          />
          <Check
            aria-hidden="true"
            strokeWidth={3}
            className="pointer-events-none absolute inset-0 m-auto size-3.5 text-surface opacity-0 peer-checked:opacity-100"
          />
        </span>
        <span className={`flex min-w-0 flex-1 flex-col ${on ? "" : "text-muted-foreground"}`}>
          <b className="text-[0.9375rem] leading-snug">{post.name}</b>
          <span className="text-[0.8125rem] text-muted-foreground">{post.detail}</span>
          {twin && (
            <span className="text-[0.8125rem] font-semibold text-warning">
              {t.twin(
                twin.name,
                twin.quantity_milli === null
                  ? null
                  : `${formatPlanMeasure(twin.quantity_milli)} ${UNITS[twin.kind]}`,
              )}
            </span>
          )}
        </span>
        <b
          className={`text-right text-base whitespace-nowrap tabular-nums ${on ? "" : "text-muted-foreground"}`}
        >
          {formatPlanMeasure(post.quantityMilli)} {unit}
        </b>
      </label>
    </li>
  );
}
