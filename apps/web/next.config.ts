import { execFileSync } from "node:child_process";
import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import { contentSecurityPolicy } from "./src/lib/site/csp";
import { prelaunchRewrites } from "./src/lib/site/prelaunch";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");

// Ancienne adresse Vercel du site : redirigée vers le domaine dès que NEXT_PUBLIC_SITE_URL le désigne
// (une seule adresse pour le référencement et les cookies de session). Les déploiements de
// prévisualisation gardent leur propre adresse.
const VERCEL_HOST = "menao-web.vercel.app";

// CSP appliquée (ADR 0103) : voir src/lib/site/csp.ts.
const cspOptions = {
  supabaseUrl,
  dev: process.env.NODE_ENV !== "production",
  preview:
    (process.env.MENAO_DEPLOY_ENV ??
      process.env.NEXT_PUBLIC_VERCEL_ENV ??
      process.env.VERCEL_ENV) === "preview",
  sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  // Secrétaire vocale (ADR 0225) : origines de Vapi et Daily seulement si elle est configurée.
  voiceCalls: Boolean(
    process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY &&
    (process.env.NEXT_PUBLIC_VAPI_ASSISTANT_ID ||
      process.env.NEXT_PUBLIC_VAPI_CLIENT_ASSISTANT_ID ||
      process.env.NEXT_PUBLIC_VAPI_SECRETARY_ASSISTANT_ID),
  ),
};
const csp = contentSecurityPolicy(cspOptions);

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Micro : dictée et messages vocaux. Position : tournée et « Près de moi » des conseillers (F-441) ;
  // le navigateur demande toujours l'accord de la personne.
  { key: "Permissions-Policy", value: "camera=(), geolocation=(self), microphone=(self)" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Content-Security-Policy", value: csp },
];

// Widget des partenaires (ADR 0138) : seule page affichable dans un cadre, sur un site en HTTPS
// (frame-ancestors), sans X-Frame-Options.
const widgetHeaders = [
  ...securityHeaders.filter(
    (h) => h.key !== "X-Frame-Options" && h.key !== "Content-Security-Policy",
  ),
  {
    key: "Content-Security-Policy",
    value: contentSecurityPolicy({ ...cspOptions, embeddable: true }),
  },
];

// Formulaire Stripe intégré (ADR 0215) : Stripe autorisé dans la CSP, et fenêtre de connexion à
// Stripe possible (Stripe exige « unsafe-none », valeur par défaut des navigateurs). Ces en-têtes
// ne valent que pour un document chargé en entier : la page n'est ouverte que par un lien simple.
const stripeConnectHeaders = [
  ...securityHeaders.filter(
    (h) => h.key !== "Cross-Origin-Opener-Policy" && h.key !== "Content-Security-Policy",
  ),
  { key: "Cross-Origin-Opener-Policy", value: "unsafe-none" },
  {
    key: "Content-Security-Policy",
    value: contentSecurityPolicy({ ...cspOptions, stripeConnect: true }),
  },
];

