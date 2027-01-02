"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { text, type FormState } from "@/lib/auth/form";
import type { AnyRoute } from "@/lib/route";
import {
  BUILDING_KEYS,
  BUILDING_TRADES,
  CEILING_FINISHES,
  contourText,
  dpgfUnit,
  FLOOR_FINISHES,
  lineMeasured,
  MAX_PDF_PAGE_IMAGES,
  MAX_PLAN_MARKS,
  MAX_WORK_MILLI,
  MEMO_MAX_WORKERS,
  normalizePlanCounts,
  parseEuros,
  parseLineMeasure,
  parseQuantity,
  parseSavedBuilding,
  PLAN_COUNT_KEYS,
  PLAN_WORK_KINDS,
  QUOTE_UNITS,
  SYMBOL_KINDS,
  markOptions,
  priceOrigin,
  tenderQuoteLines,
  type TenderQuoteLine,
  WALL_FINISHES,
} from "@menao/core";
import { worksOfLines } from "./line-works";
import { rebuildPlanDpgf } from "./plan-dpgf";
import { loadTenderPricer, priceColumns, priceTender } from "./tender-prices";
import { requireTeamPermission } from "./space";
import { getOptions } from "./tenders";

const t = fr.pro.tenders;
const units = fr.pro.quote.unitsShort;
const BASE = "/pro/demandes/appels-offres";
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Nouvel appel d'offres (F-136, ADR 0287) : le fichier de l'architecte est déjà déposé par le
 * navigateur dans « tender-files/<entreprise>/<uuid>.xlsx » ; la base crée l'appel d'offres
 * (formule vérifiée). Le navigateur fait ensuite lire le DPGF (readDpgfInBrowser, F-384).
 */
export async function createTender(
  _prev: NewTenderState,
  formData: FormData,
): Promise<NewTenderState> {
  const values = {
    name: text(formData, "name")?.trim() ?? "",
    client: text(formData, "client")?.trim() ?? "",
    due: text(formData, "due") ?? "",
  };
  const path = text(formData, "path") ?? "";
  if (!values.name) return { fieldErrors: { name: [t.errors.name ?? ""] }, values };
  if (!path) return { fieldErrors: { file: [t.errors.file ?? ""] }, values };

  const { supabase } = await requireTeamPermission("money");
  const { data: id, error } = await supabase.rpc("artisan_create_tender", {
    p_name: values.name,
    p_client_name: values.client || undefined,
    p_due_on: DATE.test(values.due) ? values.due : undefined,
    p_source_path: path,
    p_source_name: text(formData, "fileName") ?? undefined,
  });
  if (error || !id) {
    return {
      error: error?.code === "42501" ? t.errors.forbidden : t.errors.generic,
      values,
    };
  }

  revalidatePath(BASE);
  return { tenderId: id };
}

/** Prix proposés pour un DPGF qui vient d'être lu (F-384) : nombre de postes chiffrés. */
export async function priceImportedTender(tenderId: string): Promise<number> {
  const id = z.uuid().safeParse(tenderId);
  if (!id.success) return 0;
  const { supabase, artisanId } = await requireTeamPermission("money");
  const priced = await priceTender(supabase, artisanId, id.data);
  revalidatePath(BASE);
  return priced;
}

const postsToPrice = z
  .array(
    z.object({
      designation: z.string().max(500),
      unit: z.enum(QUOTE_UNITS).nullable(),
      trade: z.array(z.string().max(40)).max(20),
    }),
  )
  .max(1000);

/** Prix proposés pour les postes nouveaux d'un DPGF (F-396), dans l'ordre reçu. */
export async function priceTenderPosts(posts: unknown): Promise<ReturnType<typeof priceColumns>[]> {
  const parsed = postsToPrice.safeParse(posts);
  const { supabase, artisanId } = await requireTeamPermission("money");
  if (!parsed.success) return [];
  const priceOf = await loadTenderPricer(supabase, artisanId);
  return (await priceOf(parsed.data)).map(priceColumns);
}

const memoSettings = z.object({
  workers: z.number().int().min(1).max(MEMO_MAX_WORKERS),
  team: z.string().max(2000),
  equipment: z.array(z.string().trim().min(1).max(100)).max(40),
  references: z.string().max(3000),
});

/**
 * Mémoire technique (F-401) : équipe, matériel et références, repris au prochain appel d'offres.
 * Rend `false` sans rien bloquer : le document, lui, est déjà téléchargé.
 */
export async function saveMemoSettings(input: unknown): Promise<boolean> {
  const parsed = memoSettings.safeParse(input);
  if (!parsed.success) return false;
  const { supabase, artisanId } = await requireTeamPermission("money");
  const { references, ...rest } = parsed.data;
  const { error } = await supabase
    .from("artisan_memo_settings")
    .upsert({ artisan_id: artisanId, ...rest, site_references: references });
  return !error;
}

