import { tenderDaysLeft, TENDER_DUE_URGENT_DAYS } from "@menao/core";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { tenderTone } from "@/components/pro/tender-tones";
import { fr } from "@/i18n/fr";
import { formatDay } from "@/lib/format";

const t = fr.pro.tenders;
const b = t.board;

/**
 * En-tête de la fiche d'un appel d'offres (lot 103, F-247, ADR 0445) : maître d'œuvre et remise
 * avec le compte à rebours, nom du projet, état en couleur et origine du DPGF ; à droite, les
 * actions de la page (`actions`).
 */
export function TenderHeader({
  backHref,
  name,
  clientName,
  dueOn,
  status,
  sourceKind,
  badge,
  actions,
  now = new Date(),
}: {
  backHref: string;
  name: string;
  clientName: string | null;
  dueOn: string | null;
  status: string;
  sourceKind: string | null;
  /** Ce qui reste à vérifier, à côté de l'état. */
  badge?: ReactNode;
  actions?: ReactNode;
  now?: Date;
}) {
  const tone = tenderTone(status);
  const days = status === "en_cours" ? tenderDaysLeft(dueOn, now) : null;
  const due = dueOn
    ? [t.dueOn(formatDay(`${dueOn}T12:00:00Z`)), days !== null ? b.dueLeft(days) : null]
        .filter(Boolean)
        .join(", ")
    : null;
  const urgent = days !== null && days <= TENDER_DUE_URGENT_DAYS;
  return (
    <>
      <Link
        href={backHref as Route}
        className="self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        ← {t.back}
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          {(clientName || due) && (
            <p className="text-sm font-semibold text-muted-foreground">
              {clientName}
              {clientName && due && " · "}
              {due && <span className={urgent ? "text-danger" : undefined}>{due}</span>}
            </p>
          )}
          <h1 className="text-[1.75rem] leading-[1.05] sm:text-[2.25rem]">{name}</h1>
          <span className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-chip px-2.5 py-1 text-xs font-bold"
              style={{ color: tone.fg, backgroundColor: tone.bg }}
            >
              <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
              {t.status[status] ?? status}
            </span>
            {sourceKind && b.source[sourceKind] && (
              <span className="rounded-chip bg-surface px-2.5 py-1 text-xs font-bold text-label ring-1 ring-border">
                {b.source[sourceKind]}
              </span>
            )}
            {badge}
          </span>
        </div>
        {actions && <span className="flex flex-wrap items-center gap-2.5">{actions}</span>}
      </div>
    </>
  );
}
