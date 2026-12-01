import { PRO_KEY } from "./agenda-queries";
import {
  refreshAccountantView,
  refreshAvailabilityView,
  refreshTeamView,
  refreshTendersView,
} from "./space-views-actions";

/**
 * Lectures des autres écrans de l'espace pro (lot C, ADR 0416), partagées par chaque écran et par
 * la lecture d'avance quand leur lien est à l'écran.
 */

export const TEAM_KEY = [...PRO_KEY, "equipe"] as const;
export const teamQuery = { queryKey: TEAM_KEY, queryFn: () => refreshTeamView() };

export const ACCOUNTANT_KEY = [...PRO_KEY, "comptable"] as const;
export const accountantQuery = { queryKey: ACCOUNTANT_KEY, queryFn: () => refreshAccountantView() };

export const AVAILABILITY_KEY = [...PRO_KEY, "disponibilites"] as const;
export const availabilityQuery = {
  queryKey: AVAILABILITY_KEY,
  queryFn: () => refreshAvailabilityView(),
};

export const TENDERS_KEY = [...PRO_KEY, "appels-offres"] as const;
export const tendersQuery = { queryKey: TENDERS_KEY, queryFn: () => refreshTendersView() };
