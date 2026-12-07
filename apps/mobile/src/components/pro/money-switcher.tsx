import { PillTabs } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";

export const MONEY_VIEWS = [
  "ensemble",
  "devis",
  "factures",
  "depenses",
  "bibliotheque",
  "suivi",
] as const;
export type MoneyView = (typeof MONEY_VIEWS)[number];

/**
 * Onglets « Vue d'ensemble » (lot 101, ADR 0443), « Devis », « Factures », « Dépenses » en tête de
 * l'onglet Argent (ADR 0188), comme sur le site (ADR 0447) : pilules pleine largeur, l'onglet actif
 * en bleu nuit (refonte « Nette », lot 2). Le suivi est sous la vue d'ensemble ; « Mes ouvrages »
 * s'ouvre depuis Devis, qui reste allumé.
 */
export function MoneySwitcher({
  value,
  onChange,
}: {
  value: MoneyView;
  onChange: (value: MoneyView) => void;
}) {
  const options: { value: MoneyView; label: string }[] = [
    { value: "ensemble", label: fr.proLiveMoney.tab },
    { value: "devis", label: fr.tabs.quotes },
    { value: "factures", label: fr.tabs.invoices },
    { value: "depenses", label: fr.tabs.expenses },
  ];
  return (
    <PillTabs
      label={fr.tabs.money}
      options={options}
      value={value === "bibliotheque" ? "devis" : value}
      onChange={onChange}
    />
  );
}
