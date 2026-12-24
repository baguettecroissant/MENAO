import type { Metadata } from "next";
import { ProLanding } from "@/components/pro-landing/landing-page";
import { fr } from "@/i18n/fr";

const t = fr.pro.landing;

const title = `${t.metaTitle} — MENAO`;
/** Partage (WhatsApp, réseaux sociaux) : le haut de la page, 1 200 × 630. */
const image = { url: "/images/og/pro.jpg", width: 1200, height: 630, alt: fr.meta.name };

export const metadata: Metadata = {
  title,
  description: t.metaDescription,
  alternates: { canonical: "/pro" },
  openGraph: {
    title,
    description: t.metaDescription,
    url: "/pro",
    type: "website",
    locale: "fr_FR",
    siteName: "MENAO",
    images: [image],
  },
  twitter: { card: "summary_large_image", images: [image.url] },
};

// Formules lues en base (table plans, F-15), page régénérée toutes les heures (spec §4.4).
export const revalidate = 3600;

export default function ProLandingPage() {
  return <ProLanding />;
}
