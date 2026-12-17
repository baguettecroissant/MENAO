/**
 * « C'est ouvert » (lot 117, F-309, ADR 0501) : le jour de l'ouverture des demandes de devis, un
 * seul message (e-mail ou push) à ceux qui ont demandé à être prévenus, sur le site, dans
 * l'application ou au téléphone avec Manon. Le projet gardé est rappelé, avec le lien pour le
 * reprendre (`claim_launch_alerts`) ; l'alerte est ensuite effacée.
 */
import { aLieu } from "../../core/src/french.ts";
import type { EmailContent } from "./content.ts";

/** Pied de page : la personne a demandé l'alerte ; ni compte ni liste de diffusion. */
export const LAUNCH_ALERT_EMAIL_FOOTER =
  "Vous avez demandé à être prévenu de l'ouverture : ce message est le seul, votre adresse est ensuite effacée de la liste.";

export type LaunchAlert = {
  firstName: string | null;
  /** Chemin du lien donné par la base : « / » quand aucun projet n'est gardé. */
  path: string;
  /** Métier du projet gardé. */
  tradeLabel: string | null;
  /** Résumé du besoin (sans coordonnées). */
  summary: string | null;
  city: string | null;
};

const hello = (firstName: string | null) => (firstName ? `Bonjour ${firstName},` : "Bonjour,");

const clean = (value: string | null | undefined, max: number) => {
  const v = typeof value === "string" ? value.trim() : "";
  return v ? v.slice(0, max) : null;
};

/** Chemin interne au site, sinon l'accueil (jamais un lien vers un autre site). */
function sitePath(path: string): string {
  return /^\/(?!\/)/.test(path) ? path : "/";
}

export function launchAlertContent(alert: LaunchAlert, siteUrl: string): EmailContent {
  const site = siteUrl.replace(/\/+$/, "");
  const path = sitePath(alert.path);
  const kept = path !== "/";
  const trade = clean(alert.tradeLabel, 80);
  const city = clean(alert.city, 80);
  const project = [trade, city && aLieu(city)].filter(Boolean).join(" ");
  return {
    subject: "C'est ouvert : envoyez votre demande sur MENAO",
    preview: "Les demandes de devis sont ouvertes sur MENAO.",
    title: "C'est ouvert",
    paragraphs: [
      hello(clean(alert.firstName, 60)),
      "Les demandes de devis sont ouvertes sur MENAO.",
      ...(kept
        ? [project ? `Votre projet est gardé : ${project}.` : "Votre projet est gardé."]
        : []),
    ],
    quote: kept ? clean(alert.summary, 1000) : null,
    cta: kept
      ? { label: "Reprendre mon projet", url: `${site}${path}` }
      : { label: "Décrire mon projet", url: `${site}/` },
  };
}

/** Notification push du jour J : la page du projet gardé, sinon l'accueil. */
export function launchAlertPush(path: string): { title: string; body: string; link: string } {
  return {
    title: "C'est ouvert",
    body: "Les demandes de devis sont ouvertes sur MENAO.",
    link: sitePath(path),
  };
}
