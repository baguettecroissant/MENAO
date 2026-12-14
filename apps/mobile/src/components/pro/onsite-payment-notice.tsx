import { onsitePaymentWaitUntil, parisToday } from "@menao/core";
import { fr } from "@/i18n/fr";
import { supabase } from "@/lib/supabase";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";

/** Devis signé sur place encore dans les 7 jours (L221-10, ADR 0484) : date de fin, sinon null. */
async function loadOnsitePaymentUntil(chantierId: string): Promise<string | null> {
  const { data } = await supabase
    .from("signature_requests")
    .select("consents, quotes!inner(chantier_id, signed_at)")
    .eq("quotes.chantier_id", chantierId)
    .eq("status", "signee")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const consents = data?.consents as { par?: string; hors_etablissement?: boolean } | null;
  const signedAt = (data?.quotes as { signed_at: string | null } | null)?.signed_at;
  if (consents?.par !== "sur_place" || consents.hors_etablissement !== true || !signedAt) {
    return null;
  }
  return onsitePaymentWaitUntil(signedAt, parisToday());
}

/** Fin du délai de 7 jours (AAAA-MM-JJ) tant qu'il court, sinon null ou undefined (chargement). */
export function useOnsitePaymentUntil(chantierId: string): string | null | undefined {
  const [until] = useFocusData(
    () => loadOnsitePaymentUntil(chantierId),
    undefined,
    `paiement-sur-place-${chantierId}`,
  );
  return until;
}

/**
 * Avertissement du délai de 7 jours sans paiement après une signature sur place (lot 111 D),
 * comme sur le site : aucun blocage. TODO(legal) : L221-10.
 */
export function OnsitePaymentNotice({ chantierId }: { chantierId: string }) {
  const until = useOnsitePaymentUntil(chantierId);
  if (!until) return null;
  const [y, m, d] = until.split("-").map(Number);
  const date = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1)));
  return <Notice tone="info">{fr.proOnsiteSignature.paymentWait(date)}</Notice>;
}
