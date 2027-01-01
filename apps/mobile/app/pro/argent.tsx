import { einvoiceInviteBanner } from "@menao/core";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { ClientsMoneyScreen } from "@/components/pro/clients-list";
import { ArtisanExpensesScreen } from "@/components/pro/expenses-screen";
import { ArtisanInvoicesScreen } from "@/components/pro/invoices-screen";
import { LibraryScreen } from "@/components/pro/library-screen";
import { MONEY_VIEWS, MoneySwitcher, type MoneyView } from "@/components/pro/money-switcher";
import { MoneyEnsembleScreen } from "@/components/pro/money-ensemble-screen";
import { ArtisanQuotesScreen } from "@/components/pro/quotes-screen";
import { EInvoiceBanner } from "@/components/pro/einvoice-banner";
import { VatBanner } from "@/components/pro/vat-banner";
import { loadBalance } from "@/lib/balance";
import { loadCash } from "@/lib/cash";
import { loadEInvoiceConnection } from "@/lib/einvoice";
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
 * Onglet « Argent » de l'artisan (ADR 0188), comme la rubrique du site (ADR 0447, 0616) : Vue
 * d'ensemble, Devis, Factures, Clients, Dépenses. Sous la vue d'ensemble, ce qu'il faut faire
 * rentrer et les relances si la formule comprend l'agent comptable avancé (ADR 0237) ; « Mes
 * ouvrages » (ADR 0293) s'ouvre depuis Devis. `?vue=factures`, `?vue=clients`… ouvre directement la
 * vue voulue ; `?vue=suivi` mène à la vue d'ensemble.
 */
function MoneyTab() {
  const { vue, client } = useLocalSearchParams<{ vue?: string; client?: string }>();
  const [chosen, setView] = useState<MoneyView>(asView(vue));
  const [overview, reloadOverview] = useFocusData(loadMoneyOverview, undefined, "tab:suivi");
  const examples = useExamplesActive();
  // Le carnet n'a pas d'exemples : son onglet disparaît, la vue d'ensemble prend sa place.
  const view = examples && chosen === "clients" ? "ensemble" : chosen;
  // « Confirmez votre TVA » (lot 118, ADR 0502) : responsable seulement, jusqu'à la réponse.
  const position = useTeamPosition();
  const [vatPending, reloadVat] = useFocusData(loadVatPending, undefined, "tab:tva");
  // « Recevez vos factures fournisseurs dans MENAO » (lot 120, décision 8) : responsable seulement
  // (la base renvoie null pour l'équipe).
  const [einvoice, reloadEInvoice] = useFocusData(loadEInvoiceConnection, undefined, "argent:fe");
  // Trésorerie (F-486, ADR 0647) : responsable seulement (la base renvoie null pour l'équipe).
  const [cash, reloadCash] = useFocusData(loadCash, undefined, "argent:tresorerie");
  // « Mon solde » chez Stripe (F-498, ADR 0658) : responsable seulement, relu au plus une fois par minute.
  const [balance, reloadBalance] = useFocusData(loadBalance, undefined, "argent:solde");
  // Nouveau lien vers l'onglet : la vue demandée remplace la vue en cours.
  const [lastVue, setLastVue] = useState(vue);
  if (vue !== lastVue) {
    setLastVue(vue);
    setView(asView(vue));
  }
  const switcher = <MoneySwitcher value={view} onChange={setView} />;
  const patron = position === "patron";
  const showVat = patron && !!vatPending;
  const showEInvoice = patron && !examples && einvoiceInviteBanner(einvoice ?? null);
  if (view === "ensemble" || view === "suivi") {
    return (
      <MoneyEnsembleScreen
        switcher={switcher}
        onOpen={setView}
        notice={
          showVat && showEInvoice ? (
            <View style={{ gap: 12 }}>
              <VatBanner />
              <EInvoiceBanner />
            </View>
          ) : showVat ? (
            <VatBanner />
          ) : showEInvoice ? (
            <EInvoiceBanner />
          ) : null
        }
        overview={overview}
        cash={patron ? cash : null}
        balance={patron ? balance : null}
        onRefreshOverview={reloadOverview}
        onRefresh={() =>
          Promise.all([
            reloadOverview(),
            reloadVat(),
            reloadEInvoice(),
            reloadCash(),
            reloadBalance(),
          ])
        }
      />
    );
  }
  if (view === "factures") return <ArtisanInvoicesScreen switcher={switcher} />;
  if (view === "clients") return <ClientsMoneyScreen switcher={switcher} chosen={client} />;
  if (view === "depenses") return <ArtisanExpensesScreen switcher={switcher} />;
  if (view === "bibliotheque") return <LibraryScreen switcher={switcher} />;
  return <ArtisanQuotesScreen switcher={switcher} onLibrary={() => setView("bibliotheque")} />;
}

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("money", MoneyTab);
