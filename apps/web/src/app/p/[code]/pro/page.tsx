import { normalizePartnerCode } from "@menao/core";
import type { Metadata, Viewport } from "next";
import { notFound, redirect } from "next/navigation";
import { CommercialCardPage } from "@/components/commercial-card/commercial-card-page";
import { fr } from "@/i18n/fr";
import { loadCommercialCard } from "@/lib/commercial/card";

const t = fr.commercialCard;

// Lue à chaque visite : un téléphone corrigé ou un commercial suspendu compte tout de suite, et les
// codes des partenaires et des parrains restent de simples redirections (ADR 0608).
export const dynamic = "force-dynamic";

export const viewport: Viewport = { themeColor: "#e5d2b2" };

/** Base injoignable : pas de page profil, mais l'inscription reste ouverte. */
const load = (code: string) => loadCommercialCard(code).catch(() => null);

export async function generateMetadata({ params }: PageProps<"/p/[code]/pro">): Promise<Metadata> {
  const card = await load((await params).code);
  return {
    ...(card && {
      title: t.metaTitle(card.nom),
      description: (card.direction
        ? t.metaDescriptionDirection
        : card.employee
          ? t.metaDescriptionEmployee
          : t.metaDescription)(card.nom),
    }),
    // Coordonnées d'une personne : jamais dans les moteurs de recherche.
    robots: { index: false, follow: false },
  };
}

/**
 * Arrivée des QR codes et liens d'inscription (/p/<code>/pro) : page profil du commercial (F-445),
 * ou page d'atterrissage des campagnes (ADR 0266) pour un partenaire ou un parrain. Le code suit
 * l'adresse jusqu'à l'inscription dans les deux cas (ADR 0136).
 */
export default async function ProLinkPage({ params }: PageProps<"/p/[code]/pro">) {
  const code = normalizePartnerCode((await params).code);
  if (!code) notFound();
  const card = await load(code);
  if (!card) redirect(`/pro/rejoindre?p=${code}`);
  return <CommercialCardPage card={card} />;
}
