import { redirect } from "next/navigation";
import { EXAMPLES_BASE } from "@/lib/artisan/examples";

/** Ancien « Mon profil » d'exemple : « Mon entreprise » depuis le lot 104 (ADR 0447). */
export default function ExampleProfileHubPage() {
  redirect(`${EXAMPLES_BASE}/entreprise`);
}
