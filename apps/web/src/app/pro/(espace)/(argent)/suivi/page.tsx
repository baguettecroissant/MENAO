import { redirect } from "next/navigation";

/**
 * L'ancien onglet « Suivi » d'Argent (F-87, ADR 0237) : son contenu est dans la Vue d'ensemble
 * depuis le lot 104 (ADR 0447). Adresse gardée pour les liens déjà envoyés.
 */
export default function MoneyOverviewPage() {
  redirect("/pro/argent");
}
