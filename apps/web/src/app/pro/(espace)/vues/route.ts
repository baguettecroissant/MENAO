import { readProViews } from "@/lib/artisan/read-views";

/**
 * Vues de l'espace pro lues par le navigateur (navigation sans serveur, F-506, ADR 0665). Lecture
 * seule ; le corps JSON impose une requête préalable aux autres sites, qui ne peuvent rien lire.
 */
export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return new Response(null, { status: 415 });
  }
  const body = (await request.json().catch(() => null)) as Parameters<typeof readProViews>[0];
  const views = await readProViews(body);
  return Response.json(views, { headers: { "cache-control": "private, no-store" } });
}
