"use server";

import {
  eurosToCents,
  formatZoneCodes,
  normalizePartnerCode,
  parseZoneCodes,
  COMMERCIAL_EMPLOIS,
} from "@menao/core";
import { normalizePhone } from "@menao/validation";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fr } from "@/i18n/fr";
import { text, type FormState } from "@/lib/auth/form";
import { formatPhone } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { requireAct } from "./guard";

const t = fr.admin.commercials;
const PATH = "/admin/commerciaux";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INVALID = t.errors.invalid ?? fr.errors.generic;
// Résultats et primes (F-65, lot 3, ADR 0207).
const tr = fr.admin.commercialResults;
/** Plafond d'une prime en base (10 000 €). */
const MAX_CENTS = 1_000_000;

/**
 * Invitation d'un commercial (F-65, ADR 0205) : l'Edge Function commercial-invite crée le compte
 * avec le rôle « commercial » (clé serveur), puis la fiche et son code (admin en session aal2,
 * vérifié par la base), et Supabase envoie l'e-mail pour choisir le mot de passe.
 */
export async function inviteCommercial(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = Object.fromEntries(
    ["firstName", "lastName", "email", "code"].map((k) => [k, text(formData, k)?.trim() ?? ""]),
  );
  const code = normalizePartnerCode(values.code);
  const fieldErrors: Record<string, string[]> = {};
  if (!values.firstName || values.firstName.length > 100) fieldErrors.firstName = [INVALID];
  if (!values.lastName || values.lastName.length > 100) fieldErrors.lastName = [INVALID];
  if (!EMAIL.test(values.email ?? "")) fieldErrors.email = [INVALID];
  if (!code) fieldErrors.code = [t.fields.codeHint];
  if (Object.keys(fieldErrors).length) return { fieldErrors, values };

  const { supabase } = await requireAct("commerciaux");
  const { data, error } = await supabase.functions.invoke<{ status: string }>("commercial-invite", {
    method: "POST",
    body: {
      firstName: values.firstName,
      lastName: values.lastName,
      email: values.email,
      code,
    },
  });
  let status = data?.status ?? "unavailable";
  if (error instanceof FunctionsHttpError) {
    const parsed = (await error.context.json().catch(() => null)) as { status?: string } | null;
    status = parsed?.status ?? "unavailable";
  }
  if (status !== "ok") {
    const message = t.errors[status] ?? t.errors.unavailable ?? fr.errors.generic;
    if (status === "code_taken") return { fieldErrors: { code: [message] }, values };
    if (status === "email_taken") return { fieldErrors: { email: [message] }, values };
    return { error: message, values };
  }
  // Candidat retenu depuis sa fiche (ADR 0380) : il passe à l'étape « Retenu ».
  const candidate = text(formData, "candidate") ?? "";
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(candidate)) {
    await supabase
      .from("commercial_candidates")
      .update({ stage: "retenu", last_contact_at: new Date().toISOString() })
      .eq("id", candidate);
    revalidatePath("/admin/candidats");
  }
  revalidatePath(PATH);
  return { success: t.invited(values.email ?? "") };
}

/** Espace terrain d'un membre de la direction (F-516, ADR 0675) : même compte, même rôle. */
export async function openFieldSpace(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { member: text(formData, "member") ?? "", code: text(formData, "code") ?? "" };
  const code = normalizePartnerCode(values.code);
  if (!code) return { fieldErrors: { code: [t.fields.codeHint] }, values };
  if (!UUID.test(values.member)) return { error: t.direction.failed, values };
  const { supabase } = await requireAct("commerciaux");
  const { error } = await supabase.rpc("admin_open_field_space", {
    p_user_id: values.member,
    p_code: code,
  });
  if (error) {
    return { error: error.code === "22023" ? error.message : t.direction.failed, values };
  }
  revalidatePath(PATH);
  return { success: t.direction.opened };
}

/** Suspendre ou réactiver un commercial : son code n'attribue plus les inscriptions. */
export async function setCommercialStatus(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const id = text(formData, "id") ?? "";
  const status = text(formData, "status") === "suspendu" ? "suspendu" : "actif";
  if (!UUID.test(id)) return { error: t.statusError };
  const { supabase } = await requireAct("commerciaux");
  const { error } = await supabase.rpc("admin_set_commercial_status", {
    p_id: id,
    p_status: status,
  });
  if (error) return { error: t.statusError };
  revalidatePath(PATH);
  return {};
}

