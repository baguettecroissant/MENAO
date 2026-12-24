import type { Metadata } from "next";
import { homeData } from "@/components/home-decors/home-data";
import { HomeLanding } from "@/components/home-decors/home-landing";
import { fr } from "@/i18n/fr";

/** Partage (WhatsApp, réseaux sociaux) : le haut de l'accueil, 1 200 × 630. */
const image = { url: "/images/og/accueil.jpg", width: 1200, height: 630, alt: fr.meta.name };

export const metadata: Metadata = {
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: fr.meta.name,
    title: fr.meta.title,
    description: fr.meta.description,
    url: "/",
    images: [image],
  },
  twitter: { card: "summary_large_image", images: [image.url] },
};
export const revalidate = 3600;

export default async function HomePage() {
  return <HomeLanding {...await homeData()} />;
}
