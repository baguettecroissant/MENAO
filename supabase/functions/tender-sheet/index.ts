// Edge Function tender-sheet (F-136, F-137, ADR 0287, 0288) : le DPGF d'un appel d'offres.
// - « import » : lit le fichier de l'architecte (bucket privé tender-files) : Excel (feuille et
//   colonnes repérées) ou PDF (lu par un modèle de langage, pdf.ts), et enregistre les lignes
//   (artisan_import_tender_lines, jeton de l'utilisateur : formule et entreprise vérifiées par la
//   base). Les prix sont proposés ensuite par le site (tender-prices.ts, ADR 0548).
// - « read » : la même lecture, sans rien enregistrer : nouvelle version du DPGF, comparée d'abord à
//   celle déjà chiffrée (F-396, ADR 0565). Fichier déposé à côté : « path ».
// - « export » : réécrit le fichier Excel de l'architecte avec les quantités et prix de l'artisan,
//   sans toucher à sa mise en page ni à ses formules (recalculées à l'ouverture), et ajoute une
//   feuille « Écarts MENAO » quand des quantités ont changé. DPGF venu d'un PDF : un classeur
//   MENAO au même contenu.
// - « plan » : appel d'offres créé depuis les plans (F-140, ADR 0291) : les plans déposés (PDF et
//   photos) sont lus par un modèle de langage (plan.ts), et le relevé (pièces, éléments comptés)
//   est enregistré (artisan_import_plan_reading, jeton de l'utilisateur).
// - « plan-suite » : la suite d'un long dossier, ou un plan ajouté après coup (F-392, ADR 0561) ;
//   appelée par le navigateur tant qu'il reste des pages (plans.ts).
//   Export d'un DPGF créé depuis les plans : classeur MENAO, après « J'ai vérifié les quantités »
//   (ADR 0292).
// Aucune donnée personnelle dans les journaux (CLAUDE.md règle 11).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { DpgfRow } from "../../../packages/core/src/dpgf.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { withCors } from "../_shared/cors.ts";
import { env } from "../_shared/env.ts";
import { readDpgfPdf } from "./pdf.ts";
import { MAX_PDF_PER_HOUR, readMorePlans, readTenderPlans } from "./plans.ts";
import {
  applyTenderPrices,
  buildTenderWorkbook,
  readDpgfSheets,
  readWorkbook,
  type Sheet,
  type TenderWorkbookInfo,
} from "./sheet.ts";

const ACTIONS = ["import", "read", "export", "plan", "plan-suite"] as const;
const MAX_PER_HOUR = 60;
const MAX_BYTES = 15 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const slug = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "appel-d-offres";

