import "server-only";
import { openingDay } from "@menao/core";
import { getPartnerSettings } from "@/lib/admin/partners";
import { getReception } from "@/lib/admin/reception";
import {
  SETTINGS_SECTIONS,
  type SettingsChange,
  type SettingsSection,
} from "@/lib/admin/settings-sections";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export { SETTINGS_SECTIONS, type SettingsChange, type SettingsSection };

/** Actions du journal d'audit qui modifient chaque section (horaires : colonnes de la table). */
const AUDIT_ACTIONS: Record<Exclude<SettingsSection, "accueil">, string> = {
  plateforme: "platform_setting",
  demandes: "objectif_demandes",
  partenaires: "partenaires.reglages",
  commerciaux: "commerciaux.reglages_primes",
  lancement: "lancement.reglages",
  essai: "code_essai.cree",
};

/**
 * Page Réglages (ADR 0284) : tous les réglages de la plateforme, lus là où ils sont rangés, et la
 * dernière modification de chacun (journal d'audit ; horaires d'accueil : colonnes updated_*).
 */
export async function getSettingsPage(supabase: Client) {
  const [
    platform,
    reception,
    receptionMeta,
    partners,
    commercials,
    launch,
    audit,
    codes,
    accounts,
    help,
  ] = await Promise.all([
    supabase
      .from("platform_settings")
      .select("key, value")
      .in("key", [
        "client_ratings_visible",
        "objectif_demandes_mois",
        "ouverture_demandes",
        "verification_sms_particulier",
      ]),
    getReception(supabase),
    supabase.from("reception_settings").select("updated_at, updated_by").maybeSingle(),
    getPartnerSettings(supabase),
    supabase
      .from("commercial_bonus_settings")
      .select(
        "prime_validation_centimes, prime_validation_pub_centimes, prime_abonnement_centimes, prime_abonnement_premium_centimes, prime_abonnement_entreprise_centimes, delai_validation_jours, objectif_valides_mois",
      )
      .maybeSingle(),
    supabase
      .from("launch_settings")
      .select("debut_recrutement, fin_recrutement, seuil_couverture, seuil_fiche_complete")
      .maybeSingle(),
    supabase
      .from("audit_logs")
      .select("action, actor_id, target_type, data, created_at")
      .in("action", Object.values(AUDIT_ACTIONS))
      .order("created_at", { ascending: false })
      .limit(200),
    // Codes d'essai et comptes d'essai (ADR 0392).
    supabase
      .from("test_codes")
      .select("id, code, expires_at, max_uses, uses, disabled_at, created_by, created_at")
      .order("created_at", { ascending: false }),
    supabase.rpc("admin_test_accounts"),
    // Aide à l'inscription (ADR 0521) : lien de la visio, jours avant « bloqué ».
    supabase.from("help_settings").select("meet_url, stalled_days").maybeSingle(),
  ]);

  const value = (key: string) => platform.data?.find((row) => row.key === key)?.value;
  const raw: Partial<Record<SettingsSection, { at: string; actor: string | null }>> = {};
  for (const row of audit.data ?? []) {
    const section = (Object.keys(AUDIT_ACTIONS) as (keyof typeof AUDIT_ACTIONS)[]).find(
      (key) => AUDIT_ACTIONS[key] === row.action,
    );
    if (!section || raw[section]) continue;
    const data = (row.data ?? {}) as Record<string, unknown>;
    // Notes des clients : seul ce paramètre est sur la page ; objectif : pas ceux d'un artisan.
    if (section === "plateforme" && data.key !== "client_ratings_visible") continue;
    if (section === "demandes" && row.target_type !== "platform_settings") continue;
    raw[section] = { at: row.created_at, actor: row.actor_id };
  }
  if (receptionMeta.data?.updated_by) {
    raw.accueil = { at: receptionMeta.data.updated_at, actor: receptionMeta.data.updated_by };
  }
  const actors = [
    ...new Set([
      ...Object.values(raw).flatMap((c) => (c?.actor ? [c.actor] : [])),
      ...(codes.data ?? []).flatMap((c) => (c.created_by ? [c.created_by] : [])),
    ]),
  ];
  const { data: profiles } = actors.length
    ? await supabase.from("profiles").select("user_id, first_name, last_name").in("user_id", actors)
    : { data: [] };
  const name = new Map(
    (profiles ?? []).map((p) => [
      p.user_id,
      [p.first_name, p.last_name].filter(Boolean).join(" ") || null,
    ]),
  );
  const changes = Object.fromEntries(
    SETTINGS_SECTIONS.map((section) => {
      const c = raw[section];
      return [section, c ? { at: c.at, by: c.actor ? (name.get(c.actor) ?? null) : null } : null];
    }),
  ) as Record<SettingsSection, SettingsChange>;

  const leads = Number(value("objectif_demandes_mois"));
  // Ouverture des demandes (lot 117, ADR 0501) : jour de Paris et code SMS.
  const opensAt = value("ouverture_demandes");
  return {
    requestsOpening: {
      day: typeof opensAt === "string" ? openingDay(opensAt) : null,
      sms: value("verification_sms_particulier") === true,
    },
    ratingsVisible: value("client_ratings_visible") === true,
    leadsTarget: Number.isInteger(leads) && leads > 0 ? leads : 4,
    reception,
    help: { meetUrl: help.data?.meet_url ?? null, stalledDays: help.data?.stalled_days ?? 2 },
    partners,
    commercials: commercials.data,
    launch: launch.data ?? {
      debut_recrutement: null,
      fin_recrutement: null,
      seuil_couverture: 3,
      seuil_fiche_complete: 100,
    },
    changes,
    testCodes: (codes.data ?? []).map((c) => ({
      ...c,
      expired: new Date(c.expires_at).getTime() <= Date.now(),
      createdBy: c.created_by ? (name.get(c.created_by) ?? null) : null,
    })),
    testAccounts: accounts.data ?? [],
  };
}
