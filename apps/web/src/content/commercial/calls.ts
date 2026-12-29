import type { GuideBlock } from "../guides/types.ts";

/**
 * Les 6 appels types (F-464, ADR 0627) : une seule source pour l'écran suivi pendant l'appel, le
 * guide terrain et la consigne de l'IA. `{…}` : à remplacer par le commercial ; `{votre prénom}`
 * est rempli tout seul à l'écran.
 */
export type CallStep = {
  title: string;
  /** À dire, mot pour mot ou presque. */
  say?: string;
  /** Questions à poser ou cas possibles, l'un après l'autre. */
  items?: readonly string[];
  /** Ce qu'il faut faire ou savoir. */
  note?: string;
};

export type CommercialCall = {
  /** Ancre : /commercial/guide/scripts#<id>. */
  id: string;
  /** Nom court (choix de l'appel). */
  short: string;
  title: string;
  /** Quand passer cet appel. */
  when: string;
  steps: readonly CallStep[];
};

// TODO(legal): prospection téléphonique entre professionnels (micro-entrepreneurs, numéros
// d'appel) : trames à revoir selon la réponse de l'avocat.
export const COMMERCIAL_CALLS: readonly CommercialCall[] = [
  {
    id: "appel-prospection",
    short: "Prospection",
    title: "L'appel de prospection",
    when: "Un artisan que personne n'a encore contacté. Regardez d'abord sa vignette dans Terrain : si un collègue le suit, laissez-le-lui.",
    steps: [
      {
        title: "Se présenter",
        say: "Bonjour, {prénom} {nom} ? Je suis {votre prénom}, de MENAO, une plateforme pour les artisans qui ouvre d'abord dans le 06. Je vous prends deux minutes, c'est un bon moment ?",
        note: "Ce n'est pas le moment ? « Quand puis-je vous rappeler ? » Notez l'heure dans le suivi.",
      },
      {
        title: "Poser trois questions",
        items: [
          "« Vous êtes bien {métier} à {commune} ? Vous intervenez jusqu'où, à peu près ? »",
          "« En ce moment, votre carnet est plutôt plein, ou vous prendriez des chantiers en plus ? »",
          "« Vos devis, vous les faites comment aujourd'hui ? »",
        ],
      },
      {
        title: "Présenter MENAO",
        say: "Dès l'ouverture, prévue le 1er avril, MENAO envoie aux artisans du 06 des demandes de chantier près de chez eux. Ce n'est pas un site qui revend des contacts : 3 artisans au plus par demande, un abonnement fixe, aucune commission sur vos chantiers. Et vous avez l'outil pour faire le devis à la voix, le faire signer et être payé directement sur votre compte. Les 2 premiers mois sont gratuits.",
      },
      {
        title: "Proposer une suite",
        say: "Le plus simple : je vous envoie un lien par SMS et on fait l'inscription ensemble au téléphone, en dix minutes. Ou je passe vous la montrer cette semaine. Qu'est-ce qui vous arrange ?",
      },
      {
        title: "Conclure",
        say: "Parfait. Gardez sous la main votre SIRET et votre pièce d'identité : c'est ce qu'il faut pour envoyer le dossier. Vos attestations décennale, RC Pro et URSSAF, vous les ajoutez tout de suite si vous les avez, sinon plus tard. Une photo de chaque suffit.",
      },
      {
        title: "S'il refuse",
        say: "Je comprends. Je note de ne plus vous appeler ?",
        note: "Dès qu'il refuse d'être recontacté : statut « ne plus contacter » dans le suivi, immédiatement.",
      },
    ],
  },
  {
    id: "rappel-publicite",
    short: "Venu de la publicité",
    title: "Le rappel d'un contact venu de la publicité",
    when: "Dans l'heure, dans la plage d'appel : un contact rappelé vite s'inscrit bien plus souvent qu'un contact rappelé le lendemain.",
    steps: [
      {
        title: "Se présenter",
        say: "Bonjour {prénom}, {votre prénom} de MENAO. Vous avez laissé vos coordonnées sur notre publicité pour recevoir des chantiers dans le 06 : je vous rappelle. Vous avez deux minutes ?",
      },
      {
        title: "Vérifier l'essentiel",
        items: [
          "« Vous êtes bien {métier} à {commune} ? »",
          "« En ce moment, votre carnet est plutôt plein, ou vous prendriez des chantiers en plus ? »",
        ],
      },
      {
        title: "Présenter en une phrase",
        say: "MENAO envoie aux artisans des demandes près de chez eux, 3 artisans au plus par demande, un abonnement fixe et aucune commission. Les 2 premiers mois sont gratuits.",
      },
      {
        title: "L'inscrire tout de suite",
        say: "Je vous envoie le lien par SMS et on le fait ensemble maintenant, en dix minutes ?",
      },
    ],
  },
  {
    id: "relance-dossier",
    short: "Dossier incomplet",
    title: "La relance d'un dossier incomplet",
    when: "Environ une semaine après l'inscription, si le dossier n'est pas encore envoyé. MENAO lui envoie aussi des rappels automatiques les premiers jours : votre appel vient en plus.",
    steps: [
      {
        title: "Dire ce qui manque",
        say: "Bonjour {prénom}, {votre prénom} de MENAO, on s'est vus {lieu ou date}. Votre inscription est presque finie, il manque juste {pièce}. Vous l'avez sous la main ? Je reste en ligne pendant que vous la prenez en photo dans l'application.",
      },
      {
        title: "Si l'assureur doit l'envoyer",
        say: "Dans MENAO, le message pour votre assureur est déjà écrit : vous n'avez plus qu'à l'envoyer. Je suis en copie, je vous préviens dès que l'attestation arrive.",
        note: "La copie est proposée aux artisans inscrits avec votre code ; ils peuvent la décocher.",
      },
      {
        title: "Si la pièce n'existe pas encore",
        note: "Décennale expirée, attestation URSSAF à demander, Kbis trop ancien : notez la date promise dans le suivi et rappelez ce jour-là.",
      },
    ],
  },
  {
    id: "appel-sauvetage",
    short: "Peu de demandes",
    title: "L'appel de sauvetage",
    when: "Pendant l'essai, pour un artisan que l'équipe vous signale parce qu'il a reçu peu de demandes au bout de 3 semaines.",
    steps: [
      {
        title: "Dire pourquoi vous appelez",
        say: "Bonjour {prénom}, {votre prénom} de l'équipe MENAO. Je fais le point avec les artisans qui ont reçu peu de demandes depuis le début de l'essai, et c'est votre cas. Je voudrais vérifier trois choses avec vous.",
      },
      {
        title: "Revoir trois réglages",
        items: [
          "**La zone** : « Votre zone va jusqu'à {rayon ou communes}. Vous accepteriez d'aller un peu plus loin ? »",
          "**Les métiers et les travaux** : « Vous faites aussi {travaux voisins} ? On peut les ajouter. »",
          "**Les disponibilités et les notifications** : « Vos congés sont à jour ? Les notifications sont bien activées ? »",
        ],
      },
      {
        title: "Fixer la suite",
        say: "Je note tout ça, et je vous rappelle dans dix jours pour voir si ça change.",
      },
    ],
  },
  {
    id: "appel-bilan",
    short: "Bilan de l'essai",
    title: "L'appel du bilan",
    when: "À la mi-mai (date exacte à confirmer), avec chaque artisan que vous avez inscrit.",
    steps: [
      {
        title: "Ouvrir le bilan",
        say: "Bonjour {prénom}, {votre prénom} de MENAO. Je vous appelle pour faire le bilan de votre essai. Combien de demandes avez-vous reçues, et combien de chantiers signés ? Qu'est-ce que vous en pensez ?",
      },
      {
        title: "Écouter, puis selon sa réponse",
        items: [
          "**Il est content** : « Votre formule {formule} continue le 1er juin, vous n'avez rien à faire. »",
          "**Il reçoit plus de demandes que sa formule n'en prévoit, ou veut plus de métiers** : montrez-lui le [comparatif des formules](/pro/formules) (Premium : jusqu'à 15 demandes par mois, métiers illimités), sans insister.",
          "**Il hésite** : demandez ce qui lui manque ; proposez un rendez-vous d'aide au devis, ou revoyez avec lui sa zone, ses métiers et ses disponibilités.",
          "**Il veut arrêter** : « C'est votre choix : si vous arrêtez avant la fin de l'essai, il n'y a rien à payer. Qu'est-ce qui vous a manqué ? » Notez la raison.",
        ],
      },
      {
        title: "Pas d'offre à l'année pendant l'essai",
        note: "Ne proposez pas l'abonnement à l'année à cet appel. S'il pose la question, répondez simplement avec [l'offre](/commercial/guide/offre#formules).",
      },
    ],
  },
  {
    id: "appel-non-abonne",
    short: "Non abonné",
    title: "L'appel d'un artisan non abonné",
    when: "En juin, avec chaque artisan qui n'a pas continué après l'essai.",
    steps: [
      {
        title: "Demander pourquoi, sans insister",
        say: "Bonjour {prénom}, {votre prénom} de MENAO. Vous n'avez pas continué après l'essai, et c'est tout à fait votre droit. Je vous appelle pour comprendre : qu'est-ce qui ne vous a pas convaincu ?",
      },
      {
        title: "Noter la raison dans le suivi",
        items: [
          "Pas assez de demandes",
          "Demandes hors de sa zone ou de son métier",
          "Trop cher",
          "Pas le temps",
          "Outil pas adapté",
          "Autre",
        ],
      },
      {
        title: "Garder la porte ouverte",
        say: "Je peux vous recontacter quand on aura avancé sur ce point ?",
        note: "S'il refuse : « ne plus contacter ». L'équipe relit ces raisons chaque mois.",
      },
    ],
  },
];

/** Les appels en blocs de guide, pour la consigne de l'IA. */
export const CALLS_BLOCKS: readonly GuideBlock[] = COMMERCIAL_CALLS.flatMap((call, i) => [
  { type: "h2", id: call.id, text: `${i + 1}. ${call.title}` } as const,
  { type: "p", text: call.when } as const,
  ...call.steps.flatMap((step): GuideBlock[] => [
    {
      type: "p",
      text: `**${step.title}**${step.say ? ` : « ${step.say} »` : " :"}`,
    },
    ...(step.items ? [{ type: "list", items: step.items } as const] : []),
    ...(step.note ? [{ type: "p", text: step.note } as const] : []),
  ]),
]);