/** Montant facultatif : vide → absent (prime non décidée) ; invalide ou hors bornes → erreur. */
function optionalCents(formData: FormData, name: string) {
  const cents = eurosToCents(text(formData, name));
  return Number.isNaN(cents) || (cents ?? 0) > MAX_CENTS
    ? { invalid: true as const }
    : { cents: cents ?? undefined };
}

/** Message d'erreur de la base : 22023 = règle métier, montré tel quel ; sinon message générique. */
const dbError = (error: { code: string; message: string }) =>
  error.code === "22023" ? error.message : tr.errors.generic;

/** Fiche du commercial et liste à jour après une action (chiffres et primes). */
function revalidateCommercial(id: string | undefined) {
  revalidatePath(PATH);
  if (id && UUID.test(id)) revalidatePath(`${PATH}/${id}`);
}

/**
 * Retour sur la fiche avec le message de réussite dans l'adresse : le formulaire qui l'a envoyé
 * peut disparaître (plus rien à transférer ou à payer), le message reste.
 */
function backToCommercial(
  id: string,
  done: "transfert" | "liberation" | "paiement" | "annulation",
  n = 0,
) {
  redirect(`${PATH}/${id}?fait=${done}&n=${n}` as AnyRoute);
}

/**
 * Réglages des primes des commerciaux (F-65, lot 3, ADR 0207) : montants vides tant qu'ils ne
 * sont pas décidés par les associés (règle 15), délai de vérification, objectif mensuel. La base
 * vérifie le rôle (admin en session aal2) et les bornes, et inscrit la modification au journal.
 */
export async function saveCommercialBonusSettings(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = Object.fromEntries(
    [
      "validation",
      "validationPub",
      "subscription",
      "subscriptionPremium",
      "subscriptionEnterprise",
      "delay",
      "objective",
    ].map((k) => [k, text(formData, k) ?? ""]),
  );
  const validation = optionalCents(formData, "validation");
  const subscription = optionalCents(formData, "subscription");
  if ("invalid" in validation) return { fieldErrors: { validation: [tr.errors.amount] }, values };
  // Artisan venu de nos publicités, confié au commercial (ADR 0385) : vide, non réglé.
  const validationPub = optionalCents(formData, "validationPub");
  if ("invalid" in validationPub) {
    return { fieldErrors: { validationPub: [tr.errors.amount] }, values };
  }
  if ("invalid" in subscription) {
    return { fieldErrors: { subscription: [tr.errors.amount] }, values };
  }
  // Primes d'abonnement des offres 350 € et 950 € (ADR 0366, prix de l'ADR 0393) ; vides : celle de l'offre 150 €.
  const premium = optionalCents(formData, "subscriptionPremium");
  if ("invalid" in premium) {
    return { fieldErrors: { subscriptionPremium: [tr.errors.amount] }, values };
  }
  const enterprise = optionalCents(formData, "subscriptionEnterprise");
  if ("invalid" in enterprise) {
    return { fieldErrors: { subscriptionEnterprise: [tr.errors.amount] }, values };
  }
  const delay = values.delay?.trim() ? Number(values.delay) : Number.NaN;
  if (!Number.isInteger(delay) || delay < 0 || delay > 180) {
    return { fieldErrors: { delay: [tr.errors.delay] }, values };
  }
  const objective = values.objective?.trim() ? Number(values.objective) : undefined;
  if (
    objective !== undefined &&
    (!Number.isInteger(objective) || objective < 1 || objective > 1000)
  ) {
    return { fieldErrors: { objective: [tr.errors.objective] }, values };
  }
  const { supabase } = await requireAct("reglages");
  // Valeur absente (undefined) = nulle en base : jamais de null explicite (paramètres facultatifs).
  const { error } = await supabase.rpc("admin_save_commercial_bonus_settings", {
    p_prime_validation_centimes: validation.cents,
    p_prime_abonnement_centimes: subscription.cents,
    p_delai_validation_jours: delay,
    p_objectif_valides_mois: objective,
    p_prime_abonnement_premium_centimes: premium.cents,
    p_prime_abonnement_entreprise_centimes: enterprise.cents,
    p_prime_validation_pub_centimes: validationPub.cents,
  });
  if (error) return { error: dbError(error), values };
  revalidatePath(PATH);
  revalidatePath("/admin/reglages");
  return { success: tr.settings.saved };
}

