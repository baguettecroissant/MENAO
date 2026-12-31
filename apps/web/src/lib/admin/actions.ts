"use server";

import { documentRefusalSchema, reviewModerationSchema } from "@menao/validation";
import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { text, type FormState } from "@/lib/auth/form";
import { invokeRgeCheck } from "@/lib/rge";
import { requireAct, requireDirection } from "./guard";

const t = fr.admin.detail;

function refresh(artisanId?: string) {
  revalidatePath("/admin/artisans");
  if (artisanId) revalidatePath(`/admin/artisans/${artisanId}`);
}

/** Valide ou refuse (avec motif) un document. Règles et audit : admin_review_document (base). */
export async function reviewDocument(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(text(formData, "documentId"));
  const status = z.enum(["valide", "refuse"]).safeParse(text(formData, "status"));
  if (!id.success || !status.success) return { error: t.error };

  // Refus : motif de la liste et précision (ADR 0120), composés en un message pour l'artisan.
  let refusal: { p_code: string; p_reason: string } | null = null;
  if (status.data === "refuse") {
    const parsed = documentRefusalSchema.safeParse({
      code: text(formData, "code") ?? "",
      detail: text(formData, "detail") ?? undefined,
    });
    if (!parsed.success) {
      const { formErrors, fieldErrors } = z.flattenError(parsed.error);
      return {
        error: formErrors[0] ?? Object.values(fieldErrors).flat()[0] ?? t.error,
        fieldErrors: fieldErrors as Record<string, string[] | undefined>,
      };
    }
    const { code, detail } = parsed.data;
    const label = code === "autre" ? null : t.refusalReasons[code];
    refusal = { p_code: code, p_reason: [label, detail].filter(Boolean).join(" ") };
  }

  const { supabase } = await requireAct("dossiers");
  const { error } = await supabase.rpc("admin_review_document", {
    p_document_id: id.data,
    p_status: status.data,
    ...(refusal ?? {}),
  });
  if (error) return { error: error.code === "22023" ? t.error : fr.errors.generic };
  refresh(text(formData, "artisanId"));
  return { success: t.done };
}

export async function verifyCertification(formData: FormData): Promise<void> {
  const id = z.uuid().safeParse(text(formData, "certificationId"));
  if (!id.success) return;
  const { supabase } = await requireAct("dossiers");
  await supabase.rpc("admin_verify_certification", {
    p_certification_id: id.data,
    p_verified: text(formData, "verified") === "true",
  });
  refresh(text(formData, "artisanId"));
}

/** Nouvelle lecture de l'annuaire RGE pour un artisan (ADR 0118), « Revérifier le RGE ». */
export async function adminRefreshRge(formData: FormData): Promise<void> {
  const id = z.uuid().safeParse(text(formData, "artisanId"));
  if (!id.success) return;
  const { supabase } = await requireAct("dossiers");
  const status = await invokeRgeCheck(supabase, { artisanId: id.data });
  refresh(id.data);
  redirect(`/admin/artisans/${id.data}?onglet=verification&rge=${status}` as Route);
}

/** Tirage du mois des contrôles aléatoires (ADR 0121), lancé par un admin. */
export async function drawSpotChecks(): Promise<void> {
  const { supabase } = await requireAct("dossiers");
  const { data, error } = await supabase.rpc("admin_draw_spot_checks");
  revalidatePath("/admin", "layout");
  redirect(`/admin/conformite/controles?tirage=${error ? "erreur" : (data ?? 0)}` as Route);
}

/** Résultat d'un contrôle aléatoire : conforme, ou non conforme avec une note (ADR 0121). */
export async function completeSpotCheck(_prev: FormState, formData: FormData): Promise<FormState> {
  const s = fr.admin.spotChecks;
  const id = z.uuid().safeParse(text(formData, "spotCheckId"));
  const result = z.enum(["conforme", "non_conforme"]).safeParse(text(formData, "result"));
  if (!id.success || !result.success) return { error: s.error };
  const { supabase } = await requireAct("dossiers");
  const { error } = await supabase.rpc("admin_complete_spot_check", {
    p_id: id.data,
    p_result: result.data,
    p_note: text(formData, "note") ?? undefined,
    p_insurer_called: text(formData, "insurerCalled") === "on",
  });
  if (error) return { error: error.code === "22023" ? s.error : fr.errors.generic };
  revalidatePath("/admin", "layout");
  return { success: s.saved };
}

/** Décision sur le dossier : valider, refuser (message), demander un complément (message). */
export async function decideArtisan(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(text(formData, "artisanId"));
  const decision = z.enum(["valide", "refuse", "complement"]).safeParse(text(formData, "decision"));
  if (!id.success || !decision.success) return { error: t.error };

  const message = text(formData, "message")?.trim();
  if (decision.data !== "valide" && !message)
    return { fieldErrors: { message: [fr.admin.detail.messageHint] } };

  const { supabase } = await requireAct("dossiers");
  const { error } = await supabase.rpc("admin_decide_artisan", {
    p_artisan_id: id.data,
    p_decision: decision.data,
    p_message: message || undefined,
  });
  if (error) return { error: error.code === "22023" ? t.error : fr.errors.generic };
  refresh(id.data);
  // Fiche en onglets (ADR 0285) : on reste sur l'onglet Vérification, décision et historique.
  redirect(`/admin/artisans/${id.data}?onglet=verification#decision` as Route);
}

/**
 * F-28, F-55 : masque (motif obligatoire) ou republie un avis signalé ; un avis n'est jamais masqué
 * pour la seule raison qu'il est négatif. Règles, score, signalements clos, audit :
 * admin_moderate_review (base).
 */