/** « C'est vu » : les changements de la dernière version ne sont plus signalés (F-396). */
export async function dismissTenderVersion(tenderId: string): Promise<FormState> {
  const id = z.uuid().safeParse(tenderId);
  if (!id.success) return { error: t.errors.generic };
  const { supabase } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("artisan_dismiss_tender_version", {
    p_tender_id: id.data,
  });
  if (error) return { error: error.code === "42501" ? t.errors.forbidden : t.errors.generic };
  revalidatePath(`${BASE}/${id.data}`);
  return {};
}

const savedLine = z.object({
  id: z.uuid(),
  quantityMilli: z.number().int().min(0).max(1e12).nullable(),
  unitPriceHtCents: z.number().int().min(0).max(1e8).nullable(),
});

/** Quantités, prix et TVA de l'offre ; la base vérifie l'entreprise, la formule et le taux. */
export async function saveTender(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(text(formData, "tenderId"));
  const vat = z.coerce.number().int().safeParse(text(formData, "vat"));
  let raw: unknown = null;
  try {
    raw = JSON.parse(text(formData, "lines") ?? "[]");
  } catch {
    raw = null;
  }
  const lines = z.array(savedLine).max(1000).safeParse(raw);
  if (!id.success || !vat.success || !lines.success) return { error: t.errors.generic };
  const { supabase } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("artisan_save_tender", {
    p_tender_id: id.data,
    p_vat_rate_bp: vat.data,
    p_lines: lines.data,
  });
  if (error) {
    return { error: error.code === "42501" ? t.errors.forbidden : t.errors.generic };
  }
  revalidatePath(`${BASE}/${id.data}`);
  return { success: t.saved };
}

/**
 * Quantité d'un poste mesurée sur les plans (F-404, ADR 0573) : le calcul est refait ici avec les
 * tracés reçus. `measure` null : la mesure est retirée, la quantité d'avant revient.
 */
export async function measureTenderLine(
  lineId: string,
  measure: unknown,
): Promise<{ error: string } | { quantityMilli: number | null }> {
  const id = z.uuid().safeParse(lineId);
  const parsed = measure === null ? null : parseLineMeasure(measure);
  const done = parsed && lineMeasured(parsed);
  if (!id.success || (measure !== null && !done)) return { error: t.lineMeasure.failed };
  const { supabase } = await requireTeamPermission("money");
  const { data: tenderId, error } = await supabase.rpc("artisan_measure_tender_line", {
    p_line_id: id.data,
    ...(parsed &&
      done && { p_quantity_milli: done.quantityMilli, p_detail: done.detail, p_marks: parsed }),
  });
  if (error || !tenderId) {
    return {
      error: (error?.code === "42501" && t.errors.forbidden) || t.lineMeasure.failed,
    };
  }
  revalidatePath(`${BASE}/${tenderId}`);
  if (done) return { quantityMilli: done.quantityMilli };
  const { data: line } = await supabase
    .from("tender_lines")
    .select("quantity_milli")
    .eq("id", id.data)
    .maybeSingle();
  return { quantityMilli: line?.quantity_milli ?? null };
}

/** Nom, architecte, date de remise et suivi de l'offre. */
export async function updateTender(formData: FormData): Promise<void> {
  const id = z.uuid().safeParse(text(formData, "tenderId"));
  const status = z
    .enum(["en_cours", "envoye", "retenu", "perdu"])
    .safeParse(text(formData, "status"));
  const name = text(formData, "name")?.trim() ?? "";
  const due = text(formData, "due") ?? "";
  if (!id.success || !status.success || !name) return;
  const { supabase } = await requireTeamPermission("money");
  await supabase.rpc("artisan_update_tender", {
    p_tender_id: id.data,
    p_name: name,
    p_client_name: text(formData, "client")?.trim() || undefined,
    p_due_on: DATE.test(due) ? due : undefined,
    p_status: status.data,
  });
  revalidatePath(BASE);
  revalidatePath(`${BASE}/${id.data}`);
}

/** Suite donnée à l'offre, d'un seul bouton (F-415) : le reste de la fiche ne change pas. */
export async function setTenderStatus(
  tenderId: string,
  status: "envoye" | "retenu" | "perdu",
): Promise<{ error?: string }> {
  const parsed = z
    .object({ id: z.uuid(), status: z.enum(["envoye", "retenu", "perdu"]) })
    .safeParse({ id: tenderId, status });
  if (!parsed.success) return { error: t.next.error };
  const { supabase } = await requireTeamPermission("money");
  const { data: tender } = await supabase
    .from("tenders")
    .select("name, client_name, due_on")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!tender) return { error: t.next.error };
  const { error } = await supabase.rpc("artisan_update_tender", {
    p_tender_id: parsed.data.id,
    p_name: tender.name,
    p_client_name: tender.client_name ?? undefined,
    p_due_on: tender.due_on ?? undefined,
    p_status: parsed.data.status,
  });
  if (error) return { error: t.next.error };
  revalidatePath(BASE);
  revalidatePath(`${BASE}/${parsed.data.id}`);
  return {};
}

