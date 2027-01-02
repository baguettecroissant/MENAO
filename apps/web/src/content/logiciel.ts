/** Textes de la page du logiciel seul (F-515 et F-518, ADR 0674). */
const IMG = "/images/logiciel";

export const SOFTWARE_PAGE = {
  try: "Ouvrir mon logiciel",
  watch: "Voir le film",
  option: "En option",
  total: "Total HT",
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
  dictation: {
    title: "Dites-le comme à votre client.",
    text: "MENAO écrit les lignes, avec vos prix. Choisissez un métier.",
    replay: "Rejouer la dictée",
    draft: "Brouillon",
    trades: [
      {
        name: "Peintre",
        quote: "Peinture du salon",
        said: "Deux couches de velours blanc sur les murs du salon, quarante-deux mètres carrés, et le plafond, vingt-quatre.",
        lines: [
          { label: "Velours blanc sur murs, deux couches", quantity: 42, unit: "m²", cents: 1600 },
          { label: "Mat blanc sur plafond", quantity: 24, unit: "m²", cents: 1500 },
        ],
      },
      {
        name: "Plombier",
        quote: "Mitigeur de cuisine",
        said: "Je remplace le mitigeur de la cuisine, je change le siphon, et je compte une heure et demie de main-d’œuvre.",
        lines: [
          { label: "Mitigeur de cuisine", quantity: 1, unit: "u", cents: 16500 },
          { label: "Siphon d’évier", quantity: 1, unit: "u", cents: 2800 },
          { label: "Main-d’œuvre", quantity: 1.5, unit: "h", cents: 5500 },
        ],
      },
      {
        name: "Électricien",
        quote: "Chambre et tableau",
        said: "Quatre prises dans la chambre, un va-et-vient à l’entrée, et je remplace le tableau.",
        lines: [
          { label: "Prise de courant", quantity: 4, unit: "u", cents: 6800 },
          { label: "Va-et-vient", quantity: 1, unit: "u", cents: 9500 },
          { label: "Remplacement du tableau", quantity: 1, unit: "u", cents: 89000 },
        ],
      },
      {
        name: "Carreleur",
        quote: "Sol de la cuisine",
        said: "Je dépose l’ancien carrelage, douze mètres carrés, et je pose le nouveau en soixante par soixante.",
        lines: [
          { label: "Dépose de l’ancien carrelage", quantity: 12, unit: "m²", cents: 2800 },
          { label: "Carrelage 60 × 60 posé", quantity: 12, unit: "m²", cents: 6200 },
        ],
      },
      {
        name: "Menuisier",
        quote: "Porte d’entrée",
        said: "Une porte d’entrée en chêne, la pose, et je reprends le seuil.",
        lines: [
          { label: "Porte d’entrée en chêne", quantity: 1, unit: "u", cents: 165000 },
          { label: "Pose de la porte", quantity: 1, unit: "u", cents: 32000 },
          { label: "Reprise du seuil", quantity: 1, unit: "u", cents: 14000 },
        ],
      },
      {
        name: "Maçon",
        quote: "Dalle du garage",
        said: "Une dalle de vingt mètres carrés avec le treillis, et dix-huit mètres de coffrage.",
        lines: [
          { label: "Dalle béton avec treillis", quantity: 20, unit: "m²", cents: 7800 },
          { label: "Coffrage", quantity: 18, unit: "m", cents: 1400 },
        ],
      },
    ],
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
  film: {
    title: "Tout voir en deux minutes.",
    label: "Le logiciel MENAO en deux minutes",
    play: "Lancer le film, 2 min 17",
    captions: "Français",
    fallback: "Votre navigateur ne lit pas cette vidéo.",
  },
  call: {
    title: ["Vos mains sont prises.", "Manon décroche."],
    text: "Elle répond à votre nom, comprend l’urgence et pose le rendez-vous dans votre agenda. Vous gardez votre numéro.",
    listen: "Écouter un appel",
    stop: "Arrêter",
    again: "Réécouter l’appel",
    failed: "Le son n’a pas pu démarrer, réessayez",
    booked: "Visite posée demain à 11 h, dans votre agenda",
    phone: {
      number: "06 39 98 00 41",
      ringing: "Appel entrant",
      name: "Manon",
      live: (time: string) => `En ligne ${time}`,
    },
    sound: `${IMG}/appel.m4a`,
    /** Chaque mot et la seconde où il est dit dans l’enregistrement. */
    turns: [
      {
        from: "manon",
        words:
          "Barral@0.3 Plomberie,@0.64 bonjour !@1.28 C’est@2.42 Manon,@2.54 l’assistante@2.86 de@3.24 Thomas.@3.36 Notre@4.34 échange@4.46 est@4.72 noté@4.88 par@5.1 écrit.@5.26 Que@6.2 puis-je@6.32 faire@6.52 pour@6.66 vous ?@6.82",
      },
      {
        from: "client",
        words:
          "Bonjour !@7.75 Mon@8.4 chauffe-eau@8.54 fuit,@8.86 il@9.34 y@9.48 a@9.52 de@9.56 l’eau@9.66 par@9.8 terre.@9.96",
      },
      {
        from: "manon",
        words:
          "Je@10.92 comprends.@11.11 Coupez@13.19 l’arrivée@13.49 d’eau@13.85 si@13.99 vous@14.15 pouvez.@14.27 Thomas@15.13 peut@15.39 passer@15.59 demain,@15.79 à@16.03 onze@16.51 heures.@16.69 Ça@17.19 vous@17.39 va ?@17.51",
      },
      { from: "client", words: "Oh@18.28 oui,@18.46 merci !@18.94" },
    ],
  },
  plans: {
    title: ["L’architecte envoie ses plans.", "MENAO les chiffre."],
    text: "Les pièces et les surfaces sont relevées, puis chiffrées avec vos prix. Touchez une pièce.",
    label: "Plan d’une maison, pièce par pièce",
    walls: "Peinture des murs",
    ceilings: "Peinture des plafonds",
    floor: "Parquet posé",
    rooms: {
      living: "Séjour",
      kitchen: "Cuisine",
      hall: "Entrée",
      bedroom1: "Chambre 1",
      bathroom: "Bains",
      bedroom2: "Chambre 2",
    },
  },
  price: {
    title: "Vous choisissez ce que vous payez.",
    /** Hors taxes, comme dans la base (`plans`, `software_options`) : le paiement relit la base. */
    cents: 7900,
    unit: "HT par mois",
    terms: "Sans engagement, vous arrêtez quand vous voulez",
    options: [
      { code: "manon", name: "Manon au téléphone", detail: "200 minutes par mois", cents: 5900 },
      {
        code: "etudes",
        name: "Plans et appels d’offres",
        detail: "10 plans par mois",
        cents: 14900,
      },
    ],
    add: (price: string) => `L’ajouter pour ${price} HT par mois`,
    always: "Toujours compris",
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
        q: "Je travaille avec des entreprises et des syndics, ça marche ?",
        a: "Oui. Vous faites vos devis et vos factures pour des particuliers comme pour des professionnels.",
      },
      {
        q: "Mes clients doivent-ils créer un compte ?",
        a: "Non. Ils reçoivent un lien personnel : ils lisent le devis, le signent et paient depuis leur téléphone.",
      },
      {
        q: "Où arrive l’argent de mes clients ?",
        a: "Directement sur votre compte bancaire, par Stripe. MENAO ne prend aucune commission. Les frais de paiement par carte de Stripe restent à votre charge.",
      },
      {
        q: "Est-ce que je garde mon numéro avec Manon ?",
        a: "Oui. Vos clients appellent comme d’habitude, et Manon prend le relais quand vous ne pouvez pas répondre.",
      },
      {
        q: "Quels plans puis-je déposer ?",
        a: "Des PDF, des photos ou des images, jusqu’à 10 plans par mois. Vous relisez les surfaces avant d’envoyer votre prix.",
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
