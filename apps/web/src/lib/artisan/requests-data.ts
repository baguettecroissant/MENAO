/**
 * Données de la page « Demandes » (F-16, F-17) en mode appli (ADR 0406) : même lecture au serveur
 * (premier affichage) et dans le navigateur (cache, mises à jour en direct). Droits du compte (RLS).
 */
import { exampleInbox, parsePlanUsage, spaceExamplesShown, type TeamPosition } from "@menao/core";
import type { AgendaActivity, AgendaClient } from "./agenda-data";
import { PRO_KEY } from "./agenda-queries";

export type RequestsSpace = {
  artisanId: string;
  teamPosition: TeamPosition;
  examplesHiddenAt: string | null;
};

export type RequestRow = (
  AgendaActivity["inbox"][number] | ReturnType<typeof exampleInbox>[number]
) & {
  thumbUrl: string | null;
};

export type RequestsData = {
  rows: RequestRow[];
  responseMinutes: number | null;
  usage: ReturnType<typeof parsePlanUsage>;
  /** Rien reçu encore : demandes d'exemple (ADR 0184). */
  examples: boolean;
  /** Aucune vraie demande (état vide). */
  empty: boolean;
};

export const requestsKey = (artisanId: string) => [...PRO_KEY, "demandes", artisanId] as const;

export async function fetchRequestsData(
  supabase: AgendaClient,
  space: RequestsSpace,
  activity: AgendaActivity,
  now: Date,
): Promise<RequestsData> {
  const [{ data: response }, { data: usage }] = await Promise.all([
    supabase.rpc("my_response_stats"),
    // Demandes du mois face à la limite de la formule (ADR 0290).
    supabase.rpc("my_plan_usage"),
  ]);
  // Exemples pour le patron seulement (ADR 0184).
  const examples =
    space.teamPosition === "patron" &&
    spaceExamplesShown({
      requests: activity.inbox.length,
      chantiers: activity.chantiers.length,
      hiddenAt: space.examplesHiddenAt,
    });
  const paths = activity.inbox.map((r) => r.photo_path).filter((p): p is string => Boolean(p));
  const { data: signed } = paths.length
    ? await supabase.storage.from("project-photos").createSignedUrls(paths, 3600)
    : { data: [] };
  const photo = (path: string | null) =>
    path ? (signed?.find((s) => s.path === path)?.signedUrl ?? null) : null;
  return {
    rows: examples
      ? exampleInbox(now).map((r) => ({ ...r, thumbUrl: null }))
      : activity.inbox.map((r) => ({ ...r, thumbUrl: photo(r.photo_path) })),
    responseMinutes: examples ? null : (response?.[0]?.minutes ?? null),
    usage: parsePlanUsage(usage),
    examples,
    empty: !examples && activity.inbox.length === 0,
  };
}