/** Suppression de l'appel d'offres, de ses lignes et des fichiers de l'architecte (DPGF ou plans). */
export async function deleteTender(formData: FormData): Promise<void> {
  const id = z.uuid().safeParse(text(formData, "tenderId"));
  if (!id.success) return;
  const { supabase } = await requireTeamPermission("money");
  const { data: paths } = await supabase.rpc("artisan_delete_tender", { p_tender_id: id.data });
  if (paths?.length) await supabase.storage.from("tender-files").remove(paths);
  revalidatePath(BASE);
  redirect(BASE as AnyRoute);
}

/**
 * « Reprendre un DPGF » dans l'éditeur de devis (F-138, ADR 0289) : postes chiffrés de l'appel
 * d'offres, en lignes de devis à la TVA de l'offre (0 % pour une entreprise non assujettie). Rien
 * n'est enregistré : l'artisan relit puis enregistre son devis comme d'habitude.
 */
export async function tenderLinesForQuote(
  tenderId: string,
  existingLines: number,
): Promise<
  | { ok: true; lines: TenderQuoteLine[]; skipped: number; truncated: number }
  | { ok: false; error: string }
> {
  const id = z.uuid().safeParse(tenderId);
  if (!id.success) return { ok: false, error: t.errors.generic ?? "" };
  const { supabase, artisanId } = await requireTeamPermission("money");
  const [{ data: tender }, { data: rows }, { data: artisan }, options] = await Promise.all([
    supabase.from("tenders").select("vat_rate_bp").eq("id", id.data).maybeSingle(),
    supabase
      .from("tender_lines")
      .select(
        "id, kind, lot, code, designation, unit, quantity_milli, unit_price_ht_cents, price_source, price_reference",
      )
      .eq("tender_id", id.data)
      .order("position"),
    supabase.from("artisans").select("assujetti_tva").eq("id", artisanId).maybeSingle(),
    getOptions(supabase, [id.data]),
  ]);
  if (!tender) return { ok: false, error: t.errors.generic ?? "" };
  const vat = artisan?.assujetti_tva === false ? 0 : tender.vat_rate_bp;
  // Prix de sa bibliothèque : la ligne garde son ouvrage et son coût, donc la marge du devis.
  const own = (rows ?? []).filter((r) => r.price_source === "bibliotheque");
  const works = await worksOfLines(
    supabase,
    artisanId,
    own.map((r) => ({
      designation: r.designation,
      unit: r.unit,
      origin: priceOrigin(r.price_source, r.price_reference),
    })),
  );
  // Un coût compté dans une autre unité que le poste fausserait la marge : il n'est pas repris.
  const workOf = new Map(
    own.map((r, at) => {
      const work = works[at]?.work;
      return [r.id, work?.unit === r.unit ? work : undefined];
    }),
  );
  const result = tenderQuoteLines(
    markOptions(
      (rows ?? []).map((r) => ({
        kind: r.kind as "titre" | "poste",
        lot: r.lot,
        code: r.code,
        designation: r.designation,
        unit: r.unit,
        quantityMilli: r.quantity_milli,
        unitPriceHtCents: r.unit_price_ht_cents,
        priceSource: r.price_source,
        priceReference: r.price_reference,
        workId: workOf.get(r.id)?.id,
        unitCostCents: workOf.get(r.id)?.costCents,
        option: options?.get(r.id),
      })),
    ),
    vat,
    Math.max(0, Math.floor(existingLines)),
  );
  return { ok: true, ...result };
}

// ---------------------------------------------------------------------------------------------
// DPGF depuis les plans (F-140, ADR 0291)
// ---------------------------------------------------------------------------------------------

const grid = z.number().int().min(1).max(3);
const planFile = z.object({
  path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(pdf|jpg|png)$/),
  name: z.string().max(200),
  // Zones agrandies d'une photo, lues en haute définition (F-159, ADR 0325).
  tiles: z
    .array(
      z.object({
        path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/),
        col: grid,
        row: grid,
        cols: grid,
        rows: grid,
      }),
    )
    .max(6)
    .default([]),
  // Pages d'un PDF rendues en images par le navigateur (F-159 lot 4, ADR 0328), et leur nombre
  // en tout (F-392).
  pageCount: z.number().int().min(1).max(9999).optional(),
  pages: z
    .array(
      z.object({
        path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/),
        page: z.number().int().min(1).max(999),
      }),
    )
    .max(MAX_PDF_PAGE_IMAGES)
    .default([]),
  // Zones agrandies d'une image de plan, seconde lecture des symboles (F-159 lot 7, ADR 0338) :
  // rectangle en pixels de l'image du plan (vue d'ensemble ou page rendue).
  symbolZones: z
    .array(
      z.object({
        path: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/),
        page: z.number().int().min(1).max(999),
        x: z.number().int().min(0).max(99_999),
        y: z.number().int().min(0).max(99_999),
        w: z.number().int().min(1).max(99_999),
        h: z.number().int().min(1).max(99_999),
      }),
    )
    .max(48)
    .default([]),
});

