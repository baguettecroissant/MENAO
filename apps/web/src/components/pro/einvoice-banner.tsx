import { Plug } from "lucide-react";
import type { Route } from "next";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";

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
      className="flex flex-col gap-3 rounded-card border border-[#c4b5fd] bg-[#f5f3ff] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <Plug aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[#7c3aed]" />
        <p className="flex flex-col gap-0.5 text-sm">
          <span className="font-bold text-foreground">{t.title}</span>
          <span className="text-label">{t.text}</span>
        </p>
      </div>
      <ButtonLink
        href={"/pro/entreprise#facture-electronique" as Route}
        size="sm"
        className="shrink-0 self-start sm:self-center"
      >
        {t.action}
      </ButtonLink>
    </div>
  );
}