/** Zone d'un commercial : débuts de codes postaux ; vide = aucune zone (tout le département). */
export async function setCommercialZone(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = text(formData, "commercial") ?? "";
  const raw = text(formData, "zone") ?? "";
  if (!UUID.test(id)) return { error: tr.errors.generic, values: { zone: raw } };
  const { codes, invalid } = parseZoneCodes(raw);
  if (invalid.length > 0) {
    return {
      fieldErrors: { zone: [tr.detail.zoneInvalid(invalid.join(", "))] },
      values: { zone: raw },
    };
  }
  const { supabase } = await requireAct("commerciaux");
  const { error } = await supabase.rpc("admin_set_commercial_zone", { p_id: id, p_codes: codes });
  if (error) return { error: dbError(error), values: { zone: raw } };
  revalidateCommercial(id);
  // Zone remise en forme (dédoublonnée, triée) dans le champ.
  return { success: tr.detail.zoneSaved, values: { zone: formatZoneCodes(codes) } };
}

/**
 * Téléphone d'un commercial (F-445, ADR 0608) : celui de sa page publique et du contact à enregistrer.
 * Vide : aucun téléphone affiché. La base vérifie l'admin et journalise, sans le numéro.
 */
export async function setCommercialPhone(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = text(formData, "commercial") ?? "";
  const raw = text(formData, "phone")?.trim() ?? "";
  const values = { phone: raw };
  if (!UUID.test(id)) return { error: tr.errors.generic, values };
  const phone = raw ? normalizePhone(raw) : null;
  if (raw && !phone) return { fieldErrors: { phone: [tr.detail.phoneInvalid] }, values };
  const { supabase } = await requireAct("commerciaux");
  const { error } = await supabase.rpc("admin_set_commercial_phone", {
    p_id: id,
    p_phone: phone ?? undefined,
  });
  if (error) return { error: dbError(error), values };
  revalidateCommercial(id);
  return { success: tr.detail.phoneSaved, values: { phone: phone ? formatPhone(phone) : "" } };
}

/**
 * Statut d'un commercial (F-484, ADR 0645) : agent indépendant, ou salarié sans primes ni pièces
 * d'indépendant. La base refuse tant qu'une prime est en cours, et journalise.
 */
export async function setCommercialEmploi(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const id = text(formData, "commercial") ?? "";
  const emploi = COMMERCIAL_EMPLOIS.find((e) => e === text(formData, "emploi"));
  if (!UUID.test(id) || !emploi) return { error: tr.errors.generic };
  const { supabase } = await requireAct("commerciaux");
  const { error } = await supabase.rpc("admin_set_commercial_emploi", {
    p_id: id,
    p_emploi: emploi,
  });
  if (error) return { error: dbError(error), values: { emploi } };
  revalidateCommercial(id);
  return { success: tr.detail.emploiSaved, values: { emploi } };
}

/** Responsable de l'équipe (F-514, ADR 0673) : voit les résultats et la semaine des salariés. */
export async function setCommercialLead(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = text(formData, "commercial") ?? "";
  const on = text(formData, "on") === "1";
  if (!UUID.test(id)) return { error: tr.errors.generic };
  const { supabase } = await requireAct("commerciaux");
  const { error } = await supabase.rpc("admin_set_commercial_lead", { p_id: id, p_on: on });
  if (error) return { error: dbError(error) };
  revalidateCommercial(id);
  return { success: on ? tr.detail.leadOnSaved : tr.detail.leadOffSaved };
}

/**
 * Prospects suivis par un commercial qui s'en va : transférés à un autre commercial actif, ou
 * libérés (plus suivis par personne) ; la base vérifie le destinataire et journalise.
 */
