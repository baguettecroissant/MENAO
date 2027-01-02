"use client";

import { IMPORT_PILES, IMPORT_SOURCES, type ImportSource } from "@menao/core";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { GUIDES, reprise } from "@/i18n/reprise";
import type { DataImport } from "@/lib/artisan/data-import";
import { openImport } from "@/lib/artisan/data-import-take";
import { formatDayInline } from "@/lib/format";
import { CancelDrawer } from "./cancel-drawer";
import { Head, Obj, PILE_OBJECTS, useImport } from "./import-kit";

const t = reprise.origin;
const PAST_SHOWN = 3;

/** « D'où venez-vous ? » : le logiciel d'avant, puis ce que MENAO reprend. */
export function OriginStep() {
  const { ctx, state, go, say } = useImport();
  const [pending, setPending] = useState<ImportSource | null>(null);
  const [undoing, setUndoing] = useState<DataImport | null>(null);
  async function choose(source: ImportSource) {
    setPending(source);
    const done = await openImport(ctx, state, source).catch(() => false);
    setPending(null);
    if (done) go("sortir");
    else say(reprise.failed);
  }
  const sourceName = (source: ImportSource) => t.pastSource[source] ?? GUIDES[source].name;
  // Une reprise à finir a déjà rangé quelque chose : elle s'annule aussi d'ici.
  const started = state.current;
  const taken =
    started && IMPORT_PILES.some((p) => started.counts[p]) ? [started, ...state.past] : state.past;
  return (
    <div className="page s-origine">
      <Head title={t.title} lead={t.lead} />
      <div className="two">
        <div
          className="softs"
          role="radiogroup"
          aria-label={t.choices}
          aria-busy={pending !== null}
        >
          {IMPORT_SOURCES.map((source) => (
            <button
              key={source}
              type="button"
              role="radio"
              className="soft"
              aria-checked={(pending ?? state.current?.source) === source}
              disabled={pending !== null}
              onClick={() => void choose(source)}
            >
              <b>{GUIDES[source].name}</b>
              <ChevronRight aria-hidden="true" size={16} />
            </button>
          ))}
        </div>
        <div className="card pic">
          <Obj name="carton" className="box" />
          <ul>
            {IMPORT_PILES.map((pile) => (
              <li key={pile}>
                <Obj name={PILE_OBJECTS[pile]} />
                <b>{reprise.kinds[pile]}</b>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {taken.length > 0 && (
        <section className="card past">
          <div className="ct">
            <h2>{t.past}</h2>
          </div>
          {taken.slice(0, PAST_SHOWN).map((one) => (
            <div key={one.id} className="row">
              <span className="t">
                <b>
                  {IMPORT_PILES.filter((p) => one.counts[p])
                    .map((p) => reprise.done.found[p](one.counts[p] ?? 0))
                    .join(", ") || GUIDES[one.source].name}
                </b>
                <span>{t.pastLine(formatDayInline(one.createdAt), sourceName(one.source))}</span>
              </span>
              <button type="button" className="btn w" onClick={() => setUndoing(one)}>
                {t.undo}
              </button>
            </div>
          ))}
        </section>
      )}
      <CancelDrawer target={undoing} onClose={() => setUndoing(null)} />
    </div>
  );
}
