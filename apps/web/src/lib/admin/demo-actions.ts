"use server";

import { isTeam, roleFromAppMetadata } from "@menao/core";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";
import { ADMIN_DEMO_COOKIE } from "./demo";

/**
 * Active ou coupe le mode démonstration (ADR 0423), pour ce navigateur seulement. Ouvert à
 * toute l'équipe en double authentification. N'écrit rien en base : un simple cookie de 12 heures.
 */
export async function setAdminDemo(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const member =
    data !== null &&
    isTeam(roleFromAppMetadata(data.claims.app_metadata)) &&
    (data.claims as { aal?: string }).aal === "aal2";
  if (!member) redirect("/admin");

  const jar = await cookies();
  if (formData.get("demo") === "on") {
    jar.set(ADMIN_DEMO_COOKIE, "1", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/admin",
      maxAge: 12 * 60 * 60,
    });
  } else {
    jar.delete({ name: ADMIN_DEMO_COOKIE, path: "/admin" });
  }
  revalidatePath("/admin", "layout");
  // Retour sur l'écran d'où vient la demande (adresse de l'administration seulement).
  const back = formData.get("retour");
  const path =
    typeof back === "string" && /^\/admin(?:[/?][\w/?=&%.:-]*)?$/.test(back) ? back : "/admin";
  redirect(path as AnyRoute);
}
