"use server";

import {
  REQUIRED_DOCUMENT_TYPES,
  isGuideStepKey,
  onboardingProgress,
  plausibleBirthDate,
  stripeIdentitySides,
  type GuideStepKey,
  type ConnectTokenPrefill,
  type ConnectTokens,
  type DocumentPrefill,
  type DocumentReadingWarning,
} from "@menao/core";
import {
  RADIUS_OPTIONS_KM,
  UPLOAD_PURPOSES,
  certificationSchema,
  companyStepSchema,
  diplomaSchema,
  documentMetadataSchema,
  messages,
  presentationSchema,
  siretSchema,
  tradesStepSchema,
  territoryChoiceSchema,
  zoneStepSchema,
} from "@menao/validation";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { env } from "@/env";
import { fr } from "@/i18n/fr";
import { text, type FormState } from "@/lib/auth/form";
import { invokeRgeCheck } from "@/lib/rge";
import type { AnyRoute } from "@/lib/route";
import { sendWhenReady } from "./auto-send";
import { parseJobRange } from "./job-range";
import { getOnboardingContext } from "./context";
import { nextStepPath } from "./guide";
import { writeYearlyChoice } from "./plan-rhythm";
import { companySavedHref, inCompanySettings, isSavedSetting, stepHrefFor } from "./settings-paths";

const t = fr.pro.onboarding;

function refresh() {
  revalidatePath("/pro/onboarding", "layout");
  // Réglages de l'artisan validé, dans « Mon entreprise » et « Ma vitrine » (F-332, ADR 0515).
  revalidatePath("/pro/entreprise", "layout");
  revalidatePath("/pro/profil", "layout");
}

/**
 * Suite d'une étape enregistrée (ADR 0373) : pendant le parcours guidé, l'étape suivante ; pour
 * une étape déjà faite que l'artisan est revenu modifier, « Mon inscription ». Le dossier part
 * d'abord à l'équipe s'il peut partir (ADR 0376). Artisan validé : retour à « Mon entreprise »,
 * avec un message de confirmation (F-332, ADR 0515).
 */
async function continueAfter(step: GuideStepKey, wasDone: boolean): Promise<never> {
  await sendWhenReady();
  refresh();
  const { artisan } = await getOnboardingContext();
  if (inCompanySettings(artisan.status)) {
    redirect(isSavedSetting(step) ? companySavedHref(step) : ("/pro/entreprise" as AnyRoute));
  }
  if (wasDone) redirect("/pro/onboarding" as AnyRoute);
  // Le contexte lu avant l'enregistrement suffit : seules les étapes d'après comptent. La page
  // est donnée directement : la redirection d'une action vers la route « suite » ne s'achève pas.
  redirect(nextStepPath(await getOnboardingContext(), step));
}

/**
 * Entreprise choisie dans la recherche, ou SIRET saisi (F-341, ADR 0524) : enregistrée, puis
 * vérifiée auprès de l'INSEE dans le même geste. Possible tant que la fiche est en brouillon
 * (garde-fou en base).
 */
export async function chooseCompany(siret: string): Promise<SireneCheckState> {
  const parsed = siretSchema.safeParse(siret);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? fr.errors.generic };

  const { supabase, artisan } = await getOnboardingContext();
  const { error } = await supabase
    .from("artisans")
    .update({ siret: parsed.data })
    .eq("id", artisan.id);
  if (error) {
    const message =
      error.code === "23505"
        ? fr.errors.siretTaken
        : error.code === "42501"
          ? t.company.siretLocked
          : fr.errors.generic;
    return { error: message };
  }
  return verifySiret();
}

export type SireneCheckState = { status?: keyof typeof t.company.status; error?: string };

