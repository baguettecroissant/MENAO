// Edge Function staff-invite (F-67, ADR 0210, 0640) : la direction (session aal2) invite un
// membre de l'équipe avec son rôle. La clé serveur crée le compte et pose le rôle
// (jamais obtenu par l'inscription) ; l'invitation est enregistrée au nom de l'admin
// (admin_record_staff_invite : contrôle des rôles, journal d'audit). Supabase envoie l'e-mail
// d'invitation (modèle supabase/templates/invite.html, version « équipe ») pour choisir le mot de
// passe ; la double
// authentification est imposée à la première visite du back-office (ADR 0008).
// Même déroulé que commercial-invite (ADR 0205). Aucune donnée personnelle dans les journaux.
// Un membre dont le lien a expiré, ou retiré de l'équipe puis rappelé, est réinvité sur son compte
// (F-512, ADR 0671).
import { createClient } from "@supabase/supabase-js";
import { adminClient, json } from "../_shared/artisan.ts";
import { env } from "../_shared/env.ts";
import { teamCanAct } from "../_shared/team.ts";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Les cinq rôles de l'équipe (ADR 0640), comme `TEAM_JOBS` de packages/core.
const ROLES = ["admin", "support", "responsable_commercial", "marketing", "comptabilite"] as const;
const MAX_INVITES_PER_HOUR = 10;
// Cent ans, comme admin_remove_staff.
const REMOVED_BAN = "876000h";

type InviteState = {
  etat: "libre" | "en_attente" | "retire" | "pris";
  user_id: string | null;
  confirme: boolean;
};

const clean = (value: unknown, max: number) =>
  typeof value === "string" && value.trim().length > 0 && value.trim().length <= max
    ? value.trim()
    : null;

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const authorization = req.headers.get("Authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token) return json({ status: "forbidden" }, 401);

  const admin = adminClient();
  const { data: userData } = await admin.auth.getUser(token);
  const caller = userData?.user;
  if (!caller || !(await teamCanAct(admin, caller, token))) {
    return json({ status: "forbidden" }, 403);
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const firstName = clean(body?.firstName, 100);
  const lastName = clean(body?.lastName, 100);
  const email = clean(body?.email, 320)?.toLowerCase() ?? null;
  const role = ROLES.find((r) => r === body?.role) ?? null;
  if (!firstName || !lastName || !email || !EMAIL.test(email) || !role) {
    return json({ status: "invalid" }, 400);
  }

  const { data: allowed } = await admin.rpc("consume_rate_limit", {
    p_key: `staff-invite:${caller.id}`,
    p_max: MAX_INVITES_PER_HOUR,
    p_window_seconds: 3600,
  });
  if (allowed !== true) return json({ status: "rate_limited" }, 429);

  // Jamais l'adresse d'un compte existant, même non confirmé : l'invitation le reprendrait et
  // donnerait le rôle admin à un compte déjà utilisé. Seules exceptions, dites par la base : un
  // membre qui n'a pas encore ouvert son lien, et un ancien membre retiré par la direction.
  const { data: states, error: stateError } = await admin.rpc("staff_invite_state", {
    p_email: email,
  });
  const state = (states as InviteState[] | null)?.[0];
  if (stateError || !state) return json({ status: "unavailable" }, 503);
  if (state.etat === "pris") return json({ status: "email_taken" }, 409);

  const siteUrl = (env("SITE_URLS").split(",")[0] ?? "").trim();
  const redirectTo = siteUrl ? `${siteUrl}/nouveau-mot-de-passe` : undefined;
  // Client au nom de l'admin : la base vérifie elle-même son rôle et sa session aal2.
  const asAdmin = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const invite = () =>
    admin.auth.admin.inviteUserByEmail(email, {
      // « equipe » choisit la version du modèle d'e-mail : simple libellé, jamais un droit (le rôle
      // est dans app_metadata, règle 7).
      data: { first_name: firstName, last_name: lastName, equipe: true },
      redirectTo,
    });

  if (state.etat !== "libre" && state.user_id) {
    return await inviteAgain({ ...state, user_id: state.user_id });
  }

  const { data: invited, error: inviteError } = await invite();
  if (inviteError || !invited?.user) {
    const taken = inviteError?.status === 422 || /already/i.test(inviteError?.message ?? "");
    if (!taken) console.error("staff-invite : invitation", inviteError?.status ?? "");
    return json({ status: taken ? "email_taken" : "unavailable" }, taken ? 409 : 503);
  }
  const userId = invited.user.id;
  // Compte créé entre la vérification et l'invitation : on n'y touche pas.
  if (invited.user.app_metadata?.role !== "particulier" || invited.user.email_confirmed_at) {
    return json({ status: "email_taken" }, 409);
  }

  const { error: roleError } = await admin.auth.admin.updateUserById(userId, {
    app_metadata: { role },
  });
  const { error: recordError } = roleError
    ? { error: roleError }
    : await asAdmin.rpc("admin_record_staff_invite", { p_user_id: userId, p_role: role });
  if (roleError || recordError) {
    // Pas de compte à moitié créé : l'invitation est retirée.
    console.error("staff-invite : enregistrement", recordError?.code ?? "role");
    await admin.auth.admin.deleteUser(userId);
    return json({ status: "unavailable" }, 503);
  }
  return json({ status: "ok" });

  /**
   * Nouvel envoi sur un compte d'équipe existant. Le compte n'est rouvert que le temps d'un envoi
   * réussi : au moindre échec, il reprend son état (bloqué et sans rôle s'il avait été retiré).
   */
  async function inviteAgain(known: InviteState & { user_id: string }): Promise<Response> {
    const { data: before } = await admin.auth.admin.getUserById(known.user_id);
    const previousRole = before?.user?.app_metadata?.role;
    if (!previousRole) return json({ status: "unavailable" }, 503);
    const removed = known.etat === "retire";

    const { error: openError } = await admin.auth.admin.updateUserById(known.user_id, {
      app_metadata: { role },
      ...(removed ? { ban_duration: "none" } : {}),
      // Ancien mot de passe jamais repris : la personne en choisit un depuis sa boîte e-mail.
      ...(removed && known.confirme
        ? { password: `${crypto.randomUUID()}${crypto.randomUUID()}` }
        : {}),
    });
    // Une adresse déjà confirmée ne reçoit plus d'invitation : lien pour choisir un mot de passe.
    const { error: sendError } = openError
      ? { error: openError }
      : known.confirme
        ? await admin.auth.resetPasswordForEmail(email!, { redirectTo })
        : await invite();
    const { error: recordError } = sendError
      ? { error: sendError }
      : await asAdmin.rpc("admin_record_staff_invite", { p_user_id: known.user_id, p_role: role });
    if (!recordError) return json({ status: "ok" });

    console.error("staff-invite : nouvel envoi", recordError.code ?? "");
    await admin.auth.admin.updateUserById(known.user_id, {
      app_metadata: { role: previousRole },
      ...(removed ? { ban_duration: REMOVED_BAN } : {}),
    });
    const limited = (sendError as { status?: number } | null)?.status === 429;
    return json({ status: limited ? "rate_limited" : "unavailable" }, limited ? 429 : 503);
  }
});
