import {
  isIndividualEntrepreneur,
  isVatRegime,
  suggestedVatRegime,
  vatSettingsPending,
  type DiplomeMetier,
  type VatRegime,
  type ZoneMode,
} from "@menao/core";
import {
  certificationSchema,
  vatSettingsSchema,
  companyStepSchema,
  siretSchema,
  territoryChoiceSchema,
  tradesStepSchema,
  zoneStepSchema,
  type CertificationType,
} from "@menao/validation";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { parseJobRangePreview, type JobRange, type JobRangePreview } from "./job-range";
import { supabase } from "./supabase";
import { myArtisanKey } from "./team";

/**
 * Entreprise, métiers, certifications et zone de l'artisan dans l'application (ADR 0125), comme
 * les étapes du site : mêmes contrôles (@menao/validation), mêmes écritures (RPC et tables, avec
 * les droits du compte), mêmes garde-fous en base (SIRET figé après l'envoi du dossier, raison
 * sociale modifiable seulement en cas de diffusion partielle Sirene).
 */

export type FieldErrors = Record<string, string | undefined>;
export type SaveResult = { ok: true } | { ok: false; error?: string; fields?: FieldErrors };

function flatten(error: z.ZodError): FieldErrors {
  return Object.fromEntries(
    Object.entries(z.flattenError(error).fieldErrors as Record<string, string[] | undefined>).map(
      ([key, list]) => [key, list?.[0]],
    ),
  );
}

async function myArtisanId(): Promise<string | null> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data } = await supabase
    .from("artisans")
    .select("id")
    .eq("id", await myArtisanKey())
    .maybeSingle();
  return data?.id ?? null;
}

// ---------------------------------------------------------------------------------------------
// Entreprise et logo
// ---------------------------------------------------------------------------------------------

export type Company = {
  status: string;
  siret: string | null;
  siren: string | null;
  checkedAt: string | null;
  active: boolean | null;
  partial: boolean;
  raisonSociale: string | null;
  nomCommercial: string | null;
  assujettiTva: boolean | null;
  formeJuridique: string | null;
  ape: string | null;
  apeEligible: boolean | null;
  address: string | null;
  logoUrl: string | null;
};

export async function loadCompany(): Promise<Company | null> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data: a } = await supabase
    .from("artisans")
    .select(
      "status, siret, siren, sirene_checked_at, sirene_active, sirene_partial, raison_sociale, nom_commercial, assujetti_tva, forme_juridique_code, ape_code, ape_eligible, adresse_ligne, adresse_code_postal, adresse_commune, logo_path",
    )
    .eq("id", await myArtisanKey())
    .maybeSingle();
  if (!a) return null;
  const { data: logo } = a.logo_path
    ? await supabase.storage.from("artisan-logos").createSignedUrl(a.logo_path, 3600)
    : { data: null };
  return {
    status: a.status,
    siret: a.siret,
    siren: a.siren,
    checkedAt: a.sirene_checked_at,
    active: a.sirene_active,
    partial: a.sirene_partial,
    raisonSociale: a.raison_sociale,
    nomCommercial: a.nom_commercial,
    assujettiTva: a.assujetti_tva,
    formeJuridique: a.forme_juridique_code,
    ape: a.ape_code,
    apeEligible: a.ape_eligible,
    address:
      [a.adresse_ligne, a.adresse_code_postal, a.adresse_commune].filter(Boolean).join(" ") || null,
    logoUrl: logo?.signedUrl ?? null,
  };
}

/** Nouveau SIRET (possible tant que le dossier est en brouillon : garde-fou en base). */
export async function saveSiret(value: string): Promise<SaveResult> {
  const parsed = siretSchema.safeParse(value);
  if (!parsed.success) {
    return { ok: false, fields: { siret: parsed.error.issues[0]?.message } };
  }
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: fr.errors.generic };
  const { error } = await supabase
    .from("artisans")
    .update({ siret: parsed.data })
    .eq("user_id", auth.user.id);
  if (!error) return { ok: true };
  const t = fr.proCompany;
  return {
    ok: false,
    error:
      error.code === "23505"
        ? t.siretTaken
        : error.code === "42501"
          ? t.siretLocked
          : fr.errors.generic,
  };
}

export type SireneStatus = keyof typeof fr.proCompany.status;

