import { redirect } from "next/navigation";
import { LegacyProfileRedirect } from "./legacy-redirect";

/**
 * L'ancien « Mon profil » (ADR 0131), remplacé au lot 104 (ADR 0447) : l'entreprise dans « Mon
 * entreprise », le partage et le parrainage dans Ma vitrine › « Partager ». Adresse gardée pour
 * les liens déjà envoyés ; `#parrainage` est lu par le navigateur.
 */
export default async function MyProfilePage({ searchParams }: PageProps<"/pro/mon-profil">) {
  const { onglet } = await searchParams;
  if (onglet === "parrainage") redirect("/pro/partager?onglet=parrainage");
  return <LegacyProfileRedirect />;
}
