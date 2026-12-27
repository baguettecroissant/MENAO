import "server-only";
import {
  SECRETARY_CALL_COLUMNS,
  SECRETARY_TODO_OUTCOMES,
  parseAiAgents,
  parseSecretaryLine,
  profileStrength,
  profileTips,
  teamCan,
  voiceGauge,
} from "@menao/core";
import { parseGrade } from "@menao/validation";
import type { ComponentProps } from "react";
import type { AgendaApp } from "@/components/agenda/board/agenda-app";
import { formatProfileDay } from "@/components/artisan-profile/format";
import type { PublicProfileScreen } from "@/components/artisan-profile/public-profile-screen";
import type { GradeScreen } from "@/components/pro/grade/grade-screen";
import type { ReviewsScreen } from "@/components/pro/reviews-screen";
import type { SecretaryView } from "@/components/pro/secretary-view";
import type { PublicReview } from "@/components/review/review-list";
import { fr } from "@/i18n/fr";
import { agendaBoardData, agendaContext, artisanHours } from "@/lib/artisan/agenda";
import { artisanActivity, requireProSpace, requireTeamPermission } from "@/lib/artisan/space";
import { callPeople, secretaryExtras, withVisitChanges } from "@/lib/artisan/secretary-people";
import { parseArtisanProfile, publicUrl } from "@/lib/project/artisans";
import { mustRead } from "@/lib/supabase/must-read";

/**
 * Vues des écrans du menu de l'espace pro (navigation sans serveur, ADR 0413, 0414) : ce que
 * chaque écran affiche, lu au premier chargement (page) et à chaque relecture (action serveur).
 * Mêmes droits que les pages : compte, RLS, place dans l'équipe.
 */

/** Cadre de l'agenda : tout sauf les éléments des périodes, lus par le navigateur. */
export type AgendaFrame = Omit<ComponentProps<typeof AgendaApp>, "artisanId" | "now">;

export async function loadAgendaFrame(): Promise<AgendaFrame> {
  const space = await requireProSpace();
  const [hours, board, context] = await Promise.all([
    artisanHours(),
    agendaBoardData(),
    // Lieux des chantiers et équipe : trajets et vue « Équipe » (F-203).
    agendaContext(),
  ]);
  return {
    today: space.today,
    hours,
    pending: board.pending,
    requests: board.requests,
    chantiers: board.chantiers,
    chantierInfo: board.chantierInfo,
    availability: space.availability,
    canEdit: teamCan(space.teamPosition, "agenda"),
    travel: { home: context.home, points: context.points },
    team: context.team,
  };
}

type SecretaryProps = ComponentProps<typeof SecretaryView>;

/** Rubrique « Secrétaire » (ADR 0244) ; `excluded` : hors formule, présentation seulement. */
export type SecretaryScreenView =
  | { kind: "excluded"; patron: boolean }
  | ({ kind: "included" } & Pick<
      SecretaryProps,
      | "name"
      | "company"
      | "gauge"
      | "topUps"
      | "settings"
      | "hours"
      | "trades"
      | "todo"
      | "line"
      | "all"
      | "week"
      | "callers"
      | "links"
      | "extras"
      | "patron"
    >);

