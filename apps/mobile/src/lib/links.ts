import type { Href } from "expo-router";

const UUID = "([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})";

/** Pages des espaces client et artisan du site qui ont leur écran dans l'application. */
const ROUTES: readonly [RegExp, (id: string) => Href][] = [
  // Accueil du particulier, qui regroupe chantiers et demandes depuis F-237.
  [/^\/mon-espace$/, () => "/accueil"],
  [new RegExp(`^/mon-espace/chantiers/${UUID}$`), (id) => `/chantier/${id}`],
  [new RegExp(`^/mon-espace/chantiers/${UUID}/reception$`), (id) => `/chantier/${id}/reception`],
  [new RegExp(`^/mon-espace/chantiers/${UUID}/solde$`), (id) => `/chantier/${id}/solde`],
  [new RegExp(`^/mon-espace/chantiers/${UUID}/avis$`), (id) => `/chantier/${id}/avis`],
  [new RegExp(`^/mon-espace/devis/${UUID}$`), (id) => `/devis/${id}`],
  [new RegExp(`^/mon-espace/devis/${UUID}/acompte$`), (id) => `/devis/${id}/acompte`],
  [/^\/mon-espace\/messages$/, () => "/messages"],
  [/^\/mon-espace\/documents$/, () => "/documents"],
  [/^\/compte$/, () => "/compte"],
  [new RegExp(`^/mon-espace/messages/${UUID}$`), (id) => `/conversation/${id}`],
  [/^\/notifications$/, () => "/notifications"],
  // Compte à terminer (relances du particulier) et contact de l'équipe (réponse, compte suspendu).
  [/^\/finaliser-compte$/, () => "/finaliser-compte"],
  [/^\/contact$/, () => "/contact"],
  // Réponse de l'équipe MENAO à un échange (ADR 0361), particulier comme artisan.
  [new RegExp(`^/echanges/${UUID}$`), (id) => `/echanges/${id}`],
  [new RegExp(`^/signalements/${UUID}$`), (id) => `/signalement/${id}`],
  // « C'est ouvert » (lot 117, ADR 0501) : la saisie, qui reprend le projet gardé sur le téléphone.
  [/^\/$/, () => "/recherche"],
  // Demande sans réponse (ADR 0156) : choisir d'autres artisans pour le projet.
  [new RegExp(`^/recherche/${UUID}/artisans$`), (id) => `/projet/${id}/artisans`],
  // Espace artisan (règle 10 : jamais de renvoi vers le site).
  [/^\/pro\/tableau-de-bord$/, () => "/pro"],
  // Dossier (« Faire vérifier mon entreprise », ADR 0113) : l'accueil de l'espace pro.
  [/^\/pro\/onboarding$/, () => "/pro"],
  // Documents (relances avant échéance) et fiche de l'artisan (ADR 0123).
  [/^\/pro\/onboarding\/documents$/, () => "/pro-documents"],
  // Attestations encore attendues (ADR 0376) : les mêmes documents, dans « Mes documents ».
  [/^\/pro\/onboarding\/attestations$/, () => "/pro-documents"],
  // Message prêt pour l'assureur (ADR 0348).
  [/^\/pro\/onboarding\/documents\/assureur$/, () => "/pro-assureur"],
  [/^\/pro\/onboarding\/profil$/, () => "/pro-profil-public"],
  [/^\/pro\/onboarding\/paiements$/, () => "/pro-paiements"],
  // Minutes de la secrétaire (agents_minutes_*) : « Ma formule » de l'appli, qui montre l'état et
  // les minutes sans prix ni achat (règle 10, accord du 07/12/2026). Les autres liens vers cette
  // page viennent de notifications réservées au site.
  [/^\/pro\/onboarding\/formule$/, () => "/pro-formule"],
  // Entreprise, métiers et zone (ADR 0125).
  [/^\/pro\/onboarding\/entreprise$/, () => "/pro-entreprise"],
  [/^\/pro\/onboarding\/metiers$/, () => "/pro-metiers"],
  [/^\/pro\/onboarding\/zone$/, () => "/pro-zone"],
  [/^\/pro\/bienvenue$/, () => "/pro-bienvenue"],
  [/^\/pro\/demandes$/, () => "/pro-demandes"],
  [new RegExp(`^/pro/demandes/${UUID}$`), (id) => `/opportunite/${id}`],
  [/^\/pro\/chantiers$/, () => "/pro/chantiers"],
  [new RegExp(`^/pro/chantiers/${UUID}$`), (id) => `/pro-chantier/${id}`],
  [new RegExp(`^/pro/chantiers/${UUID}/devis$`), (id) => `/pro-chantier/${id}/devis`],
  // Onglet Argent (ADR 0188) : vue d'ensemble, devis, factures et dépenses. Le suivi est sous la
  // vue d'ensemble et les ouvrages dans Devis, comme sur le site (ADR 0447).
  [/^\/pro\/argent$/, () => "/pro/argent"],
  // « Mon solde » (F-498) et son compte bancaire.
  [/^\/pro\/argent\/solde(\/compte)?$/, () => "/pro-solde"],
  [/^\/pro\/suivi$/, () => "/pro/argent"],
  [/^\/pro\/bibliotheque$/, () => "/pro/argent?vue=bibliotheque"],
  [/^\/pro\/devis$/, () => "/pro/argent?vue=devis"],
  // « Mes réglages de devis » (lot 116) ; l'ancienne page « Mes paiements » (échéancier) est
  // devenue le bloc « Mes conditions ».
  [/^\/pro\/devis\/reglages$/, () => "/pro-reglages-devis"],
  [/^\/pro\/paiements$/, () => "/pro-reglages-devis/conditions"],
  [/^\/pro\/factures$/, () => "/pro/argent?vue=factures"],
  [/^\/pro\/depenses$/, () => "/pro/argent?vue=depenses"],
  [/^\/pro\/comptable$/, () => "/pro-comptable"],
  [/^\/pro\/clients$/, () => "/pro/argent?vue=clients"],
  [/^\/pro\/notes$/, () => "/pro-notes"],
  [/^\/pro\/courriers$/, () => "/pro-courriers"],
  [/^\/pro\/secretaire$/, () => "/pro-secretaire"],
  [/^\/pro\/secretaire\/brancher$/, () => "/pro-secretaire-brancher"],
  // Fiche d'un appel de la secrétaire (F-276, ADR 0472).
  [new RegExp(`^/pro/secretaire/appels/${UUID}$`), (id) => `/pro-secretaire-appel?id=${id}`],
  [/^\/pro\/equipe$/, () => "/pro-equipe"],
  [/^\/pro\/avis$/, () => "/pro-avis"],
  [/^\/pro\/grade$/, () => "/pro-grade"],
  // Rangement du site (lot 104, ADR 0447), repris par l'appli (lot 105, ADR 0449) : « Mon
  // entreprise », Ma vitrine › Ma fiche et › Partager. L'ancien « Mon profil » ouvre la page de la
  // photo.
  [/^\/pro\/mon-profil$/, () => "/compte"],
  [/^\/pro\/entreprise$/, () => "/pro-mon-entreprise"],
  [/^\/pro\/partager$/, () => "/pro-partager"],
  [/^\/pro\/profil$/, () => "/pro-vitrine"],
  [/^\/pro\/agenda$/, () => "/pro-agenda"],
  [/^\/pro\/agenda\/disponibilites$/, () => "/pro-disponibilites"],
  // Messages de l'artisan : écran ouvert depuis la bulle de l'en-tête (ADR 0188).
  [/^\/pro\/messages$/, () => "/pro-messages"],
  [new RegExp(`^/pro/messages/${UUID}$`), (id) => `/conversation/${id}`],
];

