// Note technique d'un devis (F-470, ADR 0633) : préparée par la fonction quote-note, avec le jeton de
// la personne. L'assistante la demande dès qu'elle a écrit un devis, et la relit quand on lui en parle.
import { agentEuros } from "../../../packages/core/src/agent-quote.ts";
import {
  noteAsText,
  noteProfit,
  noteShopping,
  parseNoteMoney,
  parseQuoteNote,
} from "../../../packages/core/src/quote-note.ts";
import { env } from "../_shared/env.ts";

export type AskNote = (chantierId: string) => Promise<Record<string, unknown> | null>;

export const noteDesk =
  (token: string): AskNote =>
  async (chantierId) => {
    try {
      const response = await fetch(`${env("SUPABASE_URL")}/functions/v1/quote-note`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: env("SUPABASE_ANON_KEY"),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ chantierId, action: "lire" }),
        signal: AbortSignal.timeout(20_000),
      });
      return (await response.json()) as Record<string, unknown>;
    } catch (error) {
      // La note attendra l'ouverture de son écran.
      console.error("artisan-agent : note", error instanceof Error ? error.name : "?");
      return null;
    }
  };

/** Ce que l'assistante en lit : la note en texte, et les achats en euros pour qui voit l'argent. */
export function noteRead(answer: Record<string, unknown> | null): string {
  if (!answer || answer.status === "error" || answer.status === "busy") {
    return "Note illisible pour le moment : propose de l'ouvrir.";
  }
  if (answer.status === "sans_devis") {
    return "Pas de note technique : ce chantier n'a pas encore de devis (ou, pour l'équipe, pas de devis signé).";
  }
  const note = parseQuoteNote(answer.note);
  if (!note) {
    return answer.status === "echec"
      ? "La note n'a pas pu être préparée : il peut relancer depuis son écran."
      : "La note se prépare en ce moment, environ une minute. Dis-le et propose de l'ouvrir.";
  }
  const money = parseNoteMoney(answer.money);
  const profit = noteProfit(money, note);
  const groups = money ? noteShopping(note, money) : [];
  const total = groups.reduce((sum, g) => sum + (g.totalCents ?? 0), 0);
  const priceless = groups.flatMap((g) => g.items).filter((i) => i.totalCents === null).length;
  return [
    answer.status === "prete"
      ? null
      : "Le devis vient de changer : cette note se met à jour, ses chiffres peuvent bouger.",
    noteAsText(note),
    money
      ? `Pour lui seul. Achats : ${agentEuros(total)} HT${priceless ? `, sans compter ${priceless} fournitures dont le prix n'est pas connu` : ""}.${profit ? ` Le devis lui laisse ${agentEuros(profit.leftCents)} HT une fois payés les achats et les heures.` : ""}`
      : null,
  ]
    .filter(Boolean)
    .join("\n\n");
}