export async function loadSecretaryView(): Promise<SecretaryScreenView> {
  const space = await requireTeamPermission("secretary");
  const { supabase, artisanId } = space;
  const { data: agentsData } = await supabase.rpc("my_ai_agents");
  const agents = parseAiAgents(agentsData);
  const patron = space.teamPosition === "patron";
  if (!agents.agents.secretary) return { kind: "excluded", patron };

  // Appels de la secrétaire (F-276, ADR 0472) : à traiter, tous, et chiffres de la semaine.
  // Une lecture en échec arrête la page : « aucun appel » ne doit jamais cacher une panne (F-423).
  const [settings, todo, all, hours, week, line, extras, { data: trades }] = await Promise.all([
    mustRead(() =>
      supabase
        .from("secretary_settings")
        .select(
          "display_name, can_book, visit_minutes, instructions, voice, greeting, transfer_urgent, urgent_phone, sms_caller, screen_spam, announce_closed, spoken_name",
        )
        .eq("artisan_id", artisanId)
        .maybeSingle(),
    ),
    mustRead(() =>
      supabase
        .from("secretary_calls")
        .select(SECRETARY_CALL_COLUMNS)
        .eq("artisan_id", artisanId)
        .is("done_at", null)
        .in("outcome", [...SECRETARY_TODO_OUTCOMES])
        .order("started_at", { ascending: false })
        .limit(100),
    ),
    mustRead(() =>
      supabase
        .from("secretary_calls")
        .select(SECRETARY_CALL_COLUMNS)
        .eq("artisan_id", artisanId)
        .order("started_at", { ascending: false })
        .limit(100),
    ),
    artisanHours(),
    mustRead(() => supabase.rpc("my_secretary_week")),
    // Ligne renvoyée, numéro à composer, vérification et pause (F-275, ADR 0471).
    mustRead(() => supabase.rpc("my_secretary_line")),
    secretaryExtras(supabase, artisanId),
    supabase.from("artisan_trades").select("trade_code").eq("artisan_id", artisanId),
  ]);
  const [{ callers, links }, todoCalls, allCalls] = await Promise.all([
    callPeople(supabase, [...(todo ?? []), ...(all ?? [])]),
    withVisitChanges(supabase, todo ?? []),
    withVisitChanges(supabase, all ?? []),
  ]);
  return {
    kind: "included",
    name:
      settings?.display_name?.trim() || space.company || fr.pro.onboarding.plans.secretary.title,
    company: space.company ?? "",
    gauge: voiceGauge(agents),
    topUps: patron && agents.agents.topUps,
    settings: settings ?? null,
    hours,
    trades: (trades ?? []).map((row) => row.trade_code),
    todo: todoCalls,
    all: allCalls,
    week: week?.[0] ?? { appels: 0, rendez_vous: 0, demarchages: 0 },
    line: parseSecretaryLine(line),
    callers,
    links,
    extras,
    patron,
  };
}

type PublicProfileProps = ComponentProps<typeof PublicProfileScreen>;

/** « Ma fiche publique » (F-10) ; `unavailable` : fiche illisible. */
export type StorefrontProfileView =
  | { kind: "unavailable" }
  | ({ kind: "profile" } & Pick<
      PublicProfileProps,
      | "profile"
      | "avatar"
      | "photos"
      | "reviews"
      | "tips"
      | "strength"
      | "structurallyVisible"
      | "availability"
      | "publicHref"
    >);

const publishedFormat = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeZone: "Europe/Paris",
});

export async function loadStorefrontProfileView(): Promise<StorefrontProfileView> {
  const space = await requireTeamPermission("storefront");
  const { supabase } = space;
  const [{ data }, { data: reviewRows }, { count: certifications }, { data: page }] =
    await Promise.all([
      supabase.rpc("my_public_profile"),
      supabase
        .from("reviews")
        .select("id, author_name, score, comment, experience_on, created_at, reply")
        .eq("artisan_id", space.artisanId)
        .eq("status", "publie")
        .order("created_at", { ascending: false })
        .limit(20),
      // Certifications déclarées, même en cours de vérification (la fiche n'affiche que les vérifiées).
      supabase
        .from("certifications")
        .select("id", { count: "exact", head: true })
        .eq("artisan_id", space.artisanId),
      // Adresse publique de la fiche (« Voir ma fiche »).
      supabase.from("artisans").select("slug").eq("id", space.artisanId).single(),
    ]);
  const profile = parseArtisanProfile(data);
  if (!profile) return { kind: "unavailable" };

  const reviews: PublicReview[] = (reviewRows ?? []).map((row) => ({
    id: row.id,
    author: row.author_name,
    publishedOn: publishedFormat.format(new Date(row.created_at)),
    receivedOn: formatProfileDay(row.experience_on),
    score: row.score,
    comment: row.comment,
    reply: row.reply,
  }));
  const facts = {
    hasAvatar: profile.avatar_path !== null,
    presentationLength: profile.presentation?.length ?? 0,
    photoCount: profile.photos.length,
    workTypeCount: profile.work_types.length,
    // Domaines RGE lus dans l'annuaire officiel (ADR 0118) : comptent comme une certification.
    certificationCount: (certifications ?? 0) + profile.rge.length,
    verified: profile.verified,
  };
  return {
    kind: "profile",
    profile,
    avatar: profile.avatar_path ? publicUrl(supabase, "avatars", profile.avatar_path) : null,
    photos: profile.photos.map((p) => publicUrl(supabase, "portfolio", p)),
    reviews,
    tips: profileTips(facts),
    strength: profileStrength(facts).percent,
    structurallyVisible: space.visibility.visible,
    availability: space.availability,
    publicHref: page?.slug ? `/artisans/${page.slug}` : null,
  };
}

