import "server-only";
import { JOB_SIZE_CLASSES, WORK_TYPE_RANGES } from "@menao/core";
import { z } from "zod";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Période des chiffres de taille, en jours. */
export const JOB_SIZE_DAYS = 30;

const n = z.number().int().nonnegative();
const sizeClass = z.enum(JOB_SIZE_CLASSES).nullable().catch(null);

/** Réponse de admin_job_size_stats (F-334, ADR 0517). */
const statsSchema = z.object({
  estimated: n,
  with_quote: n,
  in_range: n,
  grave: n,
  refused_small: n,
  refused_big: n,
  no_match: z.array(
    z.object({
      project_id: z.string(),
      trade_code: z.string().nullable(),
      commune: z.string().nullable(),
      size_class: sizeClass,
      created_at: z.string(),
    }),
  ),
  by_work_type: z.array(
    z.object({
      work_type: z.string(),
      size_class: sizeClass,
      estimated: n,
      // Part de devis dans la bonne taille, de 0 à 1 ; null sans devis.
      in_range_rate: z.number().min(0).max(1).nullable(),
      refused_size: n,
    }),
  ),
});

/** Section « Taille des demandes » de la tour de contrôle, prête à afficher. */
export type JobSizeView = {
  days: number;
  /** Part des devis réels dans la fourchette estimée, en % ; null sans devis. */
  inRangePercent: number | null;
  grave: number;
  refusedSmall: number;
  refusedBig: number;
  rows: {
    key: string;
    trade: string;
    workType: string;
    sizeClass: string | null;
    /** Barème du type de travaux, en centimes ; null s'il n'y en a pas. */
    scale: { lowCents: number; highCents: number } | null;
    inRangePercent: number | null;
    refused: number;
  }[];
  noMatch: { projectId: string; commune: string | null; sizeClass: string | null }[];
};

const percent = (part: number, total: number) =>
  total > 0 ? Math.round((part / total) * 100) : null;

/** Chiffres de taille des `days` derniers jours ; null si la fonction est indisponible. */
export async function readJobSizeStats(
  supabase: Client,
  days: number = JOB_SIZE_DAYS,
): Promise<JobSizeView | null> {
  const [{ data, error }, { data: workTypes }, { data: trades }] = await Promise.all([
    supabase.rpc("admin_job_size_stats", { p_days: days }),
    supabase.from("work_types").select("code, label, trade_code"),
    supabase.from("trades").select("code, label"),
  ]);
  if (error) return null;
  const parsed = statsSchema.safeParse(data);
  if (!parsed.success) return null;
  const d = parsed.data;
  const workTypeOf = new Map((workTypes ?? []).map((w) => [w.code, w]));
  const tradeLabel = new Map((trades ?? []).map((t) => [t.code, t.label]));
  return {
    days,
    inRangePercent: percent(d.in_range, d.with_quote),
    grave: d.grave,
    refusedSmall: d.refused_small,
    refusedBig: d.refused_big,
    rows: d.by_work_type.map((row) => {
      const workType = workTypeOf.get(row.work_type);
      return {
        key: `${row.work_type}:${row.size_class ?? ""}`,
        trade: (workType && tradeLabel.get(workType.trade_code)) ?? "",
        workType: workType?.label ?? row.work_type,
        sizeClass: row.size_class,
        scale: WORK_TYPE_RANGES[row.work_type] ?? null,
        inRangePercent: row.in_range_rate === null ? null : Math.round(row.in_range_rate * 100),
        refused: row.refused_size,
      };
    }),
    noMatch: d.no_match.map((m) => ({
      projectId: m.project_id,
      commune: m.commune,
      sizeClass: m.size_class,
    })),
  };
}
