import { readClientViews } from "@/lib/client/read-views";

/**
 * Vues de l'espace client lues par le navigateur (navigation sans serveur, ADR 0417). Lecture
 * seule ; le corps JSON impose une requête préalable aux autres sites, qui ne peuvent rien lire.
 */
export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return new Response(null, { status: 415 });
  }
  const body = (await request.json().catch(() => null)) as { refs?: unknown } | null;
  const views = await readClientViews(body?.refs);
  if (views === null) return new Response(null, { status: 401 });
  return Response.json(views, { headers: { "cache-control": "private, no-store" } });
}
