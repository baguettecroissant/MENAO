"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { text, type FormState } from "@/lib/auth/form";
import { requireAct } from "./guard";

const t = fr.admin.tickets;

function refresh(ticketId: string) {
  revalidatePath(`/admin/tickets/${ticketId}`);
  revalidatePath("/admin/tickets");
}

/** F-56 (ADR 0049) : « Je m'en occupe » ou rendre la main (staff_take_ticket). */
export async function takeTicket(formData: FormData): Promise<void> {
  const id = z.uuid().safeParse(text(formData, "ticketId"));
  if (!id.success) return;
  const { supabase } = await requireAct("clients");
  await supabase.rpc("staff_take_ticket", {
    p_ticket_id: id.data,
    p_take: text(formData, "take") !== "false",
  });
  refresh(id.data);
}

/**
 * Message de la page Contact classé indésirable (démarchage) ou rétabli (F-267) :
 * staff_mark_ticket_junk le clôt, le marque et le journalise.
 */
export async function markTicketJunk(formData: FormData): Promise<void> {
  const id = z.uuid().safeParse(text(formData, "ticketId"));
  if (!id.success) return;
  const { supabase } = await requireAct("clients");
  await supabase.rpc("staff_mark_ticket_junk", {
    p_ticket_id: id.data,
    p_junk: text(formData, "junk") !== "false",
  });
  refresh(id.data);
}

/** Note interne, visible de l'équipe seulement (table ticket_notes, droits de la base). */
export async function addTicketNote(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = z.uuid().safeParse(text(formData, "ticketId"));
  if (!id.success) return { error: fr.errors.generic };
  const values = { body: text(formData, "body") ?? "" };
  const body = values.body.trim();
  if (!body) return { fieldErrors: { body: [t.noteRequired] }, values };
  if (body.length > 2000) return { fieldErrors: { body: [fr.errors.generic] }, values };
  const { supabase } = await requireAct("clients");
  const { error } = await supabase.from("ticket_notes").insert({ ticket_id: id.data, body });
  if (error) return { error: fr.errors.generic, values };
  refresh(id.data);
  return { success: "ok" };
}

/**
 * Demandes retenues par le recoupement automatique (ADR 0157) : transmises aux artisans (délai de
 * 72 h à partir de maintenant) ou bloquées avec un motif interne. Décision journalisée en base.
 */
export async function reviewHeldRequests(_prev: FormState, formData: FormData): Promise<FormState> {
  const projectId = z.uuid().safeParse(text(formData, "projectId"));
  const release = text(formData, "decision") === "release";
  const reason = (text(formData, "reason") ?? "").trim();
  if (!projectId.success) return { error: fr.errors.generic };
  const t = fr.admin.tickets.heldRequests;
  if (!release && !reason) {
    return { fieldErrors: { reason: [fr.admin.referrals.errors.reason] }, values: { reason } };
  }
  const { supabase } = await requireAct("clients");
  const { data, error } = await supabase.rpc("staff_review_held_requests", {
    p_project_id: projectId.data,
    p_release: release,
    p_reason: reason,
  });
  if (error) {
    return {
      error: error.code === "22023" ? error.message : fr.errors.generic,
      values: { reason },
    };
  }
  revalidatePath("/admin/tickets", "layout");
  return { success: release ? t.released(data ?? 1) : t.blocked };
}

/** Signalement d'une demande (lot 117, ADR 0501) : retenu (la demande ne compte pas) ou non. */
export async function decideRequestReport(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const reportId = z.uuid().safeParse(text(formData, "reportId"));
  if (!reportId.success) return { error: fr.errors.generic };
  const confirm = text(formData, "decision") === "confirm";
  const note = (text(formData, "note") ?? "").trim().slice(0, 500);
  const { supabase } = await requireAct("clients");
  const { error } = await supabase.rpc("staff_decide_request_report", {
    p_report_id: reportId.data,
    p_confirm: confirm,
    ...(note ? { p_note: note } : {}),
  });
  if (error) {
    return { error: error.code === "22023" ? error.message : fr.errors.generic, values: { note } };
  }
  revalidatePath("/admin/tickets", "layout");
  const t = fr.admin.tickets.requestReport;
  return { success: confirm ? t.confirmed : t.refused };
}

/** Nouvelle sélection envoyée au particulier, qui choisit (lot 117, ADR 0501). */
export async function sendProjectSelection(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const projectId = z.uuid().safeParse(text(formData, "projectId"));
  const artisanIds = z.array(z.uuid()).min(1).max(3).safeParse(formData.getAll("artisanId"));
  const t = fr.admin.tickets.selection;
  if (!projectId.success) return { error: fr.errors.generic };
  if (!artisanIds.success) return { error: t.pick };
  const { supabase } = await requireAct("clients");
  const { error } = await supabase.rpc("staff_send_selection", {
    p_project_id: projectId.data,
    p_artisan_ids: artisanIds.data,
  });
  if (error) return { error: error.code === "22023" ? error.message : fr.errors.generic };
  revalidatePath("/admin/tickets", "layout");
  return { success: t.sent };
}
