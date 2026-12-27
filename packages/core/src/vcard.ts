import { escapeText, serialize } from "./content-lines";

/** Contact à enregistrer dans le téléphone (F-445). */
export type VCardContact = {
  firstName: string;
  lastName: string;
  organization: string;
  title: string;
  /** Numéro au format international (E.164). */
  phone?: string | null;
  email?: string | null;
  /** Lien gardé dans la fiche, avec son intitulé. */
  url?: { href: string; label: string } | null;
  /** Image JPEG de la fiche, en base64. */
  photoJpeg?: string | null;
};

/**
 * Fichier .vcf (vCard 3.0, RFC 2426), la version lue par les contacts de l'iPhone comme d'Android.
 */
export function buildVCard(contact: VCardContact): string {
  const { firstName, lastName, phone, email, url, photoJpeg } = contact;
  return serialize([
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${escapeText(lastName)};${escapeText(firstName)};;;`,
    `FN:${escapeText([firstName, lastName].filter(Boolean).join(" "))}`,
    `ORG:${escapeText(contact.organization)}`,
    `TITLE:${escapeText(contact.title)}`,
    ...(phone ? [`TEL;TYPE=CELL,VOICE:${phone}`] : []),
    ...(email ? [`EMAIL;TYPE=INTERNET,WORK:${escapeText(email)}`] : []),
    // Intitulé du lien : lu par l'iPhone, ignoré par les autres.
    ...(url ? [`item1.URL:${url.href}`, `item1.X-ABLabel:${escapeText(url.label)}`] : []),
    ...(photoJpeg ? [`PHOTO;ENCODING=b;TYPE=JPEG:${photoJpeg}`] : []),
    "END:VCARD",
  ]);
}