/** Appelle l'Edge Function sirene-check avec la session de l'artisan. */
export async function verifySiret(): Promise<SireneCheckState> {
  const { supabase } = await getOnboardingContext();
  const { data, error } = await supabase.functions.invoke<{ status: SireneCheckState["status"] }>(
    "sirene-check",
    { method: "POST" },
  );
  let status: SireneCheckState["status"] = data?.status;
  if (error instanceof FunctionsHttpError) {
    const body = (await error.context.json().catch(() => null)) as { status?: string } | null;
    status =
      body?.status && body.status in t.company.status
        ? (body.status as typeof status)
        : "unavailable";
  } else if (error) {
    status = "unavailable";
  }
  refresh();
  return { status: status ?? "unavailable" };
}

/**
 * « Revérifier au registre » (ADR 0217) : nouvelle vérification du SIRET, puis de l'entreprise
 * dans l'annuaire public ; la fiche de vérification remplace le Kbis à déposer si elle aboutit.
 */
export async function recheckRegistry(): Promise<void> {
  await verifySiret();
}

/**
 * Relance automatique du seul contrôle au registre (ADR 0354), quand il n'a jamais abouti :
 * plusieurs essais patients côté serveur, sans refaire la vérification du SIRET.
 */
export async function retryRegistry(): Promise<void> {
  const { supabase } = await getOnboardingContext();
  await supabase.functions.invoke("sirene-check", { method: "POST", body: { registre: true } });
}

/** Nouvelle lecture de l'annuaire RGE pour le SIRET de l'artisan (ADR 0118), « Actualiser ». */
export async function refreshRge(): Promise<void> {
  const { supabase } = await getOnboardingContext();
  const status = await invokeRgeCheck(supabase);
  refresh();
  const { artisan } = await getOnboardingContext();
  redirect(stepHrefFor("metiers", artisan.status, `?rge=${status}`));
}

export async function saveCompany(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, artisan, snapshot } = await getOnboardingContext();
  // Artisan validé (F-332, ADR 0515) : la TVA se règle dans « Ma TVA et mes factures », la page
  // « Entreprise et SIRET » n'envoie plus la question ; le choix enregistré est gardé.
  const keepVat = inCompanySettings(artisan.status) && !formData.has("assujettiTva");
  const tva = text(formData, "assujettiTva");
  const parsed = companyStepSchema.safeParse({
    nomCommercial: text(formData, "nomCommercial"),
    raisonSociale: text(formData, "raisonSociale"),
    assujettiTva: keepVat
      ? (artisan.assujetti_tva ?? true)
      : tva === "oui"
        ? true
        : tva === "non"
          ? false
          : undefined,
  });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  if (!snapshot.siretVerified || !snapshot.sireneActive) return { error: t.company.verifyFirst };

  const update = {
    nom_commercial: parsed.data.nomCommercial ?? null,
    ...(keepVat ? {} : { assujetti_tva: parsed.data.assujettiTva }),
    // La raison sociale n'est modifiable qu'en cas de diffusion partielle Sirene (garde-fou en base).
    ...(artisan.sirene_partial ? { raison_sociale: parsed.data.raisonSociale ?? null } : {}),
  };
  const { error } = await supabase.from("artisans").update(update).eq("id", artisan.id);
  if (error) return { error: fr.errors.generic };

  const done = onboardingProgress({
    ...snapshot,
    assujettiTva: parsed.data.assujettiTva,
    raisonSociale: artisan.sirene_partial
      ? (update.raison_sociale ?? null)
      : snapshot.raisonSociale,
  }).entreprise;
  refresh();
  if (done) return continueAfter("entreprise", onboardingProgress(snapshot).entreprise);
  return { success: t.saved };
}

/**
 * « Voici vos tarifs » (F-503, ADR 0662) : la formule retenue est gardée, sans paiement ; elle est
 * déjà cochée à l'étape « formule », où l'artisan confirme. La base vérifie qu'elle est ouverte.
 */
export async function savePlanChoice(_prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, snapshot, artisan } = await getOnboardingContext();
  const { error } = await supabase.rpc("artisan_choose_plan", {
    p_plan: text(formData, "plan") ?? "",
  });
  if (error) return { error: fr.errors.generic };
  await writeYearlyChoice(text(formData, "periodicite") === "annuel");
  return continueAfter(
    "tarifs",
    artisan.plan_choisi !== null || onboardingProgress(snapshot).charte,
  );
}

