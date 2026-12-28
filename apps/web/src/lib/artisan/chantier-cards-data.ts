/**
 * Compléments de la liste des chantiers (lot 102, F-246, ADR 0444) : dernière photo de chaque
 * chantier (bucket privé chantier-photos, URL signées d'une heure) et, pour qui voit l'argent, ce
 * qui est payé sur le devis signé et la date d'envoi du devis en attente (F-454). Lecture dans le
 * navigateur, après la liste (les lignes s'affichent d'abord avec les outils du métier).
 */
import { paymentProgress } from "@menao/core";
import type { AgendaActivity, AgendaClient } from "./agenda-data";
import { PRO_KEY } from "./agenda-queries";

export type ChantierCardsData = {
  /** Chantier → photo signée. */
  photos: Record<string, string>;
  /** Chantier → payé et total TTC du devis signé (centimes) ; vide sans droit sur l'argent. */
  money: Record<string, { paidCents: number; totalCents: number }>;
  /** Chantier → envoi du devis qui attend la signature ; vide sans droit sur l'argent. */
  sentAt: Record<string, string>;
};

export const NO_CHANTIER_CARDS: ChantierCardsData = { photos: {}, money: {}, sentAt: {} };

export const chantierCardsKey = (artisanId: string, money: boolean) =>
  [...PRO_KEY, "chantiers-cartes", artisanId, money] as const;

export async function fetchChantierCards(
  supabase: AgendaClient,
  activity: AgendaActivity,
  money: boolean,
): Promise<ChantierCardsData> {
  const paths = [
    ...new Set(activity.chantiers.flatMap((c) => (c.photo_path ? [c.photo_path] : []))),
  ];
  const [signed, payments, quotes, amendments] = await Promise.all([
    paths.length ? supabase.storage.from("chantier-photos").createSignedUrls(paths, 3600) : null,
    money ? supabase.from("payments").select("quote_id, status, amount_cents") : null,
    money ? supabase.rpc("artisan_quotes") : null,
    // Avenants signés (F-297) : comptés dans le total du chantier.
    money
      ? supabase.from("quote_amendments").select("quote_id, total_ttc_cents").eq("status", "signe")
      : null,
  ]);
  const byPath = new Map(
    (signed?.data ?? []).flatMap((s) =>
      s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [],
    ),
  );
  const photos: Record<string, string> = {};
  for (const c of activity.chantiers) {
    const url = c.photo_path ? byPath.get(c.photo_path) : undefined;
    if (url) photos[c.chantier_id] = url;
  }
  // Devis signé (et avenants signés) de chaque chantier et paiements reçus dessus
  // (paymentProgress, @menao/core).
  const result: ChantierCardsData["money"] = {};
  const sentAt: ChantierCardsData["sentAt"] = {};
  for (const q of quotes?.data ?? []) {
    if (q.status === "envoye" && q.sent_at) sentAt[q.chantier_id] = q.sent_at;
    if (q.status !== "signe") continue;
    const totalCents = (amendments?.data ?? [])
      .filter((a) => a.quote_id === q.quote_id)
      .reduce((sum, a) => sum + a.total_ttc_cents, q.total_ttc_cents);
    const { paidCents } = paymentProgress(
      totalCents,
      (payments?.data ?? [])
        .filter((p) => p.quote_id === q.quote_id)
        .map((p) => ({ status: p.status, amountCents: p.amount_cents })),
    );
    result[q.chantier_id] = { paidCents, totalCents };
  }
  return { photos, money: result, sentAt };
}
