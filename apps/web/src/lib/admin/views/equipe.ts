import "server-only";
import {
  COMMERCIAL_BONUS_KINDS,
  COMMERCIAL_BONUS_STATUSES,
  FORMATION_MODULES,
  RECRUITMENT_FILTERS,
  RECRUITMENT_SOURCES,
  commercialReady,
  formatZoneCodes,
  formationModulePassed,
  interviewAverage,
  normalizeInterviewGrid,
  parisToday,
  pilotPeriod,
  sectorOfZone,
  recruitmentFilter,
  type RecruitmentFilter,
  type RecruitmentStage,
  type CommercialEmploi,
} from "@menao/core";
import { z } from "zod";
import type { CoachDashboard } from "@/components/admin/commercial-coach-card";
import type { OnboardingRow } from "@/components/admin/commercial-onboarding";
import type { AdminStatementRow } from "@/components/admin/commercial-statements-card";
import type {
  AdminAnnouncement,
  AdminChallenge,
  HotAdmin,
} from "@/components/admin/commercial-team-cards";
import { env } from "@/env";
import { candidateCvUrl, purgeDeletedCandidateCvs } from "../candidate-cv";
import { getAdminStatements, monthParam } from "../commercial-statements";
import { onboardingRaw, onboardingStateSchema } from "@/lib/commercial/onboarding";
import { parseChallenge } from "@/lib/commercial/team";
import type { AdminInput, AdminLoader, AdminSpace } from "./types";

/**
 * Vues du groupe « equipe » de l'administration (navigation sans serveur, ADR 0419) : commerciaux
 * (liste, fiche, carte, pilotage) et candidats conseillers (liste, fiche, test, réunions). Mêmes
 * lectures que les anciennes pages ; seuls les champs affichés partent au navigateur (ni chemins
 * de stockage, ni IBAN, ni jeton de réservation). Les liens signés (pièces, CV) sont faits ici.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const n = z.number().int().nonnegative();

// ---------------------------------------------------------------------------------------------
// Commerciaux
// ---------------------------------------------------------------------------------------------

// Chiffres de la base de prospects (admin_prospects_summary, F-65 lot 2, ADR 0206).
const prospectsSummarySchema = z.object({
  total: n,
  followed: n,
  opt_outs: n,
  last_seen_at: z.string().nullable(),
  by_departement: z.array(z.object({ departement: z.string(), count: n })),
});

// Arrivée des conseillers (admin_commercials_onboarding, ADR 0394).
const onboardingRowsSchema = z.array(
  z.object({ id: z.string(), nom: z.string(), state: onboardingStateSchema }),
);

/** Code proposé à un candidat retenu : son prénom sans accents, en majuscules, puis « -06 ». */
function suggestedCode(firstName: string): string {
  const base = firstName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 20);
  return base ? `${base}-06` : "";
}

/** Relevés du mois : l'IBAN reste au serveur, seule sa présence est affichée. */
export const statementRows = (
  rows: NonNullable<Awaited<ReturnType<typeof getAdminStatements>>>,
): AdminStatementRow[] =>
  rows.map((r) => ({
    id: r.id,
    commercial: r.commercial,
    period_end: r.period_end,
    total_cents: r.total_cents,
    invoice_id: r.invoice_id,
    invoice_mode: r.invoice_mode,
    invoice_number: r.invoice_number,
    total_ttc_cents: r.total_ttc_cents,
    paid_at: r.paid_at,
    payout_reference: r.payout_reference,
    has_iban: Boolean(r.iban),
  }));

/**
 * Commerciaux de terrain (F-65, ADR 0205-0207) : liste, invitation (remplie depuis un candidat,
 * ADR 0380), arrivée (ADR 0394), alertes (ADR 0396), relevés du mois (ADR 0397), coach (ADR
 * 0398), équipe (ADR 0399), démo (ADR 0344) et base de prospects.
 */
