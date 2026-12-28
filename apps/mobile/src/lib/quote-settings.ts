import {
  DEFAULT_DEPOSIT_PERCENT,
  DEFAULT_START_PERCENT,
  QUOTE_VALIDITY_DAYS,
  documentStyle,
  parisToday,
  parseCoefficient,
  parseEuros,
  parseRatePercent,
  quoteRetentionFrom,
  type DocumentColor,
  type DocumentStyle,
  type DocumentTemplate,
  type QuoteRetention,
  parseInstallments,
  type InstallmentsSettings,
} from "@menao/core";
import { issuerData, type QuoteDocument, type QuotePdfData } from "@menao/documents";
import {
  documentStyleSchema,
  paymentDefaultsSchema,
  quotePresentationSchema,
  retentionSchema,
  QUOTE_REMINDER_DEFAULTS,
} from "@menao/validation";
import { fr } from "@/i18n/fr";
import { refreshWorkPrices } from "./library-prices";
import { loadPlanRights } from "./plan";
import { saveQuoteReminders } from "./pro-clients";
import { signedUrl } from "./signed-urls";
import { supabase } from "./supabase";
import { myArtisanKey } from "./team";
import type { SaveResult } from "./use-auto-save";
import { percentText, retentionColumns } from "./quote-settings-view";

/**
 * « Mes réglages de devis » dans l'application (lot 116, F-307, ADR 0499), comme sur le site :
 * Mes prix, Mes conditions (TVA, validité, échéancier, relances) et Mon document (modèle, couleur,
 * logo, note), plus l'émetteur du devis d'exemple. Patron (RLS et fonctions de la base) ; chaque
 * réglage s'enregistre seul, colonne par colonne, dès qu'il change.
 */

/** Clé partagée par la liste des blocs et chaque bloc : données affichées aussitôt. */
export const QUOTE_SETTINGS_KEY = "quote-settings";

export type QuoteSettings = {
  /** Brouillon automatique compris dans la formule (Premium et Ultimate). */
  autoDraftAllowed: boolean;
  autoDraft: boolean;
  prices: {
    hourPriceCents: number | null;
    hourCostCents: number | null;
    coefBp: number;
    alertBp: number | null;
  };
  /** Franchise en base de TVA : pas de choix de taux. */
  vatExempt: boolean;
  defaultVatBp: number | null;
  validityDays: number;
  note: string;
  schedule: { deposit: number; start: number };
  /** Paiement en plusieurs fois avec Alma (F-447) ; null : base pas à jour, réglage masqué. */
  installments: InstallmentsSettings | null;
  reminders: { days: number; beforeEnd: boolean; message: string };
  /**
   * Retenue de garantie proposée sur chaque nouveau devis (F-308) ; `undefined` si la base ne la
   * connaît pas encore (le réglage est alors masqué).
   */
  retention?: QuoteRetention;
  style: DocumentStyle;
  /** Logo de Mon entreprise (espace privé, lien signé). */
  logo: { path: string; url: string } | null;
  /** Émetteur du devis d'exemple : la vraie entreprise, comme sur ses devis. */
  issuer: QuotePdfData["issuer"];
};