export async function saveTrades(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = tradesStepSchema.safeParse({
    tradeCodes: formData.getAll("trade").map(String),
    workTypeCodes: formData.getAll("workType").map(String),
    experienceYears: text(formData, "experienceYears") ?? "",
  });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  // Diplôme du métier déclaré (Score MENAO, ADR 0155), facultatif.
  const diploma = diplomaSchema.safeParse(text(formData, "diploma") ?? "");
  if (!diploma.success) return { fieldErrors: { diploma: [fr.errors.generic] } };
  // Taille de chantiers (F-334, ADR 0517) : crans du curseur, vérifiés aussi en base.
  const jobRange = parseJobRange(text(formData, "jobMinCents"), text(formData, "jobMaxCents"));
  if (!jobRange) return { fieldErrors: { jobRange: [fr.pro.onboarding.trades.jobRange.invalid] } };

  const { supabase, progress } = await getOnboardingContext();
  // Spécialités d'un métier décoché : ignorées plutôt que refusées.
  const { data: allowed } = await supabase
    .from("work_types")
    .select("code")
    .in("trade_code", parsed.data.tradeCodes);
  const allowedCodes = new Set((allowed ?? []).map((w) => w.code));

  const { error } = await supabase.rpc("set_artisan_trades", {
    p_trade_codes: parsed.data.tradeCodes,
    p_work_type_codes: parsed.data.workTypeCodes.filter((c) => allowedCodes.has(c)),
    p_experience_years: parsed.data.experienceYears,
  });
  // Limite de métiers de la formule (ADR 0290) : message de la base.
  if (error) return { error: error.hint === "metiers_limite" ? error.message : fr.errors.generic };
  const { error: diplomaError } = await supabase.rpc("set_artisan_diploma", {
    p_diplome: diploma.data ?? "",
  });
  if (diplomaError) return { error: fr.errors.generic };
  const { error: rangeError } = await supabase.rpc("set_artisan_job_range", {
    p_min_cents: jobRange.minCents,
    // Sans limite : null, accepté par la fonction (le type généré ne connaît pas null).
    p_max_cents: jobRange.maxCents as number,
  });
  if (rangeError) return { fieldErrors: { jobRange: [fr.errors.generic] } };
  // Intitulés au féminin et métier principal (F-270) : un métier décoché n'est plus principal.
  const mainTrade = text(formData, "mainTrade") ?? "";
  const { error: displayError } = await supabase.rpc("set_artisan_trade_display", {
    p_feminine: formData.get("feminine") === "on",
    p_main_trade: parsed.data.tradeCodes.includes(mainTrade) ? mainTrade : "",
  });
  if (displayError) return { error: fr.errors.generic };

  refresh();
  return continueAfter("metiers", progress.metiers);
}

export async function addCertification(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = {
    type: text(formData, "type") ?? "",
    numero: text(formData, "numero") ?? "",
    dateFin: text(formData, "dateFin") ?? "",
  };
  const parsed = certificationSchema().safeParse(values);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };

  const { supabase, artisan } = await getOnboardingContext();
  const { error } = await supabase.from("certifications").insert({
    artisan_id: artisan.id,
    type: parsed.data.type,
    numero: parsed.data.numero,
    date_fin: parsed.data.dateFin,
  });
  if (error) return { error: fr.errors.generic, values };

  refresh();
  return {};
}

export async function deleteCertification(formData: FormData): Promise<void> {
  const id = z.uuid().safeParse(text(formData, "id"));
  if (!id.success) return;
  const { supabase } = await getOnboardingContext();
  await supabase.from("certifications").delete().eq("id", id.data);
  refresh();
}

