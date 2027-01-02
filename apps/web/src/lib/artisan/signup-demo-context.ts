import "server-only";
import {
  CHARTER_VERSION,
  openingDay,
  type ConnectTokenPrefill,
  type GuideStepKey,
  type SignupDemo,
} from "@menao/core";
import type { Database } from "@menao/db";
import { secondYearPriceCents, type ContractCompany, type ContractTerms } from "@menao/documents";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fr } from "@/i18n/fr";
import { getRequestsOpening } from "@/lib/launch";
import { createPublicClient } from "@/lib/supabase/public";
import { onboardingState, type OnboardingRows } from "./onboarding-state";
import { baseTradesLimit } from "./plan-limits";
import { DEMO_ADDRESS, DEMO_COMPANY, DEMO_PERSON } from "./signup-demo-company";
import { demoHelpState } from "./signup-demo-help";

type Client = SupabaseClient<Database>;

/** Identifiants fictifs : aucun compte ni dossier ne les porte. */
const DEMO_USER = "00000000-0000-4000-8000-000000000127";
const DEMO_ARTISAN = "00000000-0000-4000-8000-000000000128";
const DEMO_POINT = { lon: 7.2662, lat: 43.7034 };
const PHOTOS = ["plombier", "chauffagiste", "carreleur"];

const DAY_MS = 86_400_000;
const isoDay = (offset: number) =>
  new Date(Date.now() + offset * DAY_MS).toISOString().slice(0, 10);

/** Étapes à remplir avant l'envoi : ensuite, le dossier est « transmis », comme dans la réalité. */
const SENT_WITH: readonly GuideStepKey[] = [
  "entreprise",
  "metiers",
  "zone",
  "charte",
  "kbis",
  "identite",
  "profil",
];

function demoArtisan(
  demo: SignupDemo,
  has: (step: GuideStepKey) => boolean,
): OnboardingRows["artisan"] {
  const now = new Date().toISOString();
  const verified = has("entreprise");
  const trades = has("metiers");
  const zone = has("zone");
  const stripe = has("paiements");
  return {
    id: DEMO_ARTISAN,
    user_id: DEMO_USER,
    logiciel: false,
    status: SENT_WITH.every(has) ? "en_verification" : "brouillon",
    // L'étape s'ouvre sur la recherche par nom (ADR 0524).
    siret: verified ? DEMO_COMPANY.siret : null,
    siren: DEMO_COMPANY.siren,
    raison_sociale: verified ? DEMO_COMPANY.name : null,
    nom_commercial: verified ? DEMO_COMPANY.name : null,
    sirene_checked_at: verified ? now : null,
    sirene_active: verified ? true : null,
    sirene_partial: false,
    forme_juridique_code: verified ? "5720" : null,
    capital_social_cents: verified ? 100_000 : null,
    ape_code: verified ? "43.22A" : null,
    ape_eligible: verified ? true : null,
    adresse_ligne: verified ? DEMO_COMPANY.street : null,
    adresse_code_postal: verified ? DEMO_COMPANY.postalCode : null,
    adresse_commune: verified ? DEMO_COMPANY.city : null,
    adresse_code_insee: verified ? DEMO_COMPANY.citycode : null,
    date_creation_entreprise: verified ? "2016-04-01" : null,
    immatriculation: null,
    is_dirigeant: true,
    // Registre interrogé, sans motif à afficher : l'étape du Kbis se montre comme un dépôt simple.
    registre_statut: "verifie",
    registre_verifie_le: now,
    assujetti_tva: verified ? true : null,
    regime_tva: null,
    tva_intracom: null,
    tva_sur_debits: false,
    tva_confirmee_le: null,
    metier_principal: null,
    metier_feminin: false,
    experience_years: trades ? 12 : null,
    diplome_metier: trades ? "cap" : null,
    job_min_cents: 0,
    job_max_cents: null,
    budget_minimum: null,
    rge_checked_at: null,
    zone_mode: zone ? "rayon" : null,
    radius_km: zone ? 30 : null,
    base_label: zone ? DEMO_ADDRESS : null,
    base_code_insee: zone ? DEMO_COMPANY.citycode : null,
    base_location: zone ? DEMO_POINT : null,
    presentation: has("profil") ? fr.pro.signupDemo.presentation : null,
    image_logo: false,
    logo_path: null,
    decennale_non_soumis: false,
    plan_choisi: demo.plan,
    stripe_account_id: stripe ? "acct_demonstration" : null,
    stripe_customer_id: null,
    connect_alma_status: null,
    connect_charges_enabled: false,
    connect_details_submitted: stripe,
    connect_disabled_reason: null,
    connect_payouts_enabled: false,
    connect_requirements_deadline: null,
    connect_requirements_due: [],
    connect_requirements_pending: [],
    connect_updated_at: null,
    available_from: null,
    compte_essai: false,
    essai_code_id: null,
    examples_hidden_at: null,
    default_deposit_percent: 30,
    default_start_percent: 0,
    google_checked_at: null,
    google_rating: null,
    google_review_count: null,
    google_url: null,
    indexable: false,
    masque_public: true,
    paused: false,
    planning_updated_at: null,
    radiated_at: null,
    radiation_reason: null,
    refusal_reason: null,
    slug: null,
    submitted_at: null,
    suspension_reason: null,
    created_at: now,
    updated_at: now,
  };
}

