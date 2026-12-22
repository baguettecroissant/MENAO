import {
  artisanVisibility,
  canSubmitOnboarding,
  onboardingProgress,
  subscriptionGrantsAccess,
  type ArtisanOnboardingSnapshot,
  type DocumentSnapshot,
  type RequiredDocumentType,
  type SignupDemo,
  type SubscriptionStatus,
} from "@menao/core";
import type { Database } from "@menao/db";
import type { SupabaseClient } from "@supabase/supabase-js";

type Tables = Database["public"]["Tables"];
type Columns<T extends keyof Tables, K extends keyof Tables[T]["Row"]> = Pick<Tables[T]["Row"], K>;

/** Ce que l'inscription lit d'un artisan : ses vraies lignes, ou celles de la démonstration. */
export type OnboardingRows = {
  supabase: SupabaseClient<Database>;
  userId: string;
  artisan: Tables["artisans"]["Row"];
  avatarPath: string | null;
  subscription: Columns<
    "subscriptions",
    | "plan_code"
    | "status"
    | "periodicite"
    | "trial_end"
    | "current_period_end"
    | "cancel_at_period_end"
    | "past_due_since"
    | "cancel_at"
    | "engagement_version"
    | "essai_demarre_le"
    | "arret_effet_le"
  > | null;
  charter: Columns<
    "artisan_charter_acceptances",
    "version" | "signer_name" | "company" | "siret" | "accepted_at"
  > | null;
  documents: Columns<
    "artisan_documents",
    | "id"
    | "type"
    | "source"
    | "storage_path"
    | "mime_type"
    | "piece"
    | "verso_path"
    | "verso_mime_type"
    | "partage_stripe"
    | "status"
    | "date_emission"
    | "date_fin"
    | "numero"
    | "assureur"
    | "couverture"
    | "refusal_reason"
  >[];
  photos: Columns<"artisan_photos", "id" | "storage_path">[];
  tradeCodes: string[];
  workTypeCodes: string[];
  zones: Columns<"artisan_zones", "code_insee" | "nom">[];
  territoryCodes: string[];
  certifications: Columns<
    "certifications",
    "id" | "type" | "numero" | "date_fin" | "verified_at"
  >[];
};

/**
 * État de l'inscription calculé à partir des lignes de l'artisan : avancement, visibilité, envoi.
 * Le même calcul sert à la démonstration (ADR 0522), qui montre donc les vrais écrans.
 */
export function onboardingState(rows: OnboardingRows, demo: SignupDemo | null = null) {
  const { artisan, subscription, charter, avatarPath, tradeCodes, zones, territoryCodes } = rows;
  // Les documents archivés (« remplace ») ne comptent plus. Par type : le document validé en
  // cours s'il existe, sinon celui en cours d'examen.
  const documents = rows.documents.filter(
    (d): d is typeof d & { status: DocumentSnapshot["status"] } => d.status !== "remplace",
  );
  const rank = (status: string) => (status === "valide" ? 0 : status === "en_attente" ? 1 : 2);
  const documentSnapshots: Partial<Record<RequiredDocumentType, DocumentSnapshot>> = {};
  for (const d of [...documents].sort((a, b) => rank(b.status) - rank(a.status))) {
    documentSnapshots[d.type] = {
      status: d.status,
      dateEmission: d.date_emission,
      dateFin: d.date_fin,
    };
  }

  const snapshot: ArtisanOnboardingSnapshot = {
    siretVerified: artisan.sirene_checked_at !== null,
    sireneActive: artisan.sirene_active === true,
    raisonSociale: artisan.raison_sociale,
    assujettiTva: artisan.assujetti_tva,
    tradeCount: tradeCodes.length,
    zoneMode: artisan.zone_mode,
    radiusKm: artisan.radius_km,
    hasBaseLocation: artisan.base_location !== null,
    communeCount: zones.length,
    territoryCount: territoryCodes.length,
    documents: documentSnapshots,
    presentationLength: artisan.presentation?.trim().length ?? 0,
    hasAvatar: avatarPath !== null,
    connectChargesEnabled: artisan.connect_charges_enabled,
    charterAccepted: charter !== null,
    decennaleExempt: artisan.decennale_non_soumis,
    // Démonstration : la formule est choisie sans abonnement, son écran reste celui du choix.
    subscriptionActive: demo
      ? demo.filled.includes("formule")
      : subscriptionGrantsAccess(
          (subscription?.status as SubscriptionStatus | undefined) ?? null,
          subscription?.past_due_since ?? null,
        ),
  };

  return {
    ...rows,
    documents,
    canSubmit: canSubmitOnboarding(snapshot),
    visibility: artisanVisibility({
      status: artisan.status,
      subscriptionActive: snapshot.subscriptionActive,
      connectChargesEnabled: snapshot.connectChargesEnabled,
    }),
    snapshot,
    progress: onboardingProgress(snapshot),
    /** Inscription de démonstration (ADR 0522) ; null pour un artisan. */
    demo,
  };
}