export async function saveZone(_prev: FormState, formData: FormData): Promise<FormState> {
  const mode = text(formData, "mode");

  // Rayon modifié sans nouvelle adresse : l'adresse de base existante est conservée (fonction SQL).
  if (mode === "rayon" && text(formData, "keepBase") && !text(formData, "lon")) {
    const radius = Number(text(formData, "radiusKm"));
    if (!(RADIUS_OPTIONS_KM as readonly number[]).includes(radius)) {
      return { fieldErrors: { radiusKm: [messages.radiusInvalid] } };
    }
    const { supabase, progress } = await getOnboardingContext();
    const { error } = await supabase.rpc("set_artisan_zone", {
      p_mode: "rayon",
      p_radius_km: radius,
    });
    if (error) return { error: fr.errors.generic };
    refresh();
    return continueAfter("zone", progress.zone);
  }

  const jsonList = (name: string): unknown => {
    try {
      return JSON.parse(text(formData, name) ?? "[]") as unknown;
    } catch {
      return [];
    }
  };
  const territories = jsonList("territories");

  // Territoires sans nouvelle adresse : l'adresse de base existante est conservée (ADR 0213).
  if (
    mode !== "rayon" &&
    mode !== "communes" &&
    text(formData, "keepBase") &&
    !text(formData, "lon")
  ) {
    const choice = territoryChoiceSchema.safeParse({ mode, territories });
    if (!choice.success) {
      return { fieldErrors: z.flattenError(choice.error).fieldErrors };
    }
    const { supabase, progress } = await getOnboardingContext();
    const { error } = await supabase.rpc("set_artisan_zone", {
      p_mode: choice.data.mode,
      ...("territories" in choice.data ? { p_territoires: choice.data.territories } : {}),
    });
    if (error) return { error: fr.errors.generic };
    refresh();
    return continueAfter("zone", progress.zone);
  }

  const base = {
    mode,
    baseLabel: text(formData, "baseLabel") ?? "",
    baseCitycode: text(formData, "baseCitycode") ?? "",
    lon: text(formData, "lon") ?? "",
    lat: text(formData, "lat") ?? "",
  };
  const parsed = zoneStepSchema.safeParse(
    mode === "communes"
      ? { mode, communes: jsonList("communes") }
      : mode === "rayon"
        ? { ...base, radiusKm: text(formData, "radiusKm") ?? "" }
        : { ...base, territories },
  );
  if (!parsed.success) {
    const errors = z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined>;
    // Erreurs de coordonnées / code commune : l'adresse n'a pas été choisie dans la liste.
    if (errors.lon || errors.lat || errors.baseCitycode)
      errors.baseLabel = [fr.zoneErrors.addressRequired];
    return { fieldErrors: errors };
  }

  const { supabase, progress } = await getOnboardingContext();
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
  if (error) return { error: fr.errors.generic };

  refresh();
  return continueAfter("zone", progress.zone);
}

type UploadStatus = keyof typeof t.upload.status;

/**
 * Fait vérifier et ranger par l'Edge Function process-upload un fichier déjà déposé par le
 * navigateur dans « uploads ». Les métadonnées d'un document sont validées ici (Zod).
 */
export async function processUpload(_prev: FormState, formData: FormData): Promise<FormState> {
  const purpose = UPLOAD_PURPOSES.find((p) => p === text(formData, "purpose"));
  const path = text(formData, "path");
  if (!purpose || !path) return { error: t.upload.status.invalid };

  let document: unknown;
  if (purpose === "document") {
    const parsed = documentMetadataSchema().safeParse({
      type: text(formData, "documentType"),
      dateEmission: text(formData, "dateEmission"),
      dateFin: text(formData, "dateFin"),
      assureur: text(formData, "assureur"),
      numero: text(formData, "numero"),
      couverture: text(formData, "couverture"),
      coveredTrades: formData.getAll("coveredTrades").filter((v) => typeof v === "string"),
      piece: text(formData, "piece") ?? "",
    });
    if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
    // Pièce d'identité (ADR 0378) : « non » si l'artisan refuse sa transmission à Stripe.
    document =
      parsed.data.type === "identite"
        ? { ...parsed.data, shareWithStripe: text(formData, "partageStripe") !== "non" }
        : parsed.data;
  }
  // Verso d'une pièce d'identité : second fichier déposé.
  const versoPath = purpose === "document" ? text(formData, "versoPath") : null;

  const { supabase } = await getOnboardingContext();
  const { data, error } = await supabase.functions.invoke<{ status: UploadStatus }>(
    "process-upload",
    {
      method: "POST",
      body: {
        purpose,
        path,
        document,
        ...(versoPath ? { versoPath } : {}),
        ...(purpose === "trade_image" ? { tradeImage: text(formData, "tradeImage") } : {}),
      },
    },
  );
  let status: UploadStatus = data?.status ?? "unavailable";
  if (error instanceof FunctionsHttpError) {
    const body = (await error.context.json().catch(() => null)) as { status?: string } | null;
    status =
      body?.status && body.status in t.upload.status
        ? (body.status as UploadStatus)
        : "unavailable";
  } else if (error) {
    status = "unavailable";
  }
  if (status !== "ok") return { error: t.upload.status[status] };

  refresh();
  // Le dossier part dès qu'il peut partir (ADR 0376), que le dépôt vienne du parcours ou non.
  if (purpose === "document") await sendWhenReady();
  // Parcours guidé (ADR 0373) : « Déposer et continuer » mène à l'étape suivante.
  const after = text(formData, "suite");
  if (isGuideStepKey(after)) return continueAfter(after, false);
  if (purpose === "document") refresh();
  return { success: t.upload.status.ok };
}

