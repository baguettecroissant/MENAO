import { Receipt } from "lucide-react";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.company.vat.banner;

/**
 * « Confirmez votre TVA » (lot 118, F-311, ADR 0502) : en tête d'Argent tant que le régime de TVA
 * n'est pas confirmé, pour le responsable de l'entreprise. Discret et jamais bloquant ; mène au
 * bloc « Ma TVA et mes factures » de « Mon entreprise ».
 */
export function VatBanner() {
  return (
    <div
      role="status"
      className="flex flex-col gap-3 rounded-card border border-primary/25 bg-primary-softer px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <Receipt aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-strong" />
        <p className="flex flex-col gap-0.5 text-sm">
          <span className="font-bold text-foreground">{t.title}</span>
          <span className="text-label">{t.text}</span>
        </p>
      </div>
      <ButtonLink
        href={"/pro/entreprise#tva" as AnyRoute}
        size="sm"
        className="shrink-0 self-start sm:self-center"
      >
        {t.action}
      </ButtonLink>
    </div>
  );
}
