import {
  compareDpgf,
  type DpgfRow,
  type DpgfVersion,
  type PricedDpgfLine,
  tradesOfRows,
} from "@menao/core";
import type { Json } from "@menao/db";
import { fr } from "@/i18n/fr";
import { askTenderSheet } from "@/lib/artisan/plan-reading-client";
import { priceTenderPosts } from "@/lib/artisan/tender-actions";
import { createClient } from "@/lib/supabase/client";
import { readDpgfTable } from "@/lib/upload/dpgf-table";
import { dpgfKind, uploadDpgf } from "@/lib/upload/dpgf-upload";

const t = fr.pro.tenders;

/** Nouvelle version lue et comparée : rien n'est encore changé dans l'appel d'offres. */
export type ReadVersion = {
  path: string;
  name: string;
  sheet: Json;
  warnings: string[];
  version: DpgfVersion;
};

type Reading = { status: string; rows: DpgfRow[]; sheet: Json; warnings: string[] };

const discard = (path: string) => createClient().storage.from("tender-files").remove([path]);

/**
 * Nouvelle version du DPGF (F-396, ADR 0565) : déposée à côté de l'ancienne, lue (un PDF comme un
 * tableau d'abord, sans IA), comparée aux postes déjà chiffrés, puis les postes nouveaux reçoivent
 * un prix. `onModel` : le PDF part au modèle, plus lent.
 */
export async function readDpgfVersion(
  tenderId: string,
  artisanId: string,
  file: File,
  before: readonly PricedDpgfLine[],
  onModel: () => void,
): Promise<ReadVersion | { error: string }> {
  const upload = await uploadDpgf(artisanId, file);
  if ("error" in upload) return upload;
  const pdf = dpgfKind(file) === "pdf";
  const table = pdf ? await readDpgfTable(file) : null;
  if (pdf && !table) onModel();
  const read: Partial<Reading> = table
    ? { status: "ok", rows: table.rows, sheet: { reader: "table" }, warnings: table.warnings }
    : await askTenderSheet<Reading>({ action: "read", tenderId, path: upload.path });
  if (read.status !== "ok" || !read.rows?.length) {
    await discard(upload.path);
    return { error: t.importStatus[read.status ?? ""] ?? t.importStatus.error ?? "" };
  }
  const version = compareDpgf(before, read.rows);
  const trades = tradesOfRows(version.lines);
  // Poste nouveau, réécrit ou à l'unité changée ; les autres ont déjà eu leur chance.
  const toPrice = version.lines.flatMap((line, at) =>
    line.unitPriceHtCents === null &&
    line.revision &&
    (line.revision.new ||
      line.revision.designation !== undefined ||
      line.revision.unitLabel !== undefined)
      ? [{ at, designation: line.designation, unit: line.unit, trade: trades[at] ?? [] }]
      : [],
  );
  // Prix momentanément introuvables : ces postes restent à chiffrer.
  const prices = toPrice.length ? await priceTenderPosts(toPrice).catch(() => []) : [];
  const priceAt = new Map(toPrice.map((post, i) => [post.at, prices[i]]));
  return {
    path: upload.path,
    name: file.name,
    sheet: read.sheet ?? {},
    warnings: read.warnings ?? [],
    version: {
      ...version,
      lines: version.lines.map((line, at) => ({ ...line, ...(priceAt.get(at) ?? {}) })),
    },
  };
}

/** Abandon : le fichier déposé est effacé. */
export async function dropDpgfVersion(read: ReadVersion): Promise<void> {
  await discard(read.path);
}

/** Remplace le DPGF par sa nouvelle version ; rend l'erreur à afficher, ou null. */
export async function applyDpgfVersion(
  tenderId: string,
  read: ReadVersion,
  previousTotalHtCents: number,
): Promise<string | null> {
  const { counts, lines, removed } = read.version;
  const { data: old, error } = await createClient().rpc("artisan_replace_tender_dpgf", {
    p_tender_id: tenderId,
    p_source_path: read.path,
    p_source_name: read.name,
    p_sheet: read.sheet,
    p_lines: lines,
    p_version:
      counts.changed + counts.new + removed.length === 0
        ? null
        : {
            totalHtCents: previousTotalHtCents,
            removed: removed.map((line) => ({
              code: line.code,
              designation: line.designation,
              unitLabel: line.unitLabel,
              quantityMilli: line.quantityMilli,
              unitPriceHtCents: line.unitPriceHtCents,
            })),
          },
  });
  if (error) return (error.code === "42501" ? t.errors.forbidden : t.errors.generic) ?? "";
  if (old) await discard(old);
  return null;
}