/** « Mes avis » (F-28) : tous les avis reçus, le score détaillé, le titre de chaque chantier. */
export type ReviewsView = Pick<
  ComponentProps<typeof ReviewsScreen>,
  "reviews" | "score" | "chantierTitles" | "chantierPhotos"
>;

export async function loadReviewsView(): Promise<ReviewsView> {
  const space = await requireTeamPermission("storefront");
  const { supabase } = space;
  const [{ data: rows }, { data: score }, { chantiers }] = await Promise.all([
    supabase
      .from("reviews")
      .select(
        "id, chantier_id, author_name, score, quality, delays, communication, cleanliness, value_for_money, comment, experience_on, status, moderation_reason, reply, created_at",
      )
      .eq("artisan_id", space.artisanId)
      .order("created_at", { ascending: false }),
    supabase
      .from("artisan_scores")
      .select("review_count, quality, delays, communication, value_for_money, global_score")
      .eq("artisan_id", space.artisanId)
      .maybeSingle(),
    artisanActivity(),
  ]);
  // Lot 103 (ADR 0445) : la dernière photo de chaque chantier noté, en vignette sur sa carte
  // (bucket privé, URL signées d'une heure).
  const reviewed = new Set((rows ?? []).map((r) => r.chantier_id));
  const paths = [
    ...new Set(
      chantiers.flatMap((c) => (reviewed.has(c.chantier_id) && c.photo_path ? [c.photo_path] : [])),
    ),
  ];
  const { data: signed } = paths.length
    ? await supabase.storage.from("chantier-photos").createSignedUrls(paths, 3600)
    : { data: [] };
  const byPath = new Map(
    (signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])),
  );
  return {
    reviews: rows ?? [],
    score,
    chantierTitles: Object.fromEntries(chantiers.map((c) => [c.chantier_id, c.title])),
    chantierPhotos: Object.fromEntries(
      chantiers.flatMap((c) => {
        const url = c.photo_path ? byPath.get(c.photo_path) : undefined;
        return url ? [[c.chantier_id, url]] : [];
      }),
    ),
  };
}

/** « Mon grade MENAO » (F-24) ; `error` : progression illisible. */
export type GradeView =
  | { kind: "error" }
  | ({ kind: "grade" } & Pick<ComponentProps<typeof GradeScreen>, "grade" | "delivery">);

export async function loadGradeView(): Promise<GradeView> {
  const { supabase, artisanId, firstName } = await requireTeamPermission("storefront");
  const { data: claims } = await supabase.auth.getClaims();
  const [{ data }, { data: artisan }, { data: profile }] = await Promise.all([
    supabase.rpc("artisan_grade"),
    supabase
      .from("artisans")
      .select("adresse_ligne, adresse_code_postal, adresse_commune")
      .eq("id", artisanId)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("phone")
      .eq("user_id", claims?.claims.sub ?? "")
      .maybeSingle(),
  ]);
  const grade = parseGrade(data);
  if (!grade) return { kind: "error" };
  return {
    kind: "grade",
    grade,
    delivery: {
      firstName,
      address: artisan?.adresse_ligne ?? "",
      city: [artisan?.adresse_code_postal, artisan?.adresse_commune].filter(Boolean).join(" "),
      phone: profile?.phone ?? "",
    },
  };
}
