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
  // Réponse de l'équipe MENAO à un échange (ADR 0361), particulier comme artisan.
  [new RegExp(`^/echanges/${UUID}$`), (id) => `/echanges/${id}`],
  [new RegExp(`^/signalements/${UUID}$`), (id) => `/signalement/${id}`],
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
  // Entreprise, métiers et zone (ADR 0125).
  [/^\/pro\/onboarding\/entreprise$/, () => "/pro-entreprise"],
  [/^\/pro\/onboarding\/metiers$/, () => "/pro-metiers"],
  [/^\/pro\/onboarding\/zone$/, () => "/pro-zone"],
  [/^\/pro\/bienvenue$/, () => "/pro-bienvenue"],
  [/^\/pro\/demandes$/, () => "/pro/demandes"],
  [new RegExp(`^/pro/demandes/${UUID}$`), (id) => `/opportunite/${id}`],
  [/^\/pro\/chantiers$/, () => "/pro/chantiers"],
  [new RegExp(`^/pro/chantiers/${UUID}$`), (id) => `/pro-chantier/${id}`],
  [new RegExp(`^/pro/chantiers/${UUID}/devis$`), (id) => `/pro-chantier/${id}/devis`],
  // Onglet Argent (ADR 0188) : vue d'ensemble, devis, factures et dépenses. Le suivi est sous la
  // vue d'ensemble et les ouvrages dans Devis, comme sur le site (ADR 0447).
  [/^\/pro\/argent$/, () => "/pro/argent"],
  [/^\/pro\/suivi$/, () => "/pro/argent"],
  [/^\/pro\/bibliotheque$/, () => "/pro/argent?vue=bibliotheque"],
  [/^\/pro\/devis$/, () => "/pro/argent?vue=devis"],
  [/^\/pro\/factures$/, () => "/pro/argent?vue=factures"],
  [/^\/pro\/depenses$/, () => "/pro/argent?vue=depenses"],
  [/^\/pro\/comptable$/, () => "/pro-comptable"],
  [/^\/pro\/secretaire$/, () => "/pro-secretaire"],
  [/^\/pro\/equipe$/, () => "/pro-equipe"],
  [/^\/pro\/avis$/, () => "/pro-avis"],
  [/^\/pro\/grade$/, () => "/pro-grade"],
  // « Mon profil » du site (parrainage, ADR 0161) : « Mon profil » de l'application. Depuis le
  // lot 104 (ADR 0447), le site le range dans « Mon entreprise » et Ma vitrine › « Partager ».
  [/^\/pro\/mon-profil$/, () => "/compte"],
  [/^\/pro\/entreprise$/, () => "/compte"],
  [/^\/pro\/partager$/, () => "/compte"],
  // « Ma fiche publique » du site : « Voir ma fiche » de l'application (ADR 0129).
  [/^\/pro\/profil$/, () => "/pro-ma-fiche"],
  [/^\/pro\/agenda$/, () => "/pro-agenda"],
  [/^\/pro\/agenda\/disponibilites$/, () => "/pro-disponibilites"],
  // Messages de l'artisan : écran ouvert depuis la bulle de l'en-tête (ADR 0188).
  [/^\/pro\/messages$/, () => "/pro-messages"],
  [new RegExp(`^/pro/messages/${UUID}$`), (id) => `/conversation/${id}`],
];

/**
 * Écran de l'application pour un lien vers le site (bouton d'une notification, comme dans
 * l'e-mail). null si la page n'a pas encore d'écran dans l'application : elle s'ouvre alors sur
 * le site.
 */
export function appRouteForSitePath(link: string): Href | null {
  const path = link.split(/[?#]/)[0]?.replace(/\/+$/, "") || "/";
  for (const [pattern, route] of ROUTES) {
    const match = pattern.exec(path);
    if (match) return route(match[1] ?? "");
  }
  return null;
}
