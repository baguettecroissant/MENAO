"use client";

import {
  CEILING_FINISHES,
  finishGroups,
  FLOOR_FINISHES,
  formatQuantity,
  parseQuantity,
  proposedFinishes,
  sharedValue,
  WALL_FINISHES,
  type CeilingFinish,
  type FloorFinish,
  type WallFinish,
  withExampleFinishes,
} from "@menao/core";
import { useRouter } from "next/navigation";
import { Fragment, type ReactNode, useActionState, useMemo, useState } from "react";
import { ChevronDown, HelpCircle } from "lucide-react";
import { useTenderPlace } from "@/components/pro/tender-place";
import { Alert, Button, StatusBadge, focusRing, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { createPlanDpgf } from "@/lib/artisan/tender-actions";
import type { TenderRoom } from "@/lib/artisan/tenders";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";

const t = fr.pro.tenders.plan.finishes;

type Draft = { floor: FloorFinish; walls: WallFinish; ceiling: CeilingFinish; tile: string };

/** Notes que le plan écrit pour la pièce (sol, murs, plafond), sans les vides. */
const notesOf = (room: TenderRoom) =>
  [room.floor_note, room.walls_note, room.ceiling_note].filter((n): n is string => !!n);

function initial(room: TenderRoom): Draft {
  const { tileHeightMm, ...finishes } = proposedFinishes({
    ...room,
    tileHeightMm: room.tile_height_mm,
    noted: notesOf(room).length > 0,
  });
  return { ...finishes, tile: formatQuantity(tileHeightMm ?? 2100) };
}

const NAMES = 4;
/** « Séjour, Cuisine, Entrée et 3 autres ». */
function namesOf(rooms: readonly TenderRoom[]) {
  const names = rooms.map((room) => room.name);
  return names.length > NAMES + 1
    ? t.group.names(names.slice(0, NAMES).join(", "), names.length - NAMES)
    : names.join(", ");
}

function areaOf(rooms: readonly TenderRoom[]) {
  const known = rooms.flatMap((room) => room.area_cm2 ?? []);
  if (known.length === 0) return null;
  return `${formatQuantity(Math.round(known.reduce((sum, area) => sum + area, 0) / 10))} m²`;
}

/** Une ligne de choix, pour une pièce ou pour tout un groupe (F-402). */
function Choices({
  label,
  drafts,
  onChange,
  tone,
  nested,
  children,
}: {
  label: (field: string) => string;
  drafts: Draft[];
  onChange: (patch: Partial<Draft>) => void;
  tone: string;
  nested?: boolean;
  /** Nom de la pièce, ou des pièces. */
  children: ReactNode;
}) {
  const floor = sharedValue(drafts.map((d) => d.floor));
  const walls = sharedValue(drafts.map((d) => d.walls));
  const ceiling = sharedValue(drafts.map((d) => d.ceiling));
  const tiled = drafts.filter((d) => d.walls === "faience");
  const select = `${inputClasses} !min-h-10 !w-auto !pr-8 !pl-2.5 @max-3xl:!w-full`;
  // Cadre étroit : une pièce est une fiche, ses choix se lisent sans défiler de côté.
  const caption = "mb-1 block text-xs text-muted-foreground @3xl:hidden";
  const choice = <T extends string>(
    name: string,
    value: T | null,
    options: readonly T[],
    labels: Record<string, string>,
    pick: (value: T) => void,
  ) => (
    <td className="px-2 py-2 @max-3xl:p-0">
      <span aria-hidden="true" className={caption}>
        {name}
      </span>
      <select
        aria-label={label(name)}
        value={value ?? ""}
        onChange={(e) => pick(e.target.value as T)}
        className={select}
      >
        {value === null && (
          <option value="" disabled>
            {t.group.mixed}
          </option>
        )}
        {options.map((option) => (
          <option key={option} value={option}>
            {labels[option]}
          </option>
        ))}
      </select>
    </td>
  );
  return (
    <tr
      className={`border-t border-border @max-3xl:grid @max-3xl:grid-cols-2 @xl:@max-3xl:grid-cols-[1fr_1.35fr_1fr_0.7fr] @max-3xl:gap-x-2.5 @max-3xl:gap-y-2.5 @max-3xl:px-4 @max-3xl:py-4 ${nested ? "bg-background/60" : ""} ${tone}`}
    >
      <td className={`py-2 pr-3 @max-3xl:col-span-full @max-3xl:p-0 ${nested ? "pl-8" : "pl-5"}`}>
        {children}
      </td>
      {choice(t.floor, floor, FLOOR_FINISHES, t.floorOptions, (value) =>
        onChange({ floor: value }),
      )}
      {choice(t.walls, walls, WALL_FINISHES, t.wallOptions, (value) => onChange({ walls: value }))}
      <td
        className={`px-2 py-2 @max-3xl:order-last @max-3xl:p-0 ${tiled.length > 0 ? "" : "@max-3xl:hidden"}`}
      >
        {tiled.length > 0 && (
          <>
            <span aria-hidden="true" className={caption}>
              {t.tileHeight}
            </span>
            <input
              value={sharedValue(tiled.map((d) => d.tile)) ?? ""}
              placeholder={t.group.mixed}
              inputMode="decimal"
              aria-label={label(t.tileHeight)}
              onChange={(e) => onChange({ tile: e.target.value })}
              className={`${inputClasses} !min-h-10 !w-20 px-2.5 text-right tabular-nums @max-3xl:!w-full`}
            />
          </>
        )}
      </td>
      {choice(t.ceiling, ceiling, CEILING_FINISHES, t.ceilingOptions, (value) =>
        onChange({ ceiling: value }),
      )}
    </tr>
  );
}

type NoteState = "read" | "toChoose" | "proposed";
/** D'où vient le choix : la note de l'architecte, citée, ou une proposition de MENAO. */
function Notes({ rooms, state }: { rooms: readonly TenderRoom[]; state: NoteState }) {
  const notes = [...new Set(rooms.flatMap(notesOf))];
  return (
    <tr className={`@max-3xl:block ${state === "read" ? "" : "bg-warning-soft/50"}`}>
      <td className="@max-3xl:hidden" />
      <td colSpan={4} className="px-2 pt-0.5 pb-3 @max-3xl:block @max-3xl:px-4 @max-3xl:pb-4">
        <span className="inline-flex flex-wrap items-center gap-2">
          {state === "proposed" ? (
            <StatusBadge tone="neutral">{t.read.proposed}</StatusBadge>
          ) : (
            <StatusBadge tone="success">{t.read.onPlan}</StatusBadge>
          )}
          {state === "toChoose" && <StatusBadge tone="warning">{t.read.floorToChoose}</StatusBadge>}
          <span className="text-xs text-muted-foreground">
            {notes.map(t.read.quote).join(" · ") || t.read.nothing}
          </span>
        </span>
      </td>
    </tr>
  );
}

/**
 * Revêtements de chaque pièce relevée (F-140, ADR 0292), proposés selon le type de pièce, puis
 * « Créer le DPGF » : les lots et postes de chaque métier sont calculés par MENAO.
 * Revêtements lus sur le plan (F-159 lot 6, ADR 0331, maquette du lot 54) : sous chaque pièce, la
 * pastille dit si le choix est lu sur le plan (note citée) ou proposé par MENAO.
 * Les pièces qui reçoivent la même chose se règlent ensemble (F-402, ADR 0571) ; le détail, pièce
 * par pièce, reste à un clic.
 */
export function PlanFinishes({
  tenderId,
  rooms,
  hasDpgf,
  compareWith,
}: {
  tenderId: string;
  rooms: TenderRoom[];
  hasDpgf: boolean;
  /** DPGF de l'architecte relié à ces plans (F-387) : les choix servent à le contrôler. */
  compareWith?: string;
}) {
  const { example, choices, tenderHref } = useTenderPlace();
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    reachAction(createPlanDpgf),
    initialFormState,
  );
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(rooms.map((r) => [r.id, initial(r)])),
  );
  const [shown, setShown] = useState(rooms);
  if (rooms !== shown) {
    setShown(rooms);
    setDrafts(Object.fromEntries(rooms.map((r) => [r.id, drafts[r.id] ?? initial(r)])));
  }

  const payload = useMemo(
    () =>
      rooms.map((r) => {
        const d = drafts[r.id] ?? initial(r);
        const tile = d.walls === "faience" ? parseQuantity(d.tile) : null;
        return {
          id: r.id,
          floor: d.floor,
          walls: d.walls,
          ceiling: d.ceiling,
          tileHeightMm: tile,
        };
      }),
    [rooms, drafts],
  );
  const invalid = payload.some(
    (p) =>
      p.walls === "faience" &&
      (p.tileHeightMm === null || p.tileHeightMm < 100 || p.tileHeightMm > 4000),
  );
  const set = (id: string, patch: Partial<Draft>) =>
    setDrafts((all) => ({ ...all, [id]: { ...(all[id] as Draft), ...patch } }));
  // Pastilles « Lu sur le plan » : seulement quand au moins une pièce porte une note.
  const withNotes = rooms.some((r) => notesOf(r).length > 0);
  const draftOf = (room: TenderRoom) => drafts[room.id] ?? initial(room);
  const stateOf = (room: TenderRoom) => {
    const d = draftOf(room);
    if (notesOf(room).length === 0) return "proposed" as const;
    return !room.floor_note && d.floor === "aucun" ? ("toChoose" as const) : ("read" as const);
  };
  const states = rooms.map(stateOf);
  const toneOf = (room: TenderRoom) =>
    withNotes && stateOf(room) !== "read" ? "bg-warning-soft/50" : "";
  // Groupes d'après ce qui était proposé : changer un choix ne déplace rien sous le doigt.
  const groups = useMemo(
    () =>
      finishGroups(
        rooms.map((room) => {
          const { tile, ...finishes } = initial(room);
          const noted = notesOf(room).length > 0;
          return {
            id: room.id,
            finishes: { ...finishes, tileHeightMm: parseQuantity(tile) },
            state: !noted
              ? "proposed"
              : !room.floor_note && finishes.floor === "aucun"
                ? "toChoose"
                : "read",
          };
        }),
        "toChoose",
      ),
    [rooms],
  );
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const toggle = (key: string) =>
    setOpened((all) => {
      const next = new Set(all);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const count = (state: (typeof states)[number]) => states.filter((x) => x === state).length;

  return (
    <form
      action={(formData) => {
        // Exemple (ADR 0588) : le DPGF est recalculé d'après l'adresse, sans rien enregistrer.
        if (example) {
          router.push(tenderHref(tenderId, "dpgf", withExampleFinishes(choices, payload)));
          return;
        }
        formData.set("tenderId", tenderId);
        formData.set("finishes", JSON.stringify(payload));
        if (compareWith) formData.set("compareWith", compareWith);
        formAction(formData);
      }}
      className="flex flex-col gap-4"
    >
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <section className="@container overflow-hidden rounded-card border border-border bg-surface shadow-card">
        <div className="flex flex-col gap-1 px-5 py-4">
          <h2 className="text-lg font-semibold">{t.title}</h2>
          <p className="text-sm text-muted-foreground">
            {withNotes
              ? t.read.counts(count("read"), count("toChoose"), count("proposed"))
              : t.lead}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table
            aria-label={t.label}
            className="w-full border-collapse text-sm @max-3xl:block @3xl:min-w-[44rem]"
          >
            <thead className="@max-3xl:hidden bg-background text-left text-xs font-semibold text-muted-foreground">
              <tr>
                <th className="py-2.5 pr-3 pl-5">{fr.pro.tenders.plan.columns.name}</th>
                <th className="px-2 py-2.5">{t.floor}</th>
                <th className="px-2 py-2.5">{t.walls}</th>
                <th className="px-2 py-2.5">{t.tileHeight}</th>
                <th className="px-2 py-2.5">{t.ceiling}</th>
              </tr>
            </thead>
            {groups.map((ids) => {
              const members = ids.flatMap((id) => rooms.find((r) => r.id === id) ?? []);
              const [only] = members;
              if (!only) return null;
              const key = ids.join();
              const alone = members.length === 1;
              const open = opened.has(key);
              return (
                <Fragment key={key}>
                  {!alone && (
                    <tbody className="@max-3xl:block">
                      <Choices
                        label={(field) => t.group.fieldOf(field, namesOf(members))}
                        drafts={members.map(draftOf)}
                        onChange={(patch) => ids.forEach((id) => set(id, patch))}
                        tone={toneOf(only)}
                      >
                        <span className="flex max-w-sm flex-col items-start gap-0.5">
                          <span className="font-semibold">{namesOf(members)}</span>
                          <button
                            type="button"
                            aria-expanded={open}
                            onClick={() => toggle(key)}
                            className={`inline-flex min-h-8 items-center gap-1 rounded-md text-xs font-semibold text-primary-strong hover:underline ${focusRing}`}
                          >
                            {t.group.detail(members.length, areaOf(members))}
                            <ChevronDown
                              aria-hidden="true"
                              className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`}
                            />
                          </button>
                        </span>
                      </Choices>
                      {withNotes && !open && <Notes rooms={members} state={stateOf(only)} />}
                    </tbody>
                  )}
                  {/* Détail replié : toujours là, pour l'envoi et pour un lecteur d'écran qui l'ouvre. */}
                  <tbody hidden={!alone && !open} className={alone || open ? "@max-3xl:block" : ""}>
                    {members.map((room) => (
                      <Fragment key={room.id}>
                        <Choices
                          label={(field) => fr.pro.tenders.plan.fieldOf(field, room.name)}
                          drafts={[draftOf(room)]}
                          onChange={(patch) => set(room.id, patch)}
                          tone={toneOf(room)}
                          nested={!alone}
                        >
                          <span className="flex flex-col @max-3xl:flex-row @max-3xl:items-baseline @max-3xl:justify-between @max-3xl:gap-3">
                            <span className={alone ? "font-semibold" : "font-medium"}>
                              {room.name}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {[room.level, areaOf([room])].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                        </Choices>
                        {withNotes && <Notes rooms={[room]} state={stateOf(room)} />}
                      </Fragment>
                    ))}
                  </tbody>
                </Fragment>
              );
            })}
          </table>
        </div>
      </section>
      <div className="flex flex-col items-end gap-2">
        {invalid && <p className="text-sm text-danger">{t.invalid}</p>}
        {hasDpgf && !compareWith && (
          <p className="text-sm text-muted-foreground">{t.recreateWarning}</p>
        )}
        <Button type="submit" disabled={pending || invalid} block={false}>
          {compareWith
            ? pending
              ? t.comparing
              : t.compare
            : pending
              ? t.creating
              : hasDpgf
                ? t.recreate
                : t.create}
        </Button>
      </div>
      <details className="group rounded-card border border-border bg-surface shadow-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 font-semibold [&::-webkit-details-marker]:hidden">
          {t.rulesTitle}
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 transition-transform group-open:rotate-180"
          />
        </summary>
        <dl className="grid gap-x-8 gap-y-4 px-5 pb-5 text-sm sm:grid-cols-2 xl:grid-cols-3">
          {[
            ...(withNotes ? t.read.legend : []),
            ...t.rulesByTrade,
            [t.othersTitle, t.othersText] as const,
          ].map(([name, text]) => (
            <div key={name} className="flex flex-col gap-0.5">
              <dt className="font-semibold">{name}</dt>
              <dd className="text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
        <p className="flex items-start gap-2 border-t border-border px-5 py-3.5 text-sm text-muted-foreground">
          <HelpCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {t.rulesNote}
        </p>
      </details>
    </form>
  );
}
