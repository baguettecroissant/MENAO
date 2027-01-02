"use client";

import { IMPORT_PILES, type ImportPile } from "@menao/core";
import { reprise } from "@/i18n/reprise";
import type { ImportModel } from "@/lib/artisan/data-import";
import { Foot, Good, Head, Obj, PILE_OBJECTS, useImport } from "./import-kit";

const t = reprise.piles;

/** Où en est une pile : ce qu'il reste à faire, ou « Tout est bon ». */
function status(model: ImportModel, pile: ImportPile): string {
  const { clients, prix, devis } = model;
  if (pile === "clients")
    return clients.unnamed
      ? t.toCheckColumns
      : clients.toFix.length
        ? t.toComplete(clients.toFix.length)
        : t.allGood;
  if (pile === "prix")
    return prix.incomplete ? t.toCheckColumns : prix.ok ? t.allGood : t.alreadyHere(prix.conflicts);
  if (pile === "devis")
    return devis.toRead.length
      ? t.toRead(devis.toRead.length)
      : devis.count === 0
        ? t.old(devis.old.length)
        : t.allRead;
  return t.filed;
}

/** « Tout est rangé. Jetez un œil. » : les quatre piles. */
export function PilesStep() {
  const { model, go, take } = useImport();
  const shown = IMPORT_PILES.filter(
    (k) =>
      model.piles[k].count > 0 ||
      (k === "clients" && model.clients.unnamed) ||
      (k === "prix" && model.prix.incomplete) ||
      (k === "devis" && model.devis.old.length > 0),
  );
  const first = model.todo[0];
  return (
    <div className="page">
      <Head
        title={shown.length ? t.title : t.empty}
        back={{ label: t.back, onClick: () => go("sortir") }}
      />
      <div className="piles" data-n={shown.length}>
        {shown.map((pile) => {
          const { count, ok } = model.piles[pile];
          const line = status(model, pile);
          return (
            <button key={pile} type="button" className="card pile" onClick={() => go(pile)}>
              <Obj name={PILE_OBJECTS[pile]} className="pileo" />
              <span className="num">{count.toLocaleString("fr-FR")}</span>
              <b>{t.names[pile](count)}</b>
              {ok ? <Good>{line}</Good> : <span className="tag o">{line}</span>}
            </button>
          );
        })}
      </div>
      {first ? (
        <>
          <Foot label={t.first[first]} onClick={() => go(first)} />
          {model.ready > 0 && (
            <button type="button" className="link" onClick={take}>
              {t.takeReady}
            </button>
          )}
        </>
      ) : (
        shown.length > 0 && <Foot label={t.takeAll} onClick={take} disabled={model.ready === 0} />
      )}
    </div>
  );
}
