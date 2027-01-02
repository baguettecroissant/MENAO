import {
  FORMES_JURIDIQUES,
  artisanPageUrl,
  artisanVisibility,
  availabilityStatus,
  companyCompliance,
  parisToday,
  profileStrength,
  teamIncluded,
  tradeTitle,
  type CompanyCompliance,
  type ProfileTip,
  type TeamPosition,
  type VisibilityCondition,
} from "@menao/core";
import {
  parseArtisanProfile,
  parseGrade,
  parseReferral,
  parseReferralRows,
  type Referral,
  type ReferralRow,
  type WelcomeGift,
} from "@menao/validation";
import { loadDossier, type Dossier } from "./artisan-dossier";
import { env } from "./env";
import { exampleMyPage, exampleProfileHub } from "./example-data";
import { examplesActive } from "./examples";
import type { AgendaAbsence } from "./pro-agenda";
import { loadAbsences } from "./pro-availability";
import { countReviewsToAnswer } from "./pro-reviews";
import { hubStatuses, type HubRow, type HubStatus } from "./profile-hub-status";
import { publicUrl } from "./project";
import type { ArtisanPage } from "./requests";
import { supabase } from "./supabase";
import { loadTeam, myArtisanKey, myTeamContext } from "./team";
import { loadWelcomeGift } from "./welcome-gift";

/**
 * « Mon profil » de l'artisan (ADR 0129) : en-tête (photo, nom, entreprise, badges, score), jauge
 * de la fiche et état de chaque rubrique, à partir du dossier (`loadDossier`) et de la fiche
 * (`my_public_profile`), lus en parallèle.
 */
export type ProfileHub = {
  name: string;
  initials: string;
  company: string | null;
  /** Premier métier de la fiche (« entreprise · métier · ville » de l'en-tête). */
  trade: string | null;
  /** Tous les métiers de la fiche, dans son ordre (carte de visite, point 131 du test de A à Z). */
  trades: string[];
  /** Code du premier métier : l'outil dessiné sur la carte de visite (F-379). */
  tradeCode: string | null;
  /** Téléphone du compte (E.164), pour la carte de visite (lot 17). */
  phone: string | null;
  city: string | null;
  /** Niveau du grade MENAO (F-24), s'il a pu être lu. */
  gradeLevel: number | null;
  avatarUrl: string | null;
  /** Logo des documents (URL signée), sur la carte de visite (ADR 0300). */
  logoUrl: string | null;
  email: string | null;
  status: Dossier["status"];
  verified: boolean;
  score: { percent: number; count: number } | null;
  strength: { percent: number; next: ProfileTip | null };
  /** Éléments du dossier encore à terminer avant l'envoi (dossier en brouillon). */
  itemsLeft: number;
  statuses: Record<HubRow, HubStatus>;
  /** Adresse de la fiche publique (carte de visite, ADR 0191), artisans validés seulement. */
  pageUrl: string | null;
  /**
   * Fiche retirée du site public par l'équipe (`masque_public`, ADR 0387) : son adresse et son QR
   * code mènent à une page introuvable (point 130 du test de A à Z).
   */
  publicHidden: boolean;
  /** Ce qui manque pour être visible des particuliers, comme dans le menu du compte ; patron seulement. */
  missing: VisibilityCondition[];
  /** Parrainage (F-60) : code à partager, artisans validés seulement. */
  referral: Referral | null;
  /** Suivi de chaque filleul (ADR 0161). */
  referrals: ReferralRow[];
  /** Cadeau de bienvenue du filleul (ADR 0154). */
  welcomeGift: WelcomeGift | null;
  /** « Mon équipe » (ADR 0240) : patron d'une formule qui l'inclut, sinon rien. */
  team?: { used: number; seats: number } | null;
  /** Place dans l'entreprise (ADR 0241) ; patron par défaut (exemples). */
  teamPosition?: TeamPosition;
  /** « Mon entreprise » (lot 105, ADR 0449) : l'entreprise, pas la personne, et son dossier. */
  business: Business;
};

export type Business = {
  /** Nom commercial, sinon raison sociale, sinon le nom de l'artisan. */
  name: string;
  legalForm: string | null;
  siret: string | null;
  /** Entreprise contrôlée au registre et active. */
  registryVerified: boolean;
  compliance: CompanyCompliance;
};

