import type { Metadata } from "next";
import { fr } from "@/i18n/fr";

const t = fr.commercialSpace.guide;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

/**
 * Guide terrain des commerciaux (F-65, ADR 0205). Affiché par le navigateur (`GuideScreen`,
 * ADR 0418) : rien à lire, l'accès est vérifié par la coque de l'espace.
 */
export default function CommercialGuidePage() {
  return null;
}
