import "server-only";
import {
  callbackMessage,
  HOT_KEEP_DAYS,
  parseStoredBrief,
  partnerLinks,
  preparedSignupDaysLeft,
  preparedSignupState,
  relanceMessage,
} from "@menao/core";
import { env } from "@/env";
import { baseTradesLimit } from "@/lib/artisan/plan-limits";
import { DEMO_COPILOT_PROSPECT } from "@/lib/commercial/demo-space/portfolio";
import { getGains } from "@/lib/commercial/gains";
import { parseSearchResults } from "@/lib/commercial/search-data";
import { preparedSignupLink } from "@/lib/commercial/prepared-signup-actions";
import { signupLink } from "@/lib/commercial/space";
import { qrSvg } from "@/lib/qr";
import { createPublicClient } from "@/lib/supabase/public";
import type { CommercialLoader, CommercialParam, CommercialSpace } from "./types";

/**
 * Vues du groupe « terrain » de l'espace commercial (navigation sans serveur, ADR 0418) : accueil,
 * inscriptions, fiche d'un prospect et contacts chauds. Mêmes lectures que les anciennes pages ;
 * un commercial sans fiche ou suspendu reçoit de quoi afficher les mêmes messages.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const signupLinkOf = (space: CommercialSpace) => signupLink(space, env.NEXT_PUBLIC_SITE_URL);

/** Inscrits montrés sur ces écrans ; les autres sont dans « Mes artisans ». */
const RECENT_SIGNUPS = 12;

/** Les trois chiffres de l'accueil de la démo (ADR 0544), lus comme dans « Gains ». */
async function demoFigures(space: CommercialSpace) {
  const [{ data }, gains] = await Promise.all([
    space.supabase.rpc("commercial_results"),
    getGains(space.supabase),
  ]);
  const r = (data ?? {}) as Record<string, unknown>;
  const count = (key: string) => (typeof r[key] === "number" ? r[key] : 0);
  return {
    signups: count("signups"),
    signupsMonth: count("signups_month"),
    validated: count("validated"),
    validatedMonth: count("validated_month"),
    subscribedMonth: count("subscribed_month"),
    monthCents: gains?.mois_centimes ?? 0,
  };
}

/** Accueil (F-65, ADR 0205) : code, lien et QR code d'inscription, puis les inscrits. */
async function loadHome(space: CommercialSpace) {
  const { commercial, active } = space;
  const [{ data: signups }, figures] = await Promise.all([
    active ? space.supabase.rpc("my_commercial_signups") : { data: [] },
    space.demo ? demoFigures(space) : null,
  ]);
  const link = commercial ? partnerLinks(env.NEXT_PUBLIC_SITE_URL, commercial.code).pros : null;
  return {
    // Démo : les chiffres du jour (ADR 0544) ; sinon null.
    figures,
    firstName: space.account.firstName,
    // Démo par lien (ADR 0344) : le raccourci du copilote mène au prospect fictif.
    copilotHref: `/commercial/prospects/${DEMO_COPILOT_PROSPECT}`,
    hasCommercial: commercial !== null,
    active,
    code: commercial?.code ?? null,
    link,
    qr: link ? qrSvg(link) : null,
    signups: (signups ?? []).slice(0, RECENT_SIGNUPS),
    now: new Date().toISOString(),
  };
}

/**
 * « Mes inscriptions » (F-195, ADR 0395) : inscriptions préparées, leur état calculé à la lecture
 * (comme la page, relue toutes les 30 s), puis les derniers inscrits avec le code.
 */
async function loadSignups(space: CommercialSpace) {
  const [{ data: prepared }, { data: all }] = space.active
    ? await Promise.all([
        space.supabase.rpc("commercial_prepared_signups"),
        space.supabase.rpc("my_commercial_signups"),
      ])
    : [{ data: null }, { data: null }];
  const now = new Date();
  const rows = await Promise.all(
    (prepared ?? []).map(async (row) => ({
      id: row.id,
      companyName: row.company_name,
      siret: row.siret,
      createdAt: row.created_at,
      artisanStatus: row.artisan_status,
      manque: row.manque,
      phone: row.phone,
      firstName: row.first_name,
      state: preparedSignupState(
        { expiresAt: row.expires_at, openedAt: row.opened_at, convertedAt: row.converted_at },
        now,
      ),
      daysLeft: preparedSignupDaysLeft(row.expires_at, now),
      link: await preparedSignupLink(row.key),
    })),
  );
  return {
    active: space.active,
    advisor: space.account.firstName ?? "",
    code: space.commercial?.code ?? null,
    // Lien et QR code ouverts dans une feuille (ADR 0452), sans passer par une autre page.
    link: signupLinkOf(space),
    qr: (() => {
      const link = signupLinkOf(space);
      return link ? qrSvg(link) : null;
    })(),
    rows,
    all: (all ?? []).slice(0, RECENT_SIGNUPS),
  };
}

/**
 * « Inscrire un artisan » (F-195, ADR 0395) : métiers et limite de la formule de Base (ADR 0290).
 * Le SIRET d'un prospect (`?prospect=`) vient de la vue de sa fiche, lue par l'écran.
 */
