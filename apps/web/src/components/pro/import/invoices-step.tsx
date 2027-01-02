"use client";

import { useState } from "react";
import { reprise } from "@/i18n/reprise";
import { ArchivedRows } from "./archived-invoices";
import { Foot, Head, nextAfter, Obj, useImport } from "./import-kit";

const t = reprise.invoices;
const SHOWN = 12;

/** « Vos anciennes factures » : par année, sans toucher à leurs numéros. */
export function InvoicesStep() {
  const { model, go } = useImport();
  const { items, years } = model.factures;
  const [year, setYear] = useState<number | null | undefined>(years[0]?.year);
  const [all, setAll] = useState(false);
  const label = (y: number | null) => (y === null ? t.undated : String(y));
  const mine = items.filter((f) => (f.issuedOn ? Number(f.issuedOn.slice(0, 4)) : null) === year);
  const shown = all ? mine : mine.slice(0, SHOWN);
  return (
    <div className="page">
      <Head
        title={t.title}
        lead={t.lead}
        back={{ label: reprise.piles.all, onClick: () => go("verifier") }}
      />
      <div className="years">
        {years.map((y) => (
          <button
            key={label(y.year)}
            type="button"
            className="card year"
            aria-pressed={year === y.year}
            onClick={() => {
              setYear(year === y.year ? undefined : y.year);
              setAll(false);
            }}
          >
            <Obj name="chemise" />
            <b>{label(y.year)}</b>
            <span>{t.count(y.count)}</span>
          </button>
        ))}
      </div>
      {year !== undefined && mine.length > 0 && (
        <section className="card">
          <div className="ct">
            <h2>{label(year)}</h2>
          </div>
          <ArchivedRows invoices={shown} />
          {mine.length > shown.length && (
            <button type="button" className="more act" onClick={() => setAll(true)}>
              {t.more(mine.length - shown.length)}
            </button>
          )}
        </section>
      )}
      <Foot label={t.ok} onClick={() => go(nextAfter(model, "factures"))} />
    </div>
  );
}
