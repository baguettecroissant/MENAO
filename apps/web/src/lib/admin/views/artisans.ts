import "server-only";
import {
  MONITORED_DOCUMENT_TYPES,
  expiryWatchLimit,
  parisToday,
  partnerLinks,
  planOptionOf,
  artisanPageUrl,
  spotCheckPeriod,
  spotCheckTarget,
  teamAllows,
} from "@menao/core";
import type { Database } from "@menao/db";
import { callListSchema, menaoScorePartsSchema } from "@menao/validation";
import { z } from "zod";
import { artisanName } from "@/components/admin/compliance";
import { env } from "@/env";
import { fr } from "@/i18n/fr";
import {
  ARTISAN_FILE_STATUSES,
  artisanFileFilter,
  getArtisanFileCounts,
} from "@/lib/admin/artisan-files";
import { getComplianceCounts } from "@/lib/admin/compliance";
import { PAGE_SIZE, parsePage } from "@/lib/admin/follow-up";
import { getLeadTargets } from "@/lib/admin/lead-targets";
import { getArtisanActivity } from "@/lib/admin/people";
import { getArtisanReferral } from "@/lib/admin/referrals";
import { documentLogoUrl } from "@/lib/documents/logo";
import type { AdminInput, AdminLoader, AdminSpace } from "./types";

/**
 * Vues du groupe « artisans » de l'administration (navigation sans serveur, ADR 0419) : dossiers
 * artisans, inscriptions en cours, fiche d'un artisan et rubrique « Conformité ». Mêmes lectures
 * que les anciennes pages ; seul ce que l'écran affiche part au navigateur.
 */

type DocType = Database["public"]["Enums"]["document_type"];
const DOC_TYPES: DocType[] = ["kbis", "decennale", "rc_pro", "identite", "urssaf"];
const docT = fr.pro.onboarding.documents;
const watchT = fr.admin.watch;

/** Nombre de dossiers par statut, pour les onglets et les chiffres (objet plutôt que `Map`). */
async function fileCounts(supabase: AdminSpace["supabase"]) {
  const { byStatus, stalled } = await getArtisanFileCounts(supabase);
  return { byStatus: Object.fromEntries(byStatus), stalled };
}

