import { SOFTWARE_PATH, normalizePartnerCode } from "@menao/core";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { AnyRoute } from "@/lib/route";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Lien d'un conseiller vers le logiciel seul (F-515), pour l'artisan qui ne veut pas de chantiers.
 * Le code rattache l'inscription ; `direct` passe la question de la commune, déjà réglée de vive voix.
 */
export default async function SoftwareLinkPage({ params }: PageProps<"/p/[code]/logiciel">) {
  const code = normalizePartnerCode((await params).code);
  if (!code) notFound();
  redirect(`${SOFTWARE_PATH}?p=${code}&direct=1` as AnyRoute);
}