export async function transferCommercialProspects(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const from = text(formData, "commercial") ?? "";
  const to = text(formData, "to") ?? "";
  // Libération (bouton à part, après confirmation) : plus suivis par personne.
  const release = text(formData, "release") === "1";
  if (!UUID.test(from)) return { error: tr.errors.generic };
  if (!release && !UUID.test(to)) return { fieldErrors: { to: [tr.detail.choose] } };
  const { supabase } = await requireAct("commerciaux");
  const { data, error } = await supabase.rpc("admin_transfer_prospects", {
    p_from: from,
    p_to: release ? undefined : to,
  });
  if (error) return { error: dbError(error) };
  revalidateCommercial(from);
  if (!release) revalidatePath(`${PATH}/${to}`);
  backToCommercial(from, release ? "liberation" : "transfert", data ?? 0);
  return {};
}

/** Virement fait : les primes cochées (à payer) passent payées, avec la référence du virement. */
export async function markCommercialBonusesPaid(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const ids = formData
    .getAll("bonus")
    .filter((v): v is string => typeof v === "string" && UUID.test(v));
  const reference = text(formData, "reference")?.trim() ?? "";
  // Référence gardée dans le champ en cas d'erreur.
  const values = { reference };
  if (!reference) {
    return { fieldErrors: { reference: [fr.admin.partners.errors.reference] }, values };
  }
  if (ids.length === 0) return { error: tr.detail.paid(0), values };
  const { supabase } = await requireAct("argent");
  const { data, error } = await supabase.rpc("admin_mark_commercial_bonuses_paid", {
    p_ids: ids,
    p_reference: reference,
  });
  if (error) return { error: dbError(error), values };
  const commercial = text(formData, "commercial") ?? "";
  revalidateCommercial(commercial);
  if (UUID.test(commercial)) backToCommercial(commercial, "paiement", data ?? 0);
  return { success: tr.detail.paid(data ?? 0) };
}

/** Annulation d'une prime en attente ou à payer, avec son motif (journalisée par la base). */
export async function cancelCommercialBonus(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const id = text(formData, "bonus") ?? "";
  const reason = text(formData, "reason")?.trim() ?? "";
  // Motif gardé dans le champ en cas d'erreur.
  const values = { reason };
  if (!reason) return { fieldErrors: { reason: [fr.admin.partners.errors.reason] }, values };
  if (!UUID.test(id)) return { error: tr.errors.generic, values };
  const { supabase } = await requireAct("commerciaux");
  const { error } = await supabase.rpc("admin_cancel_commercial_bonus", {
    p_id: id,
    p_reason: reason,
  });
  if (error) return { error: dbError(error), values };
  const commercial = text(formData, "commercial") ?? "";
  revalidateCommercial(commercial);
  if (UUID.test(commercial)) backToCommercial(commercial, "annulation");
  return { success: tr.detail.cancelled };
}

// Lien de démo de l'espace commercial (F-65, lot 57, ADR 0344).
const td = fr.commercialDemo.admin;

/** « Changer le lien » : nouvelle clé, démo activée ; l'ancien lien ne marche plus. */
export async function rotateCommercialDemo(_prev: FormState): Promise<FormState> {
  const { supabase } = await requireAct("commerciaux");
  const { error } = await supabase.rpc("admin_rotate_commercial_demo");
  if (error) return { error: td.error };
  revalidatePath(PATH);
  return { success: td.rotated };
}

/** Activer ou désactiver le lien actuel. */
export async function setCommercialDemo(_prev: FormState, formData: FormData): Promise<FormState> {
  const enabled = text(formData, "enabled");
  if (enabled !== "true" && enabled !== "false") return { error: td.error };
  const { supabase } = await requireAct("commerciaux");
  const { error } = await supabase.rpc("admin_set_commercial_demo", {
    p_enabled: enabled === "true",
  });
  if (error) return { error: td.error };
  revalidatePath(PATH);
  return { success: td.saved };
}

/**
 * Compte de démonstration (F-373, ADR 0544) : l'Edge Function commercial-demo-account le crée ou
 * change son mot de passe (admin en session aal2, vérifié par la fonction). Le mot de passe n'est
 * ni gardé, ni renvoyé à l'écran.
 */