// Version du site (F-506, ADR 0665) : la mémoire des écrans d'une autre version n'est pas reprise. Sans
// dépôt Git, elle est vide et rien n'est gardé sur l'appareil.
function buildId(): string {
  try {
    return execFileSync("git", ["rev-parse", "--short=12", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
}

const nextConfig: NextConfig = {
  // Environnement de déploiement (ADR 0407), lisible aussi dans le navigateur : étiquette de Sentry.
  env: {
    NEXT_PUBLIC_DEPLOY_ENV: process.env.MENAO_DEPLOY_ENV ?? process.env.VERCEL_ENV ?? "local",
    NEXT_PUBLIC_BUILD_ID: buildId(),
  },
  reactStrictMode: true,
  poweredByHeader: false,
  // Paquets internes du monorepo publiés en TypeScript source.
  transpilePackages: [
    "@menao/core",
    "@menao/cad",
    "@menao/validation",
    "@menao/ui-tokens",
    "@menao/db",
    "@menao/documents",
  ],
  // Spec §4.4 : pas d'optimisation d'images Vercel (images redimensionnées à l'upload).
  images: { unoptimized: true },
  typedRoutes: true,
  experimental: {
    // Réactivité (ADR 0404) : une page déjà vue s'affiche aussitôt quand on y revient (30 s pour
    // les pages qui lisent la base, 5 min pour les autres) ; un enregistrement la rafraîchit
    // (revalidatePath). Sans cela, chaque retour en arrière refait tout le trajet jusqu'au serveur.
    staleTimes: { dynamic: 30, static: 300 },
  },
  async headers() {
    return [
      { source: "/:path((?!widget(?:/|$)).*)", headers: securityHeaders },
      { source: "/widget/:path*", headers: widgetHeaders },
      // Règle placée après la règle générale : ses en-têtes remplacent ceux du même nom.
      { source: "/pro/onboarding/paiements/stripe", headers: stripeConnectHeaders },
      // Même formulaire depuis « Mon entreprise » (F-332, ADR 0515).
      { source: "/pro/entreprise/paiements/stripe", headers: stripeConnectHeaders },
      // IBAN ou carte de l'abonnement, dans MENAO (F-336, ADR 0519).
      { source: "/pro/onboarding/formule/reglement", headers: stripeConnectHeaders },
      { source: "/pro/entreprise/formule/reglement", headers: stripeConnectHeaders },
      // Carte du logiciel seul (F-515, ADR 0674).
      { source: "/logiciel/reglement", headers: stripeConnectHeaders },
      // Compte bancaire des virements, depuis « Mon solde » (F-498, ADR 0658).
      { source: "/pro/argent/solde/compte", headers: stripeConnectHeaders },
    ];
  },
  // Mode pré-lancement (ADR 0101) : page d'attente sans le cookie des testeurs.
  async rewrites() {
    return {
      beforeFiles: prelaunchRewrites(process.env.PRELAUNCH_ACCESS_CODE),
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    // Programme Partenaires (F-59, ADR 0136) : liens courts sans fonction serveur ni traceur ; le
    // code suit l'adresse jusqu'à la demande de travaux ou l'inscription artisan.
    const partnerLinks = [
      {
        source: "/p/:code([a-z0-9-]{3,32})",
        destination: "/recherche?p=:code",
        permanent: false,
      },
      // « /p/<code>/pro » est une page depuis la F-445 (ADR 0608) : profil d'un commercial, sinon
      // redirection vers la page d'atterrissage des campagnes (app/p/[code]/pro).
      // Premiers e-mails de demande préparée au téléphone (ADR 0227), envoyés avec un mauvais
      // chemin : vers la vraie page (jeton de 64 caractères hexadécimaux).
      {
        source: "/recherche/telephone/:jeton([0-9a-f]{64})",
        destination: "/demande-preparee/:jeton",
        permanent: false,
      },
      // Métiers fusionnés (F-272, ADR 0468) : pages métier, métier × ville et pages pro du métier
      // gardé (même liste que MERGED_TRADES, packages/core/src/trade-title.ts).
      ...[
        ["chauffagiste", "plombier"],
        ["charpentier", "couvreur"],
      ].flatMap(([from, to]) => [
        { source: `/${from}`, destination: `/${to}`, permanent: true },
        { source: `/${from}/:ville`, destination: `/${to}/:ville`, permanent: true },
        { source: `/pro/${from}`, destination: `/pro/${to}`, permanent: true },
      ]),
      // Conditions de vente des artisans, remplacées par le contrat signé et par les conditions
      // d'utilisation des professionnels (ADR 0550) : adresse encore ouverte par l'application publiée.
      { source: "/cgv-artisans", destination: "/cgu-professionnels", permanent: true },
      // Back-office rangé (ADR 0283) : anciennes adresses (favoris, liens des e-mails) vers les
      // nouvelles rubriques à onglets.
      { source: "/admin/surveillance", destination: "/admin/conformite", permanent: false },
      { source: "/admin/controles", destination: "/admin/conformite/controles", permanent: false },
      { source: "/admin/ia", destination: "/admin/technique", permanent: false },
      {
        source: "/admin/paiements/notifications",
        destination: "/admin/technique/notifications",
        permanent: false,
      },
    ];
    if (!siteUrl || new URL(siteUrl).host === VERCEL_HOST) return partnerLinks;
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: VERCEL_HOST }],
        destination: `${siteUrl}/:path*`,
        permanent: true,
      },
      ...partnerLinks,
    ];
  },
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  // Envoi des sourcemaps seulement si un jeton Sentry est fourni au build.
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
});
