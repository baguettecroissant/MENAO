import "server-only";
import { addDays, parisLocalToDate, parisToday, type ArtisanActivity } from "@menao/core";
import type { Database } from "@menao/db";
import type { ArtisanFiche, ArtisanHistory } from "../views/artisans";
import { TRADES } from "./names";
import {
  demoPortfolio,
  placeOf,
  type DemoArtisan,
  type DemoProspect,
  type Portfolio,
} from "./portfolio";
import { demoPreparedSignups, type Args } from "./prospects";

/**
 * Artisans de la démo (F-373, ADR 0544) : « Mes artisans », la fiche de chacun, les inscriptions et
 * les alertes, avec les mêmes règles que la base (`commercial_my_artisans`, `commercial_artisan`…).
 */

type Fn = Database["public"]["Functions"];

const DAY = 86_400_000;
const latestFirst = (a: DemoArtisan, b: DemoArtisan) => b.signedAt.localeCompare(a.signedAt);

export function demoArtisans(): Fn["commercial_my_artisans"]["Returns"] {
  return [...demoPortfolio().artisans].sort(latestFirst).map((a) => ({
    id: a.id,
    nom: a.nom,
    metier: TRADES[a.trade].label,
    commune: placeOf(a).commune,
    status: a.status,
    visible: a.visible,
    plan_code: a.plan as string,
    sub_status: a.sub as string,
    trial_end: a.trialEnd as string,
    first_paid_at: a.firstPaidAt as string,
    attention: a.attention as string,
    signed_up_at: a.signedAt,
  }));
}

export function demoSignups(): Fn["my_commercial_signups"]["Returns"] {
  return [...demoPortfolio().artisans].sort(latestFirst).map((a) => ({
    raison_sociale: a.nom,
    signed_up_at: a.signedAt,
    status: a.status,
    manque: a.missing,
  }));
}

/** Repères d'activité : jamais de chiffres, comme dans le vrai espace. */
function activityOf(a: DemoArtisan): ArtisanActivity {
  if (a.status !== "valide" || !a.visible) {
    return { demandes: "aucune", reponses: null, devis: "jamais", last_seen: a.lastSeen };
  }
  if (a.attention === "calme") {
    return { demandes: "aucune", reponses: "a_jour", devis: "avant", last_seen: a.lastSeen };
  }
  // Une semaine après la mise en ligne, les premières demandes ; un mois après, un rythme.
  const age = Date.now() - new Date(a.validatedAt as string).getTime();
  const waiting = a.rank % 9 === 2 || (a.attention === "fin_essai" && a.rank % 3 === 0);
  return {
    demandes: age < 4 * DAY ? "aucune" : age < 30 * DAY ? "quelques" : "regulieres",
    reponses: age < 4 * DAY ? null : waiting ? "en_attente" : "a_jour",
    devis: age < 9 * DAY || a.rank % 11 === 6 ? "jamais" : a.rank % 7 === 3 ? "avant" : "ce_mois",
    last_seen: a.lastSeen,
  };
}

function historyOf(a: DemoArtisan, p: DemoProspect | undefined, all: Portfolio): ArtisanHistory[] {
  const visits = all.tours.flatMap((tour) =>
    tour.stops
      .filter((s) => s.prospect.id === a.prospectId)
      .map((s) => ({ at: s.visitedAt, kind: "visite", text: s.outcome as string })),
  );
  // Les alertes partent le matin, comme la vraie tâche.
  const morning = (iso: string, days: number) =>
    parisLocalToDate(addDays(parisToday(new Date(iso)), days), "08:00").toISOString();
  const warned =
    a.rank >= 900
      ? { at: morning(a.signedAt, 3), text: "bloque" }
      : a.trialEnd
        ? { at: morning(a.trialEnd, -7), text: "fin_essai" }
        : null;
  return [
    ...(p?.reports ?? []).map((r) => ({ at: r.created_at, kind: "compte_rendu", text: r.summary })),
    ...visits,
    ...(warned && warned.at < new Date().toISOString() ? [{ ...warned, kind: "alerte" }] : []),
    { at: a.signedAt, kind: "inscription", text: a.via },
  ]
    .sort((x, y) => y.at.localeCompare(x.at))
    .slice(0, 30);
}

