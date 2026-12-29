"use client";

import { agentTypography, type AgentTable } from "@menao/core";
import { ChevronDown } from "lucide-react";
import { Fragment, useState } from "react";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";

const t = fr.pro.agent.card.table;

/** Au-delà, la carte se déplie : la discussion reste lisible au téléphone. */
const SHOWN = 4;

function Row({ row }: { row: AgentTable["lignes"][number] }) {
  const notes = [
    row.prix ? t.unit(row.quantite, row.prix) : row.quantite,
    row.option && t.option,
    row.source && t.source(row.source),
  ].filter(Boolean);
  return (
    <li className="flex items-baseline gap-3 py-2">
      <div className="min-w-0 flex-1">
        <p className={`font-medium break-words ${row.moins ? "text-muted-foreground" : ""}`}>
          {agentTypography(row.nom)}
        </p>
        <p className="text-[0.8125rem] text-muted-foreground">
          {agentTypography(notes.join(" · "))}
        </p>
        {row.a_verifier && <p className="text-[0.8125rem] font-medium text-warning">{t.toCheck}</p>}
      </div>
      <p
        className={`shrink-0 whitespace-nowrap tabular-nums ${row.total ? "font-semibold" : "text-[0.8125rem] font-semibold text-warning"}`}
      >
        {row.total ? `${row.moins ? "- " : ""}${row.total}` : t.toPrice}
      </p>
    </li>
  );
}

/** Devis, facture ou avenant écrit par Manon (F-458, ADR 0620), ligne par ligne, avec ses totaux. */
export function AgentQuoteTable({ table }: { table: AgentTable }) {
  const { lignes, reste, totaux } = table;
  const [open, setOpen] = useState(lignes.length <= SHOWN + 1);
  const rows = open ? lignes : lignes.slice(0, SHOWN);
  return (
    <div className="flex flex-col rounded-[0.875rem] border border-border bg-background px-3.5 text-sm">
      <ul className="divide-y divide-border">
        {rows.map((row, at) => (
          <Fragment key={at}>
            {row.partie && row.partie !== rows[at - 1]?.partie && (
              <li className="pt-2.5 pb-1 text-[0.8125rem] font-semibold text-muted-foreground">
                {agentTypography(row.partie)}
              </li>
            )}
            <Row row={row} />
          </Fragment>
        ))}
      </ul>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`-mx-1 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-pill border-t border-border font-semibold text-primary-strong ${focusRing}`}
        >
          {t.more(lignes.length + reste)}
          <ChevronDown aria-hidden="true" className="size-4" />
        </button>
      )}
      {open && reste > 0 && (
        <p className="border-t border-border py-2 text-muted-foreground">{t.rest(reste)}</p>
      )}
      {totaux.length > 0 && (
        <dl className="flex flex-col gap-0.5 border-t border-border py-2.5">
          {totaux.map(({ nom, valeur, fort }) => (
            <div
              key={nom}
              className={`flex items-baseline justify-between gap-3 ${fort ? "text-[0.9375rem] font-bold" : "text-muted-foreground"}`}
            >
              <dt>{agentTypography(nom)}</dt>
              <dd className="whitespace-nowrap tabular-nums">{valeur}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
