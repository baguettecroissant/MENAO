import type { Metadata } from "next";

/**
 * Photos d'illustration générées par IA, personnes fictives (voir docs/images/photos-generees.md),
 * à remplacer par de vraies photos avec apps/web/scripts/photos-reelles.mjs (docs/images/photos-reelles.md).
 * WebP précompressés servis depuis public/images, sans optimisation Vercel. Un métier sans
 * photo conserve son visuel de remplacement aux couleurs MENAO.
 */
export const HERO_IMAGE: string | null = "/images/accueil-bandeau.webp";

/**
 * Versions réduites (même cadrage) générées par photos-reelles.mjs : le navigateur choisit selon
 * la taille d'affichage (srcset), pour alléger les petits écrans et les vignettes (ADR 0103).
 */
export const HERO_SRCSET = HERO_IMAGE
  ? `${HERO_IMAGE.replace(/\.webp$/, "-960.webp")} 960w, ${HERO_IMAGE} 1536w`
  : undefined;

export function tradeSrcSet(code: string): string | undefined {
  const image = TRADE_IMAGES[code];
  return image ? `${image.replace(/\.webp$/, "-400.webp")} 400w, ${image} 800w` : undefined;
}

export const TRADE_IMAGES: Partial<Record<string, string>> = {
  electricien: "/images/metiers/electricien.webp",
  plombier: "/images/metiers/plombier.webp",
  climaticien: "/images/metiers/climaticien.webp",
  macon: "/images/metiers/macon.webp",
  peintre: "/images/metiers/peintre.webp",
  plaquiste: "/images/metiers/plaquiste.webp",
  carreleur: "/images/metiers/carreleur.webp",
  menuisier: "/images/metiers/menuisier.webp",
  couvreur: "/images/metiers/couvreur.webp",
  etancheur: "/images/metiers/etancheur.webp",
  facadier: "/images/metiers/facadier.webp",
  serrurier: "/images/metiers/serrurier.webp",
  terrassier: "/images/metiers/terrassier.webp",
  paysagiste: "/images/metiers/paysagiste.webp",
};

/** Image prête d'un métier, au choix de l'artisan (F-471) : « plombier-3 », 800 × 500. */
export const tradeChoiceSrc = (choice: string) => `/images/metiers/choix/${choice}.jpg`;

/** Cartes de partage des pages (ADR 0541) : le décor et le titre de la page, 1 200 × 630. */
export type ShareCard =
  | "a-propos"
  | "accueil"
  | "acompte"
  | "connexion"
  | "conseiller"
  | "contact"
  | "devis"
  | "facturation"
  | "faq"
  | "faq-pro"
  | "fonctionnement"
  | "formules"
  | "garanties"
  | "guides"
  | "inscription"
  | "menao"
  | "metiers"
  | "partenaires"
  | "pro"
  | "recherche"
  | "secretaire"
  | "villes";

const shareCard = (file: string) => ({
  url: `/images/og/${file}.jpg`,
  width: 1200,
  height: 630,
  alt: "MENAO",
});

/**
 * Image de partage d'un métier (ADR 0094, 0541) : sa maison, côté particulier (« Plombier dans les
 * Alpes-Maritimes ») ou côté artisan (« des chantiers près de chez vous »). Sans métier connu, la
 * carte générale. Fichiers statiques dans public/images/og.
 */
export function shareImage(tradeCode?: string, side: "client" | "pro" = "client") {
  if (!tradeCode || !TRADE_IMAGES[tradeCode]) return shareCard(side === "pro" ? "pro" : "menao");
  return shareCard(side === "pro" ? `pro-${tradeCode}` : tradeCode);
}

/**
 * Aperçu d'un lien partagé (WhatsApp, SMS, réseaux sociaux) : la carte de la page. Le titre et la
 * description ne sont pas répétés ici : ceux de la page sont repris, à placer dans ses métadonnées.
 */
export function sharedAs(card: ShareCard, path?: string): Pick<Metadata, "openGraph" | "twitter"> {
  const image = shareCard(card);
  return {
    openGraph: {
      type: "website",
      locale: "fr_FR",
      siteName: "MENAO",
      images: [image],
      ...(path ? { url: path } : {}),
    },
    twitter: { card: "summary_large_image", images: [image.url] },
  };
}

/** Couverture d'un guide (ADR 0149) : WebP 1 536 × 1 024 et versions réduites, même cadrage. */
export function guideCover(slug: string) {
  const src = `/images/guides/${slug}.webp`;
  const size = (w: number) => src.replace(/\.webp$/, `-${w}.webp`);
  return {
    src,
    srcSet: `${size(640)} 640w, ${size(960)} 960w, ${src} 1536w`,
    width: 1536,
    height: 1024,
  };
}

/** Image de partage d'un guide (1200 × 630), recadrée dans sa couverture. */
export function guideShareImage(slug: string, alt: string) {
  return { url: `/images/og/guides/${slug}.jpg`, width: 1200, height: 630, alt };
}