export type DocumentReadResult =
  | {
      status: "ok";
      fields: DocumentPrefill;
      warnings: DocumentReadingWarning[];
      /** Pièce d'identité : date de naissance lue (ADR 0375), gardée par le navigateur. */
      birthDate?: string;
    }
  | { status: "unavailable" };

/**
 * Lecture automatique d'un document déjà déposé dans « uploads » (ADR 0176), par l'Edge Function
 * read-document : champs à pré-remplir et alertes. En cas d'échec, l'artisan remplit les champs.
 */
export async function readDocument(path: string, type: string): Promise<DocumentReadResult> {
  const documentType = REQUIRED_DOCUMENT_TYPES.find((value) => value === type);
  if (!documentType || typeof path !== "string" || !path) return { status: "unavailable" };
  const { supabase } = await getOnboardingContext();
  const { data, error } = await supabase.functions.invoke<{
    status: string;
    fields?: DocumentPrefill;
    warnings?: DocumentReadingWarning[];
    birthDate?: string;
  }>("read-document", { method: "POST", body: { path, type: documentType } });
  if (error || data?.status !== "ok") return { status: "unavailable" };
  // Relue ici aussi : seule une date plausible repart vers le navigateur.
  const birthDate = documentType === "identite" ? plausibleBirthDate(data.birthDate) : null;
  return {
    status: "ok",
    fields: data.fields ?? {},
    warnings: data.warnings ?? [],
    ...(birthDate ? { birthDate } : {}),
  };
}

/**
 * Pièce d'identité à transmettre à Stripe (ADR 0378) : liens temporaires vers le recto et le verso
 * déposés par l'artisan, pour que son navigateur les envoie directement à Stripe avec le reste du
 * pré-remplissage. Null s'il n'y a rien à transmettre : aucune pièce, pièce en PDF, ou refus de
 * l'artisan.
 */
export async function identityFilesForStripe(): Promise<{ front: string; back?: string } | null> {
  const { supabase, documents } = await getOnboardingContext();
  const pieces = documents.filter((d) => d.type === "identite" && d.status !== "refuse");
  const piece = pieces.find((d) => d.status === "valide") ?? pieces[0];
  if (!piece) return null;
  const sides = stripeIdentitySides({
    piece: piece.piece,
    share: piece.partage_stripe,
    mimeType: piece.mime_type,
    versoMimeType: piece.verso_mime_type,
  });
  if (!sides.includes("recto")) return null;
  const paths =
    sides.includes("verso") && piece.verso_path
      ? [piece.storage_path, piece.verso_path]
      : [piece.storage_path];
  const { data } = await supabase.storage.from("artisan-documents").createSignedUrls(paths, 120);
  const urlOf = (path: string) => data?.find((entry) => entry.path === path)?.signedUrl ?? null;
  const front = urlOf(piece.storage_path);
  if (!front) return null;
  const back = paths.length > 1 && piece.verso_path ? urlOf(piece.verso_path) : null;
  return back ? { front, back } : { front };
}

