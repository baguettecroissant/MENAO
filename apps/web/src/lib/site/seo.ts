import { SITE_OPEN } from "@menao/core";
import { env } from "@/env";
import { isProductionDeploy } from "@/lib/deploy-env";

export const SITE_URL = env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

/** Adresses du site de production, seules indexables sans ALLOW_INDEXING. */
export const PRODUCTION_SITE_URLS = ["https://menao.fr", "https://www.menao.fr"];

/**
 * Indexation par les moteurs de recherche : fermée par défaut (staging, aperçus Vercel), ouverte
 * en production avec ALLOW_INDEXING=true (lu au build), ou depuis l'ouverture de la vitrine
 * (`SITE_OPEN`, ADR 0387) sur le déploiement de production de menao.fr.
 */
export const indexingAllowed =
  process.env.ALLOW_INDEXING === "true" ||
  (SITE_OPEN && isProductionDeploy && PRODUCTION_SITE_URLS.includes(SITE_URL));

/**
 * Pré-lancement en production (ADR 0101) : seule la page d'attente est indexable, pour que Google
 * connaisse la marque MENAO avant l'ouverture (ADR 0134). Jamais sur les aperçus ni sur staging.
 */
export const prelaunchIndexing =
  !SITE_OPEN &&
  !indexingAllowed &&
  Boolean(process.env.PRELAUNCH_ACCESS_CODE) &&
  isProductionDeploy;

/**
 * Robots des moteurs de réponse et des assistants IA (ADR 0134) : autorisés sur le site public,
 * avec les mêmes exclusions que les moteurs de recherche, pour que MENAO puisse être cité.
 */
export const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
  "Bytespider",
  "CCBot",
  "Amazonbot",
  "meta-externalagent",
  "MistralAI-User",
  "DuckAssistBot",
] as const;

/** Espaces privés et pages techniques : jamais explorés. */
export const PRIVATE_PATHS = [
  "/recherche/",
  "/mon-espace",
  "/pro/onboarding",
  "/pro/demandes",
  "/admin",
  "/auth/",
  "/connexion",
  "/calendrier/",
  // Liens partenaires (F-59) : simples redirections.
  "/p/",
  // Espace partenaire par lien privé (ADR 0139) : jamais exploré, en plus du noindex de la page.
  "/espace-partenaire/",
  // Espace commercial (ADR 0205) : réservé aux comptes commerciaux.
  "/commercial",
  // Réservation d'un candidat conseiller (ADR 0380) : lien privé des e-mails.
  "/devenir-conseiller/reunion",
  // Devis reçu par lien par le client d'un artisan (ADR 0480) : lien personnel.
  "/devis/",
] as const;

export const absoluteUrl = (path: string) =>
  `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;

/** Pages publiques statiques référencées dans le sitemap. */
/**
 * Seuil d'indexation des pages métier × ville (ADR 0134, 0268) : en dessous, la page reste utile
 * mais n'est ni indexée ni dans le plan du site. Validé à 1 le 9 novembre 2026 ; à relever avec
 * le nombre d'artisans.
 */
export const CITY_INDEX_MIN_ARTISANS = 1;

export const STATIC_PAGES = [
  "/",
  "/comment-ca-marche",
  "/garanties",
  "/a-propos",
  // Pages carrefour (ADR 0264).
  "/metiers",
  "/villes",
  "/partenaires",
  "/devenir-conseiller",
  "/pro",
  "/pro/formules",
  "/logiciel",
  // Pages par fonction (ADR 0267).
  "/pro/logiciel-devis",
  "/pro/secretaire-telephonique",
  "/pro/acompte-en-ligne",
  "/pro/facturation",
  "/pro/faq",
  "/faq",
  "/contact",
  "/criteres-de-classement",
  "/mentions-legales",
  "/cgu",
  "/cgu-professionnels",
  "/confidentialite",
  "/confidentialite-professionnels",
  "/cookies",
] as const;
