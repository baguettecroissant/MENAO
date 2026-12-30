import { agentRefusal, type ReviewPoint } from "@menao/core";
import { fr } from "@/i18n/fr";
import { createClient } from "@/lib/supabase/client";
import { PRO_KEY } from "./agenda-queries";

/** Relecture du devis par l'assistante (F-483) : ce qui est enregistré, et une nouvelle lecture. */
export type QuoteReview = {
  quoteId: string;
  /** Lignes relues ; `null` : pas encore relu. */
  empreinte: string | null;
  points: ReviewPoint[];
  /** Points laissés tels quels. */
  laisses: string[];
};

export const reviewKey = (chantierId: string) => [...PRO_KEY, "relecture", chantierId] as const;

const isPoint = (p: unknown): p is ReviewPoint => {
  const { key, titre, detail } = (p ?? {}) as Partial<ReviewPoint>;
  return typeof key === "string" && typeof titre === "string" && typeof detail === "string";
};

/** `null` : devis pas encore enregistré, ou relecture pas en service. */
export async function loadQuoteReview(chantierId: string): Promise<QuoteReview | null> {
  const { data, error } = await createClient()
    .from("quotes")
    .select("id, quote_reviews(empreinte, points, laisses)")
    .eq("chantier_id", chantierId)
    .eq("status", "brouillon")
    .maybeSingle();
  if (error || !data) return null;
  const read = data.quote_reviews;
  return {
    quoteId: data.id,
    // « - » : un point a été laissé avant toute lecture du modèle.
    empreinte: read && read.empreinte !== "-" ? read.empreinte : null,
    points: Array.isArray(read?.points) ? (read.points as unknown[]).filter(isPoint) : [],
    laisses: read?.laisses ?? [],
  };
}

/** Nouvelle lecture, à la demande : vrai si elle a abouti. */
export async function readQuoteAgain(quoteId: string): Promise<boolean> {
  const { data } = await createClient().functions.invoke<{ status: string }>("artisan-prepare", {
    body: { quoteId },
  });
  return data?.status === "ok";
}

/** « Laisser » : ce point ne revient pas. */
export async function leaveQuotePoint(quoteId: string, key: string): Promise<void> {
  await createClient().rpc("leave_quote_point", { p_quote_id: quoteId, p_key: key });
}

/** Question au client, avec le temps d'annuler. */
export async function askClient(
  chantierId: string,
  text: string,
): Promise<{ id: string; at: string } | { error: string }> {
  const { data, error } = await createClient().rpc("assistant_write_client", {
    p_chantier_id: chantierId,
    p_text: text,
  });
  if (error) return { error: agentRefusal(error) ?? fr.pro.agent.board.failed };
  const { id, le } = data as { id: string; le: string };
  return { id, at: le };
}
