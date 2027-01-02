"use client";

import { matchesMoneyQuery } from "@menao/core";
import { useState } from "react";
import { MoneySearch } from "@/components/pro/money-search";
import { reprise } from "@/i18n/reprise";
import type { ArchivedInvoice } from "@/lib/artisan/archived-invoices";
import { ArchivedRows } from "./archived-invoices";
import "./import.css";

const t = reprise.before;
const SHOWN = 40;

/** Factures › « Avant MENAO » : les anciennes factures, retrouvées par client, numéro ou montant. */
export function BeforeMenao({ invoices }: { invoices: readonly ArchivedInvoice[] }) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(SHOWN);
  const found = invoices.filter((f) =>
    matchesMoneyQuery(
      {
        texts: [f.client_name, f.numero, f.title],
        amountsCents: f.total_ttc_cents === null ? [] : [f.total_ttc_cents],
      },
      query,
    ),
  );
  const rest = found.length - shown;
  return (
    <div className="rp flex flex-col gap-4">
      <MoneySearch value={query} onChange={setQuery} />
      <section className="card">
        {found.length === 0 && <p className="more">{t.none}</p>}
        <ArchivedRows
          invoices={found.slice(0, shown).map((f) => ({
            fileId: f.id,
            kind: f.kind,
            numero: f.numero,
            clientName: f.client_name,
            title: f.title,
            issuedOn: f.issued_on,
            totalCents: f.total_ttc_cents,
          }))}
        />
        {rest > 0 && (
          <button type="button" className="more act" onClick={() => setShown(shown + 200)}>
            {reprise.invoices.more(rest)}
          </button>
        )}
      </section>
    </div>
  );
}
