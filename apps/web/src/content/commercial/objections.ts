import type { GuideBlock } from "../guides/types.ts";

/**
 * Objections courantes (F-464, ADR 0627) : une seule source pour l'outil « Une objection ? », le
 * guide terrain et la consigne de l'IA (Edge Function commercial-copilot). La réponse s'affiche sans
 * appel à l'IA : elle marche sans réseau, devant l'artisan. Dans `proof`, `[libellé](/chemin)` crée
 * un lien.
 */
export type CommercialObjection = {
  key: string;
  /** Ce que dit l'artisan, en quelques mots (bouton). */
  said: string;
  /** À dire, en deux phrases. */
  say: string;
  /** La question qui relance l'échange. */
  ask: string;
  /** Ce qu'on lui montre. */
  proof: string;
  /** S'il refuse toujours les chantiers : le logiciel seul, en second recours (F-515). */
  software?: true;
};

// TODO(legal): promesses sur le nombre de demandes et sur les 72 h : réponses à revoir selon
// l'avocat.
export const COMMERCIAL_OBJECTIONS: readonly CommercialObjection[] = [
  {
    key: "cher",
    said: "C'est trop cher",
    say: "Prenons un exemple : 15 % de commission sur un chantier de 8 000 €, c'est 1 200 €. Ici, c'est 150 € HT par mois, sans commission, et 2 mois gratuits pour juger.",
    ask: "Un chantier moyen, chez vous, c'est autour de combien ?",
    proof: "[Le calcul, avec ses chiffres](/commercial/montrer?onglet=calcul)",
  },
  {
    key: "arnaques",
    said: "Les plateformes, c'est des arnaques",
    say: "Je comprends, beaucoup revendent le même contact. Ici, rien n'est revendu : un abonnement fixe, 3 artisans au plus par demande, et les demandes de vos propres clients n'arrivent qu'à vous.",
    ask: "Qu'est-ce qui s'est mal passé la dernière fois ?",
    proof: "La page [Critères de classement](/criteres-de-classement) : aucune place ne s'achète",
  },
  {
    key: "temps",
    said: "Je n'ai pas le temps",
    say: "C'est justement pour ça que je suis là : on fait l'inscription ensemble, en une dizaine de minutes. Ensuite, un devis se dicte à la voix, sur le chantier.",
    ask: "Je repasse plutôt tôt le matin, ou en fin de journée ?",
    proof:
      "[La démo de 2 minutes](/commercial/montrer?onglet=demo), ou le film « MENAO en 60 secondes »",
  },
  {
    key: "travail",
    said: "J'ai déjà assez de travail",
    say: "Tant mieux. MENAO vous sert alors à choisir : votre zone, vos métiers, et une pause quand vous êtes complet. Le devis, la signature et le paiement servent aussi à vos propres clients.",
    ask: "Et votre planning, il est rempli jusqu'à quand ?",
    proof: "[L'agenda et les devis](/commercial/montrer?onglet=demo) dans l'espace d'exemples",
    software: true,
  },
  {
    key: "rien",
    said: "Et si je ne reçois rien ?",
    say: "Personne ne peut promettre un nombre de demandes, et moi non plus. Pendant les 2 mois d'essai, vous arrêtez sans rien payer ; et si vous en recevez peu, on revoit ensemble votre zone, vos métiers et vos disponibilités.",
    ask: "Vous vous déplacez jusqu'où, à peu près ?",
    proof:
      "Une place réservée à un nouvel artisan : la page [Critères de classement](/criteres-de-classement)",
  },
  {
    key: "engagement",
    said: "Je ne veux pas m'engager",
    say: "Vous commencez par 2 mois d'essai gratuits, et vous pouvez arrêter sans frais pendant l'essai. Ensuite, l'abonnement dure un an, avec un prix fixe : je préfère vous le dire tout de suite.",
    ask: "Qu'est-ce qu'il vous faudrait voir pendant ces 2 mois pour continuer ?",
    proof: "[Les formules](/commercial/montrer?onglet=formules), avec l'engagement écrit",
  },
  {
    key: "clients",
    said: "Mes clients, je les ai déjà",
    say: "Gardez-les, et facilitez-vous la vie avec eux. Avec votre carte de visite MENAO, ils vous envoient leur demande à vous seul ; le devis, la signature, le paiement et le suivi passent par MENAO.",
    ask: "Aujourd'hui, un acompte, vous le recevez comment ?",
    proof:
      "Sa future fiche et sa carte, dans [l'espace d'exemples](/commercial/montrer?onglet=demo)",
  },
  {
    key: "logiciel",
    said: "J'ai déjà un logiciel de devis",
    say: "Vous pouvez le garder. MENAO, c'est d'abord des demandes de chantier près de chez vous ; et le devis, la signature, le paiement et le suivi sont au même endroit.",
    ask: "Avec votre logiciel, le client signe et paie en ligne ?",
    proof: "[Un chantier signé et payé](/commercial/montrer?onglet=demo), dans l'espace d'exemples",
  },
  {
    key: "applis",
    said: "Je ne suis pas à l'aise avec les applis",
    say: "Tout se fait au téléphone, même le devis, à la voix. On installe l'application et on fait l'inscription ensemble, tranquillement.",
    ask: "Vous envoyez déjà des photos de chantier à vos clients avec votre téléphone ?",
    proof: "[L'inscription, pas à pas](/commercial/montrer?onglet=inscription)",
  },
  {
    key: "reflechir",
    said: "Je dois réfléchir",
    say: "C'est normal. Je vous laisse ma carte : votre page d'inscription est dessus, et les 2 premiers mois sont gratuits.",
    ask: "Pour que je vous réponde bien : vous hésitez plutôt sur le prix, le temps, ou l'idée d'une plateforme ?",
    proof: "[Votre carte et son QR code](/commercial/cartes), puis une relance notée dans le suivi",
  },
];

/** Les objections en tableau, pour le guide et la consigne de l'IA. */
export const OBJECTIONS_TABLE: GuideBlock = {
  type: "table",
  caption: "Les objections des artisans, la réponse, la question à poser et la preuve à montrer",
  head: ["Il dit", "On répond", "Puis on demande", "Ce qu'on montre"],
  rows: COMMERCIAL_OBJECTIONS.map((o) => [`« ${o.said} »`, o.say, o.ask, o.proof]),
};