export function demoArtisan(args: Args = {}): ArtisanFiche | null {
  const all = demoPortfolio();
  const a = all.artisans.find((x) => x.id === args.p_id);
  if (!a) return null;
  const p = all.prospects.find((x) => x.id === a.prospectId);
  const { commune, codePostal } = placeOf(a);
  return {
    id: a.id,
    nom: a.nom,
    raison_sociale: a.nom.toUpperCase(),
    siret: a.siret,
    metier: TRADES[a.trade].label,
    commune,
    code_postal: codePostal,
    status: a.status,
    visible: a.visible,
    missing: a.missing,
    attention: a.attention,
    // Pas de page publique : l'artisan n'existe pas.
    slug: null,
    first_name: a.first,
    last_name: a.last,
    phone: a.phone,
    zone: { label: commune, radius_km: 10 + (a.rank % 4) * 5 },
    creation_year: p ? Number(p.created.slice(0, 4)) : null,
    prospect_id: a.prospectId,
    subscription:
      a.plan && a.sub
        ? {
            plan_code: a.plan,
            status: a.sub,
            trial_end: a.trialEnd,
            first_paid_at: a.firstPaidAt,
            cancel_at: null,
          }
        : null,
    activity: activityOf(a),
    journey: {
      first_visit_at: a.visitAt,
      prepared_at: a.preparedAt,
      signed_up_at: a.signedAt,
      submitted_at: a.submittedAt,
      validated_at: a.validatedAt,
      first_paid_at: a.firstPaidAt,
    },
    bonuses: all.bonuses
      .filter((b) => b.artisanId === a.id)
      .map((b) => ({
        kind: b.kind,
        amount_cents: b.cents,
        status: b.paidAt ? "payee" : "validee",
        validate_after: null,
        paid_at: b.paidAt,
      })),
    history: historyOf(a, p, all),
    notes: p?.notes ?? null,
  };
}

/**
 * « Vos artisans » de l'accueil (ADR 0396) : Sarah a déjà appelé la plupart des autres ; restent
 * trois fins d'essai, deux dossiers arrêtés, un compte de paiement à finir et un lien pas ouvert.
 */
export function demoAlerts(): Fn["commercial_artisan_alerts"]["Returns"] {
  const { artisans, today } = demoPortfolio();
  const now = new Date().toISOString();
  const week = `${addDays(today, 7)}T23:59:59Z`;
  const alert = (kind: string, a: DemoArtisan, at: string) => ({
    kind,
    subject: `${kind}:${a.id}`,
    artisan_id: a.id,
    prepared_id: null as unknown as string,
    entreprise: a.nom,
    first_name: a.first,
    phone: a.phone,
    at,
    steps: kind === "bloque" ? a.missing : [],
  });
  const ending = artisans
    .filter((a) => a.sub === "trialing" && a.trialEnd && a.trialEnd > now && a.trialEnd <= week)
    .sort((a, b) => (a.trialEnd as string).localeCompare(b.trialEnd as string))
    .slice(0, 3)
    .map((a) => alert("fin_essai", a, a.trialEnd as string));
  const stalled = artisans
    .filter((a) => a.rank >= 900)
    .slice(0, 2)
    .map((a) => alert("bloque", a, a.signedAt));
  const hidden = artisans
    .filter((a) => a.attention === "invisible")
    .slice(0, 1)
    .map((a) => alert("bloque", a, a.validatedAt as string));
  const links = demoPreparedSignups()
    .filter(
      (s) =>
        !s.opened_at && !s.converted_at && Date.now() - new Date(s.created_at).getTime() > 2 * DAY,
    )
    .slice(0, 1)
    .map((s) => ({
      kind: "lien",
      subject: `lien:${s.id}`,
      artisan_id: null as unknown as string,
      prepared_id: s.id,
      entreprise: s.company_name,
      first_name: s.first_name,
      phone: s.phone,
      at: s.created_at,
      steps: [] as string[],
    }));
  return [...ending, ...stalled, ...hidden, ...links];
}