export async function moderateReview(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(text(formData, "reviewId"));
  const status = z.enum(["publie", "masque"]).safeParse(text(formData, "status"));
  if (!id.success || !status.success) return { error: fr.errors.generic };
  const values = { reason: text(formData, "reason") ?? "" };
  const reason = status.data === "masque" ? reviewModerationSchema.safeParse(values) : null;
  if (reason && !reason.success) {
    return { fieldErrors: z.flattenError(reason.error).fieldErrors, values };
  }
  const { supabase } = await requireAct("clients");
  const { error } = await supabase.rpc("admin_moderate_review", {
    p_review_id: id.data,
    p_status: status.data,
    p_reason: reason?.success ? reason.data.reason : "",
  });
  if (error) return { error: error.code === "22023" ? error.message : fr.errors.generic, values };
  revalidatePath("/admin/tickets", "layout");
  return {};
}

/** F-40, F-55 : masque (motif obligatoire) ou rétablit un message signalé (admin_moderate_message). */
export async function moderateMessage(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(text(formData, "messageId"));
  const hide = text(formData, "hide") === "true";
  if (!id.success) return { error: fr.errors.generic };
  const values = { reason: text(formData, "reason") ?? "" };
  const reason = hide ? reviewModerationSchema.safeParse(values) : null;
  if (reason && !reason.success) {
    return { fieldErrors: z.flattenError(reason.error).fieldErrors, values };
  }
  const { supabase } = await requireAct("clients");
  const { error } = await supabase.rpc("admin_moderate_message", {
    p_message_id: id.data,
    p_hide: hide,
    p_reason: reason?.success ? reason.data.reason : "",
  });
  if (error) return { error: error.code === "22023" ? error.message : fr.errors.generic, values };
  revalidatePath("/admin/tickets", "layout");
  return {};
}

/** Dossier envoyé par un particulier (F-09, F-56) : en cours, résolu ou rouvert. */
export async function setTicketStatus(formData: FormData): Promise<void> {
  const id = z.uuid().safeParse(text(formData, "ticketId"));
  const status = z.enum(["ouvert", "en_cours", "resolu"]).safeParse(text(formData, "status"));
  if (!id.success || !status.success) return;
  const { supabase } = await requireAct("clients");
  await supabase.rpc("staff_set_ticket_status", { p_ticket_id: id.data, p_status: status.data });
  revalidatePath("/admin/tickets", "layout");
}

/**
 * F-52 (ADR 0047) : suspension manuelle d'un artisan validé, motif obligatoire transmis à
 * l'artisan. Règles, audit et notification : admin_suspend_artisan (base).
 */
export async function suspendArtisan(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(text(formData, "artisanId"));
  if (!id.success) return { error: fr.errors.generic };
  const values = { reason: text(formData, "reason") ?? "" };
  if (!values.reason.trim()) {
    return { fieldErrors: { reason: [fr.admin.suspension.reasonRequired] }, values };
  }
  const { supabase } = await requireAct("retrait");
  const { error } = await supabase.rpc("admin_suspend_artisan", {
    p_artisan_id: id.data,
    p_reason: values.reason,
  });
  if (error) return { error: error.code === "22023" ? error.message : fr.errors.generic, values };
  refresh(id.data);
  return { success: fr.admin.suspension.suspended };
}

/** Radiation définitive d'un artisan (ADR 0114) : motif transmis à l'artisan, confirmation. */
export async function radiateArtisan(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(text(formData, "artisanId"));
  if (!id.success) return { error: fr.errors.generic };
  const values = { reason: text(formData, "reason") ?? "" };
  if (!values.reason.trim()) {
    return { fieldErrors: { reason: [fr.admin.radiation.reasonRequired] }, values };
  }
  if (formData.get("confirm") !== "on") {
    return { fieldErrors: { confirm: [fr.admin.radiation.confirmRequired] }, values };
  }
  const { supabase } = await requireAct("retrait");
  const { error } = await supabase.rpc("admin_radiate_artisan", {
    p_artisan_id: id.data,
    p_reason: values.reason,
  });
  if (error) return { error: error.code === "22023" ? error.message : fr.errors.generic, values };
  refresh(id.data);
  return { success: fr.admin.radiation.done };
}

/** Levée d'une suspension décidée par l'équipe, jamais sans assurances à jour (base). */
export async function reactivateArtisan(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(text(formData, "artisanId"));
  if (!id.success) return { error: fr.errors.generic };
  const { supabase } = await requireAct("retrait");
  const { error } = await supabase.rpc("admin_reactivate_artisan", { p_artisan_id: id.data });
  if (error) return { error: error.code === "22023" ? error.message : fr.errors.generic };
  refresh(id.data);
  return { success: fr.admin.suspension.reactivated };
}

/** Option « plans de l'architecte » de Premium (F-492, ADR 0653) : direction seule, journalisée par la base. */
export async function setPlanOption(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(text(formData, "artisanId"));
  const active = z.enum(["oui", "non"]).safeParse(text(formData, "active"));
  if (!id.success || !active.success) return { error: fr.errors.generic };
  const { supabase } = await requireDirection();
  const on = active.data === "oui";
  const { error } = await supabase.rpc("admin_set_artisan_option", {
    p_artisan_id: id.data,
    p_option: "plans",
    p_active: on,
  });
  if (error) return { error: error.code === "22023" ? error.message : fr.errors.generic };
  refresh(id.data);
  return { success: on ? t.planOption.enabled : t.planOption.disabled };
}