const commerciaux = async ({ supabase }: AdminSpace, { search }: AdminInput) => {
  const month = monthParam(search.mois);
  const period = pilotPeriod("mois", parisToday());
  const candidateId =
    search.candidat && z.uuid().safeParse(search.candidat).success ? search.candidat : null;
  const { data: candidateRow } = candidateId
    ? await supabase
        .from("commercial_candidates")
        .select("id, first_name, last_name, email")
        .eq("id", candidateId)
        .maybeSingle()
    : { data: null };
  const [
    { data },
    { data: summaryData },
    { data: settings },
    { data: demo },
    { data: onboardingData },
    { data: alertSettings },
    statements,
    { data: coach },
    { data: hot },
    { data: recentAnnouncements },
    { data: challengeData },
    { data: funnel },
    { data: fieldCandidates },
  ] = await Promise.all([
    supabase.rpc("admin_commercials_dashboard"),
    supabase.rpc("admin_prospects_summary"),
    supabase
      .from("commercial_bonus_settings")
      .select(
        "prime_validation_centimes, prime_abonnement_centimes, prime_abonnement_premium_centimes, prime_abonnement_entreprise_centimes, delai_validation_jours",
      )
      .maybeSingle(),
    supabase.rpc("admin_commercial_demo"),
    supabase.rpc("admin_commercials_onboarding"),
    supabase
      .from("commercial_alert_settings")
      .select("bloque_jours, fin_essai_jours, lien_jours")
      .maybeSingle(),
    getAdminStatements(supabase, month),
    supabase.rpc("admin_commercial_coach"),
    supabase.rpc("admin_hot_contacts"),
    supabase
      .from("commercial_announcements")
      .select("id, title, published_at, important")
      .order("published_at", { ascending: false })
      .limit(5),
    supabase.rpc("commercial_current_challenge"),
    supabase.rpc("admin_commercial_funnel", { p_from: period.from, p_to: period.to }),
    // Direction sans espace terrain (F-516) : la base ne répond qu'à la direction.
    supabase.rpc("admin_field_space_candidates"),
  ]);
  const challenge = parseChallenge(challengeData);
  const onboarding = onboardingRowsSchema.safeParse(onboardingData);
  const summary = prospectsSummarySchema.safeParse(summaryData);
  const thisMonth = funnelSchema.safeParse(funnel);
  const validatedThisMonth = new Map(
    thisMonth.success ? thisMonth.data.rows.map((r) => [r.commercial_id, r.valides]) : [],
  );
  const demoLink = demo?.[0] ?? null;
  return {
    month,
    fieldCandidates: (fieldCandidates ?? []).map((m) => ({
      id: m.user_id,
      name: m.nom ?? m.email,
      code: m.nom
        ? suggestedCode(m.nom.split(" ")[0] ?? "")
            .replace(/-06$/, "")
            .toLowerCase()
        : "",
    })),
    candidate: candidateRow && {
      id: candidateRow.id,
      firstName: candidateRow.first_name,
      lastName: candidateRow.last_name,
      email: candidateRow.email,
      code: suggestedCode(candidateRow.first_name),
    },
    // Montants non décidés (règle 15) : aucune prime ne devient payable.
    amountsNotSet:
      settings != null &&
      (settings.prime_validation_centimes === null || settings.prime_abonnement_centimes === null),
    onboarding: onboarding.success
      ? onboarding.data.map((row): OnboardingRow => {
          const s = row.state;
          const raw = onboardingRaw(s);
          return {
            id: row.id,
            nom: row.nom,
            employee: s.emploi === "salarie",
            state: {
              contrat_depose_le: s.contrat_depose_le,
              contrat_signe_le: s.contrat_signe_le,
              rsac: Boolean(s.rsac_numero),
              urssaf_deposee_le: s.urssaf_deposee_le,
              rib_depose_le: s.rib_depose_le,
              meilleur_entrainement: s.meilleur_entrainement,
            },
            quizzes: FORMATION_MODULES.filter((m) => formationModulePassed(raw.modules[m])).length,
            ready: commercialReady(raw),
          };
        })
      : null,
    hot: hot && typeof hot === "object" && "rows" in hot ? (hot as unknown as HotAdmin) : null,
    announcements: (recentAnnouncements ?? []) as AdminAnnouncement[],
    challenge: (challenge
      ? {
          id: challenge.id,
          title: challenge.title,
          done: challenge.done,
          target: challenge.target,
          ended: challenge.ended,
        }
      : null) satisfies AdminChallenge,
    statements: statements && statementRows(statements),
    alertSettings: alertSettings ?? null,
    coach:
      coach && typeof coach === "object" && "settings" in coach
        ? (coach as unknown as CoachDashboard)
        : null,
    demo: demoLink && {
      url: `${env.NEXT_PUBLIC_SITE_URL}/commercial/demo/${demoLink.key}`,
      enabled: demoLink.enabled,
    },
    commercials: (data ?? []).map((m) => ({
      id: m.id,
      nom: m.nom,
      email: m.email,
      code: m.code,
      status: m.status,
      signups: m.signups,
      validated: m.validated,
      subscribed: m.subscribed,
      followed: m.followed,
      to_pay_cents: m.to_pay_cents,
      sector: sectorOfZone(m.zone_codes_postaux)?.name ?? null,
      month_validated: validatedThisMonth.get(m.id) ?? 0,
    })),
    settings: settings ?? null,
    summary: summary.success ? summary.data : null,
  };
};