// Appelée aussi par le navigateur pour la lecture des plans (F-264) : plus d'une minute, au-delà
// de ce que le serveur du site peut attendre ; CORS limité aux origines de SITE_URLS.
Deno.serve(
  withCors(async (req) => {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const authorization = req.headers.get("Authorization") ?? "";
    const token = authorization.replace(/^Bearer\s+/i, "");
    const admin = adminClient();
    const { data: userData } = token ? await admin.auth.getUser(token) : { data: null };
    const user = userData?.user;
    if (!user) return json({ status: "forbidden" }, 401);

    const body = (await req.json().catch(() => null)) as {
      action?: unknown;
      tenderId?: unknown;
      first?: unknown;
      path?: unknown;
    } | null;
    const action = ACTIONS.find((a) => a === body?.action);
    const tenderId =
      typeof body?.tenderId === "string" && UUID.test(body.tenderId) ? body.tenderId : null;
    if (!action || !tenderId) return json({ status: "invalid" }, 400);

    const { data: allowed } = await admin.rpc("consume_rate_limit", {
      p_key: `tender-sheet:${user.id}`,
      p_max: MAX_PER_HOUR,
      p_window_seconds: 3600,
    });
    if (allowed !== true) return json({ status: "rate_limited" }, 429);

    // Appel d'offres lu avec le jeton de l'utilisateur : la base décide de l'accès.
    const supabase = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
      global: { headers: { Authorization: authorization } },
    });
    const { data: tender } = await supabase
      .from("tenders")
      .select(
        "id, artisan_id, name, source_path, source_kind, sheet, plan_files, plan_trades, quantities_checked_at, vat_rate_bp",
      )
      .eq("id", tenderId)
      .maybeSingle();
    if (!tender) return json({ status: "not_found" }, 404);
    if (action === "plan")
      return await readTenderPlans({ admin, supabase, userId: user.id }, tender);
    if (action === "plan-suite") {
      return await readMorePlans(
        { admin, supabase, userId: user.id },
        tender,
        body?.first === true,
      );
    }
    const filename = `DPGF-${slug(tender.name)}.xlsx`;
    // DPGF créé depuis les plans (ADR 0292) : classeur MENAO, seulement après « J'ai vérifié les
    // quantités » (l'artisan en reste responsable au forfait).
    if (action === "export" && tender.source_kind === "plan") {
      if (!tender.quantities_checked_at) return json({ status: "not_checked" }, 409);
      const [rows, info] = await Promise.all([
        tenderRows(supabase, tender.id),
        workbookInfo(supabase, tender, true),
      ]);
      return xlsxResponse(
        (await buildTenderWorkbook(tender.name, rows, info).xlsx.writeBuffer()) as ArrayBuffer,
        filename,
      );
    }
    // Fichier de l'appel d'offres, ou sa nouvelle version déposée dans le dossier de l'entreprise.
    const path: string | null =
      action === "read"
        ? newVersionPath(tender.artisan_id, body?.path)
        : tender.source_kind === "xlsx" || tender.source_kind === "pdf"
          ? tender.source_path
          : null;
    if (!path) return json({ status: "no_sheet" }, 422);

    // Fichier lu avec la clé serveur, une fois l'accès vérifié.
    const { data: blob } = await admin.storage.from("tender-files").download(path);
    if (!blob) return json({ status: "not_found" }, 404);
    if (blob.size > MAX_BYTES) return json({ status: "too_large" }, 413);
    const bytes = new Uint8Array(await blob.arrayBuffer());

    if (action === "import" || action === "read") {
      const read = await readDpgf(admin, user.id, bytes, path.endsWith(".pdf"));
      if ("http" in read) return json({ status: read.status }, read.http);
      const { rows, warnings, sheet } = read;
      if (action === "read") return json({ status: "ok", rows, warnings, sheet });
      // Sans prix : le site les propose ensuite (F-378), le calcul d'une fonction étant limité à 2 s.
      const lines = rows.map((row) => ({
        kind: row.kind,
        code: row.code,
        designation: row.designation,
        lot: row.lot,
        unitLabel: row.unitLabel,
        unit: row.unit,
        quantityMilli: row.quantityMilli,
        sheetRow: row.sheetRow,
      }));
      const { error } = await supabase.rpc("artisan_import_tender_lines", {
        p_tender_id: tender.id,
        p_sheet: sheet,
        p_lines: lines,
      });
      if (error) {
        console.error("tender-sheet : import refusé", error.code);
        return json(
          { status: error.code === "42501" ? "forbidden" : "error" },
          error.code === "42501" ? 403 : 500,
        );
      }
      return json({
        status: "ok",
        posts: lines.filter((line) => line.kind === "poste").length,
        warnings,
      });
    }

    // Export : quantités et prix de l'artisan.
    const rows = await tenderRows(supabase, tender.id);
    let output: ArrayBuffer;
    if (tender.source_kind === "pdf") {
      const info = await workbookInfo(supabase, tender, false);
      output = (await buildTenderWorkbook(
        tender.name,
        rows,
        info,
      ).xlsx.writeBuffer()) as ArrayBuffer;
    } else {
      const workbook = await readWorkbook(bytes.buffer as ArrayBuffer);
      if (!workbook) return json({ status: "unreadable" }, 422);
      const sheetInfo = tender.sheet as Partial<Sheet> | null;
      const refs = sheetInfo?.sheets?.length
        ? sheetInfo.sheets
        : sheetInfo?.name && sheetInfo.columns
          ? [{ name: sheetInfo.name, columns: sheetInfo.columns }]
          : [];
      const posts = rows.filter((r) => r.kind === "poste");
      if (!refs.length || applyTenderPrices(workbook, refs, posts) === null) {
        return json({ status: "no_header" }, 422);
      }
      output = (await workbook.xlsx.writeBuffer()) as ArrayBuffer;
    }
    return xlsxResponse(output, filename);
  }),
);

