import {
  demoPartnerView,
  demoPartnersView,
  demoPayoutsView,
  demoReferralsView,
} from "./argent-contributors";
import {
  demoMenaoInvoicesView,
  demoPaymentsView,
  demoSubscriptionsView,
  demoTopUpsView,
} from "./argent-money";
import { demoLeadsView, demoMarketView } from "./argent-steering";
import type { AdminDemoViews } from "./types";

/**
 * Vues de démonstration du groupe « argent » de l'administration (ADR 0423) : paiements,
 * abonnements et recharges (`argent-money`), parrainages et partenaires (`argent-contributors`),
 * objectifs de demandes et marché (`argent-steering`).
 */
export const argentDemo: AdminDemoViews = {
  paiements: demoPaymentsView,
  abonnements: demoSubscriptionsView,
  "abonnements-recharges": demoTopUpsView,
  "abonnements-factures": demoMenaoInvoicesView,
  "a-verser": demoPayoutsView,
  parrainages: demoReferralsView,
  partenaires: demoPartnersView,
  "partenaires-fiche": demoPartnerView,
  objectifs: demoLeadsView,
  marche: demoMarketView,
};
