import { redirect } from "next/navigation";

/** « Ma semaine » et le bilan du lundi sont dans « Résultats » (F-514, ADR 0673). */
export default function CommercialWeekPage() {
  redirect("/commercial/resultats");
}
