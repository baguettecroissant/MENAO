import { redirect } from "next/navigation";
import type { AnyRoute } from "@/lib/route";

/**
 * Ancienne adresse de l'échéancier par défaut (F-146). Depuis le lot 116 (F-307, ADR 0499), il se
 * règle dans « Mes réglages de devis › Mes conditions ».
 * TODO(legal) : délai de rétractation hors établissement et paiements avant sa fin (L221-10,
 * L221-25), à faire confirmer par l'avocat (ADR 0301).
 */
export default function PaymentsPage() {
  redirect("/pro/devis/reglages?bloc=conditions" as AnyRoute);
}
