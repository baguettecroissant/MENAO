import { redirect } from "next/navigation";
import { EXAMPLES_BASE } from "@/lib/artisan/examples";

/** Ancien « Suivi » d'exemple (ADR 0364) : l'onglet n'existe plus depuis le lot 104 (ADR 0447). */
export default function ExampleMoneyOverviewPage() {
  redirect(`${EXAMPLES_BASE}/devis`);
}
