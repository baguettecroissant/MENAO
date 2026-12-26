"use client";

import {
  contourText,
  formatPlanMeasure,
  lineAmount,
  lineMeasured,
  lineNeedsHeight,
  lineTool,
  markPoints,
  MAX_LINE_MARKS,
  measureMark,
  parseLineMeasure,
  parseSlope,
  planPagesFor,
  scaleFromLines,
  planNameKey,
  roomAmount,
  type LineMark,
  type LineMeasure,
  type LineWay,
  type PlanMarkKind,
  type PlanPoint,
} from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import {
  Check,
  Layers,
  Plus,
  Ruler,
  Shapes,
  Spline,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { waysOf } from "@/components/pro/line-measure-button";
import {
  CalibrateCard,
  imageOf,
  PlanBoard,
  usePlanBoard,
  type BoardMark,
  type BoardTool,
} from "@/components/pro/plan-board";
import { Alert, Button, focusRing, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { lineBoardQuery, type LineBoard } from "@/lib/artisan/line-measure-query";
import { measureTenderLine } from "@/lib/artisan/tender-actions";
import type { TenderLine } from "@/lib/artisan/tenders";
import { reachServer } from "@/lib/reach-server";

const t = fr.pro.tenders.lineMeasure;
const tm = fr.pro.tenders.plan.measure;
const UNITS: Record<LineWay, string> = {
  surface: "m²",
  paroi: "ml",
  longueur: "ml",
  volume: "m²",
  nombre: "u",
  pente: "m²",
};
const TOOLS: Record<PlanMarkKind, LucideIcon> = {
  surface: Shapes,
  longueur: Spline,
  comptage: Plus,
};

/** Un tracé de l'écran : sa clé, en plus de ce qui s'enregistre. */
type Mark = LineMark & { key: string };

/**
 * Quantité d'un poste mesurée sur les plans (F-404, ADR 0573) : l'artisan coche les pièces du relevé
 * ou trace sur le plan ; tout s'additionne dans l'unité du poste, et le calcul reste écrit à côté.
 */
export function LineMeasureDialog({
  post,
  posts,
  planTenderId,
  onClose,
  onSaved,
}: {
  post: TenderLine | null;
  /** Postes du dossier : leurs mesures donnent l'échelle des pages déjà calées. */
  posts: readonly TenderLine[];
  /** Relevé des plans : le dossier lui-même, ou celui relié au DPGF reçu. */
  planTenderId: string;
  onClose: () => void;
  onSaved: (post: TenderLine, quantityMilli: number | null) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const open = post !== null;
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-background p-0 text-foreground open:flex open:flex-col"
    >
      {post && (
        <>
          <header className="flex shrink-0 items-start gap-4 border-b border-border bg-surface px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-6">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-muted-foreground">{t.open}</p>
              <h2
                id={titleId}
                className="line-clamp-2 font-display text-lg leading-snug font-bold tracking-tight"
              >
                {post.designation}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.back}
              title={t.back}
              className={`flex size-10 shrink-0 items-center justify-center rounded-full bg-background hover:bg-border ${focusRing}`}
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </header>
          <Loaded
            key={post.id}
            post={post}
            posts={posts}
            planTenderId={planTenderId}
            onSaved={(quantity) => onSaved(post, quantity)}
          />
        </>
      )}
    </dialog>
  );
}

function Loaded({
  post,
  posts,
  planTenderId,
  onSaved,
}: {
  post: TenderLine;
  posts: readonly TenderLine[];
  planTenderId: string;
  onSaved: (quantityMilli: number | null) => void;
}) {
  const { data, isError } = useQuery(lineBoardQuery(planTenderId));
  if (isError) {
    return (
      <div className="p-4 sm:p-6">
        <Alert tone="error">{t.unread}</Alert>
      </div>
    );
  }
  if (!data) {
    return (
      <p role="status" className="py-16 text-center text-[0.9375rem] text-muted-foreground">
        {t.loading}
      </p>
    );
  }
  return <Measurer post={post} posts={posts} plans={data} onSaved={onSaved} />;
}

/** Hauteur la plus courante des pièces relevées, proposée pour une paroi. */
function usualHeight(rooms: LineBoard["rooms"]): number | null {
  const count = new Map<number, number>();
  for (const { heightMm } of rooms) {
    if (heightMm) count.set(heightMm, (count.get(heightMm) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/**
 * Plans à montrer, le meilleur d'abord : celui de la pièce nommée par le poste ; pour un élément à
 * compter, un toit ou une façade, celui qui en parle ; sinon celui de plus de pièces.
 */
function bestImages({ rooms, names }: LineBoard, post: TenderLine, way: LineWay): number[] {
  const placed = rooms.flatMap((r) =>
    r.file ? [{ key: planNameKey(r.name), image: r.file * 1000 + (r.page ?? 1) }] : [],
  );
  const text = planNameKey(post.designation);
  const named = placed.find((r) => r.key && text.includes(r.key));
  const count = new Map<number, number>();
  for (const { image } of placed) count.set(image, (count.get(image) ?? 0) + 1);
  const pages = planPagesFor(
    post.designation,
    Object.entries(names).map(([index, name]) => ({ index: Number(index), name })),
  );
  const byRooms = pages.outside
    ? []
    : [...count].sort((a, b) => b[1] - a[1]).map(([image]) => image);
  return [
    ...(named ? [named.image] : []),
    ...(way === "nombre" ? pages.indexes.slice(0, pages.themed) : []),
    ...byRooms,
    ...pages.indexes,
  ];
}

const decimal = (value: number) => String(value).replace(".", ",");
const metres = (mm: number | null) => (mm ? decimal(mm / 1000) : "");
const typed = (text: string) => Number(text.replace(",", ".").trim());

/** Un chiffre à saisir à côté des tracés : hauteur, épaisseur, pente, ouvertures. */
function Figure({
  label,
  value,
  onChange,
  keyboard = "decimal",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  keyboard?: "decimal" | "text";
}) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm font-semibold">
      {label}
      <span className="w-24 shrink-0">
        <input
          value={value}
          inputMode={keyboard}
          onChange={(event) => onChange(event.target.value)}
          className={`${inputClasses} !min-h-10 text-right tabular-nums`}
        />
      </span>
    </label>
  );
}

function Measurer({
  post,
  posts,
  plans,
  onSaved,
}: {
  post: TenderLine;
  posts: readonly TenderLine[];
  plans: LineBoard;
  onSaved: (quantityMilli: number | null) => void;
}) {
  const [before] = useState(() => parseLineMeasure(post.quantity_marks));
  const [measures] = useState<LineMeasure[]>(() =>
    posts.flatMap((p) => parseLineMeasure(p.quantity_marks) ?? []),
  );
  const ways = waysOf(post);
  const [way, setWay] = useState<LineWay>(before?.way ?? ways[0] ?? "surface");
  // Un tracé par façon de mesurer : passer de l'une à l'autre ne perd rien.
  const [marksOf, setMarksOf] = useState<Partial<Record<LineWay, Mark[]>>>(() =>
    before ? { [before.way]: before.marks.map((m, i) => ({ ...m, key: `avant-${i}` })) } : {},
  );
  const [height, setHeight] = useState(
    metres(before?.heightMm ?? (way === "paroi" ? usualHeight(plans.rooms) : null)),
  );
  const [slope, setSlope] = useState(before?.slopeBp ? decimal(before.slopeBp / 100) : "");
  const [openings, setOpenings] = useState(
    before?.openingsCm2 ? decimal(before.openingsCm2 / 10_000) : "",
  );
  const [count, setCount] = useState(0);
  const [shown, setShown] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const marks = marksOf[way] ?? [];
  const setMarks = (next: (list: Mark[]) => Mark[]) =>
    setMarksOf((all) => ({ ...all, [way]: next(all[way] ?? []) }));

  const onPlan = new Set(
    [
      ...plans.traces.flatMap((x) => x.rooms),
      ...plans.saved.filter((m) => m.kind === "surface"),
    ].map((r) => planNameKey(r.name)),
  );
  const firstTool = (w: LineWay): BoardTool =>
    w !== "nombre" && w !== "pente" && onPlan.size > 0 ? "piece" : lineTool(w);
  const board = usePlanBoard({
    files: plans.files,
    traces: plans.traces,
    saved: plans.saved,
    names: plans.names,
    initialTool: firstTool(way),
    initialImages: before?.marks[0] ? [imageOf(before.marks[0])] : bestImages(plans, post, way),
    knownScale: (file, page) => scaleFromLines(measures, file, page),
  });

  const heightMm = Math.round(typed(height) * 1000) || null;
  const slopeBp = way === "pente" ? parseSlope(slope) : null;
  const openingsCm2 = way === "paroi" ? Math.round(typed(openings) * 10_000) || null : null;
  const measure = {
    way,
    heightMm: lineNeedsHeight(way) ? heightMm : null,
    slopeBp,
    openingsCm2,
    marks: marks satisfies LineMark[],
  };
  const done = lineMeasured(measure);
  const full = marks.length >= MAX_LINE_MARKS;
  const taken = new Set(marks.flatMap((m) => (m.kind === "piece" && m.roomId ? m.roomId : [])));
  const measurable = plans.rooms.filter((r) => roomAmount(way, r) !== null);
  const traced = marks.filter((m) => m.kind !== "piece");

  const roomMark = (room: LineBoard["rooms"][number], w: LineWay): Mark | null => {
    const amount = roomAmount(w, room);
    return amount === null
      ? null
      : {
          key: `piece-${room.id}`,
          kind: "piece",
          name: room.name,
          roomId: room.id,
          file: room.file ?? 1,
          page: room.page ?? 1,
          points: "",
          amount,
          minus: false,
        };
  };

  function choose(next: LineWay) {
    if (next === way) return;
    setMarksOf((all) =>
      all[next]
        ? all
        : {
            ...all,
            [next]: plans.rooms.flatMap((r) => (taken.has(r.id) && roomMark(r, next)) || []),
          },
    );
    if (next === "paroi" && !height) setHeight(metres(usualHeight(plans.rooms)));
    if (next === "volume" || way === "volume") {
      setHeight(next === "paroi" ? metres(usualHeight(plans.rooms)) : "");
    }
    setWay(next);
    board.reset(firstTool(next));
  }

  function toggle(room: LineBoard["rooms"][number]) {
    if (taken.has(room.id)) return setMarks((list) => list.filter((m) => m.roomId !== room.id));
    const mark = roomMark(room, way);
    if (mark && !full) setMarks((list) => [...list, mark]);
  }

  function add(kind: PlanMarkKind, points: PlanPoint[], name = "") {
    const m = measureMark(kind, points, board.mmPerPx);
    if (!m || !board.file || full) return;
    const amount =
      m.kind === "comptage"
        ? m.count
        : m.kind === "longueur"
          ? m.lengthMm
          : lineTool(way) === "surface"
            ? m.areaCm2
            : m.perimeterMm;
    if (amount <= 0) return;
    const { file, page } = board.file;
    setMarks((list) => [
      ...list,
      {
        key: `poste-${count}`,
        kind,
        name,
        roomId: null,
        file,
        page,
        points: contourText(points),
        amount,
        minus: false,
      },
    ]);
    setCount((n) => n + 1);
  }

  /** Une pièce touchée sur le plan : celle du relevé, sinon son seul contour. */
  function pick(name: string, contour: PlanPoint[]) {
    const same = plans.rooms.filter((r) => planNameKey(r.name) === planNameKey(name));
    const room =
      same.find((r) => r.file === board.file?.file && (r.page ?? 1) === board.file?.page) ??
      same[0];
    if (room && roomAmount(way, room) !== null) return toggle(room);
    const already = traced.find((m) => planNameKey(m.name) === planNameKey(name));
    if (already) return setMarks((list) => list.filter((m) => m.key !== already.key));
    add("surface", contour, name);
  }

  const send = (value: typeof measure | null) =>
    startTransition(async () => {
      setError(null);
      const result = await reachServer(measureTenderLine(post.id, value));
      if ("quantityMilli" in result) onSaved(result.quantityMilli);
      else setError(result.error);
    });

  const here = board.current;
  const drawn: BoardMark[] = [
    ...plans.saved.flatMap((m) =>
      m.kind === "surface" && imageOf(m) === here
        ? [{ key: m.key, kind: m.kind, name: m.name, points: m.points, saved: true as const }]
        : [],
    ),
    ...marks.flatMap((m): BoardMark[] =>
      m.kind !== "piece" && imageOf(m) === here
        ? [
            {
              key: m.key,
              kind: m.kind,
              name: m.name,
              points: markPoints(m.points),
              minus: m.minus,
            },
          ]
        : [],
    ),
  ];
  const byHand = new Set(
    plans.saved.flatMap((m) => (m.kind === "surface" ? planNameKey(m.name) : [])),
  );
  const picked = new Set(
    marks.flatMap((m) =>
      m.kind === "piece" || (m.kind === "surface" && m.name) ? planNameKey(m.name) : [],
    ),
  );
  const own = lineTool(way);
  const tools: { tool: BoardTool; icon: LucideIcon }[] = [
    ...(firstTool(way) === "piece" ? [{ tool: "piece" as const, icon: Layers }] : []),
    { tool: own, icon: TOOLS[own] },
    ...(way === "nombre" ? [] : [{ tool: "echelle" as const, icon: Ruler }]),
  ];
  const card = "flex flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-card";
  const unit = post.unit_label ?? "";
  // À comparer : la quantité de l'architecte, sinon celle du poste avant toute mesure.
  const compare =
    post.architect_quantity_milli !== null
      ? t.architect(`${formatPlanMeasure(post.architect_quantity_milli)} ${unit}`)
      : !before && post.quantity_milli !== null
        ? t.current(`${formatPlanMeasure(post.quantity_milli)} ${unit}`)
        : null;

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3 [--board-h:52dvh] sm:p-5 lg:flex-row lg:overflow-hidden lg:[--board-h:none]">
        {board.file ? (
          <PlanBoard
            board={board}
            tools={tools}
            drawn={drawn}
            shown={shown}
            hidden={byHand}
            picked={picked}
            blocked={full}
            label={(m) =>
              m.kind === "comptage"
                ? tm.live.comptage(m.count)
                : m.kind === "longueur"
                  ? tm.live.longueur(formatPlanMeasure(m.lengthMm))
                  : tm.live.surface(
                      formatPlanMeasure(Math.round(m.areaCm2 / 10)),
                      formatPlanMeasure(m.perimeterMm),
                    )
            }
            hint={tm.hints[board.tool]}
            onFinish={(kind, points) => add(kind, points)}
            onPick={pick}
            className="max-lg:flex-none"
          />
        ) : (
          <div className="flex-1">
            <Alert tone="info">{t.noImage}</Alert>
          </div>
        )}
        <aside className="flex w-full flex-col gap-3 lg:w-[23rem] lg:shrink-0 lg:overflow-y-auto">
          <CalibrateCard board={board} next={firstTool(way)} className={card} />
          {(ways.length > 1 || lineNeedsHeight(way) || way === "pente") && (
            <section className={card}>
              {ways.length > 1 && (
                <div role="group" aria-label={t.waysLabel} className="grid grid-cols-2 gap-1.5">
                  {ways.map((w) => (
                    <button
                      key={w}
                      type="button"
                      aria-pressed={way === w}
                      onClick={() => choose(w)}
                      className={`min-h-10 rounded-input border border-border px-2 text-sm font-semibold hover:bg-background aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary-strong ${focusRing}`}
                    >
                      {t.ways[w]}
                    </button>
                  ))}
                </div>
              )}
              {lineNeedsHeight(way) && (
                <Figure
                  label={way === "volume" ? t.thickness : t.height}
                  value={height}
                  onChange={setHeight}
                />
              )}
              {way === "paroi" && (
                <Figure label={t.openings} value={openings} onChange={setOpenings} />
              )}
              {way === "pente" && (
                // Clavier complet : « ° » n'est pas sur celui des chiffres.
                <Figure label={t.slope} value={slope} onChange={setSlope} keyboard="text" />
              )}
            </section>
          )}
          {measurable.length > 0 && (
            // Un toit se trace : les pièces viennent après.
            <section className={`${card} ${way === "pente" ? "order-last" : ""}`}>
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-semibold">{t.roomsTitle}</h3>
                <button
                  type="button"
                  className="text-sm font-semibold text-primary-strong hover:underline"
                  onClick={() => {
                    const all = measurable.every((r) => taken.has(r.id));
                    setMarks((list) => [
                      ...(all
                        ? []
                        : measurable
                            .flatMap((r) => roomMark(r, way) ?? [])
                            .slice(0, MAX_LINE_MARKS - traced.length)),
                      ...list.filter((m) => m.kind !== "piece"),
                    ]);
                  }}
                >
                  {measurable.every((r) => taken.has(r.id)) ? t.noRoom : t.allRooms}
                </button>
              </div>
              <ul className="-mx-2 flex flex-col">
                {measurable.map((room) => (
                  <li key={room.id}>
                    <label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-input px-2 text-sm hover:bg-background">
                      <input
                        type="checkbox"
                        checked={taken.has(room.id)}
                        onChange={() => toggle(room)}
                        className="size-[1.125rem] shrink-0 accent-[var(--color-primary)]"
                      />
                      <span className="min-w-0 flex-1 truncate">{room.name}</span>
                      <span className="text-muted-foreground tabular-nums">
                        {lineAmount(way, roomAmount(way, room) ?? 0)} {UNITS[way]}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {(board.file || traced.length > 0) && (
            <section className={card}>
              <h3 className="font-semibold">{t.marksTitle}</h3>
              {traced.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t.noMark}</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {traced.map((m) => (
                    <li
                      key={m.key}
                      onPointerEnter={() => setShown(m.key)}
                      onPointerLeave={() => setShown(null)}
                      className="flex flex-col gap-1.5"
                    >
                      <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1">
                          <input
                            value={m.name}
                            maxLength={80}
                            aria-label={t.markName}
                            placeholder={t.markPlaceholder}
                            onFocus={() => {
                              if (imageOf(m) !== here) board.show(imageOf(m));
                              setShown(m.key);
                            }}
                            onChange={(event) =>
                              setMarks((list) =>
                                list.map((x) =>
                                  x.key === m.key ? { ...x, name: event.target.value } : x,
                                ),
                              )
                            }
                            className={`${inputClasses} !min-h-10 !px-2.5`}
                          />
                        </span>
                        <span
                          className={`text-sm font-semibold whitespace-nowrap tabular-nums ${m.minus ? "text-danger" : ""}`}
                        >
                          {m.minus && "− "}
                          {lineAmount(way, m.amount)} {UNITS[way]}
                        </span>
                        <button
                          type="button"
                          aria-label={tm.remove(m.name)}
                          onClick={() => setMarks((list) => list.filter((x) => x.key !== m.key))}
                          className={`flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-danger ${focusRing}`}
                        >
                          <Trash2 aria-hidden="true" className="size-4" />
                        </button>
                      </div>
                      <label className="flex min-h-8 w-fit cursor-pointer items-center gap-2 text-sm text-muted-foreground">
                        <input
                          type="checkbox"
                          checked={m.minus}
                          aria-label={t.minusFor(m.name)}
                          onChange={() =>
                            setMarks((list) =>
                              list.map((x) => (x.key === m.key ? { ...x, minus: !x.minus } : x)),
                            )
                          }
                          className="size-4 accent-[var(--color-danger)]"
                        />
                        {t.minus}
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </aside>
      </div>
      <footer className="flex shrink-0 flex-col gap-3 border-t border-border bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 md:flex-row md:items-center">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-3">
            <span className="text-sm text-muted-foreground">{t.total}</span>
            <output className="font-display text-xl font-bold tabular-nums">
              {done ? `${formatPlanMeasure(done.quantityMilli)} ${unit}` : "—"}
            </output>
            {compare && (
              <span className="text-sm text-muted-foreground tabular-nums">{compare}</span>
            )}
          </p>
          <p className="truncate text-sm text-muted-foreground" title={done?.detail}>
            {done
              ? done.detail
              : marks.length > 0 && lineNeedsHeight(way) && !heightMm
                ? way === "volume"
                  ? t.needThickness
                  : t.needHeight
                : marks.length > 0 && way === "pente" && !slopeBp
                  ? t.needSlope
                  : way === "nombre"
                    ? t.emptyCount
                    : t.empty}
          </p>
          {error && (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {before && (
            <Button
              type="button"
              variant="ghost"
              block={false}
              disabled={pending}
              aria-label={t.drop}
              onClick={() => send(null)}
            >
              {t.dropShort}
            </Button>
          )}
          <span className="max-md:flex-1">
            <Button
              type="button"
              className="whitespace-nowrap"
              disabled={!done || pending}
              onClick={() => send(measure)}
            >
              <Check aria-hidden="true" className="size-4" />
              {pending ? t.taking : t.take}
            </Button>
          </span>
        </div>
      </footer>
    </>
  );
}
