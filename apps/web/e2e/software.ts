import { expect } from "@playwright/test";

// Logiciel seul (F-515) : stripe-mock ne rend pas de vrai abonnement. L'état payé passe donc par la
// fonction de la base qu'appellent billing-software et stripe-webhook (clé serveur de la CI).
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const headers = {
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  "Content-Type": "application/json",
};

export async function paySoftware(email: string, optionKeys: string[]) {
  const users = (await (
    await fetch(`${SUPABASE_URL}/auth/v1/admin/users?per_page=1000`, { headers })
  ).json()) as { users: { id: string; email?: string }[] };
  const user = users.users.find((u) => u.email === email);
  const [artisan] = (await (
    await fetch(`${SUPABASE_URL}/rest/v1/artisans?user_id=eq.${user?.id}&select=id`, { headers })
  ).json()) as { id: string }[];
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/save_software_subscription`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      p_artisan_id: artisan?.id,
      p_subscription_id: `sub_e2e_logiciel_${Date.now()}`,
      p_status: "active",
      p_period_end: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      p_cancel_at_period_end: false,
      p_option_keys: optionKeys,
    }),
  });
  expect(await response.json()).toBe(true);
}
