import { tenderDaysLeft, TENDER_DUE_URGENT_DAYS } from "@menao/core";
import Link from "next/link";
import type { ReactNode } from "react";
import { tenderTone } from "@/components/pro/tender-tones";
import { fr } from "@/i18n/fr";
import { formatDay } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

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
    // Téléphone : les actions sur la ligne du retour, le contenu commence plus haut (F-403).
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-4 sm:items-end sm:gap-y-6">
      <Link
        href={backHref as AnyRoute}
        className="justify-self-start text-sm font-semibold text-muted-foreground hover:text-foreground sm:col-span-2"
      >
        ← {t.back}
      </Link>
      <div className="flex min-w-0 flex-col gap-2 max-sm:col-span-2 max-sm:row-start-2">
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
            // Les étapes du parcours le disent déjà sur un écran étroit.
            <span
              className={`rounded-chip bg-surface px-2.5 py-1 text-xs font-bold text-label ring-1 ring-border ${sourceKind === "plan" ? "max-sm:hidden" : ""}`}
            >
              {b.source[sourceKind]}
            </span>
          )}
          {badge}
        </span>
      </div>
      {actions && (
        <span className="flex items-center gap-2 max-sm:col-start-2 max-sm:row-start-1 sm:gap-2.5">
          {actions}
        </span>
      )}
    </div>
  );
}
