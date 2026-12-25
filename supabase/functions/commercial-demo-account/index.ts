// Edge Function commercial-demo-account (F-373, ADR 0544) : un admin (session aal2) crée le compte
// de démonstration de l'espace commercial, ou change son mot de passe. Le compte a le rôle
// « commercial » et la marque « commercial_demo », posés avec la clé serveur ; il n'a pas de fiche
// de commercial, donc la base ne lui montre rien : le site lui montre une conseillère fictive.
// Jamais le compte de quelqu'un d'autre. Aucune donnée personnelle dans les journaux.
import { isCommercialDemoAccount } from "../../../packages/core/src/roles.ts";
import { adminClient, json } from "../_shared/artisan.ts";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 72;
const MAX_CHANGES_PER_HOUR = 20;
/** Nom affiché dans l'administration : la conseillère fictive de la démo. */
const PROFILE = { first_name: "Sarah", last_name: "K." };

/** Niveau d'authentification du jeton (aal1 / aal2), lu sans vérification : le jeton l'a été. */
function tokenAal(token: string): string | null {
  try {
    const part = (token.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, "=")));
    return typeof payload?.aal === "string" ? payload.aal : null;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ status: "forbidden" }, 401);

  const admin = adminClient();
  const { data: userData } = await admin.auth.getUser(token);
  const caller = userData?.user;
  if (!caller || caller.app_metadata?.role !== "admin" || tokenAal(token) !== "aal2") {
    return json({ status: "forbidden" }, 403);
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (
    email.length > 320 ||
    !EMAIL.test(email) ||
    password.length < MIN_PASSWORD ||
    password.length > MAX_PASSWORD
  ) {
    return json({ status: "invalid" }, 400);
  }

  const { data: allowed } = await admin.rpc("consume_rate_limit", {
    p_key: `commercial-demo-account:${caller.id}`,
    p_max: MAX_CHANGES_PER_HOUR,
    p_window_seconds: 3600,
  });
  if (allowed !== true) return json({ status: "rate_limited" }, 429);

  const { data: exists, error: existsError } = await admin.rpc("auth_email_exists", {
    p_email: email,
  });
  if (existsError) return json({ status: "unavailable" }, 503);

  if (exists === true) {
    // Le lien n'est ni envoyé ni gardé : il sert à retrouver le compte de cette adresse.
    const { data: found } = await admin.auth.admin.generateLink({ type: "recovery", email });
    const user = found?.user;
    if (!user || !isCommercialDemoAccount(user.app_metadata)) {
      return json({ status: "email_taken" }, 409);
    }
    const { error } = await admin.auth.admin.updateUserById(user.id, { password });
    if (error) return refused(error);
    return json({ status: "ok", created: false });
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: PROFILE,
  });
  if (createError || !created?.user) return refused(createError);

  // La base donne « particulier » à tout nouveau compte : le rôle et la marque se posent ensuite.
  const { error: roleError } = await admin.auth.admin.updateUserById(created.user.id, {
    app_metadata: { role: "commercial", commercial_demo: true },
  });
  if (roleError) {
    // Pas de compte à moitié créé.
    console.error("commercial-demo-account : rôle", roleError.status ?? "");
    await admin.auth.admin.deleteUser(created.user.id);
    return json({ status: "unavailable" }, 503);
  }
  return json({ status: "ok", created: true });
});

/** Refus de Supabase Auth : mot de passe trop simple, ou service indisponible. */
function refused(error: { code?: string; status?: number } | null): Response {
  if (error?.code === "weak_password") return json({ status: "weak_password" }, 400);
  console.error("commercial-demo-account : compte", error?.status ?? "");
  return json({ status: "unavailable" }, 503);
}