// Fiche renvoyée par admin_commercial_detail (F-65, lot 3, ADR 0207).
const detailSchema = z.object({
  id: z.string(),
  nom: z.string(),
  code: z.string(),
  status: z.enum(["actif", "suspendu"]),
  email: z.string().nullable(),
  zone_codes_postaux: z.array(z.string()),
  followed: n,
  artisans: z.array(
    z.object({
      nom: z.string().nullable(),
      status: z.string(),
      signed_up_at: z.string(),
      subscribed: z.boolean(),
    }),
  ),
  bonuses: z.array(
    z.object({
      id: z.string(),
      artisan: z.string().nullable(),
      kind: z.enum(COMMERCIAL_BONUS_KINDS),
      amount_cents: n.nullable(),
      status: z.enum(COMMERCIAL_BONUS_STATUSES),
      validate_after: z.string(),
      validated_at: z.string().nullable(),
      paid_at: z.string().nullable(),
      payout_reference: z.string().nullable(),
      cancel_reason: z.string().nullable(),
      created_at: z.string(),
    }),
  ),
});

/**
 * Fiche d'un commercial (F-65, lot 3, ADR 0207) : zone, transfert, pièces de « Bien démarrer »
 * (ADR 0394, liens signés de 10 minutes), artisans inscrits et primes. Introuvable : null.
 */
const commerciauxFiche = async ({ supabase }: AdminSpace, { id }: AdminInput) => {
  if (!id || !UUID.test(id)) return null;
  const [{ data }, { data: list }, { data: docs }, { data: owner }] = await Promise.all([
    supabase.rpc("admin_commercial_detail", { p_id: id }),
    supabase.rpc("admin_commercials"),
    supabase
      .from("commercial_onboarding")
      .select(
        "contrat_path, contrat_depose_le, contrat_signe_le, urssaf_path, urssaf_deposee_le, rib_path, rib_depose_le",
      )
      .eq("commercial_id", id)
      .maybeSingle(),
    supabase.from("commercials").select("user_id, emploi, responsable").eq("id", id).maybeSingle(),
  ]);
  // Commercial introuvable : la fonction renvoie null.
  const parsed = detailSchema.safeParse(data);
  if (!parsed.success) return null;
  const docPaths = [docs?.contrat_path, docs?.urssaf_path, docs?.rib_path].filter(
    (p): p is string => Boolean(p),
  );
  const { data: signedDocs } = docPaths.length
    ? await supabase.storage.from("commercial-documents").createSignedUrls(docPaths, 600)
    : { data: [] };
  const docUrl = (path: string | null | undefined) =>
    (path && signedDocs?.find((x) => x.path === path)?.signedUrl) || null;
  const { zone_codes_postaux: zone, ...m } = parsed.data;
  // Téléphone de sa page publique (F-445) : celui de son profil.
  const { data: profile } = owner?.user_id
    ? await supabase.from("profiles").select("phone").eq("user_id", owner.user_id).maybeSingle()
    : { data: null };
  return {
    commercial: {
      ...m,
      zone: formatZoneCodes(zone),
      phone: profile?.phone ?? null,
      emploi: (owner?.emploi === "salarie" ? "salarie" : "independant") as CommercialEmploi,
      lead: owner?.responsable === true,
    },
    others: (list ?? [])
      .filter((o) => o.status === "actif" && o.id !== m.id)
      .map((o) => ({ id: o.id, nom: o.nom })),
    docs: [
      { key: "contract", url: docUrl(docs?.contrat_path), on: docs?.contrat_depose_le ?? null },
      { key: "urssaf", url: docUrl(docs?.urssaf_path), on: docs?.urssaf_deposee_le ?? null },
      { key: "rib", url: docUrl(docs?.rib_path), on: docs?.rib_depose_le ?? null },
    ] as const,
    contractDeposited: Boolean(docs?.contrat_path),
    contractSignedOn: docs?.contrat_signe_le ?? null,
  };
};