/** Pièces d'exemple : jamais un vrai document, seulement ses informations. */
function demoDocuments(has: (step: GuideStepKey) => boolean): OnboardingRows["documents"] {
  const row = (
    type: OnboardingRows["documents"][number]["type"],
    values: Partial<OnboardingRows["documents"][number]>,
  ): OnboardingRows["documents"][number] => ({
    id: `demonstration-${type}`,
    type,
    source: "depot",
    status: "en_attente",
    storage_path: `demonstration/${type}`,
    mime_type: "image/jpeg",
    piece: null,
    verso_path: null,
    verso_mime_type: null,
    partage_stripe: false,
    date_emission: null,
    date_fin: null,
    numero: null,
    assureur: null,
    couverture: null,
    refusal_reason: null,
    ...values,
  });
  const insurer = fr.pro.signupDemo.insurer;
  return [
    ...(has("kbis") ? [row("kbis", { date_emission: isoDay(-10) })] : []),
    ...(has("identite")
      ? [
          row("identite", {
            piece: "carte_identite",
            partage_stripe: true,
            verso_path: "demonstration/identite-verso",
            verso_mime_type: "image/jpeg",
            date_fin: isoDay(1500),
          }),
        ]
      : []),
    ...(has("attestations")
      ? [
          row("decennale", { assureur: insurer, date_fin: isoDay(300) }),
          row("rc_pro", { assureur: insurer, date_fin: isoDay(300) }),
          row("urssaf", { date_emission: isoDay(-20) }),
        ]
      : []),
  ];
}

const CONTRACT_COMPANY: ContractCompany = {
  name: DEMO_COMPANY.name,
  legalFormCode: "5720",
  capitalCents: 100_000,
  siren: DEMO_COMPANY.siren,
  siret: DEMO_COMPANY.siret,
  address: DEMO_ADDRESS,
  signer: DEMO_PERSON,
};

/** De quoi présenter le formulaire de l'étape « Paiements » ; aucune clé : rien ne part à Stripe. */
const CONNECT_PREFILL: ConnectTokenPrefill = {
  publishableKey: "",
  account: { business_type: "company", company: { name: DEMO_COMPANY.name } },
  person: {
    first_name: DEMO_COMPANY.firstName,
    last_name: DEMO_COMPANY.lastName,
    relationship: { representative: true, title: "Président" },
  },
  businessAddress: {
    line1: DEMO_COMPANY.street,
    postal_code: DEMO_COMPANY.postalCode,
    city: DEMO_COMPANY.city,
    country: "FR",
  },
  holderName: DEMO_COMPANY.name,
  soleOwnerDefault: true,
};

const REFUSED = {
  data: null,
  count: null,
  error: { message: "Démonstration : rien n'est enregistré.", code: "demo" },
};