/**
 * Nouvel appel d'offres depuis les plans : les plans sont déjà déposés par le navigateur dans
 * « tender-files/<entreprise>/<uuid>.pdf|jpg|png » ; la base crée l'appel d'offres (formule,
 * fichiers et métiers vérifiés) ; le navigateur fait ensuite lire les plans par l'Edge Function.
 */
export async function createPlanTender(
  _prev: NewTenderState,
  formData: FormData,
): Promise<NewTenderState> {
  const values = {
    name: text(formData, "name")?.trim() ?? "",
    client: text(formData, "client")?.trim() ?? "",
    due: text(formData, "due") ?? "",
  };
  if (!values.name) return { fieldErrors: { name: [t.errors.name ?? ""] }, values };
  let raw: unknown = null;
  try {
    raw = JSON.parse(text(formData, "files") ?? "[]");
  } catch {
    raw = null;
  }
  const files = z.array(planFile).min(1).max(10).safeParse(raw);
  if (!files.success) return { fieldErrors: { files: [t.plan.errors.files] }, values };
  const trades = formData
    .getAll("trades")
    .filter((v): v is string => typeof v === "string" && /^[a-z0-9-]{1,60}$/.test(v));
  if (trades.length === 0) return { fieldErrors: { trades: [t.plan.errors.trades] }, values };

  const { supabase } = await requireTeamPermission("money");
  const { data: id, error } = await supabase.rpc("artisan_create_plan_tender", {
    p_name: values.name,
    p_files: files.data,
    p_trades: trades.slice(0, 20),
    p_client_name: values.client || undefined,
    p_due_on: DATE.test(values.due) ? values.due : undefined,
  });
  if (error || !id) {
    return {
      error:
        error?.code === "42501"
          ? t.errors.forbidden
          : error?.code === "22023"
            ? error.message
            : t.errors.generic,
      values,
    };
  }
  // Plans ajoutés à un DPGF (F-387) : reliés par le navigateur avec la lecture. Reliés ici, la page
  // du DPGF se rafraîchirait aussitôt et ce formulaire disparaîtrait avant de lancer la lecture.
  const dpgf = z.uuid().safeParse(text(formData, "dpgf"));
  // La lecture (souvent plus d'une minute) est lancée ensuite par le navigateur (F-264).
  revalidatePath(BASE);
  return { tenderId: id, comparedTo: dpgf.success ? dpgf.data : undefined };
}

/**
 * Plans ajoutés à un relevé déjà fait (F-392) : déposés par le navigateur, enregistrés à la suite des
 * autres ; le navigateur les fait lire ensuite. Rien n'est rafraîchi ici : la page changerait
 * pendant que son tiroir lance la lecture.
 */
export async function addPlanFiles(tenderId: string, files: unknown): Promise<FormState> {
  const id = z.uuid().safeParse(tenderId);
  const plans = z.array(planFile).min(1).max(10).safeParse(files);
  if (!id.success || !plans.success) return { error: t.plan.errors.files };
  const { supabase } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("artisan_add_plan_files", {
    p_tender_id: id.data,
    p_files: plans.data,
  });
  if (!error) return {};
  return {
    error:
      error.code === "42501"
        ? t.errors.forbidden
        : error.code === "22023"
          ? error.message
          : t.errors.generic,
  };
}

/** Retire les plans ajoutés mais pas lus, et leurs fichiers (F-392). */
export async function dropUnreadPlans(tenderId: string): Promise<FormState> {
  const id = z.uuid().safeParse(tenderId);
  if (!id.success) return { error: t.errors.generic };
  const { supabase } = await requireTeamPermission("money");
  const { data: paths, error } = await supabase.rpc("artisan_drop_unread_plans", {
    p_tender_id: id.data,
  });
  if (error) return { error: error.code === "42501" ? t.errors.forbidden : t.errors.generic };
  // Fichiers restés en trop : sans lien depuis le dossier, ils ne gênent pas l'artisan.
  if (paths.length) await supabase.storage.from("tender-files").remove(paths);
  revalidatePath(`${BASE}/${id.data}`);
  return {};
}

/** Relie un DPGF à un relevé de plans déjà fait, ou retire le lien (F-387, ADR 0556). */
export async function linkTenderPlans(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(text(formData, "tenderId"));
  const plan = z.uuid().safeParse(text(formData, "planId"));
  if (!id.success) return { error: t.errors.generic };
  const { supabase } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("artisan_link_tender_plans", {
    p_tender_id: id.data,
    p_plan_id: plan.success ? plan.data : undefined,
  });
  if (error) {
    return { error: error.code === "42501" ? t.errors.forbidden : t.errors.generic };
  }
  revalidatePath(BASE);
  revalidatePath(`${BASE}/${id.data}`);
  return {};
}

/**
 * Création d'un appel d'offres : identifiant rendu, lecture à lancer. `comparedTo` : DPGF auquel
 * relier les plans (F-387), où revenir après la lecture.
 */