/**
 * Carte des zones du 06 (F-199, lot 88, ADR 0399) : couverture par commune et conseillers actifs
 * à qui confier une zone.
 */
const commerciauxCarte = async ({ supabase }: AdminSpace) => {
  const [{ data, error }, { data: commercials }] = await Promise.all([
    supabase.rpc("admin_prospect_coverage", { p_departement: "06" }),
    supabase.from("commercials").select("id, nom").eq("status", "actif").order("nom"),
  ]);
  return {
    error: Boolean(error),
    rows: (data ?? []).filter((r) => r.lat && r.lon),
    commercials: commercials ?? [],
  };
};

const PERIODS = ["mois", "trimestre", "debut"] as const;
const funnelSchema = z.object({
  rows: z.array(
    z.object({
      commercial_id: z.string(),
      nom: z.string(),
      suivis: n,
      visites: n,
      inscrits: n,
      valides: n,
      abonnes: n,
      bloques: n,
    }),
  ),
});

/** Pilotage des conseillers (F-199, lot 88, ADR 0399) : entonnoir sur la période choisie. */
const commerciauxPilotage = async ({ supabase }: AdminSpace, { search }: AdminInput) => {
  const kind = PERIODS.find((p) => p === search.periode) ?? "mois";
  const { from, to } = pilotPeriod(kind, parisToday());
  const { data, error } = await supabase.rpc("admin_commercial_funnel", { p_from: from, p_to: to });
  const parsed = funnelSchema.safeParse(data);
  return {
    error: Boolean(error) || !parsed.success,
    rows: parsed.success ? parsed.data.rows : [],
  };
};

// ---------------------------------------------------------------------------------------------
// Candidats conseillers
// ---------------------------------------------------------------------------------------------

const FILTER_KEYS = Object.keys(RECRUITMENT_FILTERS) as RecruitmentFilter[];

type CandidateRow = {
  id: string;
  first_name: string;
  last_name: string;
  sector: string;
  created_at: string;
  source: string;
  legal_status: string;
  sees_artisans: boolean;
  experience: string;
  availability: string;
  stage: RecruitmentStage;
  attendance: string | null;
  callback_requested: boolean;
  test_score: number | null;
  meeting: { starts_at: string } | null;
};

/**
 * Candidats conseillers (F-183, lot 77, ADR 0380) : prochaine réunion, provenance sur 30 jours,
 * liste filtrée par étape. Les CV des candidatures supprimées sont effacés au passage (ADR 0382).
 */
const candidats = async ({ supabase }: AdminSpace, { search }: AdminInput) => {
  const filter = recruitmentFilter(search.etape ?? null);
  await purgeDeletedCandidateCvs(supabase);
  const now = new Date();
  const since = new Date(now.getTime() - 30 * 24 * 3600 * 1000).toISOString();
  const [{ data: rows }, { data: stages }, { data: recent }, { data: meetings }] =
    await Promise.all([
      supabase
        .from("commercial_candidates")
        .select(
          "id, first_name, last_name, sector, created_at, source, legal_status, sees_artisans, experience, availability, stage, attendance, callback_requested, test_score, meeting:recruitment_meetings(starts_at)",
        )
        .in("stage", [...RECRUITMENT_FILTERS[filter]])
        .order("created_at", { ascending: false })
        .limit(200),
      supabase.from("commercial_candidates").select("stage"),
      supabase.from("commercial_candidates").select("source").gte("created_at", since),
      supabase
        .from("recruitment_meetings")
        .select("id, starts_at, capacity, meet_url, candidates:commercial_candidates(stage)")
        .eq("active", true)
        .gt("starts_at", now.toISOString())
        .order("starts_at")
        .limit(1),
    ]);
  const next = meetings?.[0];
  return {
    list: (rows ?? []) as CandidateRow[],
    counts: Object.fromEntries(
      FILTER_KEYS.map((key) => [
        key,
        (stages ?? []).filter((s) =>
          (RECRUITMENT_FILTERS[key] as readonly string[]).includes(s.stage),
        ).length,
      ]),
    ) as Record<RecruitmentFilter, number>,
    sources: RECRUITMENT_SOURCES.map((s) => ({
      key: s,
      count: (recent ?? []).filter((r) => r.source === s).length,
    }))
      .filter((s) => s.count > 0)
      .sort((a, b) => b.count - a.count),
    next: next
      ? {
          starts_at: next.starts_at,
          capacity: next.capacity,
          meet_url: next.meet_url,
          booked: next.candidates.filter((c) => c.stage === "reunion_prevue").length,
        }
      : null,
  };
};

