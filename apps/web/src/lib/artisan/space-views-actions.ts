"use server";

import {
  loadAccountantView,
  loadAvailabilityView,
  loadTeamView,
  loadTendersView,
} from "./space-views";

/**
 * Lecture des autres écrans de l'espace pro pour le navigateur (navigation sans serveur, lot C,
 * ADR 0416). Chaque vue vérifie les droits comme sa page.
 */
export async function refreshTeamView() {
  return loadTeamView();
}

export async function refreshAccountantView() {
  return loadAccountantView();
}

export async function refreshAvailabilityView() {
  return loadAvailabilityView();
}

export async function refreshTendersView() {
  return loadTendersView();
}
