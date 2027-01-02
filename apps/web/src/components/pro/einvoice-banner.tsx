import { RealObject } from "@/components/objects/objects";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.company.einvoice.banner;

/**
 * « Recevez vos factures fournisseurs dans MENAO » (lot 120, décision 8, ADR 0504) : en tête
 * d'Argent quand la facture électronique est ouverte et que l'entreprise n'est pas reliée, pour le
 * responsable. Sur le modèle du bandeau de la TVA : discret, jamais bloquant ; mène au bloc
 * « Facture électronique » de « Mon entreprise ».
 */
export function EInvoiceBanner() {
  return (
    <div
      role="status"
      className="flex flex-col gap-3 rounded-card border border-border bg-surface px-4 py-3.5 shadow-card sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-center gap-3.5">
        <RealObject name="lettre" className="size-12" />
        <p className="flex flex-col gap-0.5 text-sm">
          <span className="font-bold text-foreground">{t.title}</span>
          <span className="text-label">{t.text}</span>
        </p>
      </div>
      <ButtonLink
        href={"/pro/entreprise#facture-electronique" as AnyRoute}
        size="sm"
        className="shrink-0 self-start sm:self-center"
      >
        {t.action}
      </ButtonLink>
    </div>
  );
}
