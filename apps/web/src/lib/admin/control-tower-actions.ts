"use server";

import {
  ACQUISITION_CHANNELS,
  AD_CAMPAIGN_STATUSES,
  COMMERCIAL_SECTORS,
  eurosToCents,
} from "@menao/core";
import type { Database } from "@menao/db";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { text, type FormState } from "@/lib/auth/form";
import type { AnyRoute } from "@/lib/route";
import { requireAct } from "./guard";

/**
 * Tour de contrôle des demandes (F-221, ADR 0420) : campagnes d'une case, dépenses d'un jour et
 * réglages. La base vérifie l'admin (double authentification), les règles et journalise.
 */

const t = fr.admin.tower;
const PATH = "/admin/tour-de-controle";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CODE = /^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const EXTERNAL_ID = /^\d{5,25}$/;
const CAMPAIGN_FIELDS = [
  "nom",
  "code",
  "canal",
  "metier",
  "secteur",
  "budget",
  "statut",
  "lien",
  "notes",
  "regie",
] as const;

type Functions = Database["public"]["Functions"];
type CampaignArgs = Functions["admin_save_ad_campaign"]["Args"];
type SpendArgs = Functions["admin_save_ad_spend"]["Args"];
type RegieArgs = Functions["admin_set_ad_campaign_regie"]["Args"];

/** Message d'erreur de la base : 22023 = règle métier, montré tel quel ; sinon message générique. */
const dbError = (error: { code: string; message: string }) =>
  error.code === "22023" ? error.message : t.errors.generic;

const formValues = (formData: FormData, names: readonly string[]) =>
  Object.fromEntries(names.map((name) => [name, text(formData, name) ?? ""]));

/**
 * Retour sur la tour, à l'endroit d'où le formulaire a été envoyé (case, vue, mois), avec le
 * message de réussite dans l'adresse. `retour` : paramètres d'adresse, sans `fait`.
 */
function back(
  formData: FormData,
  done: string,
  drop: readonly string[] = [],
  set: Readonly<Record<string, string>> = {},
): never {
  const raw = text(formData, "retour") ?? "";
  const params = new URLSearchParams(/^[\w:=&%.-]{0,200}$/.test(raw) ? raw : "");
  for (const name of ["fait", ...drop]) params.delete(name);
  for (const [name, value] of Object.entries(set)) params.set(name, value);
  params.set("fait", done);
  redirect(`${PATH}?${params.toString()}` as AnyRoute);
}

const campaignSchema = z.object({
  nom: z.string().trim().min(1, t.errors.name).max(80, t.errors.name),
  canal: z.enum(ACQUISITION_CHANNELS, { error: t.errors.channel }),
  metier: z.string().regex(/^[a-z0-9-]{1,60}$/, t.errors.trade),
  secteur: z.coerce
    .number({ error: t.errors.sector })
    .int()
    .refine((n) => COMMERCIAL_SECTORS.some((s) => s.number === n), t.errors.sector),
  statut: z.enum(AD_CAMPAIGN_STATUSES, { error: t.errors.status }),
  lien: z
    .string()
    .trim()
    .max(500, t.errors.link)
    .refine((v) => v === "" || v.startsWith("https://"), t.errors.link),
  notes: z.string().trim().max(1000, t.errors.notes),
});

/**
 * Campagne d'une case : création (avec son code de lien, définitif) ou modification du nom, du
 * canal, de la case, du budget par jour, du statut, du lien de la régie et des notes. L'identifiant
 * de la campagne chez Meta (relevé automatique, ADR 0424) est enregistré à part : champ vide sur
 * une campagne existante, elle n'est plus relevée.
 */
export async function saveAdCampaign(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, CAMPAIGN_FIELDS);
  const id = text(formData, "id") ?? "";
  if (id && !UUID.test(id)) return { error: t.errors.generic, values };

  const parsed = campaignSchema.safeParse(values);
  const fieldErrors: Record<string, string[]> = parsed.success
    ? {}
    : (z.flattenError(parsed.error).fieldErrors as Record<string, string[]>);
  const code = (values.code ?? "").trim().toLowerCase();
  if (!id && !CODE.test(code)) fieldErrors.code = [t.errors.code];
  const budget = eurosToCents(values.budget);
  if (budget === null || Number.isNaN(budget) || budget > 500_000) {
    fieldErrors.budget = [t.errors.budget];
  }
  const externalId = (values.regie ?? "").trim();
  if (externalId && !EXTERNAL_ID.test(externalId)) fieldErrors.regie = [t.errors.externalId];
  else if (externalId && values.canal !== "meta") fieldErrors.regie = [t.errors.externalChannel];
  if (!parsed.success || Object.keys(fieldErrors).length > 0) return { fieldErrors, values };

  const { supabase } = await requireAct("croissance");
  const args = {
    p_nom: parsed.data.nom,
    p_canal: parsed.data.canal,
    p_trade_code: parsed.data.metier,
    p_secteur: parsed.data.secteur,
    p_budget_jour: budget,
    p_statut: parsed.data.statut,
    p_code: id ? null : code,
    p_id: id || null,
    p_lien: parsed.data.lien || null,
    p_notes: parsed.data.notes || null,
  };
  const { data: saved, error } = await supabase.rpc("admin_save_ad_campaign", args as CampaignArgs);
  if (error) return { error: dbError(error), values };
  if (saved && (id || externalId)) {
    const link = { p_id: saved, p_regie_id: externalId || null };
    const { error: linkError } = await supabase.rpc(
      "admin_set_ad_campaign_regie",
      link as RegieArgs,
    );
    // La campagne est enregistrée : seul le rattachement est à reprendre, sur sa fiche.
    if (linkError) {
      revalidatePath(PATH);
      if (id) return { error: dbError(linkError), values };
      back(formData, "rattachement", ["nouvelle"], { vue: "campagnes", campagne: saved });
    }
  }
  revalidatePath(PATH);
  back(formData, "campagne", ["campagne", "nouvelle"]);
}

