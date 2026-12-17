import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ArtisanExpensesScreen } from "@/components/pro/expenses-screen";
import { ArtisanInvoicesScreen } from "@/components/pro/invoices-screen";
import { LibraryScreen } from "@/components/pro/library-screen";
import { MoneyRefunds } from "@/components/pro/amendment-money";
import { MoneyFollowUp } from "@/components/pro/money-follow-up";
import { MoneyRetentions } from "@/components/pro/money-retentions";
import { MoneyTransfers } from "@/components/pro/money-transfers";
import { MONEY_VIEWS, MoneySwitcher, type MoneyView } from "@/components/pro/money-switcher";
import { MoneyEnsembleScreen } from "@/components/pro/money-ensemble-screen";
import { ArtisanQuotesScreen } from "@/components/pro/quotes-screen";
import { VatBanner } from "@/components/pro/vat-banner";
import { useExamplesActive } from "@/lib/examples";
import { loadVatPending } from "@/lib/my-company";
import { loadMoneyOverview } from "@/lib/pro-quotes";
import { useTeamPosition } from "@/lib/team";
import { useFocusData } from "@/lib/use-focus-data";
import { withTeamPermission } from "@/components/team-gate";

/** Vue demandée ; l'ancien « Suivi » est sous la vue d'ensemble depuis l'ADR 0447. */
const asView = (value: string | undefined): MoneyView => {
  const view = MONEY_VIEWS.find((v) => v === value) ?? "ensemble";
  return view === "suivi" ? "ensemble" : view;
};

/**
 * Onglet « Argent » de l'artisan (ADR 0188), comme la rubrique du site (ADR 0447) : Vue d'ensemble
 * (lot 101, ADR 0443), Devis, Factures, Dépenses. Sous la vue d'ensemble, le suivi (à encaisser,
 * relances) si la formule comprend l'agent comptable avancé (ADR 0237) ; « Mes ouvrages » (ADR 0293)
 * s'ouvre depuis Devis. `?vue=factures`, `?vue=depenses` ou `?vue=bibliotheque` ouvre directement
 * la vue voulue ; `?vue=suivi` mène à la vue d'ensemble.
 */
function MoneyTab() {
  const { vue } = useLocalSearchParams<{ vue?: string }>();
  const [view, setView] = useState<MoneyView>(asView(vue));
  const [overview, reloadOverview] = useFocusData(loadMoneyOverview, undefined, "tab:suivi");
  const examples = useExamplesActive();
  // « Confirmez votre TVA » (lot 118, ADR 0502) : responsable seulement, jusqu'à la réponse.
  const position = useTeamPosition();
  const [vatPending, reloadVat] = useFocusData(loadVatPending, undefined, "tab:tva");
  // Nouveau lien vers l'onglet : la vue demandée remplace la vue en cours.
  const [lastVue, setLastVue] = useState(vue);
  if (vue !== lastVue) {
    setLastVue(vue);
    setView(asView(vue));
  }
  const switcher = <MoneySwitcher value={view} onChange={setView} />;
  if (view === "ensemble" || view === "suivi") {
    return (
      <MoneyEnsembleScreen
        switcher={switcher}
        onOpen={setView}
        notice={position === "patron" && vatPending ? <VatBanner /> : null}
        followUp={
          overview ? (
            <>
              {/* Virements annoncés par le client (lot 113), quelle que soit la formule. */}
              <MoneyTransfers
                transfers={overview.transfers}
                locked={examples}
                onRefresh={reloadOverview}
              />
              {/* Trop-perçus à rembourser (lot 112 F2), quelle que soit la formule. */}
              <MoneyRefunds
                refunds={overview.refunds}
                locked={examples}
                onRefresh={reloadOverview}
              />
              {/* Retenues de garantie (lot 114), quelle que soit la formule. */}
              <MoneyRetentions
                retentions={overview.retentions}
                locked={examples}
                onRefresh={reloadOverview}
              />
              {overview.included ? (
                <MoneyFollowUp overview={overview} onRefresh={reloadOverview} />
              ) : null}
            </>
          ) : null
        }
        onRefreshFollowUp={() => Promise.all([reloadOverview(), reloadVat()])}
      />
    );
  }
  if (view === "factures") return <ArtisanInvoicesScreen switcher={switcher} />;
  if (view === "depenses") return <ArtisanExpensesScreen switcher={switcher} />;
  if (view === "bibliotheque") return <LibraryScreen switcher={switcher} />;
  return <ArtisanQuotesScreen switcher={switcher} onLibrary={() => setView("bibliotheque")} />;
}

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("money", MoneyTab);
