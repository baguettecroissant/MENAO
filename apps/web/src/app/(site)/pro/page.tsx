import type { Metadata } from "next";
import { ProLanding } from "@/components/pro-landing/landing-page";
import { fr } from "@/i18n/fr";
import { sharedAs } from "@/lib/site/images";

const t = fr.pro.landing;

const title = `${t.metaTitle} — MENAO`;
export const metadata: Metadata = {
  title,
  description: t.metaDescription,
  alternates: { canonical: "/pro" },
  ...sharedAs("pro", "/pro"),
};

// Formules lues en base (table plans, F-15), page régénérée toutes les heures (spec §4.4).
export const revalidate = 3600;

export default function ProLandingPage() {
  return <ProLanding />;
}