export async function savePresentation(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { presentation: text(formData, "presentation") ?? "" };
  const parsed = presentationSchema.safeParse(values.presentation);
  if (!parsed.success) {
    return { fieldErrors: { presentation: [parsed.error.issues[0]?.message ?? ""] }, values };
  }
  const { supabase, artisan } = await getOnboardingContext();
  const { error } = await supabase
    .from("artisans")
    .update({ presentation: parsed.data })
    .eq("id", artisan.id);
  if (error) return { error: fr.errors.generic, values };
  refresh();
  // Parcours guidé (ADR 0373) : « Enregistrer et continuer ».
  if (text(formData, "suite")) return continueAfter("profil", false);
  await sendWhenReady();
  refresh();
  return { success: t.saved };
}

export async function deletePortfolioPhoto(formData: FormData): Promise<void> {
  const id = z.uuid().safeParse(text(formData, "id"));
  if (!id.success) return;
  const { supabase } = await getOnboardingContext();
  const { data: photo } = await supabase
    .from("artisan_photos")
    .select("storage_path")
    .eq("id", id.data)
    .single();
  if (!photo) return;
  await supabase.storage.from("portfolio").remove([photo.storage_path]);
  await supabase.from("artisan_photos").delete().eq("id", id.data);
  refresh();
}

/**
 * « Retirer le logo » (ADR 0038). L'ancien fichier n'est effacé que s'il n'est repris dans aucun
 * devis envoyé : la politique du bucket artisan-logos refuse sinon la suppression.
 */
export async function removeLogo(): Promise<void> {
  const { supabase } = await getOnboardingContext();
  const { data: previous } = await supabase.rpc("artisan_remove_logo");
  if (previous) await supabase.storage.from("artisan-logos").remove([previous]);
  refresh();
}

/** « Non soumis » à la décennale (ADR 0116), déclaré ou retiré tant que le dossier est modifiable. */
export async function setDecennaleExempt(formData: FormData): Promise<void> {
  const { supabase } = await getOnboardingContext();
  await supabase.rpc("set_decennale_non_soumis", { p_value: formData.get("value") === "oui" });
  refresh();
}

export async function submitOnboarding(): Promise<FormState> {
  const { supabase } = await getOnboardingContext();
  const { error } = await supabase.rpc("submit_artisan_onboarding");
  refresh();
  if (error) return { error: t.submit.error };
  // Retour à « Mon inscription » (ADR 0376), qui montre la suite : formule, attestations, paiements.
  redirect("/pro/onboarding" as AnyRoute);
}

type BillingStatus = keyof typeof t.plans.errors | "ok";

type BillingReply = {
  /** Page de Stripe à ouvrir (espace de facturation, recharge). */
  url?: string;
  /** Formulaire de Stripe affiché dans MENAO (F-336). */
  session?: string;
  clientSecret?: string;
  publishableKey?: string;
  /** Formulaire déjà rempli : l'abonnement est en cours de création. */
  complete?: boolean;
};

async function invokeBilling(
  fn:
    | "billing-checkout"
    | "billing-portal"
    | "billing-topup"
    | "billing-cancel"
    | "subscription-contract",
  body: Record<string, unknown>,
): Promise<BillingReply & { ok?: true; error?: string }> {
  const { supabase } = await getOnboardingContext();
  const { data, error } = await supabase.functions.invoke<{ status: BillingStatus } & BillingReply>(
    fn,
    {
      method: "POST",
      body: { ...body, origin: env.NEXT_PUBLIC_SITE_URL },
    },
  );
  if (data?.status === "ok") {
    const { url, session, clientSecret, publishableKey, complete } = data;
    return { ok: true, url, session, clientSecret, publishableKey, complete };
  }
  let status: BillingStatus = data?.status ?? "unavailable";
  if (error instanceof FunctionsHttpError) {
    const parsed = (await error.context.json().catch(() => null)) as { status?: string } | null;
    status =
      parsed?.status && parsed.status in t.plans.errors
        ? (parsed.status as BillingStatus)
        : "unavailable";
  }
  return { error: t.plans.errors[status === "ok" ? "unavailable" : status] };
}

