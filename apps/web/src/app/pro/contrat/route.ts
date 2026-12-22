import { fr } from "@/i18n/fr";
import { createClient } from "@/lib/supabase/server";

/**
 * Contrat d'abonnement de l'artisan connecté, en PDF (F-337, ADR 0520) : aperçu avant signature,
 * contrat signé ensuite (`?signe=1` : lui seul). Le fichier vient de la fonction
 * subscription-contract, qui vérifie l'accès.
 */
export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  // Pas de rôle exigé ici : le contrat se signe avant la validation du dossier.
  if (!auth) return new Response(null, { status: 403 });
  const { data, error } = await supabase.functions.invoke<Blob>("subscription-contract", {
    method: "POST",
    body: { action: "pdf", signe: new URL(request.url).searchParams.get("signe") === "1" },
  });
  if (error || !(data instanceof Blob)) return new Response(null, { status: 404 });
  return new Response(data, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${fr.pro.onboarding.plans.contract.filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