/** Nouvelle version déposée par l'entreprise : dans son dossier, jamais ailleurs. */
function newVersionPath(artisanId: string, path: unknown): string | null {
  if (typeof path !== "string" || !path.startsWith(`${artisanId}/`)) return null;
  const [id, kind] = path.slice(artisanId.length + 1).split(".");
  return UUID.test(id ?? "") && (kind === "xlsx" || kind === "pdf") ? path : null;
}

/** Postes du fichier de l'architecte : Excel repéré, ou PDF lu par le modèle. */
async function readDpgf(
  admin: SupabaseClient,
  userId: string,
  bytes: Uint8Array,
  pdf: boolean,
): Promise<
  | { rows: DpgfRow[]; warnings: string[]; sheet: Sheet | Record<string, never> }
  | { status: string; http: number }
> {
  if (pdf) {
    // « %PDF » en tête : le bucket n'a vérifié que le type annoncé par le navigateur.
    if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") {
      return { status: "unreadable", http: 422 };
    }
    const { data: allowed } = await admin.rpc("consume_rate_limit", {
      p_key: `tender-pdf:${userId}`,
      p_max: MAX_PDF_PER_HOUR,
      p_window_seconds: 3600,
    });
    if (allowed !== true) return { status: "rate_limited", http: 429 };
    const reading = await readDpgfPdf(admin, bytes);
    if (reading.status !== "ok") {
      return { status: reading.status, http: reading.status === "unavailable" ? 503 : 422 };
    }
    return { rows: reading.rows, warnings: reading.warnings, sheet: {} };
  }
  const workbook = await readWorkbook(bytes.buffer as ArrayBuffer);
  if (!workbook) return { status: "unreadable", http: 422 };
  const found = readDpgfSheets(workbook);
  const first = found?.sheets[0];
  if (!found || !first) return { status: "no_header", http: 422 };
  return {
    rows: found.rows,
    warnings: found.warnings,
    sheet: found.sheets.length > 1 ? { ...first, sheets: found.sheets } : first,
  };
}

/**
 * Entreprise et TVA du classeur MENAO (F-269, point 128) : lues par tender_document, comme le PDF
 * (jeton de l'utilisateur : la base décide de l'accès).
 */
async function workbookInfo(
  supabase: SupabaseClient,
  tender: { id: string; vat_rate_bp: number },
  fromPlans: boolean,
): Promise<TenderWorkbookInfo> {
  const { data } = await supabase.rpc("tender_document", { p_tender_id: tender.id });
  const issuer = (data as { issuer?: Record<string, unknown> } | null)?.issuer ?? {};
  const text = (value: unknown) =>
    typeof value === "string" && value.trim() ? value.trim() : null;
  return {
    company: text(issuer.raison_sociale) ?? text(issuer.nom_commercial),
    vatRateBp: tender.vat_rate_bp,
    vatExempt: issuer.assujetti_tva === false,
    fromPlans,
  };
}

/** Lignes du DPGF, lues avec le jeton de l'utilisateur. */
async function tenderRows(supabase: SupabaseClient, tenderId: string) {
  const { data } = await supabase
    .from("tender_lines")
    .select(
      "kind, code, designation, unit_label, architect_quantity_milli, quantity_milli, unit_price_ht_cents, sheet_row",
    )
    .eq("tender_id", tenderId)
    .order("position");
  return (data ?? []) as {
    kind: string;
    code: string | null;
    designation: string;
    unit_label: string | null;
    architect_quantity_milli: number | null;
    quantity_milli: number | null;
    unit_price_ht_cents: number | null;
    sheet_row: number | null;
  }[];
}

function xlsxResponse(output: ArrayBuffer, filename: string): Response {
  return new Response(new Uint8Array(output), {
    headers: {
      // Type binaire générique : supabase-js ne rend un Blob que pour octet-stream et PDF (sinon du
      // texte, qui abîme le classeur) ; la route du site rétablit le type Excel.
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