/** Vérification du SIRET auprès de l'INSEE (sirene-check), comme sur le site. */
export async function verifySiret(): Promise<SireneStatus> {
  const { data, error } = await supabase.functions.invoke<{ status: string }>("sirene-check", {
    method: "POST",
  });
  let status = data?.status;
  if (error instanceof FunctionsHttpError) {
    const body = (await error.context.json().catch(() => null)) as { status?: string } | null;
    status = body?.status;
  } else if (error) {
    status = undefined;
  }
  return status && status in fr.proCompany.status ? (status as SireneStatus) : "unavailable";
}

/** Nom commercial, TVA (et raison sociale si diffusion partielle Sirene). */
export async function saveCompany(input: {
  nomCommercial: string;
  raisonSociale: string;
  assujettiTva: boolean | null;
  partial: boolean;
}): Promise<SaveResult> {
  const parsed = companyStepSchema.safeParse({
    nomCommercial: input.nomCommercial,
    raisonSociale: input.raisonSociale,
    assujettiTva: input.assujettiTva ?? undefined,
  });
  if (!parsed.success) return { ok: false, fields: flatten(parsed.error) };
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: fr.errors.generic };
  const { error } = await supabase
    .from("artisans")
    .update({
      nom_commercial: parsed.data.nomCommercial ?? null,
      assujetti_tva: parsed.data.assujettiTva,
      ...(input.partial ? { raison_sociale: parsed.data.raisonSociale ?? null } : {}),
    })
    .eq("user_id", auth.user.id);
  return error ? { ok: false, error: fr.errors.generic } : { ok: true };
}

// ---------------------------------------------------------------------------------------------
// Ma TVA (lot 118, F-311, ADR 0502)
// ---------------------------------------------------------------------------------------------

export type VatSettingsView = {
  /** Régime enregistré, sinon celui proposé d'après la forme juridique (à confirmer). */
  regime: VatRegime;
  /** Régime jamais confirmé : bandeau « Confirmez votre TVA » dans Argent. */
  pending: boolean;
  debits: boolean;
  immatriculation: string | null;
  capitalCents: number | null;
  /** Entrepreneur individuel : pas de capital social, « EI » ajouté au nom. */
  individual: boolean;
  /** SIREN, pour le numéro de TVA intracommunautaire affiché hors franchise (lot 5, F-332). */
  siren: string | null;
};

export async function loadVatSettings(): Promise<VatSettingsView | null> {
  const { data: a } = await supabase
    .from("artisans")
    .select(
      "regime_tva, tva_sur_debits, immatriculation, capital_social_cents, assujetti_tva, forme_juridique_code, siren",
    )
    .eq("id", await myArtisanKey())
    .maybeSingle();
  if (!a) return null;
  return {
    regime: isVatRegime(a.regime_tva) ? a.regime_tva : suggestedVatRegime(a.assujetti_tva),
    pending: vatSettingsPending(a.regime_tva),
    debits: a.tva_sur_debits,
    immatriculation: a.immatriculation,
    capitalCents: a.capital_social_cents,
    individual: isIndividualEntrepreneur(a.forme_juridique_code),
    siren: a.siren,
  };
}

/** Bandeau d'Argent : vrai tant que le régime n'est pas confirmé ; faux si la fiche est illisible. */
export async function loadVatPending(): Promise<boolean> {
  const { data } = await supabase
    .from("artisans")
    .select("regime_tva")
    .eq("id", await myArtisanKey())
    .maybeSingle();
  return data ? vatSettingsPending(data.regime_tva) : false;
}

/**
 * Enregistre « Ma TVA » par la base (save_vat_settings, responsable de l'entreprise seulement) ;
 * ses messages (22023, 42501) s'affichent tels quels, comme sur le site.
 */
export async function saveVatSettings(input: {
  regime: VatRegime;
  debits: boolean;
  immatriculation: string;
  capital: string;
}): Promise<SaveResult> {
  const parsed = vatSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fields: flatten(parsed.error) };
  const { error } = await supabase.rpc("save_vat_settings", {
    p_regime: parsed.data.regime,
    p_debits: parsed.data.debits,
    p_immatriculation: parsed.data.immatriculation ?? undefined,
    p_capital_cents: parsed.data.capital ?? undefined,
  });
  if (!error) return { ok: true };
  return {
    ok: false,
    error: error.code === "22023" || error.code === "42501" ? error.message : fr.errors.generic,
  };
}