export type NewTenderState = FormState & { tenderId?: string; comparedTo?: string };

const savedRoom = z.object({
  id: z.uuid().nullable(),
  level: z.string().max(40).nullable(),
  name: z.string().trim().min(1).max(80),
  areaCm2: z.number().int().min(1).max(100_000_000).nullable(),
  perimeterMm: z.number().int().min(1).max(2_000_000).nullable(),
  heightMm: z.number().int().min(1500).max(10_000).nullable(),
  wet: z.boolean(),
  habitable: z.boolean(),
});

/** Relevé corrigé par l'artisan ; une pièce modifiée ou ajoutée passe en « saisi » (base). */
export async function savePlanRooms(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(text(formData, "tenderId"));
  let raw: unknown = null;
  let rawCounts: unknown = null;
  try {
    raw = JSON.parse(text(formData, "rooms") ?? "[]");
    rawCounts = JSON.parse(text(formData, "counts") ?? "{}");
  } catch {
    raw = null;
  }
  const rooms = z.array(savedRoom).max(200).safeParse(raw);
  if (!id.success || !rooms.success) return { error: t.plan.invalid };
  const counts = normalizePlanCounts(rawCounts);
  const { supabase } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("artisan_save_plan_rooms", {
    p_tender_id: id.data,
    p_rooms: rooms.data,
    p_counts: Object.fromEntries(PLAN_COUNT_KEYS.map((k) => [k, counts[k]])),
  });
  if (error) {
    return { error: error.code === "42501" ? t.errors.forbidden : t.errors.generic };
  }
  revalidatePath(`${BASE}/${id.data}`);
  // « Continuer » avec des modifications : enregistrées, puis l'étape suivante.
  const next = text(formData, "next");
  if (next === "revetements" || next === "ouvrages") {
    redirect(`${BASE}/${id.data}?etape=${next}` as AnyRoute);
  }
  return { success: t.plan.saved };
}

const savedWork = z
  .object({
    id: z.uuid().nullable(),
    name: z.string().trim().min(1).max(120),
    kind: z.enum(PLAN_WORK_KINDS),
    quantityMilli: z.number().int().min(1).max(MAX_WORK_MILLI).nullable(),
    trade: z
      .string()
      .regex(/^[a-z0-9-]{1,60}$/)
      .nullable(),
  })
  .refine((w) => w.kind !== "nombre" || w.quantityMilli === null || w.quantityMilli % 1000 === 0);

/**
 * Ouvrages mesurés corrigés par l'artisan (F-158) ; un ouvrage ajouté ou dont la quantité change
 * passe en « saisi » (base). « Préparer le DPGF » : enregistrés, puis lots et postes calculés.
 */
export async function savePlanWorks(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(text(formData, "tenderId"));
  let raw: unknown = null;
  try {
    raw = JSON.parse(text(formData, "works") ?? "[]");
  } catch {
    raw = null;
  }
  const works = z.array(savedWork).max(200).safeParse(raw);
  if (!id.success || !works.success) return { error: t.plan.works.invalid };
  const { supabase, artisanId } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("artisan_save_plan_works", {
    p_tender_id: id.data,
    p_works: works.data,
  });
  if (error) {
    return { error: error.code === "42501" ? t.errors.forbidden : t.errors.generic };
  }
  revalidatePath(`${BASE}/${id.data}`);
  if (text(formData, "next") === "dpgf") return buildPlanDpgf(supabase, artisanId, id.data);
  // Parcours guidé : « Continuer » enregistre, puis passe aux revêtements.
  if (text(formData, "next") === "revetements") {
    redirect(`${BASE}/${id.data}?etape=revetements` as AnyRoute);
  }
  return { success: t.plan.works.saved };
}

const savedSymbol = z.object({
  type: z.enum(SYMBOL_KINDS),
  x: z.number().int().min(0).max(99_999),
  y: z.number().int().min(0).max(99_999),
  room: z.string().trim().max(80).nullable(),
  doubt: z.boolean(),
});

/**
 * Symboles d'une page de plan corrigés par l'artisan (F-159 lot 7, ADR 0337) : ajoutés, retirés,
 * changés de type, groupe « à vérifier » tranché. Les autres pages restent ; la vérification des
 * quantités du DPGF est à refaire.
 */
export async function savePlanSymbols(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(text(formData, "tenderId"));
  const file = z.coerce.number().int().min(1).max(10).safeParse(text(formData, "file"));
  const page = z.coerce.number().int().min(1).max(999).safeParse(text(formData, "page"));
  let raw: unknown = null;
  try {
    raw = JSON.parse(text(formData, "symbols") ?? "[]");
  } catch {
    raw = null;
  }
  const symbols = z.array(savedSymbol).max(600).safeParse(raw);
  if (!id.success || !file.success || !page.success || !symbols.success) {
    return { error: t.plan.works.symbols.invalid };
  }
  const { supabase } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("artisan_save_plan_symbols", {
    p_tender_id: id.data,
    p_file: file.data,
    p_page: page.data,
    p_symbols: symbols.data,
  });
  if (error) {
    return { error: error.code === "42501" ? t.errors.forbidden : t.plan.works.symbols.invalid };
  }
  revalidatePath(`${BASE}/${id.data}`);
  return { success: t.plan.works.symbols.saved };
}