/** Comptes de l'équipe pour « Mon profil » : patron seulement, formule qui les inclut. */
async function teamSummary(): Promise<{ used: number; seats: number } | null> {
  if ((await myTeamContext())?.position !== "patron") return null;
  const team = await loadTeam();
  return team && teamIncluded(team) ? { used: team.used, seats: team.seats } : null;
}

/** Nom, e-mail et photo du compte : seules données réelles des exemples (ADR 0184). */
async function exampleAccount() {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("first_name, last_name, avatar_path")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  return {
    firstName: data?.first_name?.trim() ?? "",
    lastName: data?.last_name?.trim() ?? "",
    email: auth.user.email ?? null,
    avatarUrl: data?.avatar_path ? publicUrl("avatars", data.avatar_path) : null,
  };
}

export async function loadProfileHub(): Promise<ProfileHub | null> {
  if (examplesActive()) {
    const account = await exampleAccount();
    return account ? exampleProfileHub(account) : null;
  }
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const [
    dossier,
    { data: page },
    reviewsToAnswer,
    { data: grade },
    certifications,
    account,
    { data: referral },
    welcomeGift,
    { data: referralRows },
    { data: artisan },
    team,
    context,
    absences,
  ] = await Promise.all([
    loadDossier(),
    supabase.rpc("my_public_profile"),
    countReviewsToAnswer(),
    supabase.rpc("artisan_grade"),
    // Les siennes seulement (RLS), même en cours de vérification.
    supabase.from("certifications").select("id", { count: "exact", head: true }),
    supabase
      .from("profiles")
      .select("first_name, last_name, phone")
      .eq("user_id", auth.user.id)
      .maybeSingle(),
    supabase.rpc("my_referral"),
    loadWelcomeGift(),
    supabase.rpc("my_referrals"),
    supabase
      .from("artisans")
      .select(
        "slug, logo_path, siret, forme_juridique_code, nom_commercial, raison_sociale, masque_public, paused, available_from, logiciel",
      )
      .eq("id", await myArtisanKey())
      .maybeSingle(),
    teamSummary(),
    myTeamContext(),
    myArtisanKey().then((id) => loadAbsences(id, parisToday())),
  ]);
  const profile = parseArtisanProfile(page);
  if (!dossier || !profile) return null;
  // Logo des documents (ADR 0038, bucket privé) : sur la carte de visite et dans « Mon profil ».
  const logoPath = artisan?.logo_path ?? null;
  const logoUrl = logoPath
    ? ((await supabase.storage.from("artisan-logos").createSignedUrl(logoPath, 3600)).data
        ?.signedUrl ?? null)
    : null;

  const first = account.data?.first_name?.trim() ?? "";
  const last = account.data?.last_name?.trim() ?? "";
  const name = [first, last].filter(Boolean).join(" ") || profile.display_name;
  const initials = (first.charAt(0) + last.charAt(0)).toUpperCase() || name.charAt(0).toUpperCase();
  const level = parseGrade(grade)?.level ?? null;
  const facts = {
    hasAvatar: profile.avatar_path !== null,
    presentationLength: profile.presentation?.trim().length ?? 0,
    photoCount: profile.photos.length,
    workTypeCount: profile.work_types.length,
    // Domaines RGE de l'annuaire officiel (ADR 0118) : comptent comme une certification.
    certificationCount: (certifications.count ?? 0) + profile.rge.length,
    verified: profile.verified,
  };
  return {
    name,
    initials,
    company: profile.company_name,
    // Métier principal en tête, au féminin si l'artisan l'a choisi (F-270).
    trade: profile.trades[0] ? tradeTitle(profile.trades[0], profile.feminine) : null,
    trades: profile.trades.map((trade) => tradeTitle(trade, profile.feminine)),
    tradeCode: profile.trades[0]?.code ?? null,
    phone: account.data?.phone ?? null,
    city: profile.zone.city,
    gradeLevel: level,
    avatarUrl: profile.avatar_path ? publicUrl("avatars", profile.avatar_path) : null,
    email: auth.user.email ?? null,
    // Logiciel seul (F-515) : aucun dossier à finir, ses outils sont ouverts.
    status: artisan?.logiciel ? "valide" : dossier.status,
    verified: profile.verified,
    score: profile.score
      ? { percent: Math.round(profile.score.global), count: profile.score.review_count }
      : null,
    strength: profileStrength(facts),
    itemsLeft: dossier.itemsLeft,
    statuses: hubStatuses({
      snapshot: dossier.snapshot,
      validated: dossier.status === "valide" || dossier.status === "suspendu",
      documents: dossier.documents,
      photoCount: profile.photos.length,
      reviewsToAnswer,
      reviewCount: profile.score?.review_count ?? 0,
      level,
      hasRge: profile.rge.length > 0,
      paused: profile.paused,
      availableFrom: profile.available_from,
      hasLogo: logoPath !== null,
      today: parisToday(),
      absentUntil: absentUntil(artisan, absences),
    }),
    logoUrl,
    // Même règle que les cartes de visite du site : fiche publique d'un artisan validé.
    pageUrl:
      dossier.status === "valide" && artisan?.slug
        ? artisanPageUrl(env.siteUrl, artisan.slug)
        : null,
    publicHidden: artisan?.masque_public ?? false,
    missing:
      (context?.position ?? "patron") === "patron"
        ? artisanVisibility({
            status: dossier.status,
            subscriptionActive: dossier.snapshot.subscriptionActive,
            connectChargesEnabled: dossier.snapshot.connectChargesEnabled,
          }).missing
        : [],
    referral: parseReferral(referral),
    referrals: parseReferralRows(referralRows),
    welcomeGift,
    team,
    teamPosition: context?.position ?? "patron",
    business: {
      name: artisan?.nom_commercial || artisan?.raison_sociale || profile.company_name || name,
      legalForm: artisan?.forme_juridique_code
        ? (FORMES_JURIDIQUES[artisan.forme_juridique_code] ?? null)
        : null,
      siret: artisan?.siret ?? null,
      registryVerified: dossier.snapshot.siretVerified && dossier.snapshot.sireneActive,
      compliance: companyCompliance(dossier.documents, {
        decennaleExempt: dossier.snapshot.decennaleExempt,
        registryVerified: dossier.snapshot.siretVerified && dossier.snapshot.sireneActive,
      }),
    },
  };
}

