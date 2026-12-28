import type { QueryClient } from "@tanstack/react-query";
import type { AgendaClient } from "./agenda-data";
import { AGENDA_KEY, PRO_KEY, agendaActivityQuery } from "./agenda-queries";
import { conversationsKey, fetchConversations } from "./conversations-data";
import { dashboardKey, fetchDashboardData, type DashboardSpace } from "./dashboard-data";
import { LIBRARY_KEY } from "./library-queries";
import {
  refreshAgendaFrame,
  refreshGradeView,
  refreshCompanyView,
  refreshReviewsView,
  refreshSecretaryView,
  refreshShareView,
  refreshStorefrontProfileView,
  type MenuViewName,
} from "./menu-views-actions";
import { fetchRequestsData, requestsKey, type RequestsSpace } from "./requests-data";
import { ACCOUNTANT_KEY, AVAILABILITY_KEY, TEAM_KEY, TENDERS_KEY } from "./space-queries";

/**
 * Lectures des écrans du menu de l'espace pro (ADR 0414), partagées par chaque écran et par le
 * chargement d'avance : dans Supabase quand la lecture existe côté navigateur, sinon par l'action
 * serveur qui rend la vue.
 */
export const dashboardQuery = (
  queryClient: QueryClient,
  supabase: AgendaClient,
  space: DashboardSpace,
) => ({
  queryKey: dashboardKey(space.artisanId),
  queryFn: async () =>
    fetchDashboardData(
      supabase,
      space,
      await queryClient.fetchQuery(agendaActivityQuery(supabase, space.artisanId)),
    ),
});

export const requestsQuery = (
  queryClient: QueryClient,
  supabase: AgendaClient,
  space: RequestsSpace,
) => ({
  queryKey: requestsKey(space.artisanId),
  queryFn: async () =>
    fetchRequestsData(
      supabase,
      space,
      await queryClient.fetchQuery(agendaActivityQuery(supabase, space.artisanId)),
      new Date(),
    ),
});

export const conversationsQuery = (supabase: AgendaClient, artisanId: string) => ({
  queryKey: conversationsKey(artisanId),
  queryFn: () => fetchConversations(supabase),
});

export const AGENDA_FRAME_KEY = [...AGENDA_KEY, "cadre"] as const;
export const agendaFrameQuery = {
  queryKey: AGENDA_FRAME_KEY,
  queryFn: () => refreshAgendaFrame(),
};

export const SECRETARY_KEY = [...PRO_KEY, "secretaire"] as const;
/** L'accueil, quelle que soit l'entreprise (début de `dashboardKey`). */
export const HOME_KEY = [...PRO_KEY, "accueil"] as const;
export const secretaryQuery = { queryKey: SECRETARY_KEY, queryFn: () => refreshSecretaryView() };

export const STOREFRONT_KEY = [...PRO_KEY, "vitrine"] as const;
export const STOREFRONT_PROFILE_KEY = [...STOREFRONT_KEY, "fiche"] as const;
export const storefrontProfileQuery = {
  queryKey: STOREFRONT_PROFILE_KEY,
  queryFn: () => refreshStorefrontProfileView(),
};
export const REVIEWS_KEY = [...STOREFRONT_KEY, "avis"] as const;
export const reviewsQuery = { queryKey: REVIEWS_KEY, queryFn: () => refreshReviewsView() };
export const GRADE_KEY = [...STOREFRONT_KEY, "grade"] as const;
export const gradeQuery = { queryKey: GRADE_KEY, queryFn: () => refreshGradeView() };
export const SHARE_KEY = [...STOREFRONT_KEY, "partager"] as const;
export const shareQuery = { queryKey: SHARE_KEY, queryFn: () => refreshShareView() };

/** « Mon entreprise » (lot 104, ADR 0447), à la place de « Mon profil ». */
export const COMPANY_KEY = [...PRO_KEY, "entreprise"] as const;
export const companyQuery = { queryKey: COMPANY_KEY, queryFn: () => refreshCompanyView() };

/** Clé de cache de chaque vue lue d'avance en une fois (`refreshMenuViews`). */
export const MENU_VIEW_KEYS: Record<MenuViewName, readonly string[]> = {
  agenda: AGENDA_FRAME_KEY,
  secretaire: SECRETARY_KEY,
  fiche: STOREFRONT_PROFILE_KEY,
  avis: REVIEWS_KEY,
  grade: GRADE_KEY,
  partager: SHARE_KEY,
  bibliotheque: LIBRARY_KEY,
  entreprise: COMPANY_KEY,
  equipe: TEAM_KEY,
  comptable: ACCOUNTANT_KEY,
  disponibilites: AVAILABILITY_KEY,
  "appels-offres": TENDERS_KEY,
};
