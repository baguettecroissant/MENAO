import {
  DEFAULT_DEPOSIT_PERCENT,
  townOfAddress,
  type AccountantPeriod,
  type EInvoiceConnectionView,
} from "@menao/core";
import { loadEInvoiceConnection } from "./einvoice";
import { examplesActive } from "./examples";
import { loadVatSettings, type VatSettingsView } from "./my-company";
import { supabase } from "./supabase";
import { myArtisanKey } from "./team";

/**
 * Résumés des lignes de « Mon entreprise » (F-455, ADR 0616), comme sur le site : où en est chaque
 * réglage, sans l'ouvrir. La base ne rend que ce que la place dans l'équipe permet de lire (RLS).
 */
export type CompanySummaries = {
  /** « 25 km autour de Nice » : zone en rayon seulement. */
  zone: { km: number; place: string } | null;
  /** Échéancier habituel des devis. */
  schedule: { deposit: number; start: number };
  /** Envoi au comptable ; null : jamais réglé. */
  accountant: { enabled: boolean; email: string; period: AccountantPeriod } | null;
  vat: VatSettingsView | null;
  /** IBAN facultatif (lot 113) : le responsable seul le lit. */
  iban: string | null;
  /** Facture électronique (lot 120) : null pour l'équipe. */
  einvoice: EInvoiceConnectionView | null;
};

export async function loadCompanySummaries(): Promise<CompanySummaries | null> {
  if (examplesActive()) return null;
  const artisanId = await myArtisanKey();
  const [artisan, accountant, bank, vat, einvoice] = await Promise.all([
    supabase
      .from("artisans")
      .select("zone_mode, radius_km, base_label, default_deposit_percent, default_start_percent")
      .eq("id", artisanId)
      .maybeSingle(),
    supabase
      .from("accountant_settings")
      .select("enabled, email, period")
      .eq("artisan_id", artisanId)
      .maybeSingle(),
    supabase.from("artisan_bank_details").select("iban").eq("artisan_id", artisanId).maybeSingle(),
    loadVatSettings(),
    loadEInvoiceConnection(),
  ]);
  // Une lecture ratée ne se fait pas passer pour « pas encore réglé ».
  if (!artisan.data || accountant.error || bank.error) return null;
  const a = artisan.data;
  return {
    zone:
      a.zone_mode === "rayon" && a.radius_km && a.base_label
        ? { km: a.radius_km, place: townOfAddress(a.base_label) }
        : null,
    schedule: {
      deposit: a.default_deposit_percent ?? DEFAULT_DEPOSIT_PERCENT,
      start: a.default_start_percent ?? 0,
    },
    accountant: accountant.data,
    vat,
    iban: bank.data?.iban ?? null,
    einvoice,
  };
}
