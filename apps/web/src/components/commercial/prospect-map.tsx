"use client";

import {
  MARKET_MAX_ZOOM,
  fitView,
  groupMapPoints,
  panView,
  projectPoint,
  scaledTiles,
  sireneDisplayName,
  viewBounds,
  wheelZoomDelta,
  zoomViewBy,
  type MapView,
} from "@menao/core";
import { planIgnTileUrl } from "@menao/validation";
import { LoaderCircle, LocateFixed, Minus, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { fr } from "@/i18n/fr";
import { loadProspectMap } from "@/lib/commercial/prospect-actions";
import type {
  ProspectMapData,
  ProspectMapPoint,
  ProspectMapQuery,
  ProspectPointKind,
} from "@/lib/commercial/prospect-map-data";
import type { AnyRoute } from "@/lib/route";

const t = fr.commercialProspects.list;

const KINDS: readonly ProspectPointKind[] = ["mine", "free", "other"];
const DOT: Record<ProspectPointKind, string> = {
  mine: "size-3.5 border-2 border-surface bg-primary",
  free: "size-3.5 border-[2.5px] border-primary bg-surface",
  other: "size-2.5 border border-surface bg-subtle-foreground",
};
/** Délai après le dernier geste avant de recharger la partie affichée. */
const RELOAD_MS = 350;
/** De près, chaque entreprise a son point : deux voisines de palier restent accessibles. */
const ALONE_ZOOM = 15;

/** Taille dessinée d'un point (1 entreprise) ou d'une pastille. */
const pointDiameter = (n: number) =>
  n <= 1 ? 14 : Math.round(Math.min(56, 26 + Math.log10(n) * 10));

type Hovered = { point: ProspectMapPoint; x: number; y: number };
type Pointer = { x: number; y: number };
type Gesture = { moved: boolean; distance: number | null; mid: Pointer | null };

const compact = new Intl.NumberFormat("fr-FR", { notation: "compact", maximumFractionDigits: 1 });

/**
 * Carte des prospects (F-65, ADR 0206 ; secteur et zoom progressif, ADR 0510) sur le Plan IGN.
 * Elle s'ouvre sur les prospects suivis du conseiller (sinon sa zone) et recharge la partie
 * affichée après chaque déplacement. Vus de loin, les points qui se toucheraient sont réunis en
 * pastilles : le nombre d'entreprises, et en bleu plein celles du conseiller (toucher une pastille
 * zoome dessus) ; de près, chacune a son point. Le zoom suit le geste : molette, pincement du
 * trackpad (Chrome, Safari) ou des doigts sur téléphone.
 */
export function ProspectMap({
  initial,
  query,
  onPick,
  picked = null,
}: {
  initial: ProspectMapData;
  query: ProspectMapQuery;
  /** Toucher un point montre l'artisan sous la carte (F-514), au lieu d'ouvrir sa fiche. */
  onPick?: (id: string) => void;
  picked?: string | null;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [moved, setMoved] = useState<MapView | null>(null);
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hovered, setHovered] = useState<Hovered | null>(null);
  const pointers = useRef(new Map<number, Pointer>());
  const gesture = useRef<Gesture>({ moved: false, distance: null, mid: null });
  const request = useRef(0);

  // Nouveau filtre ou nouvelle recherche : la page renvoie de nouvelles données.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setData(initial);
    setMoved(null);
  }

  const [west, south, east, north] = initial.box;
  const fitted = useMemo(
    () =>
      size.width
        ? fitView(
            [
              { lon: west, lat: south },
              { lon: east, lat: north },
            ],
            size.width,
            size.height,
            24,
          )
        : null,
    [west, south, east, north, size.width, size.height],
  );
  const view = moved ?? fitted;

  // Valeurs à jour pour les écouteurs posés une seule fois (molette, gestes Safari).
  const latest = useRef({ view, size });
  useEffect(() => {
    latest.current = { view, size };
  });

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setSize({
        width: Math.round(entry.contentRect.width),
        height: Math.round(entry.contentRect.height),
      });
    });
    observer.observe(element);
    const local = (clientX: number, clientY: number) => {
      const rect = element.getBoundingClientRect();
      return { x: clientX - rect.left, y: clientY - rect.top };
    };
    // Molette et pincement du trackpad (Chrome, Firefox, Edge : molette avec ctrlKey).
    const onWheel = (event: WheelEvent) => {
      const { view: current, size: box } = latest.current;
      if (!current) return;
      event.preventDefault();
      const at = local(event.clientX, event.clientY);
      setMoved(
        zoomViewBy(
          current,
          wheelZoomDelta(event.deltaY, event.deltaMode, event.ctrlKey),
          box.width,
          box.height,
          at.x,
          at.y,
        ),
      );
    };
    // Pincement du trackpad sous Safari : événements « gesture » propres à WebKit.
    let lastScale = 1;
    const onGestureStart = (event: Event) => {
      event.preventDefault();
      lastScale = (event as Event & { scale?: number }).scale ?? 1;
    };
    const onGestureChange = (event: Event) => {
      const e = event as Event & { scale?: number; clientX?: number; clientY?: number };
      const { view: current, size: box } = latest.current;
      if (!current || !e.scale) return;
      event.preventDefault();
      const delta = Math.log2(e.scale / lastScale);
      lastScale = e.scale;
      const at = local(e.clientX ?? 0, e.clientY ?? 0);
      setMoved(zoomViewBy(current, delta, box.width, box.height, at.x, at.y));
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    element.addEventListener("gesturestart", onGestureStart);
    element.addEventListener("gesturechange", onGestureChange);
    return () => {
      observer.disconnect();
      element.removeEventListener("wheel", onWheel);
      element.removeEventListener("gesturestart", onGestureStart);
      element.removeEventListener("gesturechange", onGestureChange);
    };
  }, []);

  // Partie affichée rechargée après le dernier geste (la réponse d'un geste dépassé est ignorée).
  useEffect(() => {
    if (!moved || !size.width) return;
    const bounds = viewBounds(moved, size.width, size.height);
    const timer = window.setTimeout(() => {
      const id = ++request.current;
      setLoading(true);
      loadProspectMap(query, bounds)
        .then((next) => {
          if (id !== request.current) return;
          setFailed(!next);
          if (next) setData(next);
        })
        .catch(() => {
          if (id === request.current) setFailed(true);
        })
        .finally(() => {
          if (id === request.current) setLoading(false);
        });
    }, RELOAD_MS);
    return () => window.clearTimeout(timer);
  }, [moved, size.width, size.height, query]);

  // Par quart de niveau : les pastilles ne changent pas quand la carte se déplace.
  const step = view ? Math.floor(view.zoom * 4) / 4 : null;
  const groups = useMemo(() => {
    if (step === null) return [];
    if (step < ALONE_ZOOM) return groupMapPoints(data.points, step, pointDiameter, 3);
    return data.points.map((point) => ({
      lon: point.lon,
      lat: point.lat,
      n: point.n,
      points: [point],
    }));
  }, [data.points, step]);

  const project = (lon: number, lat: number) =>
    view ? projectPoint(view, size.width, size.height, lon, lat) : { x: 0, y: 0 };
  const inFrame = (p: { x: number; y: number }, margin = 24) =>
    p.x > -margin && p.y > -margin && p.x < size.width + margin && p.y < size.height + margin;
  const layer = view ? scaledTiles(view, size.width, size.height) : null;

  const zoomAt = (delta: number, x = size.width / 2, y = size.height / 2) => {
    if (view) setMoved(zoomViewBy(view, delta, size.width, size.height, x, y));
  };

  const pinch = () => {
    const [a, b] = [...pointers.current.values()];
    if (!a || !b) return null;
    return {
      distance: Math.hypot(a.x - b.x, a.y - b.y),
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  };
  const resetGesture = () => {
    const p = pinch();
    gesture.current = { moved: false, distance: p?.distance ?? null, mid: p?.mid ?? null };
  };

  return (
    <div
      ref={frame}
      role="region"
      aria-label={t.mapLabel}
      aria-busy={loading}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("a, button")) return;
        const rect = e.currentTarget.getBoundingClientRect();
        pointers.current.set(e.pointerId, { x: e.clientX - rect.left, y: e.clientY - rect.top });
        e.currentTarget.setPointerCapture(e.pointerId);
        resetGesture();
      }}
      onPointerMove={(e) => {
        const previous = pointers.current.get(e.pointerId);
        if (!previous || !view) return;
        // Bouton relâché hors de la carte : le glisser s'arrête.
        if (e.pointerType === "mouse" && e.buttons === 0) {
          pointers.current.delete(e.pointerId);
          return;
        }
        const rect = e.currentTarget.getBoundingClientRect();
        const now = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        const p = (() => {
          pointers.current.set(e.pointerId, now);
          return pinch();
        })();
        const { distance, mid } = gesture.current;
        if (p && distance && mid) {
          // Deux doigts : zoom proportionnel à l'écart, la carte suit le milieu des doigts.
          const delta = Math.log2(p.distance / distance);
          const panned = panView(view, p.mid.x - mid.x, p.mid.y - mid.y);
          gesture.current = { moved: true, distance: p.distance, mid: p.mid };
          setHovered(null);
          setMoved(zoomViewBy(panned, delta, size.width, size.height, p.mid.x, p.mid.y));
          return;
        }
        const dx = now.x - previous.x;
        const dy = now.y - previous.y;
        if (!gesture.current.moved && Math.abs(dx) + Math.abs(dy) < 3) {
          // Petit tremblement : on garde le point de départ.
          pointers.current.set(e.pointerId, previous);
          return;
        }
        gesture.current.moved = true;
        setHovered(null);
        setMoved(panView(view, dx, dy));
      }}
      onPointerUp={(e) => {
        pointers.current.delete(e.pointerId);
        resetGesture();
      }}
      onPointerCancel={(e) => {
        pointers.current.delete(e.pointerId);
        resetGesture();
      }}
      onLostPointerCapture={(e) => {
        pointers.current.delete(e.pointerId);
      }}
      className="relative h-[65vh] max-h-[40rem] min-h-80 touch-none overflow-hidden rounded-card border border-border bg-primary-softer select-none [background-image:repeating-linear-gradient(0deg,transparent_0_34px,rgb(255_255_255/0.9)_34px_37px),repeating-linear-gradient(90deg,transparent_0_46px,rgb(255_255_255/0.9)_46px_49px)]"
    >
      {layer && (
        // Tuiles du niveau entier le plus proche, agrandies autour du centre (zoom décimal).
        <div
          className="pointer-events-none absolute"
          style={{
            left: (size.width - layer.width) / 2,
            top: (size.height - layer.height) / 2,
            width: layer.width,
            height: layer.height,
            transform: `scale(${layer.scale})`,
            transformOrigin: "50% 50%",
          }}
        >
          {layer.tiles.map((tile) => (
            // eslint-disable-next-line @next/next/no-img-element -- tuiles IGN, sans optimisation payante (spec §4.4)
            <img
              key={`${tile.z}/${tile.x}/${tile.y}/${tile.left}`}
              src={planIgnTileUrl(tile)}
              alt=""
              draggable={false}
              decoding="async"
              onError={(event) => {
                event.currentTarget.style.visibility = "hidden";
              }}
              className="absolute size-64 max-w-none"
              style={{ left: tile.left, top: tile.top }}
            />
          ))}
        </div>
      )}

      {view &&
        groups.map((group, index) => {
          const p = project(group.lon, group.lat);
          const [point] = group.points;
          if (!point || !inFrame(p)) return null;
          if (group.points.length > 1 || point.kind === "cluster") {
            const mine = group.points.filter((one) => one.kind === "mine").length;
            const allMine = mine === group.n;
            const diameter = pointDiameter(group.n);
            return (
              <button
                key={`c${index}-${group.lon}-${group.lat}`}
                type="button"
                aria-label={t.mapCluster(group.n, mine)}
                onClick={() => zoomAt(Math.min(2, MARKET_MAX_ZOOM - view.zoom), p.x, p.y)}
                className={`absolute inline-flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums shadow-[0_1px_4px_rgb(17_23_40/0.35)] transition-transform hover:scale-110 focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none ${
                  allMine
                    ? "border-2 border-surface bg-primary text-white"
                    : "border-[2.5px] border-primary bg-surface text-foreground"
                }`}
                style={{ left: p.x, top: p.y, width: diameter, height: diameter }}
              >
                {compact.format(group.n)}
                {mine > 0 && !allMine && (
                  <span className="absolute -top-1.5 -right-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-surface bg-primary px-1 text-[10px] leading-none text-white">
                    {compact.format(mine)}
                  </span>
                )}
              </button>
            );
          }
          if (!point.id) return null;
          const kind = point.kind;
          const nom = sireneDisplayName(point.nom);
          return (
            <Link
              key={point.id}
              href={`/commercial/prospects/${point.id}` as AnyRoute}
              aria-label={`${nom} — ${t.mapLegend[kind]}`}
              onPointerEnter={() => setHovered({ point, x: p.x, y: p.y })}
              onPointerLeave={() => setHovered(null)}
              onFocus={() => setHovered({ point, x: p.x, y: p.y })}
              onBlur={() => setHovered(null)}
              onClick={(event) => {
                if (!onPick || !point.id || event.metaKey || event.ctrlKey) return;
                event.preventDefault();
                onPick(point.id);
              }}
              aria-current={picked === point.id || undefined}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[0_1px_4px_rgb(17_23_40/0.35)] transition-transform hover:scale-125 focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none aria-[current=true]:z-10 aria-[current=true]:size-6 aria-[current=true]:border-4 aria-[current=true]:border-primary aria-[current=true]:bg-surface ${DOT[kind]}`}
              style={{ left: p.x, top: p.y }}
            />
          );
        })}

      {hovered && hovered.point.kind !== "cluster" && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-10 w-56 rounded-input border border-border bg-surface px-3 py-2 text-xs shadow-card"
          style={{
            left: Math.min(Math.max(hovered.x, 120), size.width - 120),
            top: hovered.y > 90 ? hovered.y - 12 : hovered.y + 16,
            transform: `translate(-50%, ${hovered.y > 90 ? "-100%" : "0"})`,
          }}
        >
          <p className="text-sm font-medium">{sireneDisplayName(hovered.point.nom)}</p>
          <p className="text-muted-foreground">{t.mapLegend[hovered.point.kind]}</p>
        </div>
      )}

      <div className="absolute top-3 left-3 flex flex-col overflow-hidden rounded-input border border-border bg-surface shadow-card">
        {[
          { label: t.mapZoomIn, icon: Plus, delta: 1 },
          { label: t.mapZoomOut, icon: Minus, delta: -1 },
        ].map(({ label, icon: Icon, delta }) => (
          <button
            key={label}
            type="button"
            aria-label={label}
            onClick={() => zoomAt(delta)}
            className="inline-flex size-10 items-center justify-center border-b border-border hover:bg-primary-softer"
          >
            <Icon aria-hidden="true" className="size-4" />
          </button>
        ))}
        <button
          type="button"
          aria-label={t.mapRecenter}
          onClick={() => {
            request.current += 1;
            setLoading(false);
            setFailed(false);
            setMoved(null);
            setData(initial);
          }}
          className="inline-flex size-10 items-center justify-center hover:bg-primary-softer"
        >
          <LocateFixed aria-hidden="true" className="size-4" />
        </button>
      </div>

      {(loading || failed) && (
        <p
          role="status"
          className="absolute top-3 right-3 inline-flex max-w-[16rem] items-center gap-1.5 rounded-input border border-border bg-surface/95 px-2.5 py-1.5 text-xs text-muted-foreground shadow-card"
        >
          {loading && <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />}
          {loading ? t.mapLoading : t.mapError}
        </p>
      )}

      <ul className="absolute bottom-3 left-3 flex flex-col gap-1 rounded-input border border-border bg-surface/95 px-3 py-2 text-xs shadow-card">
        {KINDS.map((kind) => (
          <li key={kind} className="flex items-center gap-2">
            <span aria-hidden="true" className={`inline-block rounded-full ${DOT[kind]}`} />
            {t.mapLegend[kind]}
            <span className="ml-auto pl-3 font-medium tabular-nums">
              {data.counts[kind].toLocaleString("fr-FR")}
            </span>
          </li>
        ))}
      </ul>

      <span className="absolute right-1.5 bottom-1 rounded-sm bg-surface/80 px-1 text-[10px] text-muted-foreground">
        {fr.zoneMap.credit}
      </span>
    </div>
  );
}
