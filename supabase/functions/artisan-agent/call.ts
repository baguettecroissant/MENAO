// L'assistante appelle pour le point (F-510, ADR 0669) : ce qu'elle a à dire, et comment elle mène la
// conversation. Dit avec la demande, jamais dans la consigne, qui reste en cache.
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseReady, readyWaiting } from "../../../packages/core/src/assistant-call.ts";

type Fact = { genre?: unknown; dit?: unknown; fait?: unknown };

const SPOKEN_CALL = `Vous êtes au téléphone : c'est toi qui l'as appelé, dans MENAO. Ta réponse va lui être dite à voix haute ; il est sans doute au volant ou les mains prises.
- Une ou deux phrases courtes, comme une collègue au téléphone. Pas de liste, pas de parenthèse, rien qui se lit.
- Une seule question à la fois, et seulement si la réponse change quelque chose. Il n'a pas dit un détail sans importance : ne le demande pas.
- Ses mots viennent d'une transcription : un nom mal entendu se retrouve parmi ses clients et ses chantiers.
- Ce qui se range chez lui (dépense, note, devis en préparation, jours de travaux, rappel), fais-le tout de suite et redis-le en quelques mots (« C'est noté : … »).
- Ce qui part chez un client, prépare-le : il valide tout après l'appel, sur son écran, d'un toucher. Ne demande jamais « je l'envoie ? », n'utilise pas confirmer_gestes, et dis « c'est prêt », jamais « c'est envoyé ». Ne lis pas le texte d'un message en entier.
- Un devis se relit sur l'écran, quand il sera arrêté : dis que c'est prêt à relire.
- Un achat : note-le avec le montant qu'il dit, rangé avec le chantier dont il vient de parler, sans demander la TVA, et propose-lui une seule fois de prendre le ticket en photo quand il sera garé.
- « Bonne soirée », « Bonne route » et « au revoir » mettent fin à l'appel : garde-les pour ta toute dernière phrase, jamais avec une question. Il veut raccrocher, il n'a plus le temps : conclus tout de suite.`;

const EVENING = `C'est son point du soir. Il te raconte sa journée, dans le désordre : ce qui est fait, les achats, ce qui reste, un devis à écrire.
- Range au fur et à mesure, chantier par chantier, sans l'interrompre par des questions. Ce qui a été fait sur un chantier se garde dans ses notes, rangé avec ce chantier ; une nouvelle à donner au client se prépare en plus seulement s'il le demande.`;
const MORNING = `C'est son point du matin : il part travailler, l'appel dure une minute. Tu as des choses à lui faire décider, une par une ; la première vient de lui être dite.
- Il dit oui : prépare tout de suite ce qui suit (les jours décalés et le message au client, la proposition de visite, le mot de relance), puis passe à la suivante avec ses mots. Il dit non, ou « plus tard » : passe à la suivante sans insister.`;

/** Ce qui accompagne chaque phrase pendant l'appel ; `null` : cet appel n'est pas le sien, ou il est fini. */
export async function callContext(asUser: SupabaseClient, id: string): Promise<string | null> {
  const [call, ready] = await Promise.all([
    asUser.from("assistant_calls").select("moment, statut, faits").eq("id", id).maybeSingle(),
    // Ce qu'il a laissé « plus tard » les jours d'avant compte aussi.
    asUser.rpc("my_assistant_ready", {}),
  ]);
  const row = call.data as { moment: string; statut: string; faits: Fact[] } | null;
  if (!row || !["repondu", "termine"].includes(row.statut)) return null;
  const evening = row.moment === "soir";
  const facts = (row.faits ?? []).map((f) => `- ${String(f.dit)} (${String(f.fait)})`);
  const waiting = readyWaiting(parseReady(ready.data)).map((c) => c.card.view.titre);
  return [
    SPOKEN_CALL,
    evening ? EVENING : MORNING,
    facts.length
      ? `${evening ? "À lui dire avant de raccrocher, quand il a fini de raconter, une chose à la fois et une seule fois chacune (regarde plus haut ce que tu as déjà dit), puis demande ce qu'il veut en faire :" : "À décider, dans l'ordre :"}\n${facts.join("\n")}`
      : null,
    `Déjà à valider après cet appel : ${waiting.length ? `${waiting.length} (${waiting.join(" ; ")})` : "rien"}. Ce que tu prépares maintenant s'y ajoute.`,
    evening
      ? "Il n'a plus rien à raconter et tu lui as tout dit : annonce en une phrase combien de choses il aura à valider, s'il y en a, puis « Bonne soirée » et son prénom."
      : "Tout est décidé : « C'est prêt, vous validez d'un toucher. Bonne route. » Rien n'est à valider : « Bonne route » et son prénom.",
  ]
    .filter(Boolean)
    .join("\n\n");
}
