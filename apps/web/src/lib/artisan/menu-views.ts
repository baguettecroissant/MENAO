import "server-only";
import {
  parisMonthStart,
  parseAiAgents,
  profileStrength,
  profileTips,
  teamCan,
  voiceGauge,
} from "@menao/core";
import { parseGrade } from "@menao/validation";
import type { ComponentProps } from "react";
import type { AgendaApp } from "@/components/agenda/board/agenda-app";
import { formatProfileDay } from "@/components/artisan-profile/profile-view";
import type { PublicProfileScreen } from "@/components/artisan-profile/public-profile-screen";
import type { GradeScreen } from "@/components/pro/grade/grade-screen";
import type { ReviewsScreen } from "@/components/pro/reviews-screen";
import type { SecretaryView } from "@/components/pro/secretary-view";
import type { WebPresence } from "@/components/pro/web-presence";
import type { PublicReview } from "@/components/review/review-list";
import { env } from "@/env";
import { fr } from "@/i18n/fr";
import { agendaBoardData, agendaContext, artisanHours } from "@/lib/artisan/agenda";
import { artisanActivity, requireProSpace, requireTeamPermission } from "@/lib/artisan/space";
import { parseArtisanProfile, publicUrl } from "@/lib/project/artisans";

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
      "name" | "company" | "gauge" | "topUps" | "settings" | "hours" | "todo" | "done" | "month"
    >);

const MESSAGE_COLUMNS =
  "id, kind, caller_name, caller_phone, city, reason, urgent, appointment_at, done_at, created_at";

export async function loadSecretaryView(): Promise<SecretaryScreenView> {
  const space = await requireTeamPermission("secretary");
  const { supabase, artisanId } = space;
  const { data: agentsData } = await supabase.rpc("my_ai_agents");
  const agents = parseAiAgents(agentsData);
  const patron = space.teamPosition === "patron";
  if (!agents.agents.secretary) return { kind: "excluded", patron };

  const monthStart = new Date(parisMonthStart(new Date()) * 1000).toISOString();
  const [{ data: settings }, { data: todo }, { data: done }, { count: hours }, { data: month }] =
    await Promise.all([
      supabase
        .from("secretary_settings")
        .select("display_name, can_book, visit_minutes, instructions")
        .eq("artisan_id", artisanId)
        .maybeSingle(),
      supabase
        .from("secretary_messages")
        .select(MESSAGE_COLUMNS)
        .eq("artisan_id", artisanId)
        .is("done_at", null)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("secretary_messages")
        .select(MESSAGE_COLUMNS)
        .eq("artisan_id", artisanId)
        .not("done_at", "is", null)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("artisan_hours")
        .select("id", { count: "exact", head: true })
        .eq("artisan_id", artisanId),
      supabase
        .from("secretary_messages")
        .select("kind, created_at")
        .eq("artisan_id", artisanId)
        .gte("created_at", monthStart),
    ]);
  return {
    kind: "included",
    name:
      settings?.display_name?.trim() || space.company || fr.pro.onboarding.plans.secretary.title,
    company: space.company ?? "",
    gauge: voiceGauge(agents),
    topUps: patron && agents.agents.topUps,
    settings: settings ?? null,
    hours: Boolean(hours),
    todo: todo ?? [],
    done: done ?? [],
    month: month ?? [],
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
    > & { webPresence: ComponentProps<typeof WebPresence> | null });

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
      // Adresse publique et choix pour Google (ADR 0144).
      supabase
        .from("artisans")
        .select("slug, indexable, nom_commercial, raison_sociale, sirene_partial")
        .eq("id", space.artisanId)
        .single(),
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
    webPresence: page
      ? {
          siteUrl: env.NEXT_PUBLIC_SITE_URL,
          slug: page.slug,
          // Même règle que la fiche publique : jamais la raison sociale en diffusion partielle.
          name:
            page.nom_commercial ||
            (!page.sirene_partial && page.raison_sociale) ||
            profile.display_name,
          visible: space.visibility.visible,
          indexable: page.indexable,
          verified: profile.verified,
        }
      : null,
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
