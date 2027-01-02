"use server";

import { TEAM_JOBS, TEAM_RIGHT_KEYS, type TeamJob } from "@menao/core";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { text, type FormState } from "@/lib/auth/form";
import type { AnyRoute } from "@/lib/route";
import { requireDirection } from "./guard";

const t = fr.admin.people.invite;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isTeamJob = (role: unknown): role is TeamJob => TEAM_JOBS.some((job) => job === role);
const INVALID = t.errors.invalid ?? fr.errors.generic;

/**
 * Invitation d'un membre de l'équipe avec son rôle (F-67, ADR 0210, 0640) : l'Edge Function staff-invite
 * crée le compte avec le rôle choisi (clé serveur), enregistre l'invitation au nom de l'admin
 * (session aal2, vérifiée par la base) et Supabase envoie l'e-mail pour choisir le mot de passe.
 */
export async function inviteStaff(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = Object.fromEntries(
    ["firstName", "lastName", "email", "role"].map((k) => [k, text(formData, k)?.trim() ?? ""]),
  );
  const fieldErrors: Record<string, string[]> = {};
  if (!values.firstName || values.firstName.length > 100) fieldErrors.firstName = [INVALID];
  if (!values.lastName || values.lastName.length > 100) fieldErrors.lastName = [INVALID];
  if (!EMAIL.test(values.email ?? "")) fieldErrors.email = [INVALID];
  if (!isTeamJob(values.role)) fieldErrors.role = [INVALID];
  if (Object.keys(fieldErrors).length) return { fieldErrors, values };

  const status = await sendInvite(values);
  if (status !== "ok") {
    const message = t.errors[status] ?? t.errors.unavailable ?? fr.errors.generic;
    if (status === "email_taken") return { fieldErrors: { email: [message] }, values };
    return { error: message, values };
  }
  revalidatePath("/admin/personnes");
  revalidatePath("/admin/reglages/equipe");
  return { success: t.invited(values.email ?? "") };
}

/** Envoi par l'Edge Function staff-invite, qui reconnaît aussi un membre à réinviter (ADR 0671). */
async function sendInvite(body: Record<string, string>): Promise<string> {
  const { supabase } = await requireDirection();
  const { data, error } = await supabase.functions.invoke<{ status: string }>("staff-invite", {
    method: "POST",
    body: {
      firstName: body.firstName,
      lastName: body.lastName,
      email: body.email,
      role: body.role,
    },
  });
  if (error instanceof FunctionsHttpError) {
    const parsed = (await error.context.json().catch(() => null)) as { status?: string } | null;
    return parsed?.status ?? "unavailable";
  }
  return data?.status ?? "unavailable";
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TEAM_PATH = "/admin/reglages/equipe";

/**
 * Changement d'accès d'un membre de l'équipe (F-133, ADR 0284, 0286) : la base vérifie
 * l'admin (aal2), refuse son propre compte, ferme les sessions du membre et journalise.
 */
export async function setStaffRole(formData: FormData): Promise<void> {
  const id = text(formData, "userId") ?? "";
  const role = text(formData, "role");
  if (!UUID.test(id) || !isTeamJob(role)) {
    redirect(`${TEAM_PATH}?erreur=1` as AnyRoute);
  }
  const { supabase } = await requireDirection();
  const { error } = await supabase.rpc("admin_set_staff_role", { p_user_id: id, p_role: role });
  revalidatePath(TEAM_PATH);
  redirect(`${TEAM_PATH}?${error ? "erreur=1" : "fait=acces"}` as AnyRoute);
}

/** Nouveau lien pour un membre qui n'a pas encore ouvert le sien (F-512, ADR 0671). */
export async function resendStaffInvite(formData: FormData): Promise<void> {
  const id = text(formData, "userId") ?? "";
  const { supabase } = await requireDirection();
  const { data } = await supabase.rpc("admin_staff_members");
  const member = data?.find((m) => m.user_id === id && !m.derniere_connexion);
  const status = member
    ? await sendInvite({
        firstName: member.prenom || member.email,
        lastName: member.nom || "MENAO",
        email: member.email,
        role: member.role,
      })
    : "unavailable";
  revalidatePath(TEAM_PATH);
  redirect(
    `${TEAM_PATH}?${status === "ok" ? "fait=renvoi" : status === "rate_limited" ? "erreur=limite" : "erreur=1"}` as AnyRoute,
  );
}

/** Retrait de l'accès d'un membre qui quitte MENAO (connexion bloquée, sessions fermées). */
export async function removeStaff(formData: FormData): Promise<void> {
  const id = text(formData, "userId") ?? "";
  if (!UUID.test(id)) redirect(`${TEAM_PATH}?erreur=1` as AnyRoute);
  const { supabase } = await requireDirection();
  const { error } = await supabase.rpc("admin_remove_staff", { p_user_id: id });
  revalidatePath(TEAM_PATH);
  revalidatePath("/admin/personnes");
  redirect(`${TEAM_PATH}?${error ? "erreur=1" : "fait=retrait"}` as AnyRoute);
}

const rightSchema = z.object({
  role: z.enum(["support", "responsable_commercial", "marketing", "comptabilite", "verification"]),
  key: z.enum(TEAM_RIGHT_KEYS),
  level: z.union([z.literal(0), z.literal(1), z.literal(2)]),
});

/** Droit d'un rôle (F-479, ADR 0640) : la direction seule, vérifiée et journalisée par la base. */
export async function setTeamRight(
  role: string,
  key: string,
  level: number,
): Promise<{ error?: string }> {
  const parsed = rightSchema.safeParse({ role, key, level });
  if (!parsed.success) return { error: fr.errors.generic };
  const { supabase } = await requireDirection();
  const { error } = await supabase.rpc("admin_set_team_right", {
    p_role: parsed.data.role,
    p_key: parsed.data.key,
    p_level: parsed.data.level,
  });
  revalidatePath(TEAM_PATH);
  return error ? { error: fr.admin.team.failed } : {};
}
