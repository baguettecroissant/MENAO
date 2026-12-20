import { parisToday } from "@menao/core";
import { offlineWindow, parseAgendaSnapshot, snapshotOf, type AgendaSnapshot } from "./agenda-view";
import { env, isConfigured } from "./env";
import { examplesActive } from "./examples";
import { loadAgendaRange, type AgendaRange } from "./pro-agenda";
import { readScreenCache, writeScreenCache } from "./screen-cache";

/**
 * Agenda des 14 prochains jours gardé sur le téléphone (lot 6, F-333) : il passe par le cache des
 * onglets (ADR 0192), propre au compte connecté, effacé à la déconnexion et jamais écrit en mode
 * exemples. Seul ce que l'agenda affiche déjà y est gardé.
 */
const KEY = "tab:agenda-hors-ligne";
/** Mise à jour au plus toutes les 5 minutes, sauf après une modification. */
const REFRESH_MS = 5 * 60_000;
/** Délai au-delà duquel le serveur est jugé injoignable. */
const PROBE_TIMEOUT_MS = 4000;

let refreshedAt = 0;
let refreshing: Promise<void> | null = null;

export type OfflineInfo = { savedAt: string; first: string; last: string };

/** Agenda affiché : période chargée, ou agenda gardé quand le téléphone est hors connexion. */
export type AgendaView = AgendaRange & { offline: OfflineInfo | null };

export function readAgendaSnapshot(): AgendaSnapshot<AgendaRange> | null {
  return parseAgendaSnapshot<AgendaRange>(readScreenCache(KEY));
}

/** Relit les 14 prochains jours et les garde (au plus toutes les 5 minutes, sauf `force`). */
export function refreshAgendaSnapshot({ force = false }: { force?: boolean } = {}): Promise<void> {
  if (examplesActive()) return Promise.resolve();
  if (refreshing) return refreshing;
  if (!force && Date.now() - refreshedAt < REFRESH_MS) return Promise.resolve();
  const window = offlineWindow(parisToday());
  refreshing = loadAgendaRange(window.first, window.last)
    .then((range) => {
      if (!range || examplesActive()) return;
      refreshedAt = Date.now();
      writeScreenCache(KEY, snapshotOf(range, window, new Date()));
    })
    .catch(() => undefined)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

/** Le serveur répond-il ? Toute réponse HTTP compte ; une erreur de réseau ou un délai, non. */
export async function serverUnreachable(): Promise<boolean> {
  if (!isConfigured) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    await fetch(`${env.supabaseUrl}/auth/v1/health`, {
      headers: { apikey: env.supabaseKey },
      signal: controller.signal,
    });
    return false;
  } catch {
    return true;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Période de l'agenda ; hors connexion, l'agenda gardé à la place (avec l'heure de sa dernière
 * mise à jour). Null en cas d'erreur, ou hors connexion sans agenda gardé.
 */
export async function loadAgendaView(first: string, last: string): Promise<AgendaView | null> {
  const range = await loadAgendaRange(first, last).catch(() => null);
  if (range) return { ...range, offline: null };
  if (examplesActive() || !(await serverUnreachable())) return null;
  const snapshot = readAgendaSnapshot();
  if (!snapshot) return null;
  return {
    ...snapshot.data,
    first,
    last,
    offline: { savedAt: snapshot.savedAt, first: snapshot.first, last: snapshot.last },
  };
}