/** Dossiers artisans d'un statut (ADR 0283), 50 par page, les plus anciens envois d'abord. */
async function loadFiles({ supabase }: AdminSpace, { search }: AdminInput) {
  const status = artisanFileFilter(search.statut);
  const page = parsePage(search.page);
  // Lettres, chiffres, espaces, apostrophes et tirets : rien d'autre n'entre dans le filtre.
  const query = search.q?.replace(/[^\p{L}\p{N}\s'’-]/gu, " ").trim() || null;

  // 50 dossiers par page (ADR 0146). À vérifier : les plus anciens envois d'abord.
  let list = supabase
    .from("artisans")
    .select(
      "id, status, raison_sociale, nom_commercial, siret, adresse_commune, submitted_at, ape_eligible, artisan_trades(trade_code)",
      { count: "exact" },
    );
  list =
    status === "tous" ? list.in("status", [...ARTISAN_FILE_STATUSES]) : list.eq("status", status);
  if (query) {
    const like = `"%${query}%"`;
    list = list.or(
      [
        ...["nom_commercial", "raison_sociale", "adresse_commune"].map((c) => `${c}.ilike.${like}`),
        `siret.ilike."%${query.replace(/\s/g, "")}%"`,
      ].join(","),
    );
  }
  const { data: artisans, count } = await list
    .order("submitted_at", { ascending: status === "en_verification", nullsFirst: false })
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  const ids = (artisans ?? []).map((a) => a.id);
  const [{ data: trades }, { data: docs }, counts] = await Promise.all([
    supabase.from("trades").select("code, label"),
    // État de chaque document des dossiers affichés (refonte « Nette », ADR 0252).
    ids.length
      ? supabase
          .from("artisan_documents")
          .select("artisan_id, type, status")
          .in("artisan_id", ids)
          .neq("status", "remplace")
      : Promise.resolve({ data: [] as { artisan_id: string; type: DocType; status: string }[] }),
    // Nombre de dossiers par statut, sur chaque onglet : rien ne passe inaperçu derrière un onglet.
    fileCounts(supabase),
  ]);
  const docState = new Map<string, Partial<Record<DocType, string>>>();
  for (const d of docs ?? []) {
    const byType = docState.get(d.artisan_id) ?? {};
    byType[d.type] = d.status;
    docState.set(d.artisan_id, byType);
  }
  const tradeLabel = new Map((trades ?? []).map((tr) => [tr.code, tr.label]));

  return {
    status,
    query,
    page,
    total: count ?? 0,
    ...counts,
    rows: (artisans ?? []).map((a) => ({
      id: a.id,
      name: a.nom_commercial ?? a.raison_sociale ?? a.siret ?? a.id,
      status: a.status,
      detail:
        [
          a.artisan_trades.map((tr) => tradeLabel.get(tr.trade_code) ?? tr.trade_code).join(", "),
          a.adresse_commune,
          a.siret,
        ]
          .filter(Boolean)
          .join(" · ") || "—",
      docs: DOC_TYPES.map((type) => ({ type, state: docState.get(a.id)?.[type] ?? null })),
      submittedAt: a.submitted_at,
      apeWarning: a.ape_eligible === false,
    })),
  };
}

/** Inscriptions en cours (ADR 0283, 0219) : étapes manquantes, attente et relances. */
async function loadStalled({ supabase }: AdminSpace) {
  const [{ data: rows }, { byStatus }] = await Promise.all([
    supabase.rpc("admin_stalled_signups"),
    fileCounts(supabase),
  ]);
  return { byStatus, rows: rows ?? [] };
}

/** Inscription préparée par un conseiller (admin_artisan_prepared_signup, ADR 0395). */
const preparedSchema = z.object({
  commercial_id: z.string(),
  commercial: z.string(),
  code: z.string(),
  created_at: z.string(),
  opened_at: z.string().nullable(),
  converted_at: z.string().nullable(),
});

/**
 * Fiche d'un artisan (ADR 0285, 0640) : tout ce que montrent ses quatre onglets. La base ne rend que
 * ce que les droits ouvrent (documents, abonnement…). Null : artisan introuvable.
 */
async function loadArtisan(space: AdminSpace, { id = "" }: AdminInput) {
  const { supabase } = space;
  const { data: artisan } = await supabase.from("artisans").select("*").eq("id", id).maybeSingle();
  if (!artisan) return null;

  const [
    profile,
    trades,
    workTypes,
    zones,
    territories,
    certifications,
    documents,
    photos,
    reviews,
    tradeRef,
    workTypeRef,
    subscription,
    charter,
    rgeRows,
    spotChecks,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("first_name, last_name, phone, avatar_path")
      .eq("user_id", artisan.user_id)
      .single(),
    supabase.from("artisan_trades").select("trade_code").eq("artisan_id", id),
    supabase.from("artisan_work_types").select("work_type_code").eq("artisan_id", id),
    supabase.from("artisan_zones").select("code_insee, nom").eq("artisan_id", id).order("nom"),
    supabase
      .from("artisan_territories")
      .select("departement_code, region_code")
      .eq("artisan_id", id),
    supabase
      .from("certifications")
      .select("id, type, numero, date_fin, verified_at")
      .eq("artisan_id", id),
    supabase
      .from("artisan_documents")
      .select(
        "id, type, source, storage_path, mime_type, piece, verso_path, verso_mime_type, partage_stripe, status, created_at, date_emission, date_fin, numero, assureur, couverture, covered_trades, refusal_reason, verified_at, verified_by",
      )
      .eq("artisan_id", id),
    supabase
      .from("artisan_photos")
      .select("id, storage_path")
      .eq("artisan_id", id)
      .order("sort_order"),
    supabase
      .from("artisan_reviews")
      .select("id, decision, message, created_at, admin_id")
      .eq("artisan_id", id)
      .order("created_at", { ascending: false }),
    supabase.from("trades").select("code, label"),
    supabase.from("work_types").select("code, label"),
    supabase
      .from("subscriptions")
      .select(
        "plan_code, status, trial_end, current_period_end, cancel_at_period_end, past_due_since, plans(nom, limites)",
      )
      .eq("artisan_id", id)
      .maybeSingle(),
    // Charte qualité signée (ADR 0104), dernière version.
    supabase
      .from("artisan_charter_acceptances")
      .select(
        "version, engagement_version, signer_name, company, siret, signature_path, accepted_at",
      )
      .eq("artisan_id", id)
      .order("accepted_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // Qualifications RGE lues dans l'annuaire de l'ADEME (ADR 0118).
    supabase
      .from("artisan_rge_qualifications")
      .select("id, organisme, nom_certificat, nom_qualification, domaine, date_fin, url_certificat")
      .eq("artisan_id", id)
      .order("domaine"),
    // Contrôles aléatoires du dossier (ADR 0121).
    supabase
      .from("artisan_spot_checks")
      .select("id, period, result, note, insurer_called, checked_at")
      .eq("artisan_id", id)
      .order("period", { ascending: false }),
  ]);
  // Logo des documents (ADR 0038) : visible de l'équipe, sans validation préalable.
  const [
    logoUrl,
    activity,
    referral,
    { data: scoreData },
    { data: starterMonth },
    leads,
    { data: ownLeadTarget },
    { data: preparedData },
    { data: planOption },
    account,
  ] = await Promise.all([
    documentLogoUrl(supabase, artisan.logo_path),
    getArtisanActivity(supabase, artisan.id),
    getArtisanReferral(supabase, artisan.id),
    // Score MENAO (ADR 0155).
    supabase.rpc("admin_artisan_menao_score", { p_artisan_id: artisan.id }),
    // Mois offert de démarrage (ADR 0160).
    supabase
      .from("artisan_free_months")
      .select("created_at, applied_at")
      .eq("artisan_id", artisan.id)
      .eq("reason", "demarrage")
      .maybeSingle(),
    // Objectif de demandes (ADR 0282).
    getLeadTargets(supabase, { artisanId: artisan.id }),
    supabase
      .from("artisan_lead_targets")
      .select("objectif")
      .eq("artisan_id", artisan.id)
      .maybeSingle(),
    // Inscription préparée par un conseiller (ADR 0395).
    supabase.rpc("admin_artisan_prepared_signup", { p_artisan: artisan.id }),
    // Option « plans de l'architecte » de Premium (ADR 0653).
    supabase
      .from("artisan_options")
      .select("activated_at")
      .eq("artisan_id", artisan.id)
      .eq("option", "plans")
      .maybeSingle(),
    // Compte de connexion (bloqué ou non), pour qui peut le bloquer.
    teamAllows(space, ["comptes"], 2)
      ? supabase
          .rpc("admin_user_account", { p_user_id: artisan.user_id })
          .then(({ data, error }) => {
            if (error) return null;
            const until = (data as { banned_until?: string | null } | null)?.banned_until ?? null;
            return { banned: Boolean(until && new Date(until) > new Date()) };
          })
      : null,
  ]);

  const docs = documents.data ?? [];
  const { data: signed } = docs.length
    ? await supabase.storage.from("artisan-documents").createSignedUrls(
        docs.flatMap((d) => (d.verso_path ? [d.storage_path, d.verso_path] : [d.storage_path])),
        300,
      )
    : { data: [] };
  // Auteurs des décisions (documents, dossier) : historique (ADR 0120).
  const deciderIds = [
    ...new Set(
      [...docs.map((d) => d.verified_by), ...(reviews.data ?? []).map((r) => r.admin_id)].filter(
        (v): v is string => Boolean(v),
      ),
    ),
  ];
  const { data: deciders } = deciderIds.length
    ? await supabase
        .from("profiles")
        .select("user_id, first_name, last_name")
        .in("user_id", deciderIds)
    : { data: [] };
  const publicUrl = (bucket: string, path: string) =>
    supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  const p = profile.data;
  const lead = leads?.artisans[0] ?? null;

  return {
    artisan: {
      id: artisan.id,
      userId: artisan.user_id,
      status: artisan.status,
      suspensionReason: artisan.suspension_reason,
      siret: artisan.siret,
      raisonSociale: artisan.raison_sociale,
      nomCommercial: artisan.nom_commercial,
      createdAt: artisan.created_at,
      decennaleExempt: artisan.decennale_non_soumis,
      sireneCheckedAt: artisan.sirene_checked_at,
      sireneActive: artisan.sirene_active,
      adresseLigne: artisan.adresse_ligne,
      adresseCodePostal: artisan.adresse_code_postal,
      adresseCommune: artisan.adresse_commune,
      rgeCheckedAt: artisan.rge_checked_at,
      formeJuridiqueCode: artisan.forme_juridique_code,
      apeCode: artisan.ape_code,
      apeEligible: artisan.ape_eligible,
      assujettiTva: artisan.assujetti_tva,
      tvaIntracom: artisan.tva_intracom,
      experienceYears: artisan.experience_years,
      diplomeMetier: artisan.diplome_metier,
      zoneMode: artisan.zone_mode,
      baseLabel: artisan.base_label,
      radiusKm: artisan.radius_km,
      presentation: artisan.presentation,
      connectChargesEnabled: artisan.connect_charges_enabled,
      connectPayoutsEnabled: artisan.connect_payouts_enabled,
      // Fiche publique (ADR 0144), adresse complète calculée ici.
      publicPageUrl: artisan.slug ? artisanPageUrl(env.NEXT_PUBLIC_SITE_URL, artisan.slug) : null,
      indexable: artisan.indexable,
      googleCheckedAt: artisan.google_checked_at,
      googleRating: artisan.google_rating,
      googleReviewCount: artisan.google_review_count,
      googleUrl: artisan.google_url,
      radiatedAt: artisan.radiated_at,
      radiationReason: artisan.radiation_reason,
    },
    contact: p ? { firstName: p.first_name, lastName: p.last_name, phone: p.phone } : null,
    avatarUrl: p?.avatar_path ? publicUrl("avatars", p.avatar_path) : null,
    logoUrl,
    photos: (photos.data ?? []).map((ph) => ({
      id: ph.id,
      url: publicUrl("portfolio", ph.storage_path),
    })),
    trades: (trades.data ?? []).map((tr) => tr.trade_code),
    workTypes: (workTypes.data ?? []).map((w) => w.work_type_code),
    zones: (zones.data ?? []).map((z) => z.nom),
    territories: (territories.data ?? []).flatMap((z) => z.departement_code ?? z.region_code ?? []),
    tradeRef: tradeRef.data ?? [],
    workTypeRef: workTypeRef.data ?? [],
    certifications: certifications.data ?? [],
    documents: docs,
    // URL signées des documents (5 minutes), par chemin.
    urlByPath: Object.fromEntries(
      (signed ?? []).flatMap((s) => (s.path ? [[s.path, s.signedUrl]] : [])),
    ) as Record<string, string | null>,
    deciders: Object.fromEntries(
      (deciders ?? []).map((d) => [
        d.user_id,
        [d.first_name, d.last_name].filter(Boolean).join(" ") || null,
      ]),
    ) as Record<string, string | null>,
    reviews: reviews.data ?? [],
    subscription: subscription.data
      ? {
          planCode: subscription.data.plan_code,
          planName: subscription.data.plans?.nom ?? null,
          status: subscription.data.status,
          trialEnd: subscription.data.trial_end,
          currentPeriodEnd: subscription.data.current_period_end,
          cancelAtPeriodEnd: subscription.data.cancel_at_period_end,
          pastDueSince: subscription.data.past_due_since,
          planOption: planOptionOf(subscription.data.plans?.limites, planOption?.activated_at),
        }
      : null,
    charter: charter.data,
    rge: rgeRows.data ?? [],
    spotChecks: spotChecks.data ?? [],
    activity,
    referral: referral
      ? {
          ...referral,
          link: referral.code ? partnerLinks(env.NEXT_PUBLIC_SITE_URL, referral.code).pros : null,
        }
      : null,
    menaoScore: menaoScorePartsSchema.safeParse(scoreData).data ?? null,
    starterMonth: starterMonth ?? null,
    lead,
    leadDefaultTarget: leads ? leads.defaultTarget : null,
    ownLeadTarget: ownLeadTarget?.objectif ?? null,
    prepared: preparedSchema.safeParse(preparedData).data ?? null,
    account,
  };
}

type ComplianceRow = {
  key: string;
  artisanId: string;
  artisan: string;
  label: string;
  dateFin: string | null;
};

/** Conformité, onglet « Renouvellements » (ADR 0283) : documents à vérifier, les plus anciens d'abord. */
async function loadRenewals({ supabase }: AdminSpace) {
  const [counts, { data: renewals }] = await Promise.all([
    getComplianceCounts(supabase),
    supabase
      .from("artisan_documents")
      .select("id, type, date_fin, artisans!inner(id, raison_sociale, nom_commercial, status)")
      .eq("status", "en_attente")
      .in("artisans.status", ["valide", "suspendu"])
      .order("created_at"),
  ]);
  const rows: ComplianceRow[] = (renewals ?? []).map((d) => ({
    key: d.id,
    artisanId: d.artisans.id,
    artisan: artisanName(d.artisans),
    label: docT.types[d.type as keyof typeof docT.types] ?? d.type,
    dateFin: d.date_fin,
  }));
  return { counts, rows };
}

/** Conformité, onglet « Échéances » (ADR 0283) : sous 30 jours ou expirés, les plus proches d'abord. */
async function loadExpiring({ supabase }: AdminSpace) {
  const limit = expiryWatchLimit();
  const [counts, expiringDocs, expiringCerts] = await Promise.all([
    getComplianceCounts(supabase),
    supabase
      .from("artisan_documents")
      .select("id, type, date_fin, artisans!inner(id, raison_sociale, nom_commercial)")
      .eq("status", "valide")
      .in("type", [...MONITORED_DOCUMENT_TYPES])
      .lte("date_fin", limit)
      .order("date_fin"),
    supabase
      .from("certifications")
      .select("id, type, date_fin, artisans!inner(id, raison_sociale, nom_commercial)")
      .lte("date_fin", limit)
      .order("date_fin"),
  ]);
  const rows: ComplianceRow[] = [
    ...(expiringDocs.data ?? []).map((d) => ({
      key: d.id,
      artisanId: d.artisans.id,
      artisan: artisanName(d.artisans),
      label: docT.types[d.type as keyof typeof docT.types] ?? d.type,
      dateFin: d.date_fin,
    })),
    ...(expiringCerts.data ?? []).map((c) => ({
      key: c.id,
      artisanId: c.artisans.id,
      artisan: artisanName(c.artisans),
      label: watchT.certification(fr.certificationTypes[c.type]),
      dateFin: c.date_fin,
    })),
  ].sort((a, b) => (a.dateFin ?? "").localeCompare(b.dateFin ?? ""));
  return { counts, rows };
}

type SpotCheckRow = {
  id: string;
  period: string;
  drawn_at: string;
  result: string | null;
  note: string | null;
  insurer_called: boolean;
  checked_at: string | null;
  checked_by: string | null;
  artisans: { id: string; raison_sociale: string | null; nom_commercial: string | null } | null;
};

/**
 * Conformité, onglet « Contrôles du mois » (ADR 0283, 0121) : contrôles du mois, objectif, puis
 * les mois précédents, 50 par page (ADR 0146). Les auteurs des résultats sont nommés ici.
 */
async function loadSpotChecks({ supabase }: AdminSpace, { search }: AdminInput) {
  const page = parsePage(search.page);
  const period = spotCheckPeriod(parisToday());
  const select =
    "id, period, drawn_at, result, note, insurer_called, checked_at, checked_by, artisans(id, raison_sociale, nom_commercial)";

  const [counts, current, previous, { count: validated }] = await Promise.all([
    getComplianceCounts(supabase),
    supabase.from("artisan_spot_checks").select(select).eq("period", period).order("drawn_at"),
    // Contrôles des mois précédents : 50 par page (ADR 0146).
    supabase
      .from("artisan_spot_checks")
      .select(select, { count: "exact" })
      .lt("period", period)
      .order("period", { ascending: false })
      .order("drawn_at")
      .order("id")
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    supabase.from("artisans").select("id", { count: "exact", head: true }).eq("status", "valide"),
  ]);
  const rows = (current.data ?? []) as SpotCheckRow[];
  const older = (previous.data ?? []) as SpotCheckRow[];

  // Auteurs des résultats.
  const checkerIds = [
    ...new Set([...rows, ...older].map((r) => r.checked_by).filter((v): v is string => !!v)),
  ];
  const { data: checkers } = checkerIds.length
    ? await supabase
        .from("profiles")
        .select("user_id, first_name, last_name")
        .in("user_id", checkerIds)
    : { data: [] };
  const names = new Map(
    (checkers ?? []).map((c) => [
      c.user_id,
      [c.first_name, c.last_name].filter(Boolean).join(" ") || null,
    ]),
  );
  const shape = ({ checked_by, artisans, ...r }: SpotCheckRow) => ({
    ...r,
    artisanId: artisans?.id ?? null,
    name: artisans?.nom_commercial ?? artisans?.raison_sociale ?? artisans?.id ?? "—",
    checker: checked_by ? (names.get(checked_by) ?? null) : null,
  });
  return {
    counts,
    page,
    period,
    target: spotCheckTarget(validated ?? 0),
    rows: rows.map(shape),
    older: older.map(shape),
    olderTotal: previous.count ?? 0,
  };
}

/** « À appeler » (F-338, ADR 0521) : tout vient de la base, null si elle ne répond pas. */
async function loadCalls({ supabase }: AdminSpace) {
  const { data, error } = await supabase.rpc("team_call_list");
  const parsed = error ? null : callListSchema.safeParse(data);
  return { list: parsed?.success ? parsed.data : null };
}

/** Vues du groupe « artisans » de l'administration (navigation sans serveur, ADR 0419). */
export const artisansLoaders = {
  appels: loadCalls,
  artisans: loadFiles,
  "artisans-inscriptions": loadStalled,
  "artisans-fiche": loadArtisan,
  conformite: loadRenewals,
  "conformite-echeances": loadExpiring,
  "conformite-controles": loadSpotChecks,
} satisfies Record<string, AdminLoader>;
