"use client";

import { IMPORT_PILES, type ImportPile } from "@menao/core";
import { ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { reprise } from "@/i18n/reprise";
import type { DataImport } from "@/lib/artisan/data-import";
import type { TakeProgress } from "@/lib/artisan/data-import-take";
import { CancelDrawer } from "./cancel-drawer";
import { Good, Obj, PILE_OBJECTS, useImport } from "./import-kit";

const t = reprise.done;
const PLACES: Record<ImportPile, Route> = {
  clients: "/pro/clients",
  prix: "/pro/bibliotheque" as Route,
  devis: "/pro/devis",
  factures: "/pro/factures?avant=1" as Route,
};

/** « Vous êtes chez vous. » : ce qui est rangé, et ce qui reste. */
export function DoneStep() {
  const { state, model, go, refused } = useImport();
  const [undoing, setUndoing] = useState<DataImport | null>(null);
  const last = state.current ?? state.past[0] ?? null;
  if (!last) return null;
  const open = state.current !== null;
  const left: Record<ImportPile, number> = {
    clients: open ? model.clients.toFix.length : 0,
    prix: open && !model.prix.ok ? model.prix.count : 0,
    devis: open ? model.devis.toRead.length : 0,
    factures: 0,
  };
  const { counts } = last;
  const taken: Record<ImportPile, number> = {
    clients: (counts.clients ?? 0) + (counts.completes ?? 0),
    prix: (counts.prix ?? 0) + (counts.prix_maj ?? 0),
    devis: counts.devis ?? 0,
    factures: counts.factures ?? 0,
  };
  const unfinished = IMPORT_PILES.some((k) => left[k] > 0);
  return (
    <div className="page">
      <div className="solo">
        <Obj name="cocarde" className="hero" />
        <h1>{t.title}</h1>
        {refused.map((r) => (
          <p key={r.fileId} className="alert">
            {t.refused(r.title ?? reprise.quotes.untitled(null), r.why)}
          </p>
        ))}
        <div className="card">
          {IMPORT_PILES.filter((k) => taken[k] || left[k]).map((k) => (
            <Link key={k} className="row" href={PLACES[k]}>
              <Obj name={PILE_OBJECTS[k]} />
              <span className="t">
                <b>{taken[k] > 0 ? t.found[k](taken[k]) : reprise.taking.steps[k]}</b>
                {left[k] > 0 && <span>{t.left(left[k])}</span>}
              </span>
              <ChevronRight aria-hidden="true" size={20} />
            </Link>
          ))}
        </div>
        {unfinished && (
          <button type="button" className="btn w big full" onClick={() => go("verifier")}>
            {t.finish}
          </button>
        )}
        <Link className="btn p big full" href="/pro/clients">
          {t.clients}
        </Link>
        <button type="button" className="link" onClick={() => setUndoing(last)}>
          {t.undo}
        </button>
      </div>
      <CancelDrawer target={undoing} onClose={() => setUndoing(null)} />
    </div>
  );
}

/** Pendant que tout se range : chaque pile à son tour. */
export function Taking({ piles, now }: { piles: readonly ImportPile[]; now: TakeProgress | null }) {
  const s = reprise.taking;
  const at = now ? piles.indexOf(now.pile) : -1;
  return (
    <div className="page">
      <div className="solo" role="status">
        <Obj name="carton" className="hero" />
        <h1>{s.title}</h1>
        <ul className="card takes">
          {piles.map((pile, i) => (
            <li key={pile} className="row" data-on={i <= at || undefined}>
              <Obj name={PILE_OBJECTS[pile]} />
              <span className="t">
                <b>{s.steps[pile]}</b>
                {i === at && now && now.total > 1 && <span>{s.part(now.done, now.total)}</span>}
              </span>
              {i < at && <Good>{reprise.clients.done}</Good>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