/** « Retirer le logo » (ADR 0038) : l'ancien fichier n'est effacé que s'il n'est repris nulle part. */
export async function removeLogo(): Promise<boolean> {
  const { data: previous, error } = await supabase.rpc("artisan_remove_logo");
  if (error) return false;
  if (previous) await supabase.storage.from("artisan-logos").remove([previous]);
  return true;
}

// ---------------------------------------------------------------------------------------------
// Métiers, spécialités, certifications, RGE
// ---------------------------------------------------------------------------------------------

export type TradesData = {
  trades: { code: string; label: string; workTypes: { code: string; label: string }[] }[];
  selectedTrades: string[];
  selectedWorkTypes: string[];
  experienceYears: number | null;
  /** Diplôme du métier déclaré (Score MENAO, ADR 0155). */
  diploma: DiplomeMetier | null;
  /** Taille de chantiers (F-334, ADR 0517), qui remplace le budget minimum (ADR 0164). */
  jobRange: JobRange;
  /** Métier principal choisi (F-270) ; null : le premier. */
  mainTrade: string | null;
  /** Intitulés des métiers au féminin (F-270). */
  feminine: boolean;
  certifications: { id: string; type: CertificationType; numero: string; dateFin: string }[];
  rgeDomains: { domain: string; endsOn: string }[];
  rgeCheckedAt: string | null;
};

export async function loadTrades(): Promise<TradesData | null> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data: artisan } = await supabase
    .from("artisans")
    .select(
      "id, experience_years, diplome_metier, job_min_cents, job_max_cents, rge_checked_at, metier_principal, metier_feminin",
    )
    .eq("id", await myArtisanKey())
    .maybeSingle();
  if (!artisan) return null;
  const [trades, workTypes, mine, myWorkTypes, certifications, rge] = await Promise.all([
    supabase.from("trades").select("code, label").eq("active", true).order("sort_order"),
    supabase
      .from("work_types")
      .select("code, label, trade_code")
      .eq("active", true)
      .order("sort_order"),
    supabase.from("artisan_trades").select("trade_code").eq("artisan_id", artisan.id),
    supabase.from("artisan_work_types").select("work_type_code").eq("artisan_id", artisan.id),
    supabase
      .from("certifications")
      .select("id, type, numero, date_fin")
      .eq("artisan_id", artisan.id)
      .order("created_at"),
    supabase
      .from("artisan_rge_qualifications")
      .select("domaine, date_fin")
      .eq("artisan_id", artisan.id),
  ]);
  if (trades.error) return null;
  return {
    trades: (trades.data ?? []).map((tr) => ({
      code: tr.code,
      label: tr.label,
      workTypes: (workTypes.data ?? [])
        .filter((w) => w.trade_code === tr.code)
        .map((w) => ({ code: w.code, label: w.label })),
    })),
    selectedTrades: (mine.data ?? []).map((m) => m.trade_code),
    selectedWorkTypes: (myWorkTypes.data ?? []).map((m) => m.work_type_code),
    experienceYears: artisan.experience_years,
    diploma: artisan.diplome_metier,
    jobRange: { minCents: artisan.job_min_cents, maxCents: artisan.job_max_cents },
    mainTrade: artisan.metier_principal,
    feminine: artisan.metier_feminin,
    certifications: (certifications.data ?? []).map((c) => ({
      id: c.id,
      type: c.type,
      numero: c.numero,
      dateFin: c.date_fin,
    })),
    rgeDomains: (rge.data ?? []).map((r) => ({ domain: r.domaine, endsOn: r.date_fin })),
    rgeCheckedAt: artisan.rge_checked_at,
  };
}

/**
 * Métiers, spécialités (seulement celles des métiers cochés), années d'expérience et diplôme du
 * métier déclaré (vide : aucun).
 */