const checkedPoint = z.object({
  tenderId: z.uuid(),
  key: z.string().regex(/^(piece|ouvrage|symbole):.{1,230}$/),
  target: z.uuid().nullable(),
  value: z.coerce.number().int().min(1).max(10_000_000_000).nullable(),
  heightMm: z.coerce.number().int().min(1500).max(10_000).nullable(),
});

/**
 * Point à vérifier validé (lot 56, ADR 0343) : la surface d'une pièce, la quantité d'un ouvrage
 * (tracée sur le plan ou saisie), ou un type de symbole recompté. La base enregistre la valeur et
 * note le point fait ; la vérification des quantités du DPGF est à refaire.
 */
export async function checkPlanPoint(_prev: FormState, formData: FormData): Promise<FormState> {
  // Pièce absente d'un plan ajouté (F-392) : l'artisan la retire de son relevé.
  if (text(formData, "remove")) return removePlanRoom(formData);
  const optional = (name: string) => text(formData, name) || null;
  const point = checkedPoint.safeParse({
    tenderId: text(formData, "tenderId"),
    key: text(formData, "key"),
    target: optional("target"),
    value: optional("value"),
    heightMm: optional("heightMm"),
  });
  if (!point.success) return { error: t.plan.verify.invalid };
  const { supabase } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("artisan_check_plan_point", {
    p_tender_id: point.data.tenderId,
    p_key: point.data.key,
    ...(point.data.target ? { p_target: point.data.target } : {}),
    ...(point.data.value !== null ? { p_value: point.data.value } : {}),
    ...(point.data.heightMm !== null ? { p_height_mm: point.data.heightMm } : {}),
  });
  if (error) {
    return { error: error.code === "42501" ? t.errors.forbidden : t.plan.verify.error };
  }
  revalidatePath(`${BASE}/${point.data.tenderId}`);
  return { success: t.plan.verify.saved };
}

async function removePlanRoom(formData: FormData): Promise<FormState> {
  const ids = z
    .object({ tenderId: z.uuid(), room: z.uuid() })
    .safeParse({ tenderId: text(formData, "tenderId"), room: text(formData, "remove") });
  if (!ids.success) return { error: t.plan.verify.invalid };
  const { supabase } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("artisan_remove_plan_room", {
    p_tender_id: ids.data.tenderId,
    p_room_id: ids.data.room,
  });
  if (error) return { error: error.code === "42501" ? t.errors.forbidden : t.plan.verify.error };
  revalidatePath(`${BASE}/${ids.data.tenderId}`);
  return { success: t.plan.verify.saved };
}

/** Lots de l'appel d'offres cochés par l'artisan (F-159 lot 6) : métiers, et « Démolition ». */
export async function setPlanLots(tenderId: string, lots: string[]): Promise<FormState> {
  const id = z.uuid().safeParse(tenderId);
  const codes = z
    .array(z.string().regex(/^[a-z0-9-]{1,60}$/))
    .min(1)
    .max(20)
    .safeParse(lots);
  if (!id.success || !codes.success) return { error: t.plan.works.notes.lotsError };
  const { supabase } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("artisan_set_plan_trades", {
    p_tender_id: id.data,
    p_trades: codes.data,
  });
  if (error) {
    return {
      error: error.code === "42501" ? t.errors.forbidden : t.plan.works.notes.lotsError,
    };
  }
  revalidatePath(`${BASE}/${id.data}`);
  return {};
}

const points = z
  .string()
  .max(4000)
  .regex(/^-?\d{1,5},-?\d{1,5}( -?\d{1,5},-?\d{1,5})*$/);
const markBase = {
  name: z.string().trim().min(1).max(120),
  file: z.number().int().min(1).max(10),
  // Page mesurée : 1 pour une photo, la page rendue en image pour un PDF.
  page: z.number().int().min(1).max(999).default(1),
  points,
};
const planMeasure = z.discriminatedUnion("kind", [
  z.object({
    ...markBase,
    kind: z.literal("surface"),
    roomId: z.uuid().nullable(),
    areaCm2: z.number().int().min(1).max(99_999_999),
    perimeterMm: z.number().int().min(1).max(999_999),
  }),
  z.object({
    ...markBase,
    kind: z.literal("longueur"),
    quantityMilli: z.number().int().min(1).max(9_999_999_999),
    trade: z
      .string()
      .regex(/^[a-z0-9-]{1,60}$/)
      .nullable(),
  }),
  z.object({
    ...markBase,
    kind: z.literal("comptage"),
    quantityMilli: z.number().int().min(1000).max(99_999_000).multipleOf(1000),
    trade: z
      .string()
      .regex(/^[a-z0-9-]{1,60}$/)
      .nullable(),
  }),
]);