async function loadPrepare(space: CommercialSpace) {
  const [{ data: trades }, { data: base }] = await Promise.all([
    createPublicClient()
      .from("trades")
      .select("code, label")
      .eq("active", true)
      .order("sort_order"),
    createPublicClient().from("plans").select("limites").eq("code", "base").maybeSingle(),
  ]);
  return {
    hasCommercial: space.commercial !== null,
    active: space.active,
    trades: trades ?? [],
    advisor: space.account.firstName ?? space.commercial?.nom ?? "votre conseiller",
    maxTrades: baseTradesLimit(base?.limites),
    now: new Date().toISOString(),
  };
}

/**
 * Fiche d'un prospect (F-65, lot 2, ADR 0206) ; pour un prospect que je suis, la fiche gardée du
 * copilote (ADR 0223), mes comptes rendus et les noms des métiers.
 */
async function loadProspect(space: CommercialSpace, id: string | undefined) {
  const prospectId = id ?? "";
  const { data, error } =
    space.active && UUID.test(prospectId)
      ? await space.supabase.rpc("commercial_prospect", { p_id: prospectId })
      : { data: null, error: null };
  const p = data?.[0] ?? null;
  if (!space.commercial) return { kind: "blocked" as const, reason: "missing" as const };
  if (!space.active) return { kind: "blocked" as const, reason: "suspended" as const };
  if (!p) {
    return { kind: "blocked" as const, reason: error ? ("error" as const) : ("absent" as const) };
  }

  const [{ data: briefRow }, { data: reports }] = p.mine
    ? await Promise.all([
        space.supabase
          .from("prospect_briefs")
          .select("content, created_at")
          .eq("prospect_id", p.id)
          .maybeSingle(),
        space.supabase
          .from("prospect_reports")
          .select("id, summary, interest, objections, next_action_label, created_at")
          .eq("prospect_id", p.id)
          .order("created_at", { ascending: false })
          .limit(20),
      ])
    : [{ data: null }, { data: null }];
  // Déjà sur MENAO : est-ce un de mes artisans ? Sa fiche est alors à un toucher (F-328).
  const { data: found } =
    p.stage && p.siret
      ? await space.supabase.rpc("commercial_search", { p_q: p.siret })
      : { data: null };
  const myArtisanId = parseSearchResults(found).artisans[0]?.id ?? null;
  const brief = parseStoredBrief(briefRow?.content);
  const { data: trades } = brief?.demand?.metiers.length
    ? await space.supabase.from("trades").select("code, label").in("code", brief.demand.metiers)
    : { data: [] };
  return {
    kind: "prospect" as const,
    p,
    brief,
    briefAt: brief ? (briefRow?.created_at ?? null) : null,
    reports: reports ?? [],
    myArtisanId,
    tradeLabels: Object.fromEntries((trades ?? []).map((tr) => [tr.code, tr.label])),
    link: partnerLinks(env.NEXT_PUBLIC_SITE_URL, space.commercial.code).pros,
    now: new Date().toISOString(),
  };
}

/**
 * Contacts chauds (F-199, lot 88, ADR 0399) : seulement ce que montre la liste (le téléphone et le
 * prénom ne servent qu'à la fiche d'un contact pris en main).
 */
async function loadHotContacts(space: CommercialSpace) {
  if (!space.active) return { kind: "suspended" as const };
  const { data, error } = await space.supabase.rpc("commercial_hot_contacts");
  if (error) return { kind: "error" as const };
  return {
    kind: "list" as const,
    rows: (data ?? []).map((r) => ({
      id: r.id,
      source: r.source,
      company: r.company,
      trade: r.trade,
      city: r.city,
      state: r.state,
      free_at: r.free_at,
      in_sector: r.in_sector,
      steps: r.steps,
    })),
  };
}

/** Contact chaud pris en main (F-199, ADR 0399) : rien pour un contact qui n'est pas à moi. */
async function loadHotContact(space: CommercialSpace, id: string | undefined) {
  if (!space.active) return { kind: "suspended" as const };
  const { data } = await space.supabase.rpc("commercial_hot_contacts");
  const row = (data ?? []).find((r) => r.id === id && r.state === "a_moi");
  if (!row) return { kind: "absent" as const };
  const advisor = space.account.firstName ?? "";
  return {
    kind: "contact" as const,
    id: row.id,
    source: row.source,
    company: row.company,
    trade: row.trade,
    city: row.city,
    steps: row.steps ?? [],
    phone: row.phone,
    message:
      row.source === "rappel"
        ? callbackMessage({ firstName: row.first_name, advisor })
        : relanceMessage({ steps: row.steps ?? [], artisanFirstName: row.first_name, advisor }),
    keepUntil: new Date(
      new Date(row.claimed_at).getTime() + HOT_KEEP_DAYS * 86_400_000,
    ).toISOString(),
  };
}

/** Vues du groupe « terrain » de l'espace commercial (ADR 0418). */
export const terrainLoaders = {
  accueil: loadHome,
  inscriptions: loadSignups,
  inscrire: loadPrepare,
  prospect: loadProspect,
  contacts: loadHotContacts,
  contact: loadHotContact,
} satisfies Record<string, CommercialLoader>;

/** Vues de ce groupe qui prennent un paramètre d'adresse. */
export const terrainParams: Partial<Record<keyof typeof terrainLoaders, CommercialParam>> = {
  prospect: "id",
  contact: "id",
};