export async function saveCommercialDemoAccount(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const ta = td.account;
  const email = (text(formData, "email") ?? "").trim().toLowerCase();
  const password = text(formData, "password") ?? "";
  const values = { email };
  const fieldErrors: Record<string, string[]> = {};
  if (!EMAIL.test(email)) fieldErrors.email = [INVALID];
  if (password.length < 8) fieldErrors.password = [ta.errors.invalid ?? INVALID];
  if (Object.keys(fieldErrors).length) return { fieldErrors, values };

  const { supabase } = await requireAct("commerciaux");
  const { data, error } = await supabase.functions.invoke<{ status: string; created?: boolean }>(
    "commercial-demo-account",
    { method: "POST", body: { email, password } },
  );
  let status = data?.status ?? "unavailable";
  if (error instanceof FunctionsHttpError) {
    const parsed = (await error.context.json().catch(() => null)) as { status?: string } | null;
    status = parsed?.status ?? "unavailable";
  }
  if (status !== "ok") {
    const message = ta.errors[status] ?? ta.errors.unavailable ?? fr.errors.generic;
    if (status === "email_taken") return { fieldErrors: { email: [message] }, values };
    if (status === "weak_password") return { fieldErrors: { password: [message] }, values };
    return { error: message, values };
  }
  return { success: data?.created ? ta.created(email) : ta.updated(email), values };
}

/**
 * Contrat signé déposé par le conseiller, relu puis confirmé avec sa date de signature, ou
 * confirmation retirée (F-194, ADR 0394).
 */
export async function confirmCommercialContract(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const id = text(formData, "id") ?? "";
  const remove = text(formData, "retirer") === "1";
  const date = text(formData, "signe_le") ?? "";
  if (!UUID.test(id) || (!remove && !/^\d{4}-\d{2}-\d{2}$/.test(date))) {
    return { error: fr.commercialField.admin.card.error };
  }
  const { supabase } = await requireAct("commerciaux");
  const { error } = await supabase.rpc("admin_set_commercial_contract", {
    p_commercial: id,
    p_signe_le: (remove ? null : date) as string,
  });
  if (error) return { error: fr.commercialField.admin.card.error };
  revalidateCommercial(id);
  return {};
}

/** Délais des alertes des conseillers (F-196, ADR 0396). */
export async function saveCommercialAlertSettings(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const n = (name: string) => Number.parseInt(text(formData, name) ?? "", 10);
  const values = {
    bloque: text(formData, "bloque") ?? "",
    finEssai: text(formData, "finEssai") ?? "",
    lien: text(formData, "lien") ?? "",
  };
  const { supabase } = await requireAct("commerciaux");
  const { error } = await supabase.rpc("admin_save_commercial_alert_settings", {
    p_bloque_jours: n("bloque"),
    p_fin_essai_jours: n("finEssai"),
    p_lien_jours: n("lien"),
  });
  if (error) return { error: fr.commercialField.moments.admin.error, values };
  revalidatePath(PATH);
  return { success: fr.commercialField.moments.admin.saved };
}

/** Virement d'une facture de conseiller fait : facture et primes du relevé payées (ADR 0397). */
export async function markCommercialInvoicePaid(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const invoice = text(formData, "invoice") ?? "";
  const reference = text(formData, "reference")?.trim() ?? "";
  const values = { reference };
  if (!UUID.test(invoice)) return { error: fr.errors.generic, values };
  if (!reference) {
    return { fieldErrors: { reference: [fr.admin.partners.errors.reference] }, values };
  }
  const { supabase } = await requireAct("argent");
  const { error } = await supabase.rpc("admin_mark_commercial_invoice_paid", {
    p_invoice: invoice,
    p_reference: reference,
  });
  if (error) return { error: dbError(error), values };
  revalidatePath("/admin/commerciaux");
  revalidatePath("/admin/a-verser");
  return { success: fr.commercialGains.admin.marked };
}

