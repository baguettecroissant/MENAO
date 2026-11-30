"use server";

import { loadProfileHubView, type ProfileHubView } from "./profile-hub-view";

/**
 * Lecture de « Mon profil » pour l'écran du navigateur (navigation sans serveur, ADR 0413).
 * Mêmes droits que la page (compte, RLS, place dans l'équipe).
 */
export async function refreshProfileHubView(): Promise<ProfileHubView> {
  return loadProfileHubView();
}
