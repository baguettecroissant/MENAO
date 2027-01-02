import { buildVCard, partnerLinks } from "@menao/core";
import { fr } from "@/i18n/fr";
import { loadCommercialCard } from "@/lib/commercial/card";
import { CONTACT_PHOTO_JPEG } from "@/lib/commercial/contact-photo";
import { roleTitle } from "@/lib/commercial/role-title";
import { SITE_URL } from "@/lib/site/seo";

/**
 * Contact d'un commercial (F-445, ADR 0608) : ouvert par le téléphone, qui propose de l'enregistrer.
 * Le lien gardé dans la fiche est celui du QR code : une inscription plus tard lui est rattachée.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const card = await loadCommercialCard((await params).code);
  if (!card) return new Response(null, { status: 404 });
  const file = buildVCard({
    firstName: card.firstName,
    lastName: card.lastName,
    organization: "MENAO",
    title: roleTitle(fr.commercialCard, card),
    phone: card.phone,
    email: card.email,
    url: { href: partnerLinks(SITE_URL, card.code).pros, label: fr.commercialCard.contactLink },
    photoJpeg: CONTACT_PHOTO_JPEG,
  });
  return new Response(file, {
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": `inline; filename="${card.code}.vcf"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