/**
 * Mesures tracées à la main sur le plan (F-159 lot 3, ADR 0327) : calculées par packages/core dans
 * le navigateur, vérifiées puis rangées par la base (pièces et ouvrages « tracés à la main »).
 */
export async function addPlanMeasures(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(text(formData, "tenderId"));
  let raw: unknown = null;
  try {
    raw = JSON.parse(text(formData, "measures") ?? "[]");
  } catch {
    raw = null;
  }
  const measures = z.array(planMeasure).min(1).max(MAX_PLAN_MARKS).safeParse(raw);
  if (!id.success || !measures.success) return { error: t.plan.measure.invalid };
  const { supabase } = await requireTeamPermission("money");
  const { data: count, error } = await supabase.rpc("artisan_add_plan_measures", {
    p_tender_id: id.data,
    p_measures: measures.data,
  });
  if (error) {
    return {
      error:
        error.code === "42501"
          ? t.errors.forbidden
          : error.code === "22023"
            ? error.message
            : t.plan.measure.invalid,
    };
  }
  revalidatePath(`${BASE}/${id.data}`);
  redirect(`${BASE}/${id.data}?etape=releve&mesures=${count ?? measures.data.length}` as AnyRoute);
}

const buildingWork = z.object({
  building: z.enum(BUILDING_KEYS),
  name: z.string().trim().min(1).max(120),
  kind: z.enum(PLAN_WORK_KINDS),
  quantityMilli: z.number().int().min(1).max(MAX_WORK_MILLI),
  source: z.literal("calcul"),
  detail: z.string().trim().max(300).nullable(),
  trade: z.enum(BUILDING_TRADES),
  file: z.number().int().min(1).max(10).nullable(),
  page: z.number().int().min(1).max(999).nullable(),
});

/**
 * Le bâtiment (F-434, ADR 0601) : contour, mesures et postes choisis. Les quantités sont celles que
 * l'artisan a sous les yeux, calculées par packages/core ; la base remplace les postes d'avant sans
 * toucher à ceux qu'il a corrigés à la main.
 */
export async function savePlanBuilding(_prev: FormState, formData: FormData): Promise<FormState> {
  const b = t.plan.building;
  const id = z.uuid().safeParse(text(formData, "tenderId"));
  let raw: { building?: unknown; works?: unknown } = {};
  try {
    raw = {
      building: JSON.parse(text(formData, "building") ?? "null"),
      works: JSON.parse(text(formData, "works") ?? "[]"),
    };
  } catch {
    raw = {};
  }
  const saved = parseSavedBuilding(raw.building);
  const works = z.array(buildingWork).max(BUILDING_KEYS.length).safeParse(raw.works);
  if (!id.success || !saved || !works.success) return { error: b.invalid };
  const { contour } = saved;
  const { supabase } = await requireTeamPermission("money");
  const { data: count, error } = await supabase.rpc("artisan_save_plan_building", {
    p_tender_id: id.data,
    p_building: {
      ...saved.building,
      contour: contour && { ...contour, points: contourText(contour.points) },
      off: saved.off,
    },
    p_works: works.data,
  });
  if (error) {
    return { error: error.code === "42501" ? t.errors.forbidden : b.invalid };
  }
  revalidatePath(`${BASE}/${id.data}`);
  redirect(`${BASE}/${id.data}?etape=ouvrages&batiment=${count ?? works.data.length}` as AnyRoute);
}

const finish = z.object({
  id: z.uuid(),
  floor: z.enum(FLOOR_FINISHES),
  walls: z.enum(WALL_FINISHES),
  ceiling: z.enum(CEILING_FINISHES),
  tileHeightMm: z.number().int().min(100).max(4000).nullable(),
});

/**
 * Création du DPGF depuis le relevé (ADR 0292) : revêtements enregistrés, puis lots et postes
 * calculés par métier (packages/core), prix repris des anciens devis, enregistrés par la base
 * (formule et entreprise vérifiées). La vérification des quantités est à refaire.
 */
export async function createPlanDpgf(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(text(formData, "tenderId"));
  let raw: unknown = null;
  try {
    raw = JSON.parse(text(formData, "finishes") ?? "[]");
  } catch {
    raw = null;
  }
  const finishes = z.array(finish).max(200).safeParse(raw);
  if (!id.success || !finishes.success) return { error: t.plan.finishes.invalid };
  const { supabase, artisanId } = await requireTeamPermission("money");
  const { error: finishError } = await supabase.rpc("artisan_save_plan_finishes", {
    p_tender_id: id.data,
    p_finishes: finishes.data,
  });
  if (finishError) {
    return { error: finishError.code === "42501" ? t.errors.forbidden : t.errors.generic };
  }
  // Plans d'un DPGF de l'architecte (F-387) : les choix servent à le contrôler, sans créer de DPGF.
  const compareWith = z.uuid().safeParse(text(formData, "compareWith"));
  if (compareWith.success) {
    revalidatePath(`${BASE}/${id.data}`);
    revalidatePath(`${BASE}/${compareWith.data}`);
    redirect(`${BASE}/${compareWith.data}#controle` as AnyRoute);
  }
  return buildPlanDpgf(supabase, artisanId, id.data);
}

