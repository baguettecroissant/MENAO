import { planSheetViews, type PlanSheetInput, type PlanTrace } from "@menao/core";
import {
  getTender,
  getTenderRooms,
  getTenderWorks,
  planFileLinks,
  planSymbolPages,
  planSymbols,
} from "@/lib/artisan/tenders";
import { documentLogoUrl } from "@/lib/documents/logo";
import { createClient } from "@/lib/supabase/server";
import type { PlanSheetPayload } from "@/lib/documents/plan-sheet";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const list = <T>(value: unknown) => (Array.isArray(value) ? value : []) as T[];

/**
 * Plan métré (F-386, ADR 0555) : les vues à dessiner et les liens signés des plans. Le PDF se
 * fabrique dans le navigateur, qui lit les plans d'origine. La lecture passe par la RLS.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  const supabase = await createClient();
  const found = await getTender(supabase, id);
  if (!found || found.tender.source_kind !== "plan") return new Response(null, { status: 404 });
  const { tender } = found;
  const [rooms, works, files, { data: artisan }] = await Promise.all([
    getTenderRooms(supabase, id),
    getTenderWorks(supabase, id),
    planFileLinks(supabase, tender.plan_files),
    supabase
      .from("artisans")
      .select("nom_commercial, raison_sociale, logo_path")
      .eq("id", tender.artisan_id)
      .maybeSingle(),
  ]);
  const payload: PlanSheetPayload = {
    name: tender.name,
    client: tender.client_name,
    company: artisan?.nom_commercial ?? artisan?.raison_sociale ?? "",
    logoUrl: await documentLogoUrl(supabase, artisan?.logo_path),
    files,
    views: planSheetViews({
      rooms: rooms.map((r) => ({
        name: r.name,
        level: r.level,
        areaCm2: r.area_cm2,
        perimeterMm: r.perimeter_mm,
        file: r.file_index,
        page: r.page,
        wet: r.wet,
        floor: r.floor,
        source: r.source,
      })),
      traces: list<PlanTrace>(tender.plan_traces),
      symbols: planSymbols(tender.plan_symbols),
      symbolPages: planSymbolPages(tender.plan_symbol_legend),
      marks: list<PlanSheetInput["marks"][number]>(tender.plan_marks),
      works: works.map((w) => ({
        name: w.name,
        quantityMilli: w.quantity_milli,
        source: w.source,
      })),
    }),
  };
  return Response.json(payload, { headers: { "cache-control": "private, no-store" } });
}