const ASSISTANT = {
  appel: "/pro-appel",
  pret: "/pro-prepare?vue=pret",
  habitudes: "/pro-assistante?habitudes=1",
  reglages: "/pro-assistante?reglages=1",
} as const;

/**
 * Écran de l'application pour un lien vers le site (bouton d'une notification, comme dans
 * l'e-mail). null si la page n'a pas encore d'écran dans l'application : elle s'ouvre alors sur
 * le site.
 */
/**
 * Pages du site sans écran dans l'application mais à ouvrir quand même depuis une notification :
 * la demande préparée du jour de l'ouverture (lot 117, ADR 0501), ouverte dans le navigateur
 * intégré. null pour toute autre page.
 */
export function sitePageForPath(link: string): string | null {
  const path = link.split(/[?#]/)[0] ?? "";
  return /^\/demande-preparee\/[0-9a-f]{64}$/.test(path) ? path : null;
}

export function appRouteForSitePath(link: string): Href | null {
  // « Choisir une heure » après un appel manqué (F-338) : le dossier, l'aide déjà ouverte.
  if (/^\/pro\/onboarding\/?\?aide=ouvrir$/.test(link)) return "/pro?aide=ouvrir";
  // Message de l'assistante (F-472) : la discussion.
  if (/^\/pro\/tableau-de-bord\/?\?assistante=1$/.test(link)) return "/pro-assistante";
  // Un message va partir, « Voir ou arrêter » (F-483) : sa journée. Rien ne se décide par le lien.
  if (/^\/pro\/tableau-de-bord\/?\?assistante=journal$/.test(link)) {
    return "/pro-prepare?vue=journal" as Href;
  }
  // Son appel, ce qu'il laisse à valider, ses habitudes et ses réglages (F-510).
  const asked = /^\/pro\/tableau-de-bord\/?\?assistante=(appel|pret|habitudes|reglages)$/.exec(
    link,
  );
  if (asked) return ASSISTANT[asked[1] as keyof typeof ASSISTANT] as Href;
  const path = link.split(/[?#]/)[0]?.replace(/\/+$/, "") || "/";
  for (const [pattern, route] of ROUTES) {
    const match = pattern.exec(path);
    if (match) return route(match[1] ?? "");
  }
  return null;
}
