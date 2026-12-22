// Contrat d'abonnement de l'artisan (F-337, ADR 0520) : signature terminée chez le prestataire.
// Contrat signé et preuve téléchargés aussitôt (liens temporaires), conservés dans le bucket privé
// subscription-contracts, puis contrat marqué signé. Appelé par signature-webhook, et par la page du
// contrat au retour de la signature si l'événement tarde. Rejouable.
import type { SupabaseClient } from "@supabase/supabase-js";
import { docuseal } from "./docuseal.ts";

export const CONTRACT_BUCKET = "subscription-contracts";

async function keep(admin: SupabaseClient, path: string, url: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`téléchargement : HTTP ${response.status}`);
  const { error } = await admin.storage
    .from(CONTRACT_BUCKET)
    .upload(path, new Uint8Array(await response.arrayBuffer()), {
      contentType: "application/pdf",
      upsert: true,
    });
  if (error) throw new Error(`conservation : ${error.message}`);
}

/** Vrai une fois le contrat signé et conservé ; faux si l'artisan n'a pas encore signé. */
export async function completeContractSignature(
  admin: SupabaseClient,
  contract: { id: string; artisan_id: string; external_submission_id: string | null },
): Promise<boolean> {
  const signed = await docuseal.getCompletedSignature(contract.external_submission_id ?? "");
  if (!signed.completedAt) return false;
  if (!signed.documentUrl) throw new Error("document signé absent");
  const folder = `${contract.artisan_id}/${contract.id}`;
  const signedPath = `${folder}/contrat-signe.pdf`;
  const proofPath = signed.auditLogUrl ? `${folder}/preuve-signature.pdf` : null;
  await keep(admin, signedPath, signed.documentUrl);
  if (proofPath && signed.auditLogUrl) await keep(admin, proofPath, signed.auditLogUrl);
  const { data: outcome, error } = await admin.rpc("record_subscription_contract_signature", {
    p_contract_id: contract.id,
    p_signed_at: signed.completedAt,
    p_signed_pdf_path: signedPath,
    p_proof_path: proofPath,
  });
  if (error) throw new Error(error.message);
  return outcome === "signe" || outcome === "deja_signe";
}