// Compte rendu du coach (TrainingReview, ADR 0224) gardé sur la fiche par le test de vente.
const reviewSchema = z.object({
  scores: z.record(z.string(), z.number()).optional(),
  tips: z.array(z.string()).optional(),
});

/**
 * Fiche d'un candidat (F-183, lots 77 et 79, ADR 0380 et 0382) : candidature, CV (lien signé de
 * 10 minutes), grille d'entretien et test de vente. Introuvable : null.
 */
const candidatsFiche = async ({ supabase }: AdminSpace, { id }: AdminInput) => {
  if (!id || !UUID.test(id)) return null;
  const { data: c } = await supabase
    .from("commercial_candidates")
    .select(
      "id, first_name, last_name, email, phone, sector, legal_status, experience, availability, sees_artisans, source, stage, attendance, callback_requested, created_at, cv_path, linkedin_url, motivation, interview_grid, interview_notes, interviewed_at, test_score, tested_at, test_review, meeting:recruitment_meetings(starts_at)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!c) return null;
  const { cv_path, interview_grid, test_review, ...candidate } = c;
  const grid = normalizeInterviewGrid(interview_grid);
  const review = reviewSchema.safeParse(test_review);
  return {
    ...candidate,
    stage: c.stage as RecruitmentStage,
    cvUrl: await candidateCvUrl(supabase, cv_path),
    grid,
    average: interviewAverage(grid),
    review: review.success ? review.data : null,
  };
};

/** Test de vente en entretien (F-183, lot 77, ADR 0380) : candidat encore en lice, sinon null. */
const candidatsFicheTest = async ({ supabase }: AdminSpace, { id }: AdminInput) => {
  if (!id || !UUID.test(id)) return null;
  const { data: c } = await supabase
    .from("commercial_candidates")
    .select("id, first_name, last_name, stage")
    .eq("id", id)
    .maybeSingle();
  if (!c || c.stage === "non_retenu") return null;
  return { id: c.id, first_name: c.first_name, last_name: c.last_name };
};

type Attendee = {
  id: string;
  first_name: string;
  last_name: string;
  stage: string;
  attendance: string | null;
};
type Meeting = {
  id: string;
  starts_at: string;
  duration_minutes: number;
  capacity: number;
  meet_url: string;
  active: boolean;
  candidates: Attendee[];
};

/** Réunions d'information des candidats (F-183, lot 77, ADR 0380) : à venir et passées. */
const candidatsReunions = async ({ supabase }: AdminSpace) => {
  const now = new Date().toISOString();
  const select =
    "id, starts_at, duration_minutes, capacity, meet_url, active, candidates:commercial_candidates(id, first_name, last_name, stage, attendance)";
  const [{ data: upcoming }, { data: past }] = await Promise.all([
    supabase
      .from("recruitment_meetings")
      .select(select)
      .gte("starts_at", now)
      .order("starts_at")
      .limit(30),
    supabase
      .from("recruitment_meetings")
      .select(select)
      .lt("starts_at", now)
      .order("starts_at", { ascending: false })
      .limit(10),
  ]);
  return {
    upcoming: (upcoming ?? []) as Meeting[],
    past: (past ?? []) as Meeting[],
  };
};

/** Vues du groupe « equipe » de l'administration (navigation sans serveur, ADR 0419). */
export const equipeLoaders = {
  commerciaux,
  "commerciaux-carte": commerciauxCarte,
  "commerciaux-pilotage": commerciauxPilotage,
  "commerciaux-fiche": commerciauxFiche,
  candidats,
  "candidats-reunions": candidatsReunions,
  "candidats-fiche": candidatsFiche,
  "candidats-fiche-test": candidatsFicheTest,
} satisfies Record<string, AdminLoader>;
