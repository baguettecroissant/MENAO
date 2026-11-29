/**
 * Environnement de déploiement (ADR 0407), indépendant de l'hébergeur : `MENAO_DEPLOY_ENV` est posé
 * par le déploiement Cloudflare (« production » ou « preview ») ; `VERCEL_ENV` reste lu tant que
 * Vercel sert encore le site. Absent : développement local ou tests.
 */
export const DEPLOY_ENV: string | undefined =
  process.env.MENAO_DEPLOY_ENV ?? process.env.VERCEL_ENV;

/** Déploiement de production (menao.fr). */
export const isProductionDeploy = DEPLOY_ENV === "production";

/** Déploiement de prévisualisation (aperçu d'une PR). */
export const isPreviewDeploy = DEPLOY_ENV === "preview";