export type CheckoutState = FormState & {
  /** Page du formulaire de Stripe, à charger en entier (en-têtes de sécurité propres, ADR 0519). */
  href?: string;
};

/**
 * Formule, rythme et moyen de paiement choisis : prépare le contrat à signer (F-337, ADR 0520 ; web
 * uniquement, CLAUDE.md règle 10).
 */
export async function prepareContract(_prev: FormState, formData: FormData): Promise<FormState> {
  const plan = z.enum(["base", "premium", "entreprise"]).safeParse(text(formData, "plan"));
  if (!plan.success) return { error: t.plans.errors.plan_unavailable };
  const result = await invokeBilling("subscription-contract", {
    action: "prepare",
    plan: plan.data,
    // Au mois par défaut ; d'avance si l'artisan l'a choisi (ADR 0200).
    periodicite: text(formData, "periodicite") === "annuel" ? "annuel" : "mensuel",
    moyen: text(formData, "moyen") === "carte" ? "carte" : "prelevement",
    code: (text(formData, "code") ?? "").trim().slice(0, 60),
  });
  if (!result.ok) return { error: result.error };
  const { artisan } = await getOnboardingContext();
  redirect(stepHrefFor("formule", artisan.status, "/contrat"));
}

/** Les deux cases cochées : ouvre la signature du contrat chez DocuSeal. */
export async function signContract(_prev: FormState, formData: FormData): Promise<FormState> {
  if (text(formData, "engagement") !== "oui") return { error: t.plans.errors.engagement_required };
  if (text(formData, "contrat") !== "oui") return { error: t.plans.errors.contract_required };
  const result = await invokeBilling("subscription-contract", {
    action: "sign",
    engagement: true,
    contrat: true,
  });
  if (result.url) redirect(result.url as AnyRoute);
  return { error: result.error ?? t.plans.errors.unavailable };
}

/** Retour de la signature : enregistre le contrat signé si l'événement du prestataire tarde. */
export async function checkContractSignature(): Promise<void> {
  await invokeBilling("subscription-contract", { action: "check" });
}

/** Contrat signé : prépare le formulaire de Stripe, dont la formule vient du contrat. */
export async function startCheckout(): Promise<CheckoutState> {
  const result = await invokeBilling("billing-checkout", {});
  if (!result.session) return { error: result.error ?? t.plans.errors.unavailable };
  const { artisan } = await getOnboardingContext();
  const suffix = `/reglement?session=${encodeURIComponent(result.session)}`;
  return { href: stepHrefFor("formule", artisan.status, suffix) };
}

/** Formulaire de Stripe encore ouvert, relu à chaque affichage de la page. */
export async function loadCheckoutSession(session: string): Promise<BillingReply & FormState> {
  return invokeBilling("billing-checkout", { action: "session", session });
}

/** Recharge de minutes de voix (ADR 0233) : paiement unique sur le site, jamais dans l'application. */
export async function startTopUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const offer = z
    .string()
    .regex(/^[a-z0-9_]{1,40}$/)
    .catch("recharge_100")
    .parse(text(formData, "offer") ?? "recharge_100");
  const result = await invokeBilling("billing-topup", { offer });
  if ("url" in result && result.url) redirect(result.url as AnyRoute);
  return { error: result.error };
}

/**
 * Arrêt de l'abonnement depuis MENAO (ADR 0383) : sans frais pendant l'essai, sinon à l'échéance.
 * Le motif est facultatif.
 */
export async function stopSubscription(_prev: FormState, formData: FormData): Promise<FormState> {
  const motif = z
    .enum(["demandes", "prix", "activite", "autre"])
    .optional()
    .catch(undefined)
    .parse(text(formData, "motif") ?? undefined);
  const result = await invokeBilling("billing-cancel", { motif });
  if (result.ok) {
    const { artisan } = await getOnboardingContext();
    redirect(stepHrefFor("formule", artisan.status, "?arret=ok"));
  }
  return { error: result.error };
}

