import {
  VISIT_CALL_TEXTS,
  parseClientReminders,
  parseVisitCall,
  visitCallRefusal,
  type VisitCall,
} from "@menao/core";
import { supabase } from "./supabase";

/** Appel de confirmation d'une visite (F-508, ADR 0667), comme sur le site. */
export type VisitCallState = { included: boolean; call: VisitCall | null };

export async function loadVisitCall(appointmentId: string): Promise<VisitCallState> {
  const [rights, last] = await Promise.all([
    supabase.rpc("my_client_reminders"),
    supabase
      .from("visit_calls")
      .select("status, answer, note, created_at")
      .eq("appointment_id", appointmentId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  return {
    included: parseClientReminders(rights.data).callsIncluded,
    call: parseVisitCall(last.data, new Date()),
  };
}

/** Lance l'appel ; null s'il est parti, sinon la raison à montrer. */
export async function startVisitCall(appointmentId: string): Promise<string | null> {
  const { data, error } = await supabase.functions.invoke<{ status?: string }>("visit-call", {
    body: { appointmentId },
  });
  if (!error && data?.status === "ok") return null;
  if (data?.status === "demonstration") return VISIT_CALL_TEXTS.demonstration;
  return VISIT_CALL_TEXTS.refusals[visitCallRefusal(data?.status)];
}