/** Dernier jour des congés en cours, hors pause (la fiche dit « en pause » dans les deux cas). */
function absentUntil(
  artisan: { paused: boolean; available_from: string | null } | null,
  absences: readonly AgendaAbsence[],
): string | null {
  if (!artisan) return null;
  const status = availabilityStatus({
    paused: artisan.paused,
    availableFrom: artisan.available_from,
    absences,
    today: parisToday(),
  });
  return status.kind === "conges" ? status.until : null;
}

/**
 * « Voir ma fiche » (ADR 0129) : la fiche telle que la voient les particuliers, même tant que
 * l'artisan n'est pas visible (`my_public_profile`), avec ses derniers avis publiés.
 */
export async function loadMyPage(): Promise<ArtisanPage | null> {
  if (examplesActive()) {
    const account = await exampleAccount();
    const name = [account?.firstName, account?.lastName].filter(Boolean).join(" ") || null;
    return exampleMyPage(name, account?.avatarUrl ?? null);
  }
  const { data } = await supabase.rpc("my_public_profile");
  const profile = parseArtisanProfile(data);
  if (!profile) return null;
  const { data: reviews } = await supabase
    .from("reviews")
    .select("id, author_name, score, comment, experience_on, created_at, reply")
    .eq("artisan_id", profile.id)
    .eq("status", "publie")
    .order("created_at", { ascending: false })
    .limit(20);
  return {
    profile,
    avatarUrl: profile.avatar_path ? publicUrl("avatars", profile.avatar_path) : null,
    photoUrls: profile.photos.map((path) => publicUrl("portfolio", path)),
    reviews: (reviews ?? []).map((row) => ({
      id: row.id,
      author: row.author_name,
      createdAt: row.created_at,
      experienceOn: row.experience_on,
      score: row.score,
      comment: row.comment,
      reply: row.reply,
    })),
  };
}