export async function openBillingPortal(): Promise<FormState> {
  const result = await invokeBilling("billing-portal", {});
  if ("url" in result && result.url) redirect(result.url as AnyRoute);
  return { error: result.error };
}

type ConnectStatus = keyof typeof t.connect.errors | "ok";

/**
 * Avant la création du compte Stripe : données d'identité que le navigateur transforme en jetons
 * avec la clé publique (ADR 0204), et de quoi présenter le formulaire des compléments (ADR 0215).
 * Null si le compte existe déjà ou si la clé publique n'est pas configurée.
 */
export async function loadConnectPrefill(): Promise<ConnectTokenPrefill | null> {
  const { supabase } = await getOnboardingContext();
  const { data } = await supabase.functions.invoke<{
    status: string;
    prefill?: ConnectTokenPrefill | null;
  }>("connect-onboarding", { method: "POST", body: { action: "prefill" } });
  return data?.status === "ok" ? (data.prefill ?? null) : null;
}

type ConnectReply = {
  status: ConnectStatus;
  url?: string;
  clientSecret?: string;
  publishableKey?: string;
};

/** Appelle `connect-onboarding` ; en cas d'échec, le message d'erreur à afficher. */
async function invokeConnect(
  body: Record<string, unknown>,
): Promise<{ data: ConnectReply } | { error: string }> {
  const { supabase } = await getOnboardingContext();
  const { data, error } = await supabase.functions.invoke<ConnectReply>("connect-onboarding", {
    method: "POST",
    body,
  });
  if (data?.status === "ok") return { data };
  let status: ConnectStatus = data?.status ?? "unavailable";
  if (error instanceof FunctionsHttpError) {
    const parsed = (await error.context.json().catch(() => null)) as { status?: string } | null;
    status =
      parsed?.status && parsed.status in t.connect.errors
        ? (parsed.status as ConnectStatus)
        : "unavailable";
  }
  return { error: t.connect.errors[status === "ok" ? "unavailable" : status] };
}

/** Jetons du pré-remplissage, tels que la fonction les attend. */
const tokenBody = (tokens: ConnectTokens) => ({
  accountToken: tokens.accountToken,
  personToken: tokens.personToken,
  bankToken: tokens.bankToken,
});

/** Ouvre l'inscription Stripe Connect sur le site de Stripe (secours du formulaire intégré). */
export async function startConnectOnboarding(tokens: ConnectTokens = {}): Promise<FormState> {
  const result = await invokeConnect({
    action: "link",
    origin: env.NEXT_PUBLIC_SITE_URL,
    ...tokenBody(tokens),
  });
  if ("data" in result && result.data.url) redirect(result.data.url as AnyRoute);
  return { error: "error" in result ? result.error : t.connect.errors.unavailable };
}

/**
 * Crée le compte Stripe de l'artisan, pré-rempli par les jetons créés dans le navigateur (identité,
 * IBAN), avant le formulaire Stripe intégré (ADR 0215).
 */
export async function createConnectAccount(
  tokens: ConnectTokens = {},
  website: string | null = null,
): Promise<FormState> {
  const result = await invokeConnect({ action: "create", ...tokenBody(tokens), website });
  return "error" in result ? { error: result.error } : { success: "ok" };
}

/**
 * Session du formulaire Stripe intégré à MENAO (ADR 0215) : secret à durée courte, propre au
 * compte de l'artisan connecté, et clé publique. Appelée à l'ouverture puis à chaque expiration.
 */
export async function openConnectSession(): Promise<
  { clientSecret: string; publishableKey: string } | { error: string }
> {
  const result = await invokeConnect({ action: "session" });
  if ("error" in result) return result;
  const { clientSecret, publishableKey } = result.data;
  return clientSecret && publishableKey
    ? { clientSecret, publishableKey }
    : { error: t.connect.errors.unavailable };
}
