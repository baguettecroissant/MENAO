"use client";

import { reprise } from "@/i18n/reprise";
import type { InvoiceItem } from "@/lib/artisan/data-import";
import { formatDay } from "@/lib/format";
import { money } from "../quote-ui";

const t = reprise.invoices;

/** Un fichier de la reprise, ou une facture rangée, ouvert dans un nouvel onglet. */
export const importedFileHref = (id: string) => `/pro/reprise/fichier/${id}`;

/** Anciennes factures en PDF, comme dans la maquette : client, objet, numéro et date. */
export function ArchivedRows({ invoices }: { invoices: readonly InvoiceItem[] }) {
  return invoices.map((f) => {
    const number = f.numero ?? t.untitled;
    return (
      <a
        key={f.fileId}
        className="row"
        href={importedFileHref(f.fileId)}
        target="_blank"
        rel="noreferrer"
        aria-label={t.open(number)}
      >
        <span className="pdf">PDF</span>
        <span className="t">
          <b>{f.clientName ?? number}</b>
          {f.title && <span>{f.title}</span>}
          <span>
            {[
              f.kind === "avoir" && t.credit,
              f.clientName && number,
              f.issuedOn && formatDay(f.issuedOn),
            ]
              .filter(Boolean)
              .join(", ")}
          </span>
        </span>
        {f.totalCents !== null && <b className="am">{money(f.totalCents)}</b>}
      </a>
    );
  });
}