/** Réglages et entreprise ; null en cas d'erreur de lecture. */
export async function loadQuoteSettings(): Promise<QuoteSettings | null> {
  const artisanId = await myArtisanKey();
  const [
    rights,
    settingsRes,
    styleRes,
    retentionRes,
    artisanRes,
    decennaleRes,
    authRes,
    installmentsRes,
  ] = await Promise.all([
    loadPlanRights(),
    supabase
      .from("artisan_pricing_settings")
      .select(
        "auto_draft, hour_cost_cents, hour_price_cents, supply_coef_bp, margin_alert_bp, default_vat_bp, validity_days, quote_note, quote_reminder_days, quote_reminder_before_end, quote_reminder_message",
      )
      .maybeSingle(),
    // Lu à part : une base pas encore à jour n'empêche pas de lire les autres réglages.
    supabase
      .from("artisan_pricing_settings")
      .select("document_template, document_color")
      .maybeSingle(),
    // Retenue par défaut (F-308) lue à part pour la même raison.
    supabase
      .from("artisan_pricing_settings")
      .select("default_retention_mode, default_retention_percent")
      .maybeSingle(),
    supabase
      .from("artisans")
      .select(
        "user_id, raison_sociale, nom_commercial, forme_juridique_code, siret, tva_intracom, assujetti_tva, adresse_ligne, adresse_code_postal, adresse_commune, logo_path, decennale_non_soumis, default_deposit_percent, default_start_percent",
      )
      .eq("id", artisanId)
      .maybeSingle(),
    // Attestation décennale de l'exemple : comme l'émetteur figé des documents (sauf refusée).
    supabase
      .from("artisan_documents")
      .select("assureur, numero, couverture, date_fin, status")
      .eq("artisan_id", artisanId)
      .eq("type", "decennale")
      .neq("status", "refuse")
      .order("status", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.auth.getUser(),
    supabase.rpc("artisan_installments"),
  ]);
  const a = artisanRes.data;
  if (settingsRes.error || artisanRes.error || !a) return null;
  const s = settingsRes.data;
  const user = authRes.data.user;
  // Contact de l'exemple : celui du patron ; un membre de l'équipe ne lit pas le sien.
  const owner = user !== null && user.id === a.user_id;
  const [{ data: profile }, logoUrl] = await Promise.all([
    owner
      ? supabase.from("profiles").select("phone").eq("user_id", user.id).maybeSingle()
      : Promise.resolve({ data: null }),
    signedUrl("artisan-logos", a.logo_path),
  ]);
  const d = decennaleRes.data;
  const snapshot: QuoteDocument["issuer"] = {
    raison_sociale: a.raison_sociale,
    nom_commercial: a.nom_commercial,
    forme_juridique_code: a.forme_juridique_code,
    siret: a.siret,
    tva_intracom: a.tva_intracom,
    assujetti_tva: a.assujetti_tva,
    adresse_ligne: a.adresse_ligne,
    code_postal: a.adresse_code_postal,
    commune: a.adresse_commune,
    email: owner ? (user.email ?? null) : null,
    phone: profile?.phone ?? null,
    decennale_non_soumis: a.decennale_non_soumis ?? false,
    decennale: d
      ? { assureur: d.assureur, numero: d.numero, couverture: d.couverture, date_fin: d.date_fin }
      : null,
  };
  const issuer = issuerData(snapshot, parisToday());
  return {
    autoDraftAllowed: rights?.quoteDraft === true,
    autoDraft: s?.auto_draft ?? true,
    prices: {
      hourPriceCents: s?.hour_price_cents ?? null,
      hourCostCents: s?.hour_cost_cents ?? null,
      coefBp: s?.supply_coef_bp ?? 10_000,
      alertBp: s?.margin_alert_bp ?? null,
    },
    vatExempt: a.assujetti_tva === false,
    defaultVatBp: s?.default_vat_bp ?? null,
    validityDays: s?.validity_days ?? QUOTE_VALIDITY_DAYS,
    note: s?.quote_note ?? "",
    schedule: {
      deposit: a.default_deposit_percent ?? DEFAULT_DEPOSIT_PERCENT,
      start: a.default_start_percent ?? DEFAULT_START_PERCENT,
    },
    installments: parseInstallments(installmentsRes.data),
    reminders: {
      days: s?.quote_reminder_days ?? QUOTE_REMINDER_DEFAULTS.days,
      beforeEnd: s?.quote_reminder_before_end ?? QUOTE_REMINDER_DEFAULTS.beforeEnd,
      message: s?.quote_reminder_message ?? QUOTE_REMINDER_DEFAULTS.message,
    },
    retention: retentionRes.error
      ? undefined
      : quoteRetentionFrom(
          retentionRes.data?.default_retention_mode,
          retentionRes.data?.default_retention_percent,
        ),
    style: documentStyle({
      template: styleRes.data?.document_template,
      color: styleRes.data?.document_color,
    }),
    logo: a.logo_path && logoUrl ? { path: a.logo_path, url: logoUrl } : null,
    issuer: { ...issuer, name: issuer.name || fr.proQuoteSettings.sampleCompany },
  };
}

const t = fr.proQuoteSettings;
const failed = (error: string): SaveResult => ({ ok: false, error });

/** Erreur de la base : message des règles (22023, 42501), sinon message générique. */
const ruleError = (error: { code?: string; message: string }) =>
  error.code === "22023" || error.code === "42501" ? error.message : t.saveError;

type PricingColumns = {
  hour_price_cents?: number | null;
  hour_cost_cents?: number | null;
  supply_coef_bp?: number;
  margin_alert_bp?: number | null;
  default_vat_bp?: number | null;
  validity_days?: number;
  quote_note?: string | null;
  document_template?: DocumentTemplate;
  document_color?: DocumentColor;
  default_retention_mode?: "retenue" | "caution" | null;
  default_retention_percent?: number | null;
};

/** Écrit les seules colonnes données des réglages de l'entreprise (RLS : l'entreprise seule). */
async function upsertSettings(columns: PricingColumns): Promise<SaveResult> {
  const { error } = await supabase
    .from("artisan_pricing_settings")
    .upsert({ artisan_id: await myArtisanKey(), ...columns });
  return error ? failed(t.saveError) : { ok: true };
}

/** Prix enregistrés des ouvrages recalculés après un changement de prix (F-141), comme le site. */
async function withWorkPrices(result: SaveResult): Promise<SaveResult> {
  if (result.ok) await refreshWorkPrices().catch(() => undefined);
  return result;
}

/** Montant en euros saisi (« 55 », « 55,50 ») ; vide = null ; invalide = undefined. */
function euros(value: string): number | null | undefined {
  if (!value.trim()) return null;
  return parseEuros(value) ?? undefined;
}

/** « Mes prix › Prix de l'heure » (vide : pas de prix de l'heure). */
export async function saveHourPrice(text: string): Promise<SaveResult> {
  const cents = euros(text);
  if (cents === undefined) return failed(t.prices.invalidEuros);
  return withWorkPrices(await upsertSettings({ hour_price_cents: cents }));
}

/** « Mes prix › Coût de l'heure » (vide : coût inconnu). */
export async function saveHourCost(text: string): Promise<SaveResult> {
  const cents = euros(text);
  if (cents === undefined) return failed(t.prices.invalidEuros);
  return withWorkPrices(await upsertSettings({ hour_cost_cents: cents }));
}

/** « Mes prix › Coefficient des fournitures » (vide : 1,00). */
export async function saveCoefficient(text: string): Promise<SaveResult> {
  const bp = text.trim() ? parseCoefficient(text.trim()) : 10_000;
  if (bp === null) return failed(t.prices.invalidCoef);
  return withWorkPrices(await upsertSettings({ supply_coef_bp: bp }));
}

/** « Mes prix › Alerte de marge » (vide : pas d'alerte). */
export async function saveMarginAlert(text: string): Promise<SaveResult> {
  const bp = text.trim() ? parseRatePercent(text.trim()) : null;
  if (text.trim() && bp === null) return failed(t.prices.invalidAlert);
  return upsertSettings({ margin_alert_bp: bp });
}

/** « Préparer un brouillon dès que j'accepte une demande » (F-235, ADR 0433). */
export async function saveAutoDraft(on: boolean): Promise<SaveResult> {
  const { error } = await supabase.rpc("artisan_set_auto_draft", { p_on: on });
  return error ? failed(ruleError(error)) : { ok: true };
}

const presentation = quotePresentationSchema.shape;

/** « Mes conditions › TVA proposée » (null : selon la ligne). Mêmes règles que le site (F-236). */
export async function saveDefaultVat(bp: number | null): Promise<SaveResult> {
  const parsed = presentation.defaultVatBp.safeParse(bp === null ? "" : String(bp));
  if (!parsed.success) return failed(parsed.error.issues[0]?.message ?? t.saveError);
  return upsertSettings({ default_vat_bp: parsed.data });
}

/** « Mes conditions › Validité » (15, 30, 60 ou 90 jours). */
export async function saveValidity(days: number): Promise<SaveResult> {
  const parsed = presentation.validityDays.safeParse(String(days));
  if (!parsed.success) return failed(parsed.error.issues[0]?.message ?? t.saveError);
  return upsertSettings({ validity_days: parsed.data });
}

/** « Mon document › Note en bas de vos devis » (vide : aucune note). */
export async function saveQuoteNote(text: string): Promise<SaveResult> {
  const parsed = presentation.note.safeParse(text);
  if (!parsed.success) return failed(parsed.error.issues[0]?.message ?? t.saveError);
  return upsertSettings({ quote_note: parsed.data || null });
}

/** « Mes conditions › Échéancier » (F-146) : le solde reste calculé, au moins 1 %. */
export async function saveSchedule(input: { deposit: string; start: string }): Promise<SaveResult> {
  const parsed = paymentDefaultsSchema.safeParse({
    depositPercent: percentText(input.deposit),
    startPercent: percentText(input.start),
  });
  if (!parsed.success) return failed(parsed.error.issues[0]?.message ?? t.saveError);
  const { error } = await supabase.rpc("set_payment_defaults", {
    p_deposit_percent: parsed.data.depositPercent,
    p_start_percent: parsed.data.startPercent,
  });
  return error ? failed(ruleError(error)) : { ok: true };
}

/** « Mes conditions › Paiement en plusieurs fois » (F-447) : la base relit les droits. */
export async function saveInstallments(on: boolean): Promise<SaveResult> {
  const { error } = await supabase.rpc("artisan_set_installments", { p_on: on });
  return error ? failed(ruleError(error)) : { ok: true };
}

/** « Mes conditions › Relances » (F-285, F-306) : délai (0 : aucune), avant la fin, mot ajouté. */
export async function saveReminders(input: {
  days: number;
  beforeEnd: boolean;
  message: string;
}): Promise<SaveResult> {
  const result = await saveQuoteReminders({ ...input, days: String(input.days) });
  if (result.ok) return { ok: true };
  const field = result.fieldErrors ? Object.values(result.fieldErrors).flat()[0] : undefined;
  return failed(result.error ?? field ?? t.saveError);
}

/** « Mon document › Modèle » : prochains devis, factures, acomptes et avenants. */
export async function saveDocumentTemplate(template: DocumentTemplate): Promise<SaveResult> {
  const parsed = documentStyleSchema.shape.template.safeParse(template);
  if (!parsed.success) return failed(t.saveError);
  return upsertSettings({ document_template: parsed.data });
}

/** « Mon document › Couleur » : une des six teintes lisibles à l'impression. */
export async function saveDocumentColor(color: DocumentColor): Promise<SaveResult> {
  const parsed = documentStyleSchema.shape.color.safeParse(color);
  if (!parsed.success) return failed(t.saveError);
  return upsertSettings({ document_color: parsed.data });
}

/**
 * « Mes conditions › Retenue de garantie par défaut » (F-308) : aucune, retenue de 1 à 5 % ou
 * caution bancaire ; le mode et le taux s'écrivent ensemble. Proposée sur chaque nouveau devis.
 */
export async function saveDefaultRetention(retention: QuoteRetention): Promise<SaveResult> {
  const parsed = retentionSchema.safeParse(retention);
  if (!parsed.success) return failed(parsed.error.issues[0]?.message ?? t.saveError);
  return upsertSettings(retentionColumns(parsed.data));
}