export async function saveTrades(input: {
  tradeCodes: string[];
  workTypeCodes: string[];
  experienceYears: string;
  diploma: DiplomeMetier | "";
  jobRange: JobRange;
  allowedWorkTypes: string[];
  /** Métier principal (F-270) ; vide : le premier. */
  mainTrade: string;
  feminine: boolean;
}): Promise<SaveResult> {
  const parsed = tradesStepSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fields: flatten(parsed.error) };
  const allowed = new Set(input.allowedWorkTypes);
  const { error } = await supabase.rpc("set_artisan_trades", {
    p_trade_codes: parsed.data.tradeCodes,
    p_work_type_codes: parsed.data.workTypeCodes.filter((code) => allowed.has(code)),
    p_experience_years: parsed.data.experienceYears,
  });
  // Limite de métiers de la formule (ADR 0290) : message de la base, sans lien d'achat (règle 10).
  if (error) {
    return {
      ok: false,
      error: error.hint === "metiers_limite" ? error.message : fr.errors.generic,
    };
  }
  const { error: diplomaError } = await supabase.rpc("set_artisan_diploma", {
    p_diplome: input.diploma,
  });
  if (diplomaError) return { ok: false, error: fr.errors.generic };
  // Taille de chantiers (F-334) : crans vérifiés en base ; sans limite = paramètre omis (null).
  const { error: rangeError } = await supabase.rpc("set_artisan_job_range", {
    p_min_cents: input.jobRange.minCents,
    p_max_cents: input.jobRange.maxCents ?? undefined,
  });
  if (rangeError) return { ok: false, error: fr.errors.generic };
  // Intitulés au féminin et métier principal (F-270) : un métier décoché n'est plus principal.
  const { error: displayError } = await supabase.rpc("set_artisan_trade_display", {
    p_feminine: input.feminine,
    p_main_trade: parsed.data.tradeCodes.includes(input.mainTrade) ? input.mainTrade : "",
  });
  return displayError ? { ok: false, error: fr.errors.generic } : { ok: true };
}

/**
 * Aperçu de la taille de chantiers (F-334) : demandes récentes de la zone de l'artisan et celles
 * que la fourchette écarterait. null en cas d'erreur (l'écran n'affiche alors aucune part).
 */
export async function loadJobRangePreview(range: JobRange): Promise<JobRangePreview | null> {
  const { data, error } = await supabase.rpc("artisan_job_range_preview", {
    p_min_cents: range.minCents,
    p_max_cents: range.maxCents ?? undefined,
  });
  return error ? null : parseJobRangePreview(data);
}

/** Fourchette de taille de chantiers de l'artisan (rappel au refus, carte d'une demande). */
export async function loadMyJobRange(): Promise<JobRange | null> {
  const { data } = await supabase
    .from("artisans")
    .select("job_min_cents, job_max_cents")
    .eq("id", await myArtisanKey())
    .maybeSingle();
  return data ? { minCents: data.job_min_cents, maxCents: data.job_max_cents } : null;
}

export async function addCertification(input: {
  type: string;
  numero: string;
  dateFin: string;
}): Promise<SaveResult> {
  const parsed = certificationSchema().safeParse(input);
  if (!parsed.success) return { ok: false, fields: flatten(parsed.error) };
  const artisanId = await myArtisanId();
  if (!artisanId) return { ok: false, error: fr.errors.generic };
  const { error } = await supabase.from("certifications").insert({
    artisan_id: artisanId,
    type: parsed.data.type,
    numero: parsed.data.numero,
    date_fin: parsed.data.dateFin,
  });
  return error ? { ok: false, error: fr.errors.generic } : { ok: true };
}

export async function deleteCertification(id: string): Promise<boolean> {
  const { error } = await supabase.from("certifications").delete().eq("id", id);
  return !error;
}

export type RgeStatus = keyof typeof fr.proTrades.rgeStatus;

/** Nouvelle lecture de l'annuaire RGE pour le SIRET de l'artisan (rge-check, ADR 0118). */
export async function refreshRge(): Promise<RgeStatus> {
  const { data, error } = await supabase.functions.invoke<{ status: string }>("rge-check", {
    method: "POST",
    body: {},
  });
  let status = data?.status;
  if (error instanceof FunctionsHttpError) {
    const body = (await error.context.json().catch(() => null)) as { status?: string } | null;
    status = body?.status;
  } else if (error) {
    status = undefined;
  }
  return status && status in fr.proTrades.rgeStatus ? (status as RgeStatus) : "unavailable";
}

