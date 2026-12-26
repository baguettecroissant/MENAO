import type { PlanTrace } from "@menao/core";
import type { LineBoard } from "@/lib/artisan/line-measure-query";
import {
  getTender,
  getTenderRooms,
  getTenderWorks,
  planFileLinks,
  planPageNames,
  tenderMarks,
} from "@/lib/artisan/tenders";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Plans, contours et pièces d'un relevé, pour mesurer un poste du DPGF (F-404, ADR 0573). Lus à
 * l'ouverture seulement ; la lecture passe par la RLS.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  const supabase = await createClient();
  const found = await getTender(supabase, id);
  if (!found || found.tender.source_kind !== "plan") return new Response(null, { status: 404 });
  const { tender } = found;
  const [rooms, works, files] = await Promise.all([
    getTenderRooms(supabase, id),
    getTenderWorks(supabase, id),
    planFileLinks(supabase, tender.plan_files),
  ]);
  const board: LineBoard = {
    files,
    names: planPageNames(tender.plan_page_labels),
    traces: (Array.isArray(tender.plan_traces) ? tender.plan_traces : []) as PlanTrace[],
    saved: tenderMarks(tender.plan_marks, rooms, works),
    rooms: rooms.map((r) => ({
      id: r.id,
      name: r.name,
      level: r.level,
      areaCm2: r.area_cm2,
      perimeterMm: r.perimeter_mm,
      heightMm: r.height_mm,
      file: r.file_index,
      page: r.page,
    })),
  };
  return Response.json(board, { headers: { "cache-control": "private, no-store" } });
}
