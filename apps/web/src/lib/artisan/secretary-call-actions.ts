"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/**
 * Appel de la secrétaire marqué traité, ou remis à traiter, avec ses messages (F-276, ADR 0472).
 * Droits vérifiés par la base (patron et chef d'équipe). Vrai si c'est fait.
 */
export async function markSecretaryCall(id: string, done: boolean): Promise<boolean> {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return false;
  const supabase = await createClient();
  const { error } = await supabase.rpc("secretary_call_done", {
    p_id: parsed.data,
    p_done: done,
  });
  if (error) return false;
  revalidatePath("/pro/secretaire");
  revalidatePath(`/pro/secretaire/appels/${parsed.data}`);
  return true;
}
