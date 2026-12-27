"use client";

import {
  contourText,
  formatPlanMeasure,
  measureMark,
  planNameKey,
  type PlanMarkKind,
  type PlanMarkMeasure,
  type PlanPoint,
  type PlanTrace,
  type SavedMark,
} from "@menao/core";
import {
  CheckCircle2,
  HelpCircle,
  Layers,
  Pencil,
  Plus,
  Ruler,
  Spline,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  CalibrateCard,
  imageOf,
  PlanBoard,
  usePlanBoard,
  type BoardMark,
  type BoardTool,
} from "@/components/pro/plan-board";
import type { PlanFileLink, PlanPageNames } from "@/components/pro/plan-viewer";
import { useTenderAction, useTenderPlace } from "@/components/pro/tender-place";
import { Alert, Button, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { addPlanMeasures } from "@/lib/artisan/tender-actions";

const t = fr.pro.tenders.plan.measure;

const TOOLS: { tool: BoardTool; icon: LucideIcon }[] = [
  { tool: "echelle", icon: Ruler },
  { tool: "surface", icon: Layers },
  { tool: "longueur", icon: Spline },
  { tool: "comptage", icon: Plus },
  { tool: "contour", icon: Pencil },
];

type Measure = {
  key: string;
  kind: PlanMarkKind;
  name: string;
  /** Image mesurée (fichier × 1 000 + page), puis fichier déposé et page, à partir de 1. */
  image: number;
  file: number;
  page: number;
  points: PlanPoint[];
  roomId: string | null;
  trade: string;
  measure: PlanMarkMeasure;
};

/** Mesure en clair : « 14,62 m² · périmètre 15,40 ml », « 2,69 ml », « 6 u ». */
function label(m: PlanMarkMeasure): string {
  if (m.kind === "surface") {
    return t.live.surface(
      formatPlanMeasure(Math.round(m.areaCm2 / 10)),
      formatPlanMeasure(m.perimeterMm),
    );
  }
  return m.kind === "longueur"
    ? t.live.longueur(formatPlanMeasure(m.lengthMm))
    : t.live.comptage(m.count);
}

/** Même mesure, sans le périmètre : une ligne de liste. */
const short = (m: PlanMarkMeasure) =>
  m.kind === "surface" ? `${formatPlanMeasure(Math.round(m.areaCm2 / 10))} m²` : label(m);

/**
 * Métré à la main sur le plan (F-159 lot 3, ADR 0327), maquette du lot 53 (planche 2) : la photo du
 * plan avec ses outils (caler l'échelle, surface, longueur, compter, corriger un contour), les
 * mesures prises à droite, puis « Ajouter au relevé ». Les calculs sont ceux de packages/core ;
 * l'échelle vient du tracé de MENAO, ou de deux clics sur une cote connue.
 */
export function PlanMeasure({
  tenderId,
  files,
  traces,
  rooms,
  trades,
  saved,
  names,
}: {
  tenderId: string;
  /** Plans déposés, avec leur lien signé ; seules les photos se mesurent. */
  files: PlanFileLink[];
  traces: PlanTrace[];
  rooms: { id: string; name: string }[];
  trades: { code: string; label: string }[];
  /** Mesures à la main déjà au relevé (F-399). */
  saved: SavedMark[];
  names: PlanPageNames;
}) {
  const { tenderHref } = useTenderPlace();
  const [state, formAction, pending] = useTenderAction(addPlanMeasures);
  const board = usePlanBoard({ files, traces, saved, names, initialTool: "surface" });
  const [draft, setDraft] = useState<{
    kind: PlanMarkKind;
    points: PlanPoint[];
    name: string;
    roomId: string;
    trade: string;
  } | null>(null);
  const [measures, setMeasures] = useState<Measure[]>([]);
  const [count, setCount] = useState(0);
  const [shown, setShown] = useState<string | null>(null);

  const { file, current } = board;

  function finish(
    kind: PlanMarkKind,
    points: PlanPoint[],
    editing: { roomId: string | null; name: string } | null,
  ) {
    setDraft({
      kind,
      points,
      name: editing?.name ?? (kind === "surface" ? "" : (t.defaults[kind] ?? "")),
      roomId: editing?.roomId ?? "",
      trade: "",
    });
  }

  /** Corriger un contour, tracé par MENAO ou à la main : il devient un tracé à retoucher. */
  function pick(name: string, contour: PlanPoint[]) {
    const room = rooms.find((r) => planNameKey(r.name) === planNameKey(name));
    board.setEditing({ roomId: room?.id ?? null, name: room?.name ?? name });
    board.setPoints(contour);
  }

  function addDraft() {
    if (!draft) return;
    const measure = measureMark(draft.kind, draft.points, board.mmPerPx);
    const room = rooms.find((r) => r.id === draft.roomId);
    const name = (room?.name ?? draft.name).trim();
    if (!measure || !name) return;
    setMeasures((list) => [
      ...list,
      {
        key: `mesure-${count}`,
        kind: draft.kind,
        name,
        image: current,
        file: file?.file ?? 1,
        page: file?.page ?? 1,
        points: draft.points,
        roomId: room?.id ?? null,
        trade: draft.trade,
        measure,
      },
    ]);
    setCount((n) => n + 1);
    setDraft(null);
  }

  function submit(formData: FormData) {
    formData.set("tenderId", tenderId);
    formData.set(
      "measures",
      JSON.stringify(
        measures.map((m) => ({
          kind: m.kind,
          name: m.name,
          file: m.file,
          page: m.page,
          points: contourText(m.points),
          ...(m.measure.kind === "surface"
            ? { roomId: m.roomId, areaCm2: m.measure.areaCm2, perimeterMm: m.measure.perimeterMm }
            : {
                trade: m.trade || null,
                quantityMilli:
                  m.measure.kind === "longueur" ? m.measure.lengthMm : m.measure.count * 1000,
              }),
        })),
      ),
    );
    formAction(formData);
  }

  const back = tenderHref(tenderId, "releve");
  if (!file) {
    return (
      <div className="flex max-w-xl flex-col gap-4">
        <Alert tone="info">{t.noImage}</Alert>
        <Link href={back} className="self-start text-sm font-semibold text-primary-strong">
          ← {t.back}
        </Link>
      </div>
    );
  }

  // Une pièce retracée cache son contour d'avant, celui de MENAO comme celui tracé à la main.
  const redone = new Set(measures.flatMap((m) => m.roomId ?? []));
  const before = saved.filter((m) => !m.roomId || !redone.has(m.roomId));
  const byHand = new Set(before.flatMap((m) => (m.kind === "surface" ? planNameKey(m.name) : [])));
  const drawn: BoardMark[] = [
    ...before.flatMap((m) =>
      imageOf(m) === current && !(board.editing && m.roomId === board.editing.roomId)
        ? [{ key: m.key, kind: m.kind, name: m.name, points: m.points, saved: true as const }]
        : [],
    ),
    ...measures.filter((m) => m.image === current),
  ];
  const side = "flex w-full flex-col gap-4 @4xl:w-[22rem] @4xl:shrink-0";
  const card = "flex flex-col gap-3 rounded-card border border-border bg-surface p-5 shadow-card";
  const field = `${inputClasses} !min-h-10 w-full px-2.5 text-sm`;
  const caption = "flex flex-col gap-1 text-xs font-semibold text-muted-foreground";

  return (
    <form action={submit} className="@container flex flex-col gap-4">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.success && <Alert tone="info">{state.success}</Alert>}
      <Link
        href={back}
        className="self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        ← {t.back}
      </Link>
      <div className="flex flex-col items-start gap-5 @4xl:flex-row">
        <PlanBoard
          board={board}
          tools={TOOLS}
          drawn={drawn}
          shown={shown}
          hidden={byHand}
          blocked={draft !== null}
          label={label}
          hint={t.hints[board.tool]}
          onFinish={finish}
          onPick={pick}
          onShow={() => setDraft(null)}
          fit
        />

        <aside className={side}>
          <CalibrateCard board={board} next="surface" className={card} />
          {draft && (
            <section className={card}>
              <h2 className="text-lg font-semibold">{t.pendingTitle}</h2>
              <p className="text-sm font-semibold">
                {(() => {
                  const m = measureMark(draft.kind, draft.points, board.mmPerPx);
                  return m ? label(m) : "";
                })()}
              </p>
              {draft.kind === "surface" && (
                <label className={caption}>
                  {t.room}
                  <select
                    value={draft.roomId}
                    onChange={(event) => setDraft({ ...draft, roomId: event.target.value })}
                    className={`${field} text-foreground`}
                  >
                    <option value="">{t.newRoom}</option>
                    {rooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        {room.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {(draft.kind !== "surface" || !draft.roomId) && (
                <label className={caption}>
                  {t.name}
                  <input
                    value={draft.name}
                    maxLength={draft.kind === "surface" ? 80 : 120}
                    autoFocus
                    onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                    className={`${field} text-foreground`}
                  />
                </label>
              )}
              {draft.kind !== "surface" && (
                <label className={caption}>
                  {t.trade}
                  <select
                    value={draft.trade}
                    onChange={(event) => setDraft({ ...draft, trade: event.target.value })}
                    className={`${field} text-foreground`}
                  >
                    <option value="">{t.noTrade}</option>
                    {trades.map((trade) => (
                      <option key={trade.code} value={trade.code}>
                        {trade.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="flex gap-2">
                <Button
                  type="button"
                  onClick={addDraft}
                  disabled={!draft.roomId && !draft.name.trim()}
                >
                  {t.add}
                </Button>
                <Button type="button" variant="secondary" onClick={() => setDraft(null)}>
                  {t.cancel}
                </Button>
              </div>
            </section>
          )}
          <section className={card}>
            <h2 className="text-lg font-semibold">{t.listTitle}</h2>
            {measures.length === 0 ? (
              before.length === 0 && <p className="text-sm text-muted-foreground">{t.listEmpty}</p>
            ) : (
              <ul className="flex flex-col">
                {measures.map((m) => (
                  <li key={m.key} className="flex items-center gap-3 border-t border-border py-2.5">
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <b className="truncate text-sm">{m.name}</b>
                      <span className="text-xs text-muted-foreground">
                        {[t.kinds[m.kind], trades.find((x) => x.code === m.trade)?.label]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <b className="text-sm whitespace-nowrap tabular-nums">{short(m.measure)}</b>
                    <button
                      type="button"
                      aria-label={t.remove(m.name)}
                      onClick={() => setMeasures((list) => list.filter((x) => x.key !== m.key))}
                      className="rounded-full p-1.5 text-muted-foreground hover:bg-background hover:text-foreground"
                    >
                      <X aria-hidden="true" className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {before.length > 0 && (
              <div className="flex flex-col gap-1">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-success">
                  <CheckCircle2 aria-hidden="true" className="size-4" />
                  {t.savedTitle}
                </p>
                <ul className="-mx-2 flex max-h-72 flex-col overflow-y-auto">
                  {before.map((m) => (
                    <li key={m.key}>
                      <button
                        type="button"
                        aria-label={t.showSaved(m.name)}
                        aria-pressed={shown === m.key}
                        onClick={() => {
                          const image = imageOf(m);
                          if (image !== current) {
                            board.show(image);
                            setDraft(null);
                          }
                          setShown(shown === m.key ? null : m.key);
                        }}
                        className="flex w-full items-center gap-3 rounded-input px-2 py-2 text-left hover:bg-background aria-pressed:bg-primary-soft"
                      >
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <b className="truncate text-sm">{m.name}</b>
                          <span className="text-xs text-muted-foreground">
                            {[t.kinds[m.kind], trades.find((x) => x.code === m.tradeCode)?.label]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                        {m.measure && (
                          <b className="text-sm whitespace-nowrap">{short(m.measure)}</b>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <HelpCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {t.listNote}
            </p>
          </section>
          <section className={card}>
            <h2 className="text-lg font-semibold">{t.doneTitle}</h2>
            <p className="text-sm text-muted-foreground">{t.doneText}</p>
            <Button type="submit" disabled={pending || measures.length === 0}>
              {pending ? t.submitting : t.submit}
            </Button>
          </section>
        </aside>
      </div>
    </form>
  );
}