/** Requête sur des lignes fictives : tout filtre est accepté, toute écriture est refusée. */
function demoQuery(load: () => Promise<readonly unknown[]>) {
  let single = false;
  let write = false;
  const run = async () => {
    if (write) return REFUSED;
    const rows = await load();
    return { data: single ? (rows[0] ?? null) : rows, count: rows.length, error: null };
  };
  const proxy: unknown = new Proxy(
    {},
    {
      get(_, prop) {
        if (prop === "then") {
          return (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
            run().then(resolve, reject);
        }
        return () => {
          if (prop === "single" || prop === "maybeSingle") single = true;
          if (prop === "insert" || prop === "update" || prop === "upsert" || prop === "delete") {
            write = true;
          }
          return proxy;
        };
      },
    },
  );
  return proxy;
}

/** Référentiels publics, lus en vrai : métiers, spécialités, formules et leurs prix. */
const PUBLIC_TABLES = new Set(["trades", "work_types", "plans"]);

/**
 * Faux client de base de la démonstration : l'entreprise fictive à la place du dossier, les
 * référentiels publics et le texte du contrat en vigueur lus en vrai, aucune écriture.
 */
function demoClient(
  session: Client,
  demo: SignupDemo,
  artisan: OnboardingRows["artisan"],
  has: (step: GuideStepKey) => boolean,
): Client {
  const open = createPublicClient();

  const tables: Record<string, () => Promise<readonly unknown[]>> = {
    artisans: async () => [artisan],
    profiles: async () => [
      { first_name: DEMO_COMPANY.firstName, last_name: DEMO_COMPANY.lastName, avatar_path: null },
    ],
    // Contrat à signer, aux conditions de la formule choisie, sur le texte en vigueur.
    subscription_contracts: async () => {
      const [{ data: plan }, { data: template }, { opensAt }] = await Promise.all([
        open
          .from("plans")
          .select("code, nom, prix_mensuel_ht_centimes, prix_reference_ht_centimes")
          .eq("code", demo.plan)
          .maybeSingle(),
        session
          .from("subscription_contract_templates")
          .select("version")
          .eq("active", true)
          .maybeSingle(),
        getRequestsOpening(),
      ]);
      if (!plan || !template) return [];
      const terms: ContractTerms = {
        planCode: plan.code,
        planName: plan.nom,
        monthlyCents: plan.prix_mensuel_ht_centimes,
        secondYearCents: secondYearPriceCents(
          plan.prix_mensuel_ht_centimes,
          plan.prix_reference_ht_centimes,
        ),
        period: demo.period,
        method: demo.method,
        openingDay: Date.parse(opensAt) > Date.now() ? openingDay(opensAt) : null,
      };
      return [
        {
          status: "brouillon",
          conditions: terms,
          entreprise: CONTRACT_COMPANY,
          template_version: template.version,
          signed_at: null,
        },
      ];
    },
  };

  const functions: Record<string, () => Promise<unknown>> = {
    launch_offer: async () => (await open.rpc("launch_offer")).data,
    my_artisan_base_point: async () => (has("zone") ? [DEMO_POINT] : []),
    my_help: async () => demoHelpState(new Date()),
    // Le conseiller qui fait la démonstration se voit en copie du message à l'assureur (F-463).
    my_signup_advisor: async () => (await session.rpc("my_signup_advisor")).data,
    // Avant la formule, les limites de Base s'appliquent, comme pour un vrai artisan.
    my_plan_usage: async () => {
      const code = has("formule") ? demo.plan : "base";
      const { data } = await open.from("plans").select("limites").eq("code", code).maybeSingle();
      return {
        formule: has("formule") ? demo.plan : null,
        demandes: { recues: 0, limite: null },
        metiers: { nombre: has("metiers") ? 1 : 0, limite: baseTradesLimit(data?.limites) },
      };
    },
  };

  const client = {
    from: (name: string) => {
      if (PUBLIC_TABLES.has(name)) return open.from(name as "plans");
      if (name === "subscription_contract_templates") return session.from(name);
      return demoQuery(tables[name] ?? (async () => []));
    },
    rpc: async (name: string) => {
      const run = functions[name];
      return run ? { data: await run(), error: null } : REFUSED;
    },
    functions: {
      invoke: async (name: string, options?: { body?: { action?: string } }) =>
        name === "connect-onboarding" && options?.body?.action === "prefill"
          ? { data: { status: "ok", prefill: CONNECT_PREFILL }, error: null }
          : REFUSED,
    },
    storage: {
      from: () => ({
        // Photos de réalisations : images du site.
        getPublicUrl: (path: string) => ({
          data: { publicUrl: `/images/metiers/${path}-400.webp` },
        }),
        createSignedUrl: async () => REFUSED,
        createSignedUrls: async () => ({ data: [], error: null }),
        upload: async () => REFUSED,
        remove: async () => REFUSED,
      }),
    },
  };
  return client as unknown as Client;
}

/** Contexte de l'inscription rempli avec l'entreprise fictive, de la même forme que le vrai. */
export function signupDemoContext(session: Client, demo: SignupDemo) {
  const has = (step: GuideStepKey) => demo.filled.includes(step);
  const artisan = demoArtisan(demo, has);
  return onboardingState(
    {
      supabase: demoClient(session, demo, artisan, has),
      userId: DEMO_USER,
      artisan,
      avatarPath: null,
      subscription: null,
      charter: has("charte")
        ? {
            version: CHARTER_VERSION,
            signer_name: DEMO_PERSON,
            company: DEMO_COMPANY.name,
            siret: DEMO_COMPANY.siret,
            accepted_at: new Date().toISOString(),
          }
        : null,
      documents: demoDocuments(has),
      photos: has("profil")
        ? PHOTOS.map((path) => ({ id: `demonstration-${path}`, storage_path: path }))
        : [],
      tradeCodes: has("metiers") ? ["plombier"] : [],
      workTypeCodes: has("metiers") ? ["recherche-fuite", "sanitaires", "chauffe-eau"] : [],
      zones: [],
      territoryCodes: [],
      certifications: [],
    },
    demo,
  );
}
