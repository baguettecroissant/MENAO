"use server";

import { z } from "zod";
import { fr } from "@/i18n/fr";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";

export type LaunchAlertState = { done?: boolean; error?: string; email?: string };

const emailSchema = z.email().max(254);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * « Me prévenir » de l'annonce du lancement (lot 110, F-283) : même liste que l'application
 * (`launch_alerts`, F-244, ADR 0442), un seul e-mail le jour de l'ouverture. Le bouton « Me
 * prévenir », avec la mention « Un seul e-mail, le jour de l'ouverture, puis plus rien » juste
 * en dessous, vaut accord pour cet e-mail.
 * TODO(legal) : valider ce recueil du consentement (bouton + mention) avec l'avocate, comme la
 * case de l'application ; adresses supprimées une fois l'alerte envoyée.
 *
 * Projet en cours (lot 117, ADR 0501) : gardé avec l'alerte (la base vérifie qu'il appartient à
 * la session), l'e-mail du jour J y ramène.
 */
export async function subscribeLaunchAlert(
  _prev: LaunchAlertState,
  formData: FormData,
): Promise<LaunchAlertState> {
  const raw = String(formData.get("email") ?? "").trim();
  const parsed = emailSchema.safeParse(raw);
  if (!parsed.success) return { error: fr.launch.notifyInvalid, email: raw };
  const projectId = String(formData.get("projectId") ?? "");
  const withProject = UUID.test(projectId);
  const supabase = withProject ? await createClient() : createPublicClient();
  const { error } = await supabase.rpc("subscribe_launch_alert", {
    p_email: parsed.data,
    p_email_consent: true,
    ...(withProject ? { p_project_id: projectId } : {}),
  });
  if (error) return { error: fr.launch.notifyFailed, email: raw };
  return { done: true };
}
