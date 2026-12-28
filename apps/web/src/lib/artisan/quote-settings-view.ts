import "server-only";
import {
  DEFAULT_DEPOSIT_PERCENT,
  QUOTE_VALIDITY_DAYS,
  documentStyle,
  formatCoefficient,
  parisToday,
  parseInstallments,
  quoteRetentionFrom,
  type DocumentStyle,
  type InstallmentsSettings,
  type QuoteRetention,
  type QuoteLineType,
  type QuoteUnit,
} from "@menao/core";
import { issuerData, type QuoteDocument, type QuotePdfData } from "@menao/documents";
import { QUOTE_REMINDER_DEFAULTS } from "@menao/validation";
import { planRights } from "@/lib/artisan/plan-rights";
import { documentLogoUrl } from "@/lib/documents/logo";
import { fr } from "@/i18n/fr";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export type StandardDraftLine = {
  designation: string;
  type: QuoteLineType;
  unit: QuoteUnit;
  quantityMilli: number;
  unitPriceHtCents: number;
  unitCostCents: number | null;
  active: boolean;
};

/**
 * « Mes réglages de devis » (F-235, maquette du lot 94) : brouillon automatique, ordre des prix,
 * lignes ajoutées à chaque brouillon et réglages de chiffrage, sur un seul écran.
 */
export type QuoteSettingsView = {
  /** Brouillon automatique compris dans la formule (Premium et Ultimate). */
  allowed: boolean;
  autoDraft: boolean;
  works: number;
  standard: StandardDraftLine[];
  settings: {
    hourCostCents: number | null;
    hourPriceCents: number | null;
    coef: string;
    alertBp: number | null;
  };
  /** Onglet « Présentation » (F-236, ADR 0434) : ce que les clients lisent sur chaque devis. */
  presentation: {
    /** Franchise en base de TVA : pas de choix de taux. */
    vatExempt: boolean;
    defaultVatBp: number | null;
    validityDays: number;
    note: string;
    depositPercent: number;
    startPercent: number;
    /** Nom de l'entreprise, pour l'aperçu. */
    companyName: string;
  };
  /** Relances des devis sans réponse (F-285, ADR 0480). */
  reminders: { days: number; beforeEnd: boolean; message: string };
  /** Lot 116 : échéancier par défaut, rangé dans « Mes conditions ». */
  schedule: { deposit: number; start: number };
  /** Retenue de garantie proposée sur chaque nouveau devis (F-308) ; null : aucune. */
  retention: QuoteRetention;
  /** Paiement en 2, 3 ou 4 fois avec Alma (F-447) ; null : base pas encore à jour, réglage masqué. */
  installments: InstallmentsSettings | null;
  /** Lot 116 « Mon document » : modèle, couleur et logo de Mon entreprise. */
  document: { style: DocumentStyle; logoUrl: string | null };
  /** Émetteur du devis d'exemple : la vraie entreprise, comme sur ses devis. */
  sampleIssuer: QuotePdfData["issuer"];
};

export async function loadQuoteSettingsView(
  supabase: Client,
  artisanId: string,
): Promise<QuoteSettingsView> {
  const [
    rights,
    { data: s },
    { data: style },
    { data: retentionRow },
    { count },
    { data: lines },
    { data: artisan },
    { data: decennale },
    {
      data: { user },
    },
    { data: installments },
  ] = await Promise.all([
    planRights(supabase),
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
    supabase
      .from("artisan_pricing_settings")
      .select("default_retention_mode, default_retention_percent")
      .maybeSingle(),
    supabase.from("artisan_works").select("id", { count: "exact", head: true }),
    supabase
      .from("artisan_draft_lines")
      .select(
        "designation, line_type, unit, quantity_milli, unit_price_ht_cents, unit_cost_cents, active",
      )
      .order("position"),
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
  // Contact de l'exemple : celui du patron ; un chef d'équipe ne lit pas le sien.
  const owner = user && artisan && user.id === artisan.user_id;
  const { data: profile } = owner
    ? await supabase.from("profiles").select("phone").eq("user_id", user.id).maybeSingle()
    : { data: null };
  const snapshot: QuoteDocument["issuer"] = {
    raison_sociale: artisan?.raison_sociale ?? null,
    nom_commercial: artisan?.nom_commercial ?? null,
    forme_juridique_code: artisan?.forme_juridique_code ?? null,
    siret: artisan?.siret ?? null,
    tva_intracom: artisan?.tva_intracom ?? null,
    assujetti_tva: artisan?.assujetti_tva ?? null,
    adresse_ligne: artisan?.adresse_ligne ?? null,
    code_postal: artisan?.adresse_code_postal ?? null,
    commune: artisan?.adresse_commune ?? null,
    email: owner ? (user.email ?? null) : null,
    phone: profile?.phone ?? null,
    decennale_non_soumis: artisan?.decennale_non_soumis ?? false,
    decennale: decennale
      ? {
          assureur: decennale.assureur,
          numero: decennale.numero,
          couverture: decennale.couverture,
          date_fin: decennale.date_fin,
        }
      : null,
  };
  const sample = issuerData(snapshot, parisToday());
  return {
    allowed: rights.quoteDraft,
    autoDraft: s?.auto_draft ?? true,
    works: count ?? 0,
    standard: (lines ?? []).map((l) => ({
      designation: l.designation,
      type: l.line_type,
      unit: l.unit,
      quantityMilli: l.quantity_milli,
      unitPriceHtCents: l.unit_price_ht_cents,
      unitCostCents: l.unit_cost_cents,
      active: l.active,
    })),
    settings: {
      hourCostCents: s?.hour_cost_cents ?? null,
      hourPriceCents: s?.hour_price_cents ?? null,
      coef: formatCoefficient(s?.supply_coef_bp ?? 10_000),
      alertBp: s?.margin_alert_bp ?? null,
    },
    presentation: {
      vatExempt: artisan?.assujetti_tva === false,
      defaultVatBp: s?.default_vat_bp ?? null,
      validityDays: s?.validity_days ?? QUOTE_VALIDITY_DAYS,
      note: s?.quote_note ?? "",
      depositPercent: artisan?.default_deposit_percent ?? DEFAULT_DEPOSIT_PERCENT,
      startPercent: artisan?.default_start_percent ?? 0,
      companyName: artisan?.raison_sociale ?? "",
    },
    reminders: {
      days: s?.quote_reminder_days ?? QUOTE_REMINDER_DEFAULTS.days,
      beforeEnd: s?.quote_reminder_before_end ?? QUOTE_REMINDER_DEFAULTS.beforeEnd,
      message: s?.quote_reminder_message ?? QUOTE_REMINDER_DEFAULTS.message,
    },
    schedule: {
      deposit: artisan?.default_deposit_percent ?? DEFAULT_DEPOSIT_PERCENT,
      start: artisan?.default_start_percent ?? 0,
    },
    retention: quoteRetentionFrom(
      retentionRow?.default_retention_mode,
      retentionRow?.default_retention_percent,
    ),
    installments: parseInstallments(installments),
    document: {
      style: documentStyle({ template: style?.document_template, color: style?.document_color }),
      logoUrl: await documentLogoUrl(supabase, artisan?.logo_path),
    },
    sampleIssuer: { ...sample, name: sample.name || fr.pro.quoteSettings.sampleCompany },
  };
}
