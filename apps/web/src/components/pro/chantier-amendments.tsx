"use client";

import { canAmend } from "@menao/core";
import { ChevronRight, FilePlus2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { SheetChip, SheetSection } from "@/components/pro/sheet";
import { Alert, ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { signedEuros } from "@/lib/amendments/view";
import type { ChantierAmendment } from "@/lib/artisan/chantier-view";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.amendment;
const TONES = {
  brouillon: "neutral",
  envoye: "primary",
  signe: "success",
  refuse: "danger",
  annule: "neutral",
} as const;

/**
 * « 2 avenants · refusé, acompte à payer » : ce que la ligne fermée doit dire. Un avenant signé sans
 * suite ne dit rien de plus.
 */
export function amendmentsSummary(amendments: readonly ChantierAmendment[]): string | null {
  if (amendments.length === 0) return null;
  const states = new Set<string>();
  for (const a of amendments) {
    if (a.status === "brouillon" || a.status === "envoye" || a.status === "refuse")
      states.add(t.statuses[a.status]);
    if (a.deposit && a.deposit !== "paye") states.add(t.chips.depositDue);
    if (a.refund) states.add(t.chips.refund);
  }
  return [
    fr.pro.sheet.lines.amendments(amendments.length),
    [...states].join(", ").toLocaleLowerCase("fr"),
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Bloc « Avenants » de la fiche du chantier (lot 112 F1, F-295, maquette P112Avenant) : n°,
 * état, montant TTC signé, acompte demandé et trop-perçu à rembourser (lot 112 F2), et le bouton « Avenant » entre la signature du devis et la réception.
 * Patron et chef d'équipe (le chef ne voit que ses brouillons, par la base).
 */
export function ChantierAmendments({
  chantierId,
  status,
  amendments,
}: {
  chantierId: string;
  status: string;
  amendments: readonly ChantierAmendment[];
}) {
  const search = useSearchParams();
  const open = canAmend(status);
  if (!open && amendments.length === 0) return null;
  const base = `/pro/chantiers/${chantierId}/avenants`;
  return (
    <SheetSection
      id="avenants-title"
      title={t.blockTitle}
      action={
        open ? (
          <ButtonLink href={`${base}/nouveau` as AnyRoute} variant="outline" size="sm">
            <FilePlus2 aria-hidden="true" className="size-4" />
            {t.add}
          </ButtonLink>
        ) : undefined
      }
    >
      {search.get("avenant") === "signe" && <Alert tone="info">{t.signedReturn}</Alert>}
      {amendments.length > 0 && (
        <ul className="flex flex-col">
          {amendments.map((a) => (
            <li key={a.id} className="border-t border-border first:border-t-0">
              <Link
                href={`${base}/${a.id}` as AnyRoute}
                className="flex min-h-touch items-center gap-3 py-2.5 text-sm hover:text-primary-strong"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="font-semibold">
                    {a.number ? t.numbered(a.number) : t.draftName}
                  </span>
                  <span className="flex flex-wrap gap-1.5">
                    <SheetChip tone={TONES[a.status]}>{t.statuses[a.status]}</SheetChip>
                    {a.deposit && (
                      <SheetChip tone={a.deposit === "paye" ? "success" : "warning"}>
                        {a.deposit === "paye" ? t.chips.depositPaid : t.chips.depositDue}
                      </SheetChip>
                    )}
                    {a.refund && <SheetChip tone="warning">{t.chips.refund}</SheetChip>}
                  </span>
                </span>
                <span className="font-semibold whitespace-nowrap tabular-nums">
                  {signedEuros(a.total_ttc_cents)}
                </span>
                <ChevronRight aria-hidden="true" className="size-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SheetSection>
  );
}
