import type { Metadata } from "next";
import { homeData } from "@/components/home-decors/home-data";
import { HomeLanding } from "@/components/home-decors/home-landing";
import { sharedAs } from "@/lib/site/images";

/** Partage (WhatsApp, réseaux sociaux) : le haut de l'accueil, 1 200 × 630. */
export const metadata: Metadata = sharedAs("accueil", "/");
export const revalidate = 3600;

export default async function HomePage() {
  return <HomeLanding {...await homeData()} />;
}
