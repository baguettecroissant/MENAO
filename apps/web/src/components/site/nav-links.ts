import { fr } from "@/i18n/fr";

/**
 * Liens du centre de l'en-tête : la page carrefour des métiers (plan du site, 9 novembre 2026),
 * « Comment ça marche ? » et « Garanties ». L'Espace Pro n'est plus un lien du centre : il a son
 * propre bouton, à droite (F-182, ADR 0379).
 */
export const NAV_LINKS = [
  { href: "/metiers", label: fr.nav.trades },
  { href: "/comment-ca-marche", label: fr.nav.howItWorks },
  { href: "/garanties", label: fr.nav.guaranteesShort },
] as const;

/** Liens du centre sur les pages de l'Espace Pro (F-348, ADR 0525). */
export const PRO_NAV_LINKS = [
  { href: "/pro", label: fr.nav.pro },
  { href: "/pro/formules", label: fr.nav.proPlans },
  { href: "/pro/faq", label: fr.nav.proFaq },
] as const;

/** Pages publiques de l'Espace Pro : elles ont leurs propres liens et leurs propres boutons. */
export function isProPath(pathname: string | null): boolean {
  return /^\/pro(\/|$)/.test(pathname ?? "");
}
