/** Textes de la page du logiciel seul (F-515, ADR 0674). */
const IMG = "/images/logiciel";

export const SOFTWARE_PAGE = {
  try: "Ouvrir mon logiciel",
  signIn: "Se connecter",
  home: "MENAO, l’espace des artisans",
  hero: {
    clients: "Vous avez déjà vos clients.",
    office: ["Le bureau,", "laissez-le", "à MENAO."],
    text: "Devis, factures, tickets, agenda : tout se fait depuis votre téléphone.",
  },
  steps: [
    {
      title: "Le devis, dicté en sortant de chez le client.",
      text: "Vous racontez les travaux, les lignes se remplissent. Votre client signe sur son téléphone.",
      screen: `${IMG}/b-devis.webp`,
      alt: "Un devis en cours : quatre lignes, 4 169 € TTC",
    },
    {
      title: "Le ticket, pris en photo à la caisse.",
      text: "MENAO lit le montant et la TVA, le range avec le chantier, puis l’envoie à votre comptable.",
      screen: `${IMG}/b-depenses.webp`,
      alt: "Les dépenses du mois et la TVA",
    },
    {
      title: "Les factures, parties et relancées.",
      text: "Votre client paie en ligne, l’argent arrive sur votre compte. S’il oublie, MENAO le relance.",
      screen: `${IMG}/b-factures.webp`,
      alt: "La liste des factures",
    },
  ],
  done: {
    title: "Tout votre bureau tient là.",
    screen: `${IMG}/b-argent.webp`,
    alt: "Ce qui est encaissé et ce qui reste à faire rentrer",
  },
  day: {
    title: "Une journée avec MENAO",
    slider: "Heure de la journée",
    hours: [
      {
        label: "7 h 30",
        clock: "7:30",
        title: "La journée est prête.",
        text: "Les rendez-vous, les adresses et l’heure à laquelle partir.",
        screen: `${IMG}/agenda.webp`,
        alt: "L’agenda de la semaine",
      },
      {
        label: "11 h",
        clock: "11:00",
        title: "Le chantier avance, le client le voit.",
        text: "La date, les photos, les messages : tout est au même endroit.",
        screen: `${IMG}/b-chantier.webp`,
        alt: "Un chantier, étape par étape",
      },
      {
        label: "18 h",
        clock: "18:00",
        title: "Le devis est parti avant le dîner.",
        text: "Votre client le lit, puis le signe avec un code reçu sur son téléphone.",
        screen: `${IMG}/c-devis.webp`,
        alt: "Le devis vu par le client, avec le bouton pour signer",
      },
      {
        label: "20 h",
        clock: "20:00",
        title: "Le point est fait.",
        text: "Ce qui est rentré, ce qui reste à encaisser, et votre lendemain en un message.",
        screen: `${IMG}/b-argent.webp`,
        alt: "Ce qui est encaissé et ce qui reste à faire rentrer",
      },
    ],
  },
  manon: {
    name: "Manon",
    title: "Vous lui demandez, elle le fait.",
    text: "Manon connaît vos chantiers, vos clients et vos comptes. Rien ne part chez un client sans votre accord.",
    asks: [
      {
        ask: "Qui me doit de l’argent ?",
        answer:
          "Deux clients, 2 940 € en tout. Commencez par M. Renard : son solde attend depuis douze jours.",
        lines: [
          ["M. Renard, solde", "1 860 €"],
          ["Mme Bernard, acompte", "1 080 €"],
        ],
      },
      {
        ask: "Relance M. Renard gentiment",
        answer: "La relance est prête, avec le lien pour payer. Elle part quand vous la confirmez.",
        quote:
          "Bonjour Monsieur Renard, les travaux sont terminés et il reste le solde de 1 860 € à régler. Merci à vous.",
      },
      {
        ask: "Qu’est-ce que j’ai demain ?",
        answer:
          "Deux rendez-vous. À 9 h, Mme Bernard, une fuite sous l’évier. À 14 h 30, la visite de M. Renard.",
      },
      {
        ask: "Rappelle-moi de commander le matériel demain à 8 h",
        answer: "C’est noté, je vous le rappelle demain à 8 h.",
      },
    ] as { ask: string; answer: string; lines?: [string, string][]; quote?: string }[],
  },
  price: {
    title: "Un seul prix.",
    amount: "79 €",
    unit: "HT par mois",
    terms: "Sans engagement, vous arrêtez quand vous voulez",
    included: [
      "Devis et factures illimités",
      "Dictée du devis",
      "Signature du client, avec un code",
      "Acompte et solde payés en ligne",
      "Aucune commission sur vos chantiers",
      "Relances automatiques",
      "Tickets et factures d’achat lus",
      "Envoi automatique au comptable",
      "Agenda relié à votre téléphone",
      "Suivi de chantier, photos et messages",
      "Ouvrages prêts à glisser dans vos devis",
      "Manon, 300 questions par mois",
      "Récapitulatif du soir et de la semaine",
      "Sur téléphone et sur ordinateur",
    ],
    options: {
      title: "En option, 59 € HT par mois chacune",
      items: [
        "Manon répond à vos clients au téléphone",
        "Plans et appels d’offres d’architectes chiffrés avec vos prix",
      ],
    },
  },
  jobs: {
    title: "Et le jour où vous voudrez des chantiers ?",
    text: "MENAO envoie aussi des demandes de particuliers, dans les Alpes-Maritimes pour commencer. Vous changez de formule, vos clients et vos devis restent en place.",
    cta: "Voir si c’est ouvert chez moi",
  },
  faq: {
    title: "Vos questions",
    items: [
      {
        q: "Est-ce que je reçois des chantiers avec cette formule ?",
        a: "Non. Elle s’occupe de votre bureau : devis, factures, paiements, agenda. Vos clients restent les vôtres.",
      },
      {
        q: "Je peux arrêter quand je veux ?",
        a: "Oui. Vous payez au mois, sans engagement, et vous arrêtez depuis votre espace : vos outils restent ouverts jusqu’à la fin du mois payé. Vos devis et vos factures restent à vous.",
      },
      {
        q: "Où arrive l’argent de mes clients ?",
        a: "Directement sur votre compte bancaire, par Stripe. MENAO ne prend aucune commission. Les frais de paiement par carte de Stripe restent à votre charge.",
      },
      {
        q: "Faut-il envoyer mon assurance et mon Kbis ?",
        a: "Votre numéro SIRET suffit pour commencer. Pour votre premier devis, une photo de votre attestation décennale remplit les mentions que la loi demande. Aucun Kbis.",
      },
    ],
  },
  evening: {
    title: "Ce soir, rien à finir à la maison.",
    alt: "Le même tableau de bord, le soir, sans un papier",
  },
  footer: {
    contact: "Contact",
    legal: "Mentions légales",
    terms: "Conditions",
    privacy: "Données personnelles",
  },
} as const;
