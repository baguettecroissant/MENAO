"use client";

import {
  insertOnEdge,
  measureMark,
  parseContour,
  planNameKey,
  scaleFromCalibration,
  scaleFromMarks,
  type PlanMarkKind,
  type PlanMarkMeasure,
  type PlanPoint,
  type PlanTrace,
  type SavedMark,
  type WrittenScale,
  writtenScaleMmPerPx,
} from "@menao/core";
import { CheckCircle2, HelpCircle, ZoomIn, ZoomOut, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { PlanFileLink, PlanPageNames } from "@/components/pro/plan-viewer";
import { Button, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { readPageText } from "@/lib/upload/plan-pdf";

const t = fr.pro.tenders.plan.measure;
const ZOOMS = [1, 1.5, 2, 3] as const;

/** `contour` : reprendre un contour déjà tracé ; `piece` : prendre une pièce telle quelle. */
export type BoardTool = "echelle" | "contour" | "piece" | PlanMarkKind;
export type BoardMark = {
  key: string;
  kind: PlanMarkKind;
  name: string;
  points: PlanPoint[];
  /** Déjà au relevé : son contour se corrige. */
  saved?: true;
  /** À déduire du total. */
  minus?: boolean;
};
type Editing = { roomId: string | null; name: string };
/** Le contour du bâtiment n'est pas une pièce : il se corrige sans nom. */
export const OUTLINE: Editing = { roomId: null, name: "" };

const KIND_OF: Record<BoardTool, PlanMarkKind | null> = {
  echelle: null,
  piece: null,
  contour: "surface",
  surface: "surface",
  longueur: "longueur",
  comptage: "comptage",
};

/** Image d'une mesure : fichier × 1 000 + page. */
export const imageOf = (m: { file: number; page: number }) => m.file * 1000 + m.page;

/** Images mesurables : les photos, et les pages de PDF rendues en images (ADR 0328). */
function measurableImages(files: readonly PlanFileLink[], names: PlanPageNames) {
  const images = files.flatMap((f, i) =>
    f.kind !== "pdf"
      ? f.url
        ? [{ from: f.name, url: f.url, pdf: null, file: i + 1, page: 1, index: (i + 1) * 1000 + 1 }]
        : []
      : (f.pages ?? []).flatMap((p) =>
          p.url
            ? [
                {
                  from: files.length > 1 ? f.name : "",
                  url: p.url,
                  pdf: f.url,
                  file: i + 1,
                  page: p.page,
                  index: (i + 1) * 1000 + p.page,
                },
              ]
            : [],
        ),
  );
  // Le nom lu sur le plan ; à défaut, ou s'il revient, le fichier et la page.
  const labels = images.map((x) => names[x.index]);
  return images.map((x, i) => {
    const page = fr.pro.tenders.plan.viewerPage(x.page);
    const label = labels[i];
    if (label && labels.indexOf(label) === labels.lastIndexOf(label)) return { ...x, name: label };
    const paged = files[x.file - 1]?.kind === "pdf";
    return { ...x, name: [label ?? x.from, paged && page].filter(Boolean).join(" · ") };
  });
}

/**
 * Plan à mesurer (F-159, F-404) : image affichée, échelle, outil et tracé en cours. Les calculs sont
 * ceux de packages/core ; l'échelle vient du tracé de MENAO, des mesures déjà prises, ou de deux
 * clics sur une cote connue.
 */
export function usePlanBoard({
  files,
  traces,
  saved,
  names = {},
  initialTool,
  initialImages = [],
  knownScale,
  initialOutline,
}: {
  files: readonly PlanFileLink[];
  traces: readonly PlanTrace[];
  saved: readonly SavedMark[];
  names?: PlanPageNames;
  initialTool: BoardTool;
  /** Plans à montrer d'abord, le meilleur en tête : le premier qui s'affiche ici est ouvert. */
  initialImages?: readonly number[];
  /** Échelle d'une page déjà calée ailleurs, en mm par pixel. */
  knownScale?: (file: number, page: number) => number | null;
  /** Contour déjà fermé, ouvert à la correction sur le premier plan (F-434). */
  initialOutline?: PlanPoint[];
}) {
  const images = measurableImages(files, names);
  const [current, setCurrent] = useState(
    initialImages.find((index) => images.some((f) => f.index === index)) ?? images[0]?.index ?? 0,
  );
  const [sizes, setSizes] = useState<Record<number, { width: number; height: number }>>({});
  // Calée sur une cote (`cm`), ou prise dans le cartouche (`written` : 50 pour 1/50).
  const [calibrated, setCalibrated] = useState<
    Record<number, { mmPerPx: number; cm?: string; written?: number }>
  >({});
  const [written, setWritten] = useState<Record<number, WrittenScale | null>>({});
  const [tool, setTool] = useState<BoardTool>(initialTool);
  const [points, setPoints] = useState<PlanPoint[]>(initialOutline ?? []);
  const [editing, setEditing] = useState<Editing | null>(initialOutline ? OUTLINE : null);
  const [value, setValue] = useState("");

  const file = images.find((f) => f.index === current);
  const trace = traces.find((x) => x.file === file?.file && (x.page ?? 1) === file.page);
  const size = trace ? { width: trace.width, height: trace.height } : sizes[current];
  const mmPerPx =
    calibrated[current]?.mmPerPx ??
    (trace
      ? trace.umPerPx / 1000
      : file
        ? (scaleFromMarks(saved, file.file, file.page) ??
          knownScale?.(file.file, file.page) ??
          null)
        : null);
  const kind = KIND_OF[tool];

  // Échelle écrite sur la page d'un PDF (F-413, ADR 0581) : cherchée seulement quand il en manque une.
  const pdf = file?.pdf ?? null;
  const pageNumber = file?.page ?? 1;
  const imageWidth = size?.width;
  const seek = !mmPerPx && !!pdf && !!imageWidth && written[current] === undefined;
  useEffect(() => {
    if (!seek || !pdf || !imageWidth) return;
    let left = false;
    void readPageText(pdf, pageNumber).then((page) => {
      if (left) return;
      const found = page && writtenScaleMmPerPx(page.texts, page, imageWidth);
      setWritten((all) => ({ ...all, [current]: found }));
    });
    return () => {
      left = true;
    };
  }, [seek, pdf, pageNumber, imageWidth, current]);

  function reset(next?: BoardTool) {
    setPoints([]);
    setEditing(null);
    setValue("");
    if (next) setTool(next);
  }

  return {
    images,
    current,
    file,
    trace,
    size,
    mmPerPx,
    calibratedCm: calibrated[current]?.cm ?? null,
    /** Échelle du cartouche en service (50 pour 1/50). */
    writtenInUse: calibrated[current]?.written ?? null,
    /** Échelle du cartouche à proposer. */
    writtenOffer: mmPerPx ? null : (written[current]?.scale ?? null),
    acceptWritten() {
      const offer = written[current];
      if (!offer) return;
      setCalibrated((all) => ({
        ...all,
        [current]: { mmPerPx: offer.mmPerPx, written: offer.scale },
      }));
    },
    /** Contours tirés du dessin AutoCAD : exacts, à la différence d'un tracé estimé. */
    fromDrawing: trace?.origin === "dwg",
    tool,
    kind,
    points,
    setPoints,
    editing,
    setEditing,
    value,
    setValue,
    live: kind && points.length ? measureMark(kind, points, mmPerPx) : null,
    needsScale: (kind === "surface" || kind === "longueur") && !mmPerPx,
    reset,
    show(index: number) {
      setCurrent(index);
      reset();
    },
    /** Taille de l'image affichée, dès qu'elle est connue. */
    sized({ naturalWidth: width, naturalHeight: height }: HTMLImageElement) {
      if (!width || !height) return;
      setSizes((all) =>
        all[current]?.width === width && all[current].height === height
          ? all
          : { ...all, [current]: { width, height } },
      );
    },
    /** Échelle calée sur la cote désignée ; `next` : l'outil qui suit. */
    calibrate(next: BoardTool) {
      const [a, b] = points;
      const cm = Number(value.replace(",", ".").trim());
      const scale = a && b && cm > 0 ? scaleFromCalibration(a, b, Math.round(cm * 10)) : null;
      if (!scale) return;
      setCalibrated((all) => ({ ...all, [current]: { mmPerPx: scale, cm: value.trim() } }));
      reset(next);
    },
  };
}
export type PlanBoardState = ReturnType<typeof usePlanBoard>;

const path = (list: readonly PlanPoint[]) => list.map((p) => `${p.x},${p.y}`).join(" ");

/** Hauteur de la planche, sauf avis contraire de l'écran (« --board-h »). */
const BOARD_HEIGHT = "max(42rem, 100dvh - 26rem)";

/** Le plan et ses outils : images, échelle, zoom, contours de MENAO, mesures prises, tracé en cours. */
export function PlanBoard({
  board,
  tools,
  drawn,
  shown = null,
  hidden,
  picked,
  blocked = false,
  label,
  hint,
  onFinish,
  onPick,
  onShow,
  onTool,
  outline,
  fit = false,
  className = "",
}: {
  board: PlanBoardState;
  tools: readonly { tool: BoardTool; icon: LucideIcon; label?: string }[];
  /** Mesures déjà prises sur l'image affichée. */
  drawn: readonly BoardMark[];
  /** Mesure mise en avant. */
  shown?: string | null;
  /** Contours de MENAO remplacés par un tracé à la main (clés de nom). */
  hidden?: ReadonlySet<string>;
  /** Pièces déjà prises (clés de nom) : elles se distinguent des autres contours. */
  picked?: ReadonlySet<string>;
  /** Une mesure attend son nom : le plan ne réagit plus. */
  blocked?: boolean;
  /** Mesure en clair, pendant le tracé. */
  label: (m: PlanMarkMeasure) => string;
  /** Consigne de l'outil. */
  hint: ReactNode;
  onFinish: (kind: PlanMarkKind, points: PlanPoint[], editing: Editing | null) => void;
  /** Un contour touché, avec l'outil « Pièce » ou « Corriger un contour ». */
  onPick?: (name: string, points: PlanPoint[]) => void;
  /** Autre plan ou autre page. */
  onShow?: (image: number) => void;
  /** Autre outil. */
  onTool?: (tool: BoardTool) => void;
  /** Contour du bâtiment (F-434) : les pièces restent visibles dessous, et il s'efface d'un geste. */
  outline?: { clear: string; onClear: () => void };
  /** Plan montré en entier, même quand la planche est plus large que haute. */
  fit?: boolean;
  className?: string;
}) {
  const { file, size, tool, kind, points, setPoints, editing, trace, fromDrawing, needsScale } =
    board;
  // Point tenu, et d'où : il ne bouge que si le doigt ou la souris s'éloigne.
  const drag = useRef<{ point: number; x: number; y: number; moved: boolean } | null>(null);
  const [zoom, setZoom] = useState<(typeof ZOOMS)[number]>(1);
  const svg = useRef<SVGSVGElement>(null);
  // L'onglet du plan ouvert reste en vue, même au bout d'un long dossier.
  const tabs = useRef<HTMLDivElement>(null);
  const openPlan = board.current;
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const tab = tabs.current?.querySelector<HTMLElement>("[aria-pressed=true]");
      if (!tabs.current || !tab) return;
      tabs.current.scrollLeft = tab.offsetLeft - (tabs.current.clientWidth - tab.offsetWidth) / 2;
    });
    return () => cancelAnimationFrame(frame);
  }, [openPlan]);
  if (!file) return null;
  const last = points[points.length - 1];
  const picking = (tool === "contour" && !editing) || tool === "piece";

  /** Position d'un clic dans les pixels de l'image. */
  function at(event: { clientX: number; clientY: number }): PlanPoint | null {
    const box = svg.current?.getBoundingClientRect();
    if (!box || !size || box.width === 0) return null;
    return {
      x: ((event.clientX - box.left) / box.width) * size.width,
      y: ((event.clientY - box.top) / box.height) * size.height,
    };
  }

  /** Le point du tracé le plus proche, à moins de `reach` pixels à l'écran. */
  function pointNear(event: { clientX: number; clientY: number }, reach: number): number | null {
    const p = at(event);
    const box = svg.current?.getBoundingClientRect();
    if (!p || !size || !box) return null;
    const away = points.map((q) => Math.hypot(p.x - q.x, p.y - q.y) * (box.width / size.width));
    const least = Math.min(...away);
    return least <= reach ? away.indexOf(least) : null;
  }
  /** Le premier point ferme une surface : il ne se déplace qu'en correction. */
  function held(event: { clientX: number; clientY: number }, reach: number): number | null {
    const i = pointNear(event, reach);
    return i === 0 && tool === "surface" && !editing && points.length >= 3 ? null : i;
  }

  function finish(done: PlanPoint[]) {
    if (!kind || !measureMark(kind, done, board.mmPerPx)) return;
    board.reset();
    onFinish(kind, done, editing);
  }

  function click(event: PointerEvent<SVGSVGElement>) {
    if (blocked || needsScale || picking) return;
    const p = at(event);
    if (!p || !size) return;
    if (tool === "echelle") {
      setPoints((list) => (list.length >= 2 ? [p] : [...list, p]));
      return;
    }
    if (tool === "surface" && points.length >= 3) {
      // Retour sur le premier point : le contour se ferme (14 px à l'écran, 24 au doigt).
      const first = points[0];
      const box = svg.current?.getBoundingClientRect();
      const near =
        first && box ? Math.hypot(p.x - first.x, p.y - first.y) * (box.width / size.width) : 99;
      if (near <= (event.pointerType === "touch" ? 24 : 14)) return finish(points);
    }
    // Contour fermé que l'on corrige : le point se glisse sur le côté le plus proche.
    setPoints((list) => (editing && kind === "surface" ? insertOnEdge(list, p) : [...list, p]));
  }

  function pick(event: PointerEvent, name: string, contour: PlanPoint[] | null) {
    if (!picking || !contour) return;
    event.stopPropagation();
    onPick?.(name, contour);
  }

  return (
    <section
      aria-label={t.boardLabel}
      className={`flex w-full min-w-0 flex-1 flex-col overflow-hidden rounded-card border border-border bg-surface shadow-card ${className}`}
    >
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2.5">
        <div role="toolbar" aria-label={t.toolsLabel} className="flex flex-wrap gap-2">
          {tools.map(({ tool: item, icon: Icon, label: name }) => (
            <button
              key={item}
              type="button"
              aria-pressed={tool === item}
              onClick={() => {
                drag.current = null;
                board.reset(item);
                onTool?.(item);
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-input border border-border bg-surface px-3 text-sm font-semibold hover:bg-background aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-surface"
            >
              <Icon aria-hidden="true" className="size-4" />
              {name ?? t.tools[item]}
            </button>
          ))}
        </div>
        <span className="ml-auto flex flex-wrap items-center gap-3 text-sm">
          {board.writtenOffer ? (
            <Button type="button" size="sm" block={false} onClick={board.acceptWritten}>
              {t.writtenUse(board.writtenOffer)}
            </Button>
          ) : (
            <span
              className={`inline-flex items-center gap-1.5 font-semibold ${board.mmPerPx ? "text-success" : "text-warning"}`}
            >
              {board.mmPerPx && <CheckCircle2 aria-hidden="true" className="size-4" />}
              {board.calibratedCm !== null
                ? t.scaleSet(board.calibratedCm)
                : board.writtenInUse
                  ? t.scaleWritten(board.writtenInUse)
                  : board.mmPerPx
                    ? fromDrawing
                      ? t.scaleFromDrawing
                      : trace
                        ? t.scaleFromTrace
                        : t.scaleFromMarks
                    : t.scaleMissing}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            {(
              [
                [ZoomOut, t.zoomOut, -1],
                [ZoomIn, t.zoomIn, 1],
              ] as const
            ).map(([Icon, name, step]) => (
              <button
                key={name}
                type="button"
                aria-label={name}
                onClick={() =>
                  setZoom(
                    ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, ZOOMS.indexOf(zoom) + step))] ?? 1,
                  )
                }
                className="rounded-full p-1.5 text-muted-foreground hover:bg-background hover:text-foreground"
              >
                <Icon aria-hidden="true" className="size-4" />
              </button>
            ))}
          </span>
        </span>
      </div>
      {board.images.length > 1 && (
        <div
          ref={tabs}
          className="relative flex shrink-0 gap-1 overflow-x-auto border-b border-border px-3 py-2"
        >
          {board.images.map((f) => (
            <button
              key={f.index}
              type="button"
              aria-pressed={board.current === f.index}
              onClick={() => {
                drag.current = null;
                board.show(f.index);
                onShow?.(f.index);
              }}
              className="max-w-64 shrink-0 truncate rounded-pill px-3.5 py-1.5 text-sm font-medium whitespace-nowrap hover:bg-background aria-pressed:bg-foreground aria-pressed:font-semibold aria-pressed:text-surface"
            >
              {f.name}
            </button>
          ))}
        </div>
      )}
      <div className="max-h-[var(--board-h,max(42rem,calc(100dvh-26rem)))] overflow-auto bg-background">
        <div
          className="relative mx-auto"
          style={{
            width:
              fit && size
                ? `calc(min(100%, var(--board-h, ${BOARD_HEIGHT}) * ${size.width / size.height}) * ${zoom})`
                : `${zoom * 100}%`,
            aspectRatio: size ? `${size.width} / ${size.height}` : undefined,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- lien signé du stockage privé. */}
          <img
            key={file.index}
            src={file.url}
            alt={fr.pro.tenders.plan.viewerTitle(file.name)}
            className={size ? "absolute inset-0 size-full select-none" : "w-full select-none"}
            draggable={false}
            // Photo déjà chargée quand la page s'anime : `onLoad` est passé, sa taille se lit ici.
            ref={(img) => {
              if (img?.complete) board.sized(img);
            }}
            onLoad={(event) => board.sized(event.currentTarget)}
          />
          {size && (
            <svg
              ref={(node) => {
                svg.current = node;
                // Un point tenu au doigt se déplace ; ailleurs, la page défile.
                const hold = (event: TouchEvent) => {
                  const touch = event.touches[0];
                  if (touch && held(touch, 22) !== null) event.preventDefault();
                };
                node?.addEventListener("touchstart", hold, { passive: false });
                return () => {
                  node?.removeEventListener("touchstart", hold);
                  svg.current = null;
                };
              }}
              viewBox={`0 0 ${size.width} ${size.height}`}
              role="img"
              aria-label={t.boardLabel}
              // Au doigt : glisser fait défiler le plan, toucher pose un point.
              className={`absolute inset-0 size-full touch-manipulation ${needsScale ? "cursor-not-allowed" : tool === "piece" ? "" : "cursor-crosshair"}`}
              onPointerDown={(event) => {
                const point = held(event, event.pointerType === "touch" ? 22 : 8);
                drag.current =
                  point === null
                    ? null
                    : { point, x: event.clientX, y: event.clientY, moved: false };
              }}
              onPointerMove={(event) => {
                const grip = drag.current;
                if (!grip) return;
                if (Math.hypot(event.clientX - grip.x, event.clientY - grip.y) > 4) {
                  grip.moved = true;
                }
                const p = grip.moved ? at(event) : null;
                if (p) setPoints((list) => list.map((q, i) => (i === grip.point ? p : q)));
              }}
              onPointerCancel={() => {
                drag.current = null;
              }}
              onPointerUp={(event) => {
                const grip = drag.current;
                drag.current = null;
                // Toucher un point déjà posé n'en ajoute pas un second ; à côté, si.
                if (grip && (grip.moved || pointNear(event, 8) !== null)) return;
                click(event);
              }}
            >
              {/* Contours tracés par MENAO : à choisir, ou à corriger. */}
              {(!editing || outline) &&
                trace?.rooms.map((room, i) => {
                  const key = planNameKey(room.name);
                  if (hidden?.has(key)) return null;
                  const taken = picked?.has(key);
                  const still = fromDrawing ? "fill-success-soft/20" : "fill-warning-soft/20";
                  return (
                    <polygon
                      key={`${i}-${room.name}`}
                      points={room.contour}
                      vectorEffect="non-scaling-stroke"
                      strokeWidth={taken ? 3 : 2}
                      strokeDasharray={fromDrawing || taken ? undefined : "7 4"}
                      onPointerUp={(event) =>
                        pick(event, room.name, parseContour(room.contour, size.width, size.height))
                      }
                      className={
                        taken
                          ? "cursor-pointer fill-primary-soft/70 stroke-primary"
                          : `${fromDrawing ? "stroke-success" : "stroke-warning"} ${picking ? "cursor-pointer fill-warning-soft/50 hover:fill-warning-soft/80" : `pointer-events-none ${still}`}`
                      }
                    />
                  );
                })}
              {/* Mesures déjà prises sur ce plan. */}
              {drawn.map((m) => {
                // Pièce tracée à la main, pas encore prise : son contour reste discret.
                const idle = m.saved && picked && !picked.has(planNameKey(m.name));
                const fill = idle
                  ? "fill-primary-soft/15"
                  : shown === m.key || (m.saved && picked)
                    ? "fill-primary-soft/80"
                    : "fill-primary-soft/50";
                return m.kind === "surface" ? (
                  <polygon
                    key={m.key}
                    points={path(m.points)}
                    vectorEffect="non-scaling-stroke"
                    strokeWidth={shown === m.key ? 4 : 2}
                    strokeDasharray={m.minus ? "5 5" : undefined}
                    onPointerUp={(event) => {
                      if (m.saved) pick(event, m.name, m.points);
                    }}
                    className={
                      m.minus
                        ? "pointer-events-none fill-danger/10 stroke-danger"
                        : `stroke-primary ${fill} ${m.saved && picking ? "cursor-pointer hover:fill-primary-soft/80" : "pointer-events-none"}`
                    }
                  />
                ) : m.kind === "longueur" ? (
                  <polyline
                    key={m.key}
                    points={path(m.points)}
                    vectorEffect="non-scaling-stroke"
                    strokeWidth={shown === m.key ? 7 : 4}
                    fill="none"
                    className={`pointer-events-none ${m.minus ? "stroke-danger" : "stroke-primary-strong"}`}
                  />
                ) : (
                  <g key={m.key} className="pointer-events-none">
                    {m.points.map((p, i) => (
                      <circle
                        key={i}
                        cx={p.x}
                        cy={p.y}
                        r={size.width / (shown === m.key ? 110 : 160)}
                        className={m.minus ? "fill-danger" : "fill-success"}
                      />
                    ))}
                  </g>
                );
              })}
              {/* Tracé en cours. */}
              {points.length > 0 &&
                (kind === "surface" ? (
                  <polygon
                    points={path(points)}
                    vectorEffect="non-scaling-stroke"
                    strokeWidth={3}
                    className="pointer-events-none fill-primary-soft/40 stroke-primary"
                  />
                ) : kind === "comptage" ? null : (
                  <polyline
                    points={path(points)}
                    vectorEffect="non-scaling-stroke"
                    strokeWidth={3}
                    fill="none"
                    className={`pointer-events-none ${tool === "echelle" ? "stroke-success" : "stroke-primary"}`}
                  />
                ))}
              {points.map((p, i) => (
                <circle
                  key={i}
                  cx={p.x}
                  cy={p.y}
                  r={size.width / (i === 0 && tool === "surface" ? 130 : 180)}
                  vectorEffect="non-scaling-stroke"
                  strokeWidth={3}
                  className={`cursor-grab fill-surface ${tool === "echelle" || kind === "comptage" ? "stroke-success" : "stroke-primary"}`}
                />
              ))}
            </svg>
          )}
        </div>
      </div>
      <p className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-border px-4 py-3 text-sm text-muted-foreground">
        <span className="flex items-center gap-2">
          <HelpCircle aria-hidden="true" className="size-4 shrink-0" />
          {needsScale
            ? board.writtenOffer
              ? t.writtenOffer(board.writtenOffer)
              : t.needScale
            : board.writtenInUse && points.length === 0
              ? t.writtenCheck
              : hint}
        </span>
        {board.live && last && <b className="text-foreground">{label(board.live)}</b>}
        {outline && editing && points.length > 0 && (
          <button
            type="button"
            className="ml-auto font-semibold"
            onClick={() => {
              board.reset();
              outline.onClear();
            }}
          >
            {outline.clear}
          </button>
        )}
        {points.length > 0 && !(outline && editing) && (
          <span className="ml-auto flex flex-wrap gap-3 font-semibold">
            <button type="button" onClick={() => setPoints((list) => list.slice(0, -1))}>
              {t.undo}
            </button>
            <button type="button" onClick={() => board.reset()}>
              {t.cancel}
            </button>
            {kind && board.live && (
              <button type="button" className="text-primary-strong" onClick={() => finish(points)}>
                {t.finish}
              </button>
            )}
          </span>
        )}
      </p>
    </section>
  );
}

/** Valeur de la cote désignée sur le plan ; rien tant que ses deux bouts ne sont pas cliqués. */
export function CalibrateCard({
  board,
  next,
  onDone,
  className,
}: {
  board: PlanBoardState;
  next: BoardTool;
  onDone?: () => void;
  className: string;
}) {
  if (board.tool !== "echelle" || board.points.length !== 2) return null;
  return (
    <section className={className}>
      <h2 className="text-lg font-semibold">{t.calibrateTitle}</h2>
      <p className="text-sm text-muted-foreground">{t.calibrateText}</p>
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
        {t.calibrateValue}
        <input
          value={board.value}
          inputMode="decimal"
          autoFocus
          onChange={(event) => board.setValue(event.target.value)}
          className={`${inputClasses} !min-h-10 w-full px-2.5 text-sm text-foreground`}
        />
      </label>
      <Button
        type="button"
        onClick={() => {
          board.calibrate(next);
          onDone?.();
        }}
        disabled={!(Number(board.value.replace(",", ".")) > 0)}
      >
        {t.calibrateApply}
      </Button>
    </section>
  );
}