/** DPGF recalculé (rebuildPlanDpgf), puis sa page ; rend une erreur si la base refuse. */
async function buildPlanDpgf(
  supabase: Awaited<ReturnType<typeof requireTeamPermission>>["supabase"],
  artisanId: string,
  tenderId: string,
): Promise<FormState> {
  const built = await rebuildPlanDpgf(supabase, artisanId, tenderId);
  if ("error" in built) return built;
  revalidatePath(`${BASE}/${tenderId}`);
  const query = new URLSearchParams({
    dpgf: "ok",
    lots: String(built.figures.lots),
    postes: String(built.figures.posts),
    manque: String(built.figures.missing),
  });
  redirect(`${BASE}/${tenderId}?${query}` as AnyRoute);
}

/**
 * Poste ajouté à la main dans un DPGF reçu (F-388) : il entre à la fin de son lot, avec le prix de
 * l'artisan ou celui que MENAO propose. L'architecte retrouve son cadre intact : le poste part à
 * part dans le fichier Excel.
 */
export async function addTenderPost(input: {
  tenderId: string;
  lot: string | null;
  designation: string;
  unit: string;
  quantity: string;
  price: string;
}): Promise<{ error?: string }> {
  const a = t.addPost;
  const id = z.uuid().safeParse(input.tenderId);
  const designation = input.designation.replace(/\s+/g, " ").trim().slice(0, 500);
  const unit = dpgfUnit(input.unit);
  const quantityMilli = parseQuantity(input.quantity);
  const typed = input.price.trim() ? parseEuros(input.price) : null;
  if (!id.success || !designation || !unit) return { error: a.invalid };
  if (quantityMilli === null || (input.price.trim() && typed === null)) {
    return { error: a.invalid };
  }
  const { supabase, artisanId } = await requireTeamPermission("money");
  const proposed =
    typed === null
      ? (await (await loadTenderPricer(supabase, artisanId))([{ designation, unit }]))[0]
      : null;
  const { error } = await supabase.rpc("artisan_add_tender_lines", {
    p_tender_id: id.data,
    p_lines: [
      {
        lot: input.lot,
        designation,
        unit,
        unitLabel: units[unit],
        quantityMilli,
        ...(typed === null
          ? priceColumns(proposed)
          : { unitPriceHtCents: typed, priceSource: "manuel", priceReference: null }),
      },
    ],
  });
  if (error) {
    return {
      error:
        error.code === "42501"
          ? t.errors.forbidden
          : error.code === "22023"
            ? error.message
            : a.error,
    };
  }
  revalidatePath(`${BASE}/${id.data}`);
  return {};
}

/** Retire un poste ajouté ; la base refuse d'ôter un poste de l'architecte. */
export async function removeTenderPost(
  tenderId: string,
  lineId: string,
): Promise<{ error?: string }> {
  if (!z.uuid().safeParse(tenderId).success || !z.uuid().safeParse(lineId).success) {
    return { error: t.addPost.error };
  }
  const { supabase } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("artisan_remove_tender_line", { p_line_id: lineId });
  if (error) return { error: error.code === "22023" ? error.message : t.addPost.error };
  revalidatePath(`${BASE}/${tenderId}`);
  return {};
}

const optionPosts = z.array(z.uuid()).max(1000);
/** Options et variantes (F-414) : postes hors du total, et ceux que l'artisan ramène dans l'offre. */
export async function setTenderOptions(
  tenderId: string,
  options: string[],
  base: string[],
): Promise<{ error?: string }> {
  const chosen = z
    .object({ id: z.uuid(), options: optionPosts, base: optionPosts })
    .safeParse({ id: tenderId, options, base });
  if (!chosen.success) return { error: t.options.error };
  const { supabase } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("artisan_set_tender_options", {
    p_tender_id: chosen.data.id,
    p_options: chosen.data.options,
    p_base: chosen.data.base,
  });
  if (error) return { error: t.options.error };
  revalidatePath(`${BASE}/${tenderId}`);
  return {};
}

/** « J'ai vérifié les quantités » : condition de l'export d'un DPGF créé depuis les plans. */
export async function checkTenderQuantities(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const id = z.uuid().safeParse(text(formData, "tenderId"));
  if (!id.success) return { error: t.plan.check.error };
  const { supabase } = await requireTeamPermission("money");
  const { error } = await supabase.rpc("artisan_check_tender_quantities", {
    p_tender_id: id.data,
    p_checked: text(formData, "checked") === "true",
  });
  if (error) return { error: error.code === "22023" ? error.message : t.plan.check.error };
  revalidatePath(`${BASE}/${id.data}`);
  return {};
}
