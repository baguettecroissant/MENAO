import { fr } from "@/i18n/fr";
import type { InboxItem } from "./pro-requests";

/** Ce qu'une demande dit en une ligne dans « À faire maintenant », et son délai. */
export type RequestFact = { createdAt: string; expiresAt: string; detail: string };

/** « Élise, Nice · moins de 1 000 € », par demande. */
export function requestFacts(
  inbox: readonly Pick<
    InboxItem,
    "request_id" | "created_at" | "expires_at" | "client_first_name" | "ville_nom" | "budget"
  >[],
): Record<string, RequestFact> {
  return Object.fromEntries(
    inbox.map((r) => [
      r.request_id,
      {
        createdAt: r.created_at,
        expiresAt: r.expires_at,
        detail: [
          [r.client_first_name, r.ville_nom].filter(Boolean).join(", "),
          r.budget && fr.proRequests.size.budgets[r.budget],
        ]
          .filter(Boolean)
          .join(" · "),
      },
    ]),
  );
}
