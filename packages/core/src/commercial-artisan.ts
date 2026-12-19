/**
 * Fiche artisan et recherche de l'espace commercial (F-325, ADR 0511) : le conseil « le bon moment
 * pour l'appeler » et le surlignage des mots trouvés. Les repères d'activité viennent de la base
 * (`commercial_artisan`), jamais de chiffres détaillés.
 */

export type ArtisanAttention =
  "bloque" | "verification" | "invisible" | "impaye" | "fin_essai" | "calme";

export type ArtisanActivity = {
  demandes: "aucune" | "quelques" | "regulieres";
  reponses: "a_jour" | "en_attente" | null;
  devis: "ce_mois" | "avant" | "jamais";
  last_seen: string | null;
};

export type ArtisanCallTip =
  | "bloque"
  | "verification"
  | "invisible"
  | "impaye"
  | "fin_essai_en_attente"
  | "fin_essai"
  | "en_attente"
  | "calme"
  | "premier_devis"
  | "abonne"
  | "essai";

/** Le conseil affiché en haut de la fiche : la raison la plus utile d'appeler, dans l'ordre. */
export function artisanCallTip(input: {
  status: string;
  attention: ArtisanAttention | null;
  activity: ArtisanActivity;
  subscriptionStatus: string | null;
}): ArtisanCallTip | null {
  const { status, attention, activity } = input;
  if (status === "refuse" || status === "radie" || status === "suspendu") return null;
  if (attention === "bloque" || attention === "verification" || attention === "invisible") {
    return attention;
  }
  if (attention === "impaye") return "impaye";
  if (attention === "fin_essai") {
    return activity.reponses === "en_attente" ? "fin_essai_en_attente" : "fin_essai";
  }
  if (activity.reponses === "en_attente") return "en_attente";
  if (attention === "calme") return "calme";
  if (input.subscriptionStatus === "active") return "abonne";
  if (activity.devis === "jamais") return "premier_devis";
  return "essai";
}

const FROM = "ÀÁÂÃÄÅàáâãäåÇçÈÉÊËèéêëÌÍÎÏìíîïÑñÒÓÔÕÖòóôõöÙÚÛÜùúûüÝýÿŒœÆæ’'-";
const TO = "AAAAAAaaaaaaCcEEEEeeeeIIIIiiiiNnOOOOOoooooUUUUuuuuYyyOoAa   ";

/** Même repli que `app.search_fold` : un caractère pour un caractère, positions gardées. */
export function foldSearch(value: string): string {
  let out = "";
  for (const ch of value) {
    const i = FROM.indexOf(ch);
    out += i >= 0 ? TO[i] : ch;
  }
  return out.toLowerCase();
}

/** Découpe un texte en morceaux, ceux qui contiennent un mot cherché (2 lettres au moins) marqués. */
export function searchMarks(text: string, query: string): { text: string; mark: boolean }[] {
  const folded = foldSearch(text);
  const words = foldSearch(query)
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  const marked = new Array<boolean>(text.length).fill(false);
  for (const word of words) {
    let at = folded.indexOf(word);
    while (at >= 0) {
      for (let i = at; i < at + word.length; i++) marked[i] = true;
      at = folded.indexOf(word, at + 1);
    }
  }
  const parts: { text: string; mark: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = parts.at(-1);
    if (last && last.mark === marked[i]) last.text += text[i];
    else parts.push({ text: text[i] ?? "", mark: marked[i] ?? false });
  }
  return parts.length ? parts : [{ text, mark: false }];
}
