import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { COMMERCIAL_GUIDE } from "@/content/commercial/guide";
import { fr } from "@/i18n/fr";

const t = fr.commercialSpace.guide;

export async function generateMetadata({
  params,
}: PageProps<"/commercial/guide/[section]">): Promise<Metadata> {
  const { section } = await params;
  const found = COMMERCIAL_GUIDE.find((s) => s.slug === section);
  return { title: `${found?.title ?? t.title} — MENAO`, robots: { index: false } };
}

/**
 * Une rubrique du guide terrain (ADR 0205). Affichée par le navigateur (`GuideSectionScreen`,
 * ADR 0418) : la page refuse seulement une rubrique inconnue ; l'accès est vérifié par la coque.
 */
export default async function CommercialGuideSectionPage({
  params,
}: PageProps<"/commercial/guide/[section]">) {
  const { section } = await params;
  if (!COMMERCIAL_GUIDE.some((s) => s.slug === section)) notFound();
  return null;
}