/** Plafonds du coach IA des conseillers (ADR 0398). Le plafond du mois est saisi en euros. */
export async function saveCommercialCoachSettings(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const int = (name: string) => {
    const v = (text(formData, name) ?? "").replace(/\s/g, "").replace(",", ".");
    return /^\d+(\.\d+)?$/.test(v) ? Number(v) : NaN;
  };
  const phone = int("phone");
  const budget = int("budget");
  const values = {
    phone: text(formData, "phone") ?? "",
    budget: text(formData, "budget") ?? "",
  };
  if (![phone, budget].every(Number.isFinite)) return { error: fr.errors.generic, values };
  const { supabase } = await requireAct("commerciaux");
  const { error } = await supabase.rpc("admin_save_commercial_coach_settings", {
    // Entraînement à voix haute retiré (ADR 0627) : aucune minute, même pour une ancienne page.
    p_voice_minutes_day: 0,
    p_phone_searches_day: Math.round(phone),
    p_monthly_budget_cents: Math.round(budget * 100),
  });
  if (error) return { error: dbError(error), values };
  revalidatePath("/admin/commerciaux");
  return { success: fr.commercialCoach.admin.saved };
}

/** Annonce MENAO aux conseillers (ADR 0399). */
export async function publishCommercialAnnouncement(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = {
    title: text(formData, "title") ?? "",
    body: text(formData, "body") ?? "",
    linkUrl: text(formData, "linkUrl") ?? "",
    linkLabel: text(formData, "linkLabel") ?? "",
  };
  const { supabase } = await requireAct("commerciaux");
  const { error } = await supabase.rpc("admin_publish_announcement", {
    p_title: values.title,
    p_body: values.body,
    p_link_url: values.linkUrl || undefined,
    p_link_label: values.linkLabel || undefined,
    p_important: formData.get("important") === "on",
  });
  if (error) return { error: dbError(error), values };
  revalidatePath("/admin/commerciaux");
  return { success: fr.commercialTeam.admin.published };
}

export async function deleteCommercialAnnouncement(id: string): Promise<void> {
  if (!UUID.test(id)) return;
  const { supabase } = await requireAct("commerciaux");
  await supabase.rpc("admin_delete_announcement", { p_id: id });
  revalidatePath("/admin/commerciaux");
}

/** Défi d'équipe : un objectif commun, jamais individuel (ADR 0399). */
export async function createCommercialChallenge(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = {
    title: text(formData, "title") ?? "",
    target: text(formData, "target") ?? "",
    startsOn: text(formData, "startsOn") ?? "",
    endsOn: text(formData, "endsOn") ?? "",
    reward: text(formData, "reward") ?? "",
  };
  const target = /^\d{1,5}$/.test(values.target) ? Number(values.target) : NaN;
  const date = /^\d{4}-\d{2}-\d{2}$/;
  if (!Number.isFinite(target) || !date.test(values.startsOn) || !date.test(values.endsOn)) {
    return { error: fr.errors.generic, values };
  }
  const { supabase } = await requireAct("commerciaux");
  const { error } = await supabase.rpc("admin_create_challenge", {
    p_title: values.title,
    p_target: target,
    p_starts_on: values.startsOn,
    p_ends_on: values.endsOn,
    p_reward: values.reward || undefined,
  });
  if (error) return { error: dbError(error), values };
  revalidatePath("/admin/commerciaux");
  return { success: fr.commercialTeam.admin.launched };
}

export async function endCommercialChallenge(id: string): Promise<void> {
  if (!UUID.test(id)) return;
  const { supabase } = await requireAct("commerciaux");
  await supabase.rpc("admin_end_challenge", { p_id: id });
  revalidatePath("/admin/commerciaux");
}

/** « Confier » une commune : son code postal rejoint le secteur du conseiller (ADR 0399). */
export async function addCommercialZoneCode(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const commercial = text(formData, "commercial") ?? "";
  const code = text(formData, "code") ?? "";
  if (!UUID.test(commercial) || !/^\d{2,5}$/.test(code)) return { error: fr.errors.generic };
  const { supabase } = await requireAct("commerciaux");
  const { error } = await supabase.rpc("admin_add_commercial_zone", {
    p_commercial: commercial,
    p_code: code,
  });
  if (error) return { error: dbError(error) };
  revalidatePath("/admin/commerciaux/carte");
  return { success: fr.commercialTeam.map.assigned };
}