// ---------------------------------------------------------------------------------------------
// Zone d'intervention
// ---------------------------------------------------------------------------------------------

type ZoneBase = { label: string; citycode: string; lon: number; lat: number };

export type Zone = {
  mode: ZoneMode | null;
  radiusKm: number | null;
  baseLabel: string | null;
  /** Adresse enregistrée : code commune, pour proposer son territoire (ADR 0213). */
  baseCitycode: string | null;
  hasBase: boolean;
  /** Coordonnées de l'adresse enregistrée (my_artisan_base_point), pour la carte (ADR 0127). */
  basePoint: { lon: number; lat: number } | null;
  communes: { code: string; nom: string }[];
  /** Départements ou régions enregistrés, selon `mode` (ADR 0213). */
  territories: string[];
};

export async function loadZone(): Promise<Zone | null> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data: a } = await supabase
    .from("artisans")
    .select("id, zone_mode, radius_km, base_label, base_code_insee, base_location")
    .eq("id", await myArtisanKey())
    .maybeSingle();
  if (!a) return null;
  const [{ data: communes }, { data: territories }, { data: points }] = await Promise.all([
    supabase.from("artisan_zones").select("code_insee, nom").eq("artisan_id", a.id).order("nom"),
    supabase
      .from("artisan_territories")
      .select("departement_code, region_code")
      .eq("artisan_id", a.id),
    supabase.rpc("my_artisan_base_point"),
  ]);
  return {
    mode: a.zone_mode,
    radiusKm: a.radius_km,
    baseLabel: a.base_label,
    baseCitycode: a.base_code_insee,
    hasBase: a.base_location !== null,
    basePoint: points?.[0] ?? null,
    communes: (communes ?? []).map((c) => ({ code: c.code_insee, nom: c.nom })),
    territories: (territories ?? []).flatMap((t) => t.departement_code ?? t.region_code ?? []),
  };
}

/**
 * Zone en rayon ou par territoire (nouvelle adresse de départ, ou adresse enregistrée gardée) ou
 * liste de communes, comme sur le site (set_artisan_zone).
 */
export async function saveZone(
  input:
    | { mode: "rayon"; radiusKm: number; base: ZoneBase | null }
    | { mode: "departements" | "regions"; territories: string[]; base: ZoneBase | null }
    | { mode: "france"; base: ZoneBase | null }
    | { mode: "communes"; communes: { code: string; nom: string }[] },
): Promise<SaveResult> {
  if (input.mode === "rayon" && input.base === null) {
    const { error } = await supabase.rpc("set_artisan_zone", {
      p_mode: "rayon",
      p_radius_km: input.radiusKm,
    });
    return error ? { ok: false, error: fr.errors.generic } : { ok: true };
  }
  if (input.mode !== "rayon" && input.mode !== "communes" && input.base === null) {
    const choice = territoryChoiceSchema.safeParse(input);
    if (!choice.success) return { ok: false, fields: flatten(choice.error) };
    const { error } = await supabase.rpc("set_artisan_zone", {
      p_mode: choice.data.mode,
      ...("territories" in choice.data ? { p_territoires: choice.data.territories } : {}),
    });
    return error ? { ok: false, error: fr.errors.generic } : { ok: true };
  }
  const base =
    input.mode === "communes"
      ? {}
      : {
          baseLabel: input.base?.label ?? "",
          baseCitycode: input.base?.citycode ?? "",
          lon: input.base?.lon,
          lat: input.base?.lat,
        };
  const parsed = zoneStepSchema.safeParse({ ...input, ...base });
  if (!parsed.success) return { ok: false, fields: flatten(parsed.error) };
  const z0 = parsed.data;
  const { error } =
    z0.mode === "communes"
      ? await supabase.rpc("set_artisan_zone", { p_mode: "communes", p_communes: z0.communes })
      : await supabase.rpc("set_artisan_zone", {
          p_mode: z0.mode,
          p_base_label: z0.baseLabel,
          p_base_code_insee: z0.baseCitycode,
          p_lon: z0.lon,
          p_lat: z0.lat,
          ...("radiusKm" in z0 ? { p_radius_km: z0.radiusKm } : {}),
          ...("territories" in z0 ? { p_territoires: z0.territories } : {}),
        });
  return error ? { ok: false, error: fr.errors.generic } : { ok: true };
}
