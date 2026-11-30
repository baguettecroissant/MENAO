import { PRO_KEY } from "./agenda-queries";
import { refreshProfileHubView } from "./profile-hub-view-actions";

export const PROFILE_HUB_KEY = [...PRO_KEY, "mon-profil"] as const;

/** Lecture de « Mon profil » (ADR 0413), partagée par l'écran et le préchargement. */
export const profileHubQuery = {
  queryKey: PROFILE_HUB_KEY,
  queryFn: () => refreshProfileHubView(),
};
