import { enabledOAuthProviders } from "@menao/core";
import { encodeLotSelection, type LotSelection } from "@menao/validation";

/** Variables publiques de l'application (fichier .env, préfixe EXPO_PUBLIC_, jamais de secret). */
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
  supabaseKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
  siteUrl: process.env.EXPO_PUBLIC_SITE_URL ?? "https://menao.fr",
};

export const isConfigured = Boolean(env.supabaseUrl && env.supabaseKey);

/**
 * Connexion avec Google ou Apple (« google,apple », ADR 0108) : vide tant que les fournisseurs ne
 * sont pas configurés dans Supabase, aucun bouton.
 */
export const oauthProviders = enabledOAuthProviders(process.env.EXPO_PUBLIC_OAUTH_PROVIDERS);

/** Lien des e-mails d'authentification, ouvert sur le site (même forme que le site : `?next=`). */
const confirmUrl = (next: string) => `${env.siteUrl}/auth/confirm?next=${encodeURIComponent(next)}`;

/**
 * Lien de confirmation d'une inscription faite au moment de la demande (F-08) : il ouvre la page
 * d'envoi du site, qui rattache le projet au compte grâce au jeton (mêmes paramètres que le site).
 */
export function requestConfirmUrl(
  projectId: string,
  artisanIds: string[],
  token: string,
  lots: LotSelection = [],
): string {
  const params = new URLSearchParams();
  for (const id of artisanIds) params.append("artisan", id);
  // Autres métiers du chantier (ADR 0170), comme l'adresse de la page d'envoi du site.
  for (const value of encodeLotSelection(lots)) params.append("lot", value);
  params.set("transfert", token);
  return confirmUrl(`/recherche/${projectId}/envoyer?${params}`);
}

/**
 * Page du site à ouvrir depuis l'application : `appli=1` masque le menu, le pied de page et les liens
 * vers l'Espace Pro (F-442). Aucun chemin vers l'achat d'un abonnement (CLAUDE.md règle 10).
 */
export function sitePage(path: string): string {
  const [page = "", anchor] = path.split("#");
  const mark = `${page.includes("?") ? "&" : "?"}appli=1`;
  return `${env.siteUrl}${page}${mark}${anchor ? `#${anchor}` : ""}`;
}

/** Pages du site ouvertes depuis l'application. */
export const siteLinks = {
  terms: sitePage("/cgu"),
  privacy: sitePage("/confidentialite"),
  /** Textes des professionnels (ADR 0550). */
  proTerms: sitePage("/cgu-professionnels"),
  proPrivacy: sitePage("/confidentialite-professionnels"),
  faq: sitePage("/faq"),
  /** Écran « C'est noté ! » avant l'ouverture (lot 100) : vérification des artisans, métiers. */
  guarantees: sitePage("/garanties"),
  trades: sitePage("/metiers"),
  contact: sitePage("/contact"),
  resetPassword: confirmUrl("/nouveau-mot-de-passe"),
  emailConfirmed: confirmUrl("/mon-espace"),
  /** Changement d'adresse e-mail : chaque lien se confirme sur la page « Mon compte » du site. */
  emailChanged: confirmUrl("/compte?email=confirme"),
};

/** Guide MENAO cité par l'assistant (P2-2). */
export const guidePage = (slug: string) => sitePage(`/guides/${slug}`);

/** Conditions des prestataires, à lire avant de signer (mêmes liens que le site). */
export const providerLinks = {
  docusealTerms: "https://www.docuseal.com/terms",
};