/**
 * Dépenses d'un jour : un champ `depense:<campagne>` par campagne, en euros. Un champ vide n'est
 * pas modifié ; « 0 » enregistre une journée sans dépense.
 */
export async function saveAdSpend(_prev: FormState, formData: FormData): Promise<FormState> {
  const day = text(formData, "jour") ?? "";
  const values: Record<string, string> = { jour: day };
  const fieldErrors: Record<string, string[]> = {};
  const amounts: { campaign: string; cents: number }[] = [];
  for (const [name, value] of formData.entries()) {
    if (!name.startsWith("depense:") || typeof value !== "string") continue;
    values[name] = value;
    const campaign = name.slice("depense:".length);
    const cents = eurosToCents(value);
    if (cents === null) continue;
    if (!UUID.test(campaign) || Number.isNaN(cents) || cents > 10_000_000) {
      fieldErrors[name] = [t.errors.amount];
    } else {
      amounts.push({ campaign, cents });
    }
  }
  if (!DAY.test(day)) fieldErrors.jour = [t.errors.day];
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors, values };
  if (amounts.length === 0) return { error: t.errors.noAmount, values };

  const { supabase } = await requireAct("croissance");
  for (const { campaign, cents } of amounts) {
    const args: SpendArgs = { p_campaign_id: campaign, p_jour: day, p_depense: cents };
    const { error } = await supabase.rpc("admin_save_ad_spend", args);
    if (error) return { error: dbError(error), values };
  }
  revalidatePath(PATH);
  back(formData, "depenses");
}

/**
 * Réglages de la tour : priorité au moins servi, plafond de dépense par artisan et par mois,
 * coût de référence d'une demande (platform_settings, journalisé).
 */
export async function saveTowerSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["plafond", "cout", "rayon"]);
  const cap = eurosToCents(values.plafond);
  const cost = eurosToCents(values.cout);
  const fieldErrors: Record<string, string[]> = {};
  if (cap === null || Number.isNaN(cap) || cap < 100 || cap > 100_000) {
    fieldErrors.plafond = [t.errors.cap];
  }
  if (cost === null || Number.isNaN(cost) || cost < 100 || cost > 50_000) {
    fieldErrors.cout = [t.errors.cost];
  }
  // Rayon des artisans locaux dans le classement (ADR 0425) : 0 coupe la règle.
  const radius = /^\d{1,3}$/.test(values.rayon ?? "") ? Number(values.rayon) : null;
  if (radius === null || radius > 100) fieldErrors.rayon = [t.errors.radius];
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors, values };

  const { supabase } = await requireAct("reglages");
  const settings: [string, boolean | number][] = [
    ["classement_rayon_local_km", radius as number],
    ["priorite_moins_servi", formData.get("priorite") === "on"],
    ["pub_plafond_artisan_mois", cap as number],
    ["pub_cout_demande_reference", cost as number],
  ];
  for (const [key, value] of settings) {
    const { error } = await supabase.rpc("admin_set_platform_setting", {
      p_key: key,
      p_value: value,
    });
    if (error) return { error: dbError(error), values };
  }
  revalidatePath(PATH);
  back(formData, "reglages");
}

/**
 * Relevé des dépenses chez Meta, tout de suite (F-225, ADR 0424) : l'Edge Function ads-sync lit
 * Meta (lecture seule) et enregistre l'état du relevé, que la tour affiche au retour. Seul un
 * refus (accès, trop de demandes, fonction injoignable) est signalé ici.
 */
export async function syncAds(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireAct("croissance");
  const { data, error } = await supabase.functions.invoke<{ status: string }>("ads-sync", {
    method: "POST",
    body: { regie: "meta" },
  });
  let status = data?.status ?? "unavailable";
  if (error instanceof FunctionsHttpError) {
    const parsed = (await error.context.json().catch(() => null)) as { status?: string } | null;
    status = parsed?.status ?? "unavailable";
  }
  if (status === "rate_limited") return { error: t.sync.errors.rateLimited };
  if (status !== "ok" && status !== "erreur" && status !== "non_configure") {
    return { error: t.sync.errors.unavailable };
  }
  revalidatePath(PATH);
  back(formData, status === "ok" ? "releve" : "releve-echec");
}
