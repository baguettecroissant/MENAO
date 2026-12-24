import type { Metadata } from "next";
import { LostScene } from "@/components/site-decors/lost/lost-scene";
import { fr } from "@/i18n/fr";

const t = fr.commercialDemo;

export const metadata: Metadata = { title: t.invalidTitle, robots: { index: false } };

/** Lien de démo changé, désactivé ou mal copié (ADR 0344) : la porte murée des pages introuvables. */
export default function CommercialDemoInvalidPage() {
  return <LostScene title={t.invalidTitle} text={t.invalidText} actions={null} alone />;
}
