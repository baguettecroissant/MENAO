import type { Metadata } from "next";
import { EdgeBands } from "@/components/auth/edge-bands";
import { NotFoundView } from "@/components/site/not-found-view";
import { fr } from "@/i18n/fr";

export const metadata: Metadata = { title: `${fr.notFound.title} — MENAO` };

/** Page introuvable pour toute autre adresse : logo vers l'accueil, puis la page MENAO. */
export default function NotFound() {
  return (
    <>
      <NotFoundView alone />
      <EdgeBands />
    </>
  );
}
