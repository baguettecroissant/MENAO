"use server";

import { TASK_KINDS } from "@menao/core";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import type { FormState } from "@/lib/auth/form";
import { requireTeam } from "./guard";

const targetSchema = z.object({ kind: z.enum(TASK_KINDS), id: z.uuid() });

/** « Je m'en occupe » ou rendre la main (team_take_task : la base vérifie le droit d'agir). */
export async function takeTask(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = targetSchema.safeParse({ kind: formData.get("kind"), id: formData.get("id") });
  if (!parsed.success) return { error: fr.errors.generic };
  const { supabase } = await requireTeam();
  const { error } = await supabase.rpc("team_take_task", {
    p_kind: parsed.data.kind,
    p_id: parsed.data.id,
    p_take: formData.get("take") !== "false",
  });
  revalidatePath("/admin/a-traiter");
  if (error) return { error: error.code === "22023" ? error.message : fr.errors.generic };
  return {};
}
