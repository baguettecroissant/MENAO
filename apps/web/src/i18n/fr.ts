import {
  aLieu,
  deLieu,
  deMot,
  queMot,
  CLIENT_FAQ,
  REVIEW_COMMENT_LIMITS,
  FORMES_JURIDIQUES,
  REFERRAL_TEXTS,
  tradePlural,
  type AuditAction,
  type DiplomeMetier,
  type LaunchCategory,
  type LaunchChannel,
  type LaunchIndicator,
  type LaunchMemberKind,
  type LaunchPhase,
  type LaunchTaskStatus,
} from "@menao/core";

/** Courrier d'inscription ou de connexion classé en indésirable (retour terrain du 24/11/2026). */
const SPAM_HINT =
  "Pas reçu ? Regardez dans vos courriers indésirables : l'e-mail vient de notifications@menao.fr.";

/** Textes de l'interface, centralisés (CLAUDE.md : pas de chaînes en dur dispersées). */
export const fr = {
  /** Écran de chargement affiché dès le clic, le temps que la page arrive (ADR 0404). */
  pageLoading: "Chargement de la page…",
  /** Cadrage de la photo de profil avant l'envoi (ADR 0202). */
  avatarFramer: {
    title: "Cadrer votre photo",
    hint: "Faites glisser l'image et zoomez : le rond montre ce qui apparaîtra sur votre fiche et dans les messages.",
    zoom: "Zoom",
    fit: "Image entière",
    fill: "Remplir le rond",
    confirm: "Valider le cadrage",
    cancel: "Annuler",
    reframe: "Recadrer",
    ready: "Photo cadrée, prête à être envoyée.",
    preview: "Aperçu de la photo cadrée",
  },
  meta: {
    name: "MENAO",
    title: "MENAO — Artisans du bâtiment vérifiés",
    description:
      "Trouvez l'artisan du bâtiment qu'il vous faut : devis, signature, paiement sécurisé et suivi de chantier.",
  },
  /**
   * Identité de MENAO dans les données structurées (Google, assistants IA, ADR 0134) : uniquement
   * des faits affichés ailleurs sur le site.
   */
  structuredData: {
    organizationDescription:
      "MENAO met en relation les particuliers avec des artisans du bâtiment vérifiés (entreprise active, assurance décennale et RC Pro contrôlées), et leur fournit un outil pour le devis, la signature, le paiement sécurisé et le suivi du chantier. Aucune commission n'est prise sur les chantiers.",
    area: "Alpes-Maritimes",
    knowsAbout: [
      "Travaux de rénovation",
      "Artisans du bâtiment",
      "Assurance décennale",
      "Devis de travaux",
      "Suivi de chantier",
    ],
  },
  /** llms.txt et llms-full.txt (ADR 0134) : résumé de MENAO pour les assistants IA. */
  /** Rubrique Guides (ADR 0135). */
  guides: {
    metaTitle: "Guides travaux : conseils pratiques et règles à connaître",
    metaDescription:
      "Choisir un artisan, lire un devis, vérifier une assurance décennale, comprendre la TVA des travaux : des guides clairs, avec leurs sources officielles.",
    eyebrow: "Guides",
    title: "Les guides",
    accent: "pour réussir vos travaux",
    subtitle:
      "Des réponses claires aux questions que l'on se pose avant, pendant et après un chantier, avec les sources officielles.",
    breadcrumb: "Guides",
    audiences: {
      particuliers: "Pour les particuliers",
      artisans: "Pour les artisans",
    } as Record<"particuliers" | "artisans", string>,
    audienceTag: {
      particuliers: "Particuliers",
      artisans: "Artisans",
    } as Record<"particuliers" | "artisans", string>,
    read: "Lire le guide",
    draft: "Brouillon en relecture : non publié",
    updated: (date: string) => `Mis à jour le ${date}`,
    minutes: (n: number) => `${n} min de lecture`,
    byline: "Par l'équipe MENAO",
    essentials: "L'essentiel",
    toc: "Sommaire",
    faqTitle: "Questions fréquentes",
    sourcesTitle: "Sources",
    sourcesNote:
      "Ce guide donne une information générale à jour à sa date de mise à jour. Il ne remplace pas un conseil personnalisé (juridique, fiscal ou d'assurance).",
    relatedTitle: "À lire aussi",
    newTab: "(nouvel onglet)",
    proCta: {
      title: "Recevez des chantiers près de chez vous",
      text: "Devis, signature, paiement et suivi de chantier dans une seule app, sans commission.",
      action: "Créer mon compte pro",
    },
  },
  /** Espace des commerciaux de terrain (F-65, ADR 0205) : code, QR code, inscrits et guide. */
  // Démo de l'espace commercial par lien (F-65, lot 57, ADR 0344).
  commercialDemo: {
    badge: "Démo",
    banner: "Démo de l'espace conseiller MENAO.",
    bannerDetail: "Données fictives : rien n'est envoyé ni enregistré.",
    artisan: "Voir aussi l'espace artisan",
    exit: "Quitter la démo",
    toastTitle: "C'est une démo",
    toast: {
      call: "Dans le vrai espace, ce bouton appelle l'artisan depuis votre téléphone. Ici, rien n'est envoyé.",
      message:
        "Dans le vrai espace, ce bouton ouvre le message sur votre téléphone. Ici, rien n'est envoyé.",
      route: "Dans le vrai espace, ce bouton ouvre l'itinéraire dans votre application de cartes.",
      ai: "Dans le vrai espace, le copilote prépare cette fiche en quelques secondes. Ici, la fiche d'exemple reste affichée.",
      coach:
        "Dans le vrai espace, le coach vous donne en quelques secondes quoi répondre et quoi demander. Ici, rien n'est envoyé.",
      save: "Dans le vrai espace, cette action est enregistrée. Ici, rien n'est enregistré.",
      account:
        "Dans le vrai espace, vous y gérez votre compte de connexion. Ici, rien n'est modifié.",
    },
    close: "Fermer",
    welcome: {
      eyebrow: "Bienvenue dans la démo",
      title: "Voici ce qu'un conseiller MENAO a en main, une journée type.",
      text: "Sarah démarche les artisans du bâtiment des Alpes-Maritimes. Chaque artisan inscrit avec son code est rattaché à son nom : 110 € quand son dossier est validé, puis 30, 100 ou 200 € selon l'offre qu'il choisit quand il devient abonné payant.",
      start: "Commencer par l'accueil",
      results: "Voir mes gains",
      // Chiffres du portefeuille d'exemple, à la date du jour (ADR 0544).
      figures: {
        signups: "Inscrits",
        validated: "Validés",
        gains: "Gains du mois",
        thisMonth: (n: number) => `${n} ce mois-ci`,
        gainsHint: (validated: number, subscribed: number) =>
          `${validated} validé${validated > 1 ? "s" : ""} · ${subscribed} abonné${subscribed > 1 ? "s" : ""}`,
      },
      seeTitle: "Ce que vous allez voir",
      tiles: {
        day: ["Accueil", "Rendez-vous, appels et relances du jour"],
        prospects: ["Terrain", "Les entreprises du 06 : liste, carte et tournée"],
        copilot: ["Le copilote", "La visite préparée, le message prêt, le compte rendu dicté"],
        results: ["Gains", "Inscrits, validés, abonnés et primes du mois"],
        guide: ["Guide et entraînement", "8 rubriques et un échange noté sur 20"],
        code: ["Votre code", "Le lien, le QR code et les cartes à imprimer"],
      },
    },
    invalidTitle: "Ce lien de démo ne marche plus",
    invalidText:
      "Il a été changé ou désactivé par l'équipe MENAO. Demandez le nouveau lien à la personne qui vous l'a envoyé.",
    training: {
      persona: "Le méfiant · échange d'exemple",
      personaDetail: "Plombier installé depuis 25 ans, déjà déçu par une plateforme.",
      done: "Terminé",
      locked:
        "Dans la démo, l'échange est un exemple. Le vrai entraînement se fait en entretien et dans l'espace du conseiller.",
      exchange: [
        ["artisan", "Oui ? C'est pour quoi ?"],
        [
          "moi",
          "Bonjour, Sarah, de MENAO. Je ne vous prends qu'une minute : on envoie aux artisans du 06 des demandes de chantier près de chez eux.",
        ],
        ["artisan", "Encore une plateforme… La dernière m'a pris 15 % sur chaque chantier."],
        [
          "moi",
          "Je comprends. Ici, aucune commission : un abonnement fixe, et vos clients vous paient directement. Les deux premiers mois sont gratuits pour juger.",
        ],
        ["artisan", "Et je vais me retrouver à 10 sur la même demande ?"],
        [
          "moi",
          "Non, 3 artisans au plus par demande. Je passe jeudi à 8 h avant votre chantier, 10 minutes pour vous montrer ?",
        ],
        ["artisan", "Jeudi 8 h, ça marche."],
      ] as const,
      noteTitle: "La note du coach",
      score: 16,
      criteria: [
        ["Accroche", 4],
        ["Objections", 4],
        ["Conclusion (rendez-vous)", 5],
        ["Règles respectées", 3],
      ] as const,
      tipsTitle: "3 conseils",
      tips: [
        "Demander son métier et sa zone avant de présenter.",
        "Ne pas promettre un nombre de demandes par mois.",
        "Bien : rendez-vous fixé à une heure qui l'arrange.",
      ],
    },
    admin: {
      title: "Lien de démo de l'espace commercial",
      staffOpen: "Voir l'espace commercial en démonstration",
      lead: "À envoyer à un associé ou à un candidat : il voit l'espace d'un conseiller, avec des données fictives, sans compte ni mot de passe. Rien n'est enregistré.",
      label: "Lien de démo",
      copy: "Copier le lien",
      copied: "Lien copié",
      open: "Ouvrir",
      whatsapp: "Envoyer par WhatsApp",
      whatsappText: (url: string) => `Voici la démo de l'espace conseiller MENAO : ${url}`,
      rotate: "Changer le lien",
      rotateConfirm: "L'ancien lien ne marchera plus. Changer le lien ?",
      disable: "Désactiver",
      enable: "Activer",
      disabled: "Le lien est désactivé : personne ne peut ouvrir la démo.",
      note: "« Changer le lien » rend l'ancien inutilisable aussitôt : à faire si le lien a circulé trop loin. La démo n'est pas indexée par Google.",
      rotated: "Nouveau lien créé : l'ancien ne marche plus.",
      saved: "C'est enregistré.",
      error: "Le lien de démo n'a pas pu être changé. Réessayez.",
      // Vrai compte de connexion pour la formation (F-373, ADR 0544).
      account: {
        title: "Compte de démonstration",
        lead: "Pour la formation : un vrai compte, avec son e-mail et son mot de passe. Il ouvre l'espace de Sarah, une conseillère fictive, rempli de données d'exemple. Il ne voit aucune vraie donnée et ne compte dans aucun chiffre.",
        email: "E-mail",
        password: "Mot de passe",
        passwordHint: "8 caractères au moins. Pour le changer, enregistrez-en un nouveau ici.",
        submit: "Enregistrer le compte",
        created: (email: string) =>
          `Le compte ${email} est créé. Il se connecte depuis la page de connexion de MENAO.`,
        updated: (email: string) => `Le mot de passe de ${email} est changé.`,
        errors: {
          invalid: "Vérifiez l'e-mail et le mot de passe (8 caractères au moins).",
          weak_password: "Ce mot de passe est trop simple. Choisissez-en un autre.",
          email_taken: "Cette adresse a déjà un compte MENAO. Prenez-en une autre.",
          rate_limited: "Trop d'essais. Réessayez dans une heure.",
          forbidden: "Reconnectez-vous avec la double authentification, puis réessayez.",
          unavailable: "Le compte n'a pas pu être enregistré. Réessayez.",
        } as Record<string, string>,
      },
    },
  },
  // Carte de France de la zone d'intervention (F-162, ADR 0349).
  tradeCover: { label: (trade: string) => `Image d'illustration · ${trade}` },
  franceMap: {
    label: {
      departements: "Carte des départements",
      regions: "Carte des régions",
      france: "Carte de France",
    },
    hint: {
      departements: "Touchez un département pour l'ajouter ou le retirer · © IGN",
      regions: "Touchez une région pour l'ajouter ou la retirer · © IGN",
    },
    caption: "© IGN",
  },
  commercialSpace: {
    metaTitle: "Espace commercial — MENAO",
    // Icône de l'écran d'accueil (ADR 0211).
    homeScreen: { name: "MENAO, espace commercial" },
    greeting: (firstName: string | null) => (firstName ? `Bonjour ${firstName}` : "Bonjour"),
    intro: "Chaque artisan inscrit avec votre code est rattaché à votre nom.",
    suspended:
      "Votre accès est suspendu : votre code n'est plus rattaché aux inscriptions. Contactez l'équipe MENAO.",
    missing: "Votre accès n'est pas encore prêt. Contactez l'équipe MENAO.",
    code: {
      title: "Votre code",
      howTo: [
        "Dans l'application MENAO, sur le téléphone de l'artisan : il saisit ce code à l'étape « Compte » de l'inscription.",
        "Avec votre QR code ou votre lien : l'inscription sur le site reprend votre code toute seule.",
      ],
      link: "Votre lien d'inscription",
      copy: "Copier le lien",
      copied: "Lien copié",
      qrAlt: "QR code de votre lien d'inscription MENAO",
      expand: "afficher en grand",
      close: "Fermer",
      fullscreenTitle: "Inscription avec votre code",
      fullscreenHint: "L'artisan scanne ce QR code avec l'appareil photo de son téléphone.",
      whatsapp: "Envoyer par WhatsApp",
      sms: "Envoyer par SMS",
      copyShort: "Copier",
      copiedShort: "Copié",
      whatsappShort: "WhatsApp",
      smsShort: "SMS",
      print: "Cartes et mémo à imprimer",
      whatsappMessage: (link: string) =>
        `Bonjour, voici le lien pour vous inscrire sur MENAO avec votre conseiller : ${link}`,
      cards: "Cartes à imprimer",
      memo: "Mémo pour l'artisan",
    },
    signups: {
      title: "Vos inscriptions",
      empty:
        "Aucun artisan inscrit avec votre code pour l'instant. Ils apparaîtront ici dès leur inscription.",
      listLabel: "Artisans inscrits avec votre code",
      since: (date: string) => `Inscrit le ${date}`,
      // Étapes manquantes de l'inscrit, pour l'appeler au bon moment (ADR 0219).
      missing: (steps: string) => `Il manque : ${steps}`,
      unnamed: "Entreprise à compléter",
      status: {
        brouillon: "En cours",
        en_verification: "Dossier envoyé",
        valide: "Validé",
        refuse: "Refusé",
        suspendu: "Suspendu",
        radie: "Radié",
      } as Record<string, string>,
    },
    guide: {
      title: "Guide terrain",
      intro:
        "Le parcours de l'artisan, l'organisation de la semaine, la démo, les appels types, les objections et les règles à respecter.",
      listLabel: "Rubriques du guide",
      back: "Guide terrain",
      previous: "Rubrique précédente",
      next: "Rubrique suivante",
      open: "Ouvrir le guide terrain",
    },
    cards: {
      title: "Cartes à imprimer",
      intro:
        "Votre carte, avec votre code et le QR code d'inscription : pour l'artisan qui préfère s'inscrire plus tard.",
      printHint:
        "10 cartes de 85 × 55 mm par feuille A4 : imprimez à 100 %, sans mise à l'échelle.",
      print: "Imprimer la planche",
      // « Cartes et mémo » réunis dans Outils (lot 106, ADR 0453).
      memo: "Le mémo à laisser à l'artisan",
      back: "Outils",
      role: "Conseiller MENAO",
      codeLine: (code: string) => `Code : ${code}`,
      scan: "Inscription des artisans",
      unavailable: "Vos cartes seront disponibles quand votre accès sera actif.",
      previewLabel: "Aperçu de votre carte",
      format: "Format carte de visite : 85 × 55 mm.",
    },
    // Mémo A4 à laisser à l'artisan (lot 60, ADR 0347) ; la liste vient de @menao/core.
    memo: {
      title: "Mémo pour l'artisan",
      intro:
        "Une page A4 à laisser à l'artisan ou à lui envoyer : ce qu'il doit préparer, où le trouver, et votre QR code d'inscription.",
      print: "Imprimer le mémo",
      printHint: "Une page A4 : imprimez à 100 %, sans mise à l'échelle.",
      back: "Outils",
      unavailable: "Votre mémo sera disponible quand votre accès sera actif.",
      kicker: "Mémo à garder",
      heading: "Votre inscription MENAO en 5 minutes",
      lead: "Préparez ces six éléments avant le rendez-vous ou avant de vous inscrire seul : tout se fait sur votre téléphone, en photo.",
      missing:
        "Un document manque ? Commencez quand même : il se dépose plus tard, et MENAO vous le rappelle. L'application explique où trouver chaque pièce.",
      duringTitle: "Pendant le rendez-vous, votre conseiller vous aide à :",
      during: [
        "installer l'application et créer votre compte ;",
        "photographier vos documents : MENAO lit les dates pour vous ;",
        "choisir vos métiers et votre zone.",
      ],
      safety:
        "Votre conseiller ne vous demandera jamais votre mot de passe ni un code reçu par SMS.",
      scan: "Scannez pour vous inscrire",
      advisor: (name: string) => `Votre conseiller MENAO : ${name}`,
      code: (code: string) => `Code conseiller : ${code}`,
      previewLabel: "Aperçu du mémo",
    },
  },
  /** Suivi des prospects des commerciaux (F-65, lot 2, ADR 0206). */
  commercialProspects: {
    list: {
      title: "Prospects",
      intro:
        "Les entreprises du bâtiment de la zone, issues du registre public des entreprises. Suivez celles que vous démarchez : un prospect suivi par un collègue est signalé, sans plus de détails.",
      searchLabel: "Rechercher une entreprise, une commune ou un code postal",
      searchPlaceholder: "Nom, commune ou code postal",
      search: "Rechercher",
      filtersLabel: "Filtrer les prospects",
      filters: {
        zone: "Ma zone",
        tous: "Tous",
        miens: "Mes prospects",
        relances: "À relancer",
        libres: "Libres",
      } as Record<string, string>,
      views: { liste: "Liste", carte: "Carte" },
      viewsLabel: "Affichage",
      listLabel: "Prospects",
      count: (n: number) =>
        n === 0
          ? "Aucun prospect"
          : n === 1
            ? "1 prospect"
            : `${n.toLocaleString("fr-FR")} prospects`,
      empty: "Aucun prospect ne correspond à votre recherche.",
      emptyZone: "Aucun prospect dans votre zone pour l'instant.",
      emptyBase:
        "La base des entreprises n'est pas encore importée. L'équipe MENAO s'en occupe depuis le back-office.",
      previous: "Page précédente",
      next: "Page suivante",
      pageOf: (page: number, pages: number) => `Page ${page} sur ${pages}`,
      followedByOther: "Suivi par un collègue",
      free: "Libre",
      rge: "RGE",
      nextAction: (date: string) => `Relance : ${date}`,
      nextActionLate: (date: string) => `En retard depuis le ${date}`,
      // Métier et « près de moi » (ADR 0452).
      tradesLabel: "Filtrer par métier",
      allTrades: "Tous les métiers",
      nearMe: {
        label: "Près de moi",
        active: "Près de moi",
        off: "Retirer le tri par distance",
        locating: "Position…",
        denied:
          "Position indisponible : autorisez la localisation pour MENAO dans les réglages du téléphone.",
      },
      mapLabel: "Carte des prospects",
      mapEmpty: "Aucun prospect localisé pour cette recherche.",
      mapLegend: { mine: "Mes prospects", free: "Libres", other: "Suivis par un collègue" },
      mapZoomIn: "Zoomer",
      mapZoomOut: "Dézoomer",
      mapRecenter: "Recentrer sur les prospects",
      mapLoading: "Chargement de la carte…",
      mapError: "La carte n'a pas pu se mettre à jour. Déplacez-la pour réessayer.",
      mapCluster: (count: number, mine = 0) =>
        `${count} entreprises ici${mine ? `, dont ${mine} à vous` : ""} : zoomer`,
    },
    status: {
      a_contacter: "À contacter",
      rdv_pris: "Rendez-vous pris",
      demo_faite: "Démo faite",
      pas_interesse: "Pas intéressé",
    } as Record<string, string>,
    stage: {
      inscrit: "Inscrit sur MENAO",
      valide: "Validé sur MENAO",
      abonne: "Abonné MENAO",
    } as Record<string, string>,
    detail: {
      back: "Terrain",
      // Fiche prospect (ADR 0452).
      pageTitle: "Fiche prospect",
      signUp: "Inscrire cet artisan",
      sms: "SMS",
      company: "L'entreprise",
      activity: "Activité",
      legalForm: "Forme juridique",
      created: "Création",
      staff: "Effectif",
      address: "Adresse",
      siret: "SIRET",
      directions: "Itinéraire",
      headOffice: "Siège",
      rge: "Qualifié RGE",
      followedByOther:
        "Ce prospect est suivi par un collègue. Pour éviter deux visites, voyez avec l'équipe avant de le démarcher.",
      follow: "Suivre ce prospect",
      followHint: "Il apparaîtra dans « Mes prospects », avec vos relances.",
      followTitle: "Mon suivi",
      statusLabel: "Étape",
      nextActionLabel: "Prochaine action (rendez-vous ou relance)",
      phoneLabel: "Téléphone",
      phoneHint: "Par exemple 06 12 34 56 78.",
      notesLabel: "Notes",
      notesHint: "Utiles au suivi seulement : jamais d'avis personnel. 2 000 caractères au plus.",
      save: "Enregistrer",
      saved: "Suivi enregistré.",
      release: "Ne plus suivre",
      releaseHint: "Le prospect redevient libre ; vos notes sont effacées.",
      // TODO(legal): information au premier contact et droit d'opposition (question n°2 pour l'avocat).
      firstContact:
        "Au premier contact : présentez-vous, dites que ses coordonnées viennent du registre public des entreprises, et proposez-lui de ne plus être contacté.",
      doNotContact: "Ne plus contacter",
      doNotContactHint:
        "Dès que l'artisan le demande. L'entreprise disparaît de la base pour tous les commerciaux et ne sera plus jamais importée.",
      doNotContactConfirm: "Confirmer : ne plus jamais contacter cette entreprise",
      doNotContactCancel: "Annuler",
      doNotContactDone: "C'est noté : l'entreprise ne sera plus contactée.",
      notFound: "Ce prospect n'existe plus dans la base.",
      // Tranches d'effectif salarié du registre Sirene (INSEE).
      staffBands: {
        NN: "Sans salarié",
        "00": "0 salarié",
        "01": "1 ou 2 salariés",
        "02": "3 à 5 salariés",
        "03": "6 à 9 salariés",
        "11": "10 à 19 salariés",
        "12": "20 à 49 salariés",
        "21": "50 à 99 salariés",
        "22": "100 à 199 salariés",
        "31": "200 à 249 salariés",
        "32": "250 à 499 salariés",
        "41": "500 à 999 salariés",
        "42": "1 000 à 1 999 salariés",
        "51": "2 000 à 4 999 salariés",
        "52": "5 000 à 9 999 salariés",
        "53": "10 000 salariés et plus",
      } as Record<string, string>,
    },
    day: {
      title: "Accueil",
      // En tête de l'accueil (ADR 0452).
      todo: {
        moneyTitle: (amount: string) => `${amount} de primes vous attendent`,
        moneyMissing: (what: string) =>
          `Pour être payé : ${what}, puis votre facture en un toucher.`,
        moneyInvoice: "Votre facture est préparée : vérifiez-la et émettez-la en un toucher.",
        missing: { rib: "votre RIB", facturation: "vos informations de facturation" },
        and: " et ",
        startTitle: "Bien démarrer",
        startCount: (done: number, total: number) => `${done} sur ${total}`,
      },
      intro: (date: string) => `Vos rendez-vous et vos relances du ${date}.`,
      appointments: "Rendez-vous aujourd'hui",
      appointmentsEmpty: "Aucun rendez-vous prévu aujourd'hui.",
      followUps: "Relances à faire",
      followUpsEmpty: "Aucune relance en retard. Bravo.",
      late: (date: string) => `En retard · prévue le ${date}`,
      at: (time: string) => `À ${time}`,
      // Conseil, pas une consigne : agents indépendants (ADR 0394).
      phoneTitle: "Un conseil pour vos appels",
      phoneText:
        "Les artisans décrochent plus volontiers à l'heure du déjeuner et en fin de journée. Par prudence, les appels restent en semaine, de 10 h à 13 h et de 14 h à 20 h.",
      call: "Appeler",
      allProspects: "Voir tous mes prospects",
      // Rendez-vous pris par la secrétaire vocale Manon (ADR 0226).
      camille: {
        title: "Rendez-vous pris par Manon",
        intro:
          "Manon, la secrétaire vocale de MENAO, réserve ces rendez-vous dans vos créneaux libres pour les artisans de votre zone qui veulent être accompagnés.",
        kinds: { appel: "Appel", visite: "Visite" } as Record<string, string>,
        email: "Écrire",
        cancel: "Annuler",
        cancelConfirm: "Confirmer l'annulation",
        cancelled: "Rendez-vous annulé : le créneau est de nouveau libre.",
        cancelHint: "Prévenez l'artisan : Manon ne le fait pas.",
      },
    },
    errors: {
      suspended: "Votre accès est suspendu.",
      unavailable: "Le service est momentanément indisponible. Réessayez dans quelques minutes.",
      date: "Date ou heure invalide.",
      phone: "Téléphone invalide : par exemple 06 12 34 56 78.",
    },
  },
  /**
   * Copilote du commercial (F-74, ADR 0223) : fiche de préparation, message (envoyé par le
   * commercial lui-même) et compte rendu dicté, sur la fiche d'un prospect suivi.
   */
  commercialCopilot: {
    title: "Copilote",
    subtitle: "IA · à relire avant usage",
    tabsLabel: "Outils du copilote",
    tabs: { brief: "Préparer ma visite", message: "Préparer un message", report: "Compte rendu" },
    brief: {
      empty:
        "En quelques secondes : qui il est, la demande dans sa zone, les arguments et les objections probables pour ce profil.",
      generate: "Préparer la fiche",
      regenerate: "Régénérer",
      pending: "Préparation de la fiche…",
      preparedOn: (date: string) => `Préparée le ${date}`,
      portrait: "Qui c'est",
      demandTitle: "La demande dans sa zone",
      demand: (count: number, trades: string, km: number, days: number) =>
        `${count} recherches ${deMot(trades)} à moins ${deMot(km)} km ces ${days} derniers jours.`,
      arguments: "Les arguments pour ce profil",
      objections: "Les objections probables",
      opening: "Pour lancer la conversation",
    },
    message: {
      channelLabel: "Canal",
      channels: {
        sms: "SMS",
        whatsapp: "WhatsApp",
        email: "E-mail",
        appel: "Script d'appel",
      } as Record<string, string>,
      generate: "Rédiger",
      regenerate: "Une autre version",
      pending: "Rédaction…",
      subjectLabel: "Objet",
      bodyLabel: "Message, modifiable",
      scriptLabel: "Script de 30 secondes, modifiable",
      hint: "Le message s'ouvre sur votre téléphone : relisez-le, puis envoyez-le vous-même.",
      openWhatsApp: "Ouvrir WhatsApp",
      openSms: "Ouvrir SMS",
      openEmail: "Ouvrir l'e-mail",
      call: "Appeler",
      copy: "Copier",
      copied: "Copié",
      // TODO(legal): information au premier contact et droit d'opposition (question n°2 pour
      // l'avocat), comme le rappel « firstContact » de la fiche.
      optOut:
        "Vos coordonnées professionnelles viennent du registre public des entreprises. Si vous ne souhaitez plus être contacté, répondez simplement STOP.",
    },
    report: {
      intro:
        "Dictez en sortant : ce qui s'est dit, son intérêt, ses objections et la suite. L'audio n'est jamais gardé.",
      transcriptLabel: "Ce qui s'est dit",
      transcriptPlaceholder:
        "Par exemple : démo faite, il aime le devis à la voix, trouve le prix élevé, rappeler jeudi après 17 h.",
      generate: "Rédiger le compte rendu",
      pending: "Rédaction du compte rendu…",
      tooShort: "Dites-en un peu plus : quelques mots au moins.",
      summaryLabel: "Compte rendu",
      interestLabel: "Intérêt",
      interests: { chaud: "Chaud", tiede: "Tiède", froid: "Froid" } as Record<string, string>,
      objectionsLabel: "Objections entendues",
      objectionsHint: "Une par ligne, 3 au plus.",
      statusLabel: "Étape",
      nextKindLabel: "Prochaine action",
      nextKinds: { appel: "Appel", visite: "Visite", message: "Message" } as Record<string, string>,
      noNext: "Aucune",
      nextAtLabel: "Quand",
      nextLabelLabel: "Quoi",
      followUpLabel: "Message de suivi, modifiable",
      doNotContact:
        "Il a demandé à ne plus être contacté : enregistrez, puis touchez « Ne plus contacter » en bas de la fiche.",
      save: "Enregistrer dans le suivi",
      saved: "Compte rendu enregistré : l'étape et la prochaine action du suivi sont à jour.",
      restart: "Recommencer",
      dictation: {
        start: "Dicter le compte rendu",
        stop: "Arrêter la dictée",
        listening: (seconds: number) => `Écoute… ${seconds} s`,
        transcribing: "Transcription en cours…",
        denied:
          "Le micro n'est pas autorisé. Autorisez-le dans les réglages de votre navigateur pour dicter.",
        unsupported: "La dictée n'est pas disponible sur ce navigateur : écrivez le compte rendu.",
        failed: "La transcription a échoué. Réessayez ou écrivez le compte rendu.",
        rate_limited: "Trop de dictées en peu de temps. Réessayez dans une heure.",
        limit: "Dictée limitée à 2 minutes.",
        quiet: "On ne vous entend pas…",
        silent:
          "Aucun son capté : vérifiez que votre micro n'est pas coupé et qu'il est bien choisi dans votre navigateur, puis réessayez.",
      },
    },
    history: {
      title: "Comptes rendus",
      next: (label: string) => `Suite prévue : ${label}`,
    },
    errors: {
      rejected:
        "Le texte proposé ne respectait pas les règles du guide terrain. Réessayez, ou rédigez-le vous-même.",
      rate_limited: "Limite du jour atteinte pour le copilote. Réessayez demain.",
      not_followed: "Suivez d'abord ce prospect pour utiliser le copilote.",
      unavailable: "Le copilote est momentanément indisponible. Réessayez dans quelques minutes.",
      summary: "Le compte rendu est vide.",
      objections: "3 objections au plus, de 120 caractères chacune.",
      label: "120 caractères au plus.",
    },
  },
  /**
   * Simulateur d'entraînement des commerciaux (F-74, ADR 0224) : un artisan joué par l'IA, puis
   * la note d'un coach. Personnages fictifs.
   */
  commercialTraining: {
    // Rangé dans le guide terrain : aucune nouvelle entrée de menu.
    guideRow: {
      label: "Entraînement",
      title: "S'entraîner face à un artisan",
      detail: "Un artisan joué par l'IA, puis la note d'un coach sur 20 avec 3 conseils.",
    },
    back: "Guide terrain",
    metaTitle: "S'entraîner — MENAO",
    title: "S'entraîner",
    intro:
      "Face à un artisan joué par l'IA, entraînez-vous à l'accroche, aux objections et à la conclusion. Un coach note ensuite l'échange sur 20, avec 3 conseils.",
    choose: "Choisissez votre artisan",
    idle: "Choisissez un artisan pour commencer l'échange.",
    current: "En cours",
    personas: {
      mefiant: {
        label: "Le méfiant",
        description: "Plombier installé depuis 25 ans, déjà déçu par une plateforme.",
        opener: "Oui ? C'est pour quoi ?",
      },
      presse: {
        label: "Le pressé",
        description: "Électricien sur un chantier, deux minutes devant lui.",
        opener: "Allô ? Oui, je suis sur un chantier, faites vite.",
      },
      autre_plateforme: {
        label: "Déjà sur une plateforme",
        description: "Peintre qui achète déjà des contacts à l'unité.",
        opener: "Bonjour. Vous vendez quoi ?",
      },
      debutant: {
        label: "Le débutant",
        description: "Menuisier micro-entrepreneur installé depuis 4 mois, budget serré.",
        opener: "Bonjour ! Oui, c'est moi le menuisier. Je vous écoute.",
      },
      patron: {
        label: "Le patron",
        description: "Gérant d'une maçonnerie de 10 salariés, carnet plein.",
        opener: "Bonjour. J'ai cinq minutes entre deux rendez-vous, je vous écoute.",
      },
    } as Record<string, { label: string; description: string; opener: string }>,
    artisan: "Artisan",
    you: "Vous",
    turns: (count: number, max: number) => `${count} sur ${max} messages`,
    placeholder: "Votre réponse…",
    inputLabel: "Votre message à l'artisan",
    send: "Envoyer",
    thinking: "L'artisan répond…",
    finish: "Terminer et voir ma note",
    finishHint: (min: number) => `La note est possible après ${min} messages.`,
    ended: {
      accord: "L'artisan est d'accord pour la suite.",
      refus: "L'artisan a mis fin à l'échange.",
    } as Record<string, string>,
    limit: "Dernier message de la séance : place à la note.",
    coachPending: "Le coach relit l'échange…",
    scoreLabel: "Votre note",
    score: (total: number) => `${total}/20`,
    criteria: {
      accroche: "Accroche",
      ecoute: "Écoute",
      objections: "Objections",
      regles: "Règles",
      conclusion: "Conclusion",
    } as Record<string, string>,
    criterionScore: (score: number) => `${score} sur 4`,
    strengths: "Vos points forts",
    tips: "3 conseils pour la prochaine fois",
    breaches: "Règles enfreintes",
    again: "Recommencer avec cet artisan",
    change: "Changer d'artisan",
    history: {
      title: "Mes dernières séances",
      row: (persona: string, total: number) => `${persona} · ${total}/20`,
    },
    errors: {
      rate_limited: "Limite du jour atteinte pour l'entraînement. Réessayez demain.",
      forbidden: "L'entraînement est réservé aux commerciaux actifs.",
      unavailable: "Le simulateur est momentanément indisponible. Réessayez dans quelques minutes.",
    },
  },
  /** Équipe et pilotage des conseillers (F-199, lot 88, ADR 0399). */
  commercialTeam: {
    hot: {
      title: "Contacts chauds",
      tab: (n: number) => `Contacts chauds${n ? ` (${n})` : ""}`,
      intro:
        "Ces artisans ont déjà montré de l'intérêt pour MENAO. Appelez dans la journée : c'est le meilleur moment.",
      mine: "À vous",
      sector: "Dans votre secteur",
      others: "Hors secteur",
      empty:
        "Aucun contact chaud pour le moment. Vous êtes prévenu dès qu'un artisan de votre secteur arrive.",
      source: {
        inscription: "Inscription pas finie",
        pub: "Venu de nos publicités",
        rappel: "Demande de rappel",
      } as Record<string, string>,
      reason: {
        inscription: "A commencé son inscription sans la finir.",
        pub: "Venu de nos publicités.",
        rappel: "A demandé à être rappelé depuis la page Pro.",
      } as Record<string, string>,
      pubBonus: "Prime publicité à la validation",
      missing: (steps: string) => `Il manque : ${steps}.`,
      claim: "Je m'en occupe",
      claiming: "Un instant…",
      reserved: (when: string) => `Réservé au conseiller du secteur jusqu'au ${when}`,
      open: "Ouvrir",
      keepUntil: (day: string) => `À vous jusqu'au ${day}`,
      back: "Contacts chauds",
      where: "Où il en est",
      ready: "Message prêt",
      call: "Appeler",
      sms: "SMS",
      whatsapp: "WhatsApp",
      email: "E-mail",
      counted:
        "S'il finit son inscription, il est compté comme votre inscrit : prime de validation, puis prime d'abonnement.",
      countedPub:
        "Venu de nos publicités : prime publicité à la validation, puis la prime d'abonnement de sa formule.",
      release: "Je ne peux pas m'en occuper : le rendre à l'équipe",
      released: "Contact rendu à l'équipe.",
      notFound: "Ce contact n'est plus disponible.",
      errors: { generic: "Action impossible pour le moment. Réessayez." },
    },
    announcements: {
      title: "Annonces",
      badge: "Annonce MENAO",
      by: (when: string, author: string | null) => (author ? `${when} · ${author}` : when),
      read: "Lu",
      previous: "Annonces précédentes",
      empty: "Aucune annonce pour le moment.",
      back: "Outils",
    },
    challenge: {
      eyebrow: "Défi d'équipe",
      of: (target: number) => `sur ${target}`,
      remaining: (n: number, days: number) => `Encore ${n} en ${days} jour${days > 1 ? "s" : ""}.`,
      reached: "Objectif atteint : bravo à toute l'équipe !",
      reward: (r: string) => `À l'arrivée : ${r}.`,
      contributions: "Qui a contribué",
      contributionsHint: "par ordre alphabétique · validés pendant le défi",
      you: "(vous)",
      free: "Participer est libre. Le défi ne change ni vos primes ni votre contrat, et personne n'est jugé sur sa part.",
      none: "Pas de défi en cours.",
      see: "Voir le défi",
      back: "Accueil",
    },
    admin: {
      hotTitle: "Contacts chauds",
      hotLead: (claimed: number, total: number) =>
        `pris sous 48 h : ${claimed} sur ${total} ce mois-ci`,
      hotColumns: { company: "Artisan", source: "Source", city: "Commune", who: "Qui l'a" },
      taken: (name: string) => `${name} · pris`,
      offered: "proposé au secteur",
      free: "ouvert à tous",
      done: "terminé",
      hotEmpty: "Aucun contact chaud pour le moment.",
      announceTitle: "Nouvelle annonce",
      announceFields: {
        title: "Titre",
        body: "Texte",
        linkUrl: "Lien (facultatif) : /commercial/guide ou https://…",
        linkLabel: "Libellé du lien",
        important: "Importante : envoyer aussi en notification",
      },
      publish: "Publier l'annonce",
      published: "Annonce publiée.",
      remove: "Retirer",
      recent: "Annonces publiées",
      challengeTitle: "Défi d'équipe",
      challengeFields: {
        title: "Objectif commun (texte affiché)",
        target: "Nombre d'artisans validés, pour toute l'équipe",
        startsOn: "Du",
        endsOn: "Au",
        reward: "À l'arrivée (facultatif)",
      },
      challengeHint:
        "Un défi est collectif : pas d'objectif par personne, pas de classement, aucune incidence sur les primes.",
      launch: "Lancer le défi",
      launched: "Défi lancé.",
      end: "Terminer le défi",
      current: (title: string, done: number, target: number) =>
        `En cours : ${title} (${done} sur ${target})`,
      pilotLink: "Pilotage",
      mapLink: "Carte des zones",
    },
    pilot: {
      title: "Pilotage des conseillers",
      lead: "Des visites à l'abonnement payant, par conseiller. Pour les associés.",
      periods: { mois: "Ce mois-ci", trimestre: "Trimestre", debut: "Depuis le début" } as Record<
        string,
        string
      >,
      team: "L'équipe",
      steps: {
        visites: "Visites",
        inscrits: "Inscrits",
        valides: "Validés",
        abonnes: "Abonnés payants",
      },
      rates: (visit: string, sub: string) =>
        `Visite → validé : ${visit}. Validé → abonné payant : ${sub}.`,
      watch: "À regarder",
      watchLow: (name: string, visits: number, validated: number) =>
        `${name} : ${visits} visites, ${validated} validé${validated > 1 ? "s" : ""}. Lui proposer une séance d'entraînement ?`,
      watchBlocked: (n: number) =>
        `${n} dossier${n > 1 ? "s" : ""} bloqué${n > 1 ? "s" : ""} depuis plus de 7 jours dans l'équipe.`,
      watchBest: (name: string, n: number) =>
        `${name} : ${n} abonné${n > 1 ? "s" : ""} payant${n > 1 ? "s" : ""}, la meilleure suite après validation.`,
      watchNone: "Rien de particulier pour le moment.",
      columns: {
        name: "Conseiller",
        suivis: "Prospects suivis",
        visites: "Visites",
        inscrits: "Inscrits",
        valides: "Validés",
        abonnes: "Abonnés payants",
        rate: "Visite → validé",
      },
      note: "Chiffres réels : comptes rendus pour les visites, inscriptions avec le code, validations, premier paiement après l'essai. Aucun objectif individuel imposé.",
      back: "Commerciaux",
    },
    map: {
      title: "Carte des zones",
      lead: "Où l'équipe travaille, et où personne n'est passé depuis 30 jours.",
      legend: { bonne: "50 % et plus", moyenne: "10 à 50 %", faible: "moins de 10 %" },
      size: "Taille : nombre d'artisans",
      unworked: "Zones non travaillées",
      unworkedHint: "les plus grandes d'abord",
      artisans: (n: number) => `${n.toLocaleString("fr-FR")} artisans`,
      share: (pct: number) => (pct === 0 ? "aucun suivi" : `${pct} % suivis`),
      assign: "Confier à",
      assignButton: "Confier",
      assigned: "Commune ajoutée au secteur.",
      choose: "Choisir un conseiller",
      note: "Calculée sur les prospects du fichier des entreprises (position et commune), les suivis et les comptes rendus de 30 jours. « Confier » ajoute le code postal au secteur du conseiller.",
      empty: "Pas encore de prospects importés pour ce département.",
      back: "Commerciaux",
    },
  },
  /** Coach de poche des conseillers (F-198, lot 87, ADR 0398). */
  commercialCoach: {
    next: {
      eyebrow: "Votre prochaine action",
      then: "Ensuite",
      thenHint: "dans cet ordre",
      done: "C'est fait",
      later: "Autre chose d'abord",
      call: "Appeler",
      open: "Ouvrir",
      relaunch: "Relancer",
      resend: "Renvoyer le lien",
      tour: "Ma tournée",
      title: {
        fin_essai: (name: string) => `Appeler ${name}`,
        rdv: (name: string, time: string) => `Rendez-vous à ${time} : ${name}`,
        bloque: (name: string) => `Relancer ${name}`,
        relance: (name: string) => `Recontacter ${name}`,
        lien: (name: string) => `Renvoyer le lien à ${name}`,
        tournee: "Continuer votre tournée",
      },
      reason: {
        fin_essai: (when: string) =>
          `Son essai se termine ${when}. Un appel pour l'aider à bien démarrer, c'est votre meilleure chance qu'il continue.`,
        rdv: "Préparez la visite avec le copilote avant d'y aller.",
        bloque: (days: number, steps: string) =>
          `Son dossier n'avance plus depuis ${days} jour${days > 1 ? "s" : ""}${steps ? ` : il manque ${steps}` : ""}.`,
        relance: (when: string) => `Relance prévue ${when}.`,
        relanceLate: (date: string) => `En retard : la relance était prévue le ${date}.`,
        lien: "Le lien d'inscription préparé n'est pas encore ouvert.",
        tournee:
          "Rien d'urgent : place au terrain. Votre tournée est prête dans Terrain › Tournée.",
      },
      chips: { prime: "Prime d'abonnement en jeu", today: "aujourd'hui", tomorrow: "demain" },
      objection: "Une objection ?",
      objectionHint: "Dites-la, la réponse arrive en 2 lignes",
      week: "Votre semaine",
      weekHint: "Le bilan et les conseils du lundi",
    },
    objection: {
      back: "Outils",
      title: "Une objection ?",
      intro: "Touchez le micro et dites ce que l'artisan vous répond, ou choisissez une objection.",
      or: "ou choisissez-en une :",
      typeLabel: "Ou écrivez-la",
      submit: "Obtenir la réponse",
      thinking: "Réponse en cours…",
      heSays: "Il vous dit",
      say: "À dire",
      ask: "Puis demandez",
      another: "Une autre",
      fresh: "Nouvelle objection",
      privacy:
        "Réponses tirées du guide terrain et des offres en vigueur. Rien n'est gardé : ni la voix, ni le texte.",
      dictation: {
        start: "Dire l'objection",
        stop: "Terminer",
        listening: "Écoute…",
        transcribing: "Transcription…",
      },
      errors: {
        invalid: "Dites ou écrivez l'objection en quelques mots.",
        plafond_mois: "Le coach est en pause jusqu'au mois prochain (plafond de dépenses atteint).",
        rate_limited: "Trop de demandes d'affilée : réessayez dans un moment.",
        forbidden: "Le coach est réservé aux conseillers actifs.",
        unavailable: "Le coach est indisponible pour le moment. Réessayez dans quelques minutes.",
      } as Record<string, string>,
    },
    phone: {
      title: "Téléphone",
      missing: "Pas dans le fichier des entreprises",
      find: "Trouver le numéro",
      finding: "Recherche sur le web (site, Google, Pages Jaunes)…",
      found: "Trouvé",
      foundUnchecked: "Trouvé, à vérifier",
      source: (host: string) => `Sur ${host}`,
      view: "Voir",
      check:
        "Vérifiez avant d'appeler : MENAO a retrouvé ce numéro et le nom de l'entreprise sur la page.",
      checkUnchecked:
        "Ce site ne se laisse pas relire par MENAO : ouvrez la source et vérifiez le nom avant de garder ce numéro.",
      keep: "Garder ce numéro",
      wrong: "Pas le bon",
      kept: "Numéro gardé dans votre suivi.",
      notFound:
        "MENAO n'a pas trouvé de numéro fiable. Rien n'est inventé : cherchez vous-même en un toucher.",
      searchYourself: "Chercher moi-même",
      searchGoogle: "Sur Google",
      searchPagesJaunes: "Sur Pages Jaunes",
      rule: "Seulement un numéro professionnel publié pour l'entreprise (son site, sa fiche Google, Pages Jaunes, sa page Facebook), jamais un numéro surtaxé.",
      errors: {
        plafond_jour: "Recherches du jour épuisées : réessayez demain.",
        plafond_mois: "Recherches en pause jusqu'au mois prochain (plafond de dépenses atteint).",
        forbidden: "Ce prospect est suivi par un autre conseiller.",
        unavailable: "Recherche impossible pour le moment. Réessayez dans quelques minutes.",
      } as Record<string, string>,
    },
    voice: {
      mode: "Comment s'entraîner",
      written: "Par écrit",
      aloud: "À voix haute",
      aloudHint: "L'IA joue l'artisan au téléphone. Rien n'est enregistré.",
      start: "Appeler",
      connecting: "Connexion…",
      live: "Entraînement · appel en cours",
      heSaid: "Il vient de dire",
      mute: "Muet",
      unmute: "Micro",
      hangUp: "Raccrocher",
      remaining: (min: number) => `${min} min d'entraînement à voix haute aujourd'hui`,
      reviewing: "Le coach écoute l'échange…",
      tooShort: "Appel trop court pour une note : échangez au moins 3 répliques.",
      again: "Rappeler",
      change: "Un autre artisan",
      errors: {
        plafond_jour: "Minutes à voix haute épuisées pour aujourd'hui : entraînez-vous par écrit.",
        plafond_mois:
          "Entraînement à voix haute en pause jusqu'au mois prochain : entraînez-vous par écrit.",
        unavailable:
          "Entraînement à voix haute indisponible pour le moment : entraînez-vous par écrit.",
        denied: "Autorisez le micro pour MENAO dans les réglages du téléphone.",
      } as Record<string, string>,
    },
    week: {
      back: "Accueil",
      title: "Ma semaine",
      range: (from: string, to: string) => `Du ${from} au ${to}`,
      reviewTitle: "Le bilan du lundi",
      reviewRange: (from: string, to: string) => `Semaine du ${from} au ${to}`,
      stats: { visites: "visites", inscrits: "inscrits", valides: "validés" },
      tipsTitle: "Conseils pour cette semaine",
      noTips:
        "Pas de conseils cette semaine : ils viennent de vos comptes rendus. Dictez-les après chaque visite, le coach s'en sert le lundi suivant.",
      none: "Le bilan arrive le lundi matin.",
      useful: "Utile",
      notForMe: "Pas pour moi",
      thanks: "Merci, c'est noté.",
    },
    admin: {
      title: "Coach IA des conseillers",
      lead: "Ce que coûte chaque outil ce mois-ci et les plafonds. La prochaine action, calculée par des règles, est gratuite.",
      figures: {
        cost: "Coût du coach ce mois-ci",
        perAdvisor: "Par conseiller",
        tips: "Bilans jugés utiles",
        advisors: (n: number) => `${n} conseiller${n > 1 ? "s" : ""}`,
        budget: (amount: string) => `plafond du mois : ${amount} pour tous`,
        tipsValue: (useful: number, total: number) => `${useful} sur ${total}`,
        tipsHint: "« Utile » le lundi",
      },
      columns: { tool: "Outil", units: "Ce mois-ci", unit: "Coût unitaire", cost: "Coût" },
      tools: {
        objection: "Réponses aux objections",
        bilan: "Bilans du lundi",
        numero: "Trouver le numéro",
        voix: "Entraînement à voix haute",
      } as Record<string, string>,
      unitCost: {
        objection: "moins de 1 ¢",
        bilan: "1 ¢",
        numero: "3 ¢",
        voix: "18 ¢ / min",
      } as Record<string, string>,
      minutes: (n: number) => `${n} min`,
      settings: "Plafonds",
      voice: "Minutes à voix haute par jour",
      phone: "Recherches de numéro par jour",
      budget: "Plafond du mois, tous outils (€)",
      perAdvisor: "par conseiller",
      budgetHint: "au-delà : outils payants en pause",
      save: "Enregistrer",
      saved: "Plafonds enregistrés.",
      note: "Coûts estimés d'après les tarifs publics (modèle, recherche web, voix) ; journal des appels sans donnée personnelle.",
    },
  },
  /** Gains, relevé du 25 et facture des conseillers (F-197, lot 86, ADR 0397). */
  commercialGains: {
    hero: {
      earned: (month: string) => `Gagné en ${month}`,
      detail: (validated: number, subscribed: number) =>
        `${validated} validé${validated > 1 ? "s" : ""} · ${subscribed} abonné${subscribed > 1 ? "s" : ""} · HT`,
      upcoming: "À venir",
      upTo: (amount: string) => `jusqu'à ${amount}`,
      paid: (year: string) => `Payé en ${year}`,
      upcomingHint: (n: number) =>
        n === 0 ? "Rien en cours" : `${n} prime${n > 1 ? "s" : ""} possible${n > 1 ? "s" : ""}`,
      paidHint: "Virements reçus",
      seeUpcoming: "Voir le détail",
    },
    steps: {
      title: (month: string) =>
        `${month.charAt(0).toUpperCase()}${month.slice(1)}, étape par étape`,
      titleShort: (month: string) => `${month.charAt(0).toUpperCase()}${month.slice(1)}`,
      primes: "Primes comptées",
      primesDetail: (amount: string) => `${amount} HT`,
      primesNone: "Pas encore de prime ce mois-ci",
      releve: (month: string) => `Relevé ${deMot(month)}`,
      releveOn: (day: string) => `Le ${day}`,
      facture: "Votre facture",
      factureTodo: (day: string) => `À émettre avant le ${day} : préparée, un toucher`,
      factureLate: "À émettre dès que possible : préparée, un toucher",
      factureDone: (day: string) => `Émise le ${day}`,
      virement: "Virement",
      virementPlanned: (day: string) => `Prévu le ${day}`,
      virementDone: (day: string) => `Fait le ${day}`,
      cta: "Voir le relevé et émettre ma facture",
      ctaShort: "Relevé et facture",
      ctaView: "Voir le relevé et ma facture",
    },
    months: { title: "Six derniers mois", caption: "Primes comptées, mois par mois (HT)" },
    // Argent qui attend une action du conseiller (lot 106, ADR 0453).
    waiting: {
      title: (amount: string) => `${amount} vous attendent`,
      infos: (what: string) =>
        `Votre facture n'est pas encore émise. Déposez ${what} : elle sera prête en un toucher.`,
      facture: "Votre facture est préparée : vérifiez-la et émettez-la en un toucher.",
      cta: "Compléter et facturer",
      ctaBill: "Émettre ma facture",
    },
    bonusesDetail: (n: number) => `Le détail de mes primes (${n})`,
    sector: "Mon secteur et objectif par métier",
    previous: {
      title: "Relevés et factures",
      row: (month: string, amount: string) => `${month} · ${amount}`,
      paidOn: (day: string) => `payé le ${day}`,
      invoiceMissing: "facture à émettre",
      waiting: "virement à venir",
      pdf: "PDF",
      empty: "Votre premier relevé arrivera le 25.",
    },
    table: {
      title: "Primes du mois",
      artisan: "Artisan",
      prime: "Prime",
      countedOn: "Comptée le",
      amount: "Montant HT",
      state: "État",
      empty: "Pas encore de prime ce mois-ci.",
    },
    upcoming: {
      back: "Mes gains",
      title: (amount: string) => `À venir : jusqu'à ${amount}`,
      intro:
        "Les primes qui arrivent si vos artisans vont jusqu'au bout. Ce n'est pas une promesse : un dossier peut être refusé, un essai peut s'arrêter.",
      verification: "Dossier envoyé · en vérification",
      essai: (day: string | null, plan: string | null) =>
        [day ? `Essai jusqu'au ${day}` : "En essai", plan ? `${plan} choisie` : null]
          .filter(Boolean)
          .join(" · "),
      dossier: "Inscrit · dossier à compléter",
      when: {
        verification: "si validé",
        essai: "s'il continue",
        dossier: "après validation",
      } as Record<string, string>,
      tip: (name: string) =>
        `Le plus rapide : ${name}, dont le dossier n'est pas complet. « Relancer » est sur l'Accueil.`,
      empty:
        "Aucune prime en cours pour le moment : chaque artisan inscrit avec votre code en ajoute une.",
    },
    statement: {
      back: "Mes gains",
      title: (month: string) => `Votre facture ${deMot(month)}`,
      status: { ready: "Prête", preparee: "Émise", deposee: "Déposée", paid: "Payée" },
      lines: (n: number, day: string) => `${n} prime${n > 1 ? "s" : ""}, relevé du ${day}`,
      vat: "TVA",
      vatExempt: "non applicable (293 B)",
      vatRate: "20 %",
      vatUnknown: "selon votre facture",
      toPay: "À payer",
      transfer: "Virement",
      transferOn: (day: string) => day,
      viewInvoice: "Voir la facture (PDF)",
      viewStatement: "Voir le relevé (PDF)",
      viewDeposited: "Voir ma facture déposée",
      confirm: "J'ai vérifié le relevé et les informations de ma facture, et je l'émets.",
      issue: "Émettre ma facture",
      issuing: "Émission…",
      issued: (number: string) => `Facture ${number} émise. Merci : le virement suit.`,
      own: {
        title: "Vous faites vos factures vous-même ?",
        text: "Déposez la vôtre (PDF), établie sur la base du relevé.",
        number: "Numéro de votre facture (facultatif)",
        action: "Déposer ma facture",
        replace: "Remplacer ma facture",
        uploading: "Envoi…",
      },
      note: "Une fois émise, la facture n'est plus modifiable. Pour une erreur, écrivez à l'équipe : elle se corrige par un avoir.",
      needBilling:
        "Renseignez d'abord vos informations de facturation : votre facture est préparée à partir d'elles.",
      billingLink: "Mes informations de facturation",
      notFound: "Ce relevé n'existe pas ou n'est plus disponible.",
      errors: {
        confirm: "Cochez la case pour confirmer que vous avez vérifié la facture.",
        locked: "Une facture existe déjà pour ce relevé.",
        invalid: "Ce numéro de facture est déjà utilisé.",
        invalid_type: "Format refusé : un PDF, s'il vous plaît.",
        too_large: "Fichier trop lourd : 10 Mo au plus.",
        not_found: "Relevé introuvable.",
        unavailable: "Envoi impossible pour le moment. Réessayez.",
      } as Record<string, string>,
    },
    document: {
      back: "Retour",
      print: "Imprimer ou enregistrer en PDF",
      printHint: "Choisissez « Enregistrer au format PDF » dans la fenêtre d'impression.",
      statementTitle: (month: string) => `Relevé des primes · ${month}`,
      period: (from: string, to: string, issued: string) =>
        `Primes acquises du ${from} au ${to} · édité le ${issued}`,
      agent: "Agent",
      agentRole: "Agent commercial",
      rsac: (numero: string, greffe: string | null) =>
        greffe ? `RSAC ${greffe} ${numero}` : `RSAC ${numero}`,
      principal: "Mandant",
      columns: { artisan: "Artisan", prime: "Prime", acquired: "Acquise le", amount: "Montant HT" },
      kind: { validation: "Validation", abonnement: "Abonnement" } as Record<string, string>,
      total: "Total des primes HT",
      rights:
        "Pour chaque prime : l'artisan inscrit avec votre code, l'événement qui la déclenche (dossier validé, premier paiement de l'abonnement) et sa date. Vous pouvez demander à MENAO les extraits utiles de ses documents comptables (art. R134-3 du Code de commerce).",
      invoiceHint: (payout: string) =>
        `Facture à émettre sur la base de ce relevé, avec la TVA de votre régime. Virement le ${payout} si la facture est reçue avant le 28.`,
      invoiceTitle: (number: string) => `Facture ${number}`,
      draftTitle: "Facture préparée (aperçu)",
      draft: "Aperçu : la facture n'est pas encore émise. Son numéro sera donné à l'émission.",
      issuedDue: (issued: string, due: string) => `Émise le ${issued} · échéance le ${due}`,
      billedTo: "Facturé à",
      objectLabel: "Objet :",
      object: (month: string, day: string) =>
        `commissions d'agent commercial, ${month} (relevé du ${day})`,
      totalHt: "Total HT",
      vat: "TVA",
      vat20: "TVA 20 %",
      totalDue: "Total à payer",
      siret: (siret: string) => `SIRET ${siret}`,
      vatNumber: (n: string) => `N° TVA ${n}`,
      payment: (iban: string) => `Paiement par virement sur le compte du RIB déposé · IBAN ${iban}`,
      terms:
        "Pas d'escompte pour paiement anticipé. Pénalités de retard : trois fois le taux d'intérêt légal ; indemnité forfaitaire pour frais de recouvrement : 40 €.",
      deposited: "Facture déposée par le conseiller (PDF) :",
      openDeposited: "Ouvrir la facture déposée",
    },
    billing: {
      back: "Outils",
      title: "Mes informations de facturation",
      intro:
        "Une seule fois : elles servent à préparer votre facture chaque mois, à votre nom, à partir du relevé du 25.",
      name: "Nom ou raison sociale",
      siret: "SIRET",
      siretHint: "Celui de votre activité d'agent commercial.",
      address: "Adresse",
      vat: "TVA",
      franchise: "Franchise en base",
      assujetti: "Assujetti",
      vatHint:
        "Franchise : « TVA non applicable, art. 293 B du CGI » sur vos factures. Assujetti : votre numéro de TVA et 20 % ajoutés.",
      vatNumber: "Numéro de TVA intracommunautaire",
      first: "Première facture",
      prefix: "Préfixe",
      number: "Numéro",
      firstHint: (example: string) =>
        `Votre première facture portera le numéro ${example}. Le numéro suit ensuite tout seul, sans trou.`,
      locked: (next: string) =>
        `Prochaine facture : ${next}. La numérotation ne se change plus après la première facture émise.`,
      iban: "IBAN",
      ibanHint: "Celui du RIB déposé : vos primes y sont virées.",
      rib: "RIB",
      ribDone: (day: string) => `Déposé le ${day}`,
      ribTodo: "Pas encore déposé",
      ribAction: "Déposer",
      ribReplace: "Remplacer",
      save: "Enregistrer",
      saved: "Informations enregistrées : vos factures seront préparées à votre nom.",
      errors: {
        name: "Nom ou raison sociale : entre 2 et 120 caractères.",
        siret: "SIRET invalide : 14 chiffres.",
        address: "Adresse : entre 5 et 250 caractères.",
        vatNumber: "Numéro de TVA invalide (par exemple FR12345678901).",
        iban: "IBAN invalide : vérifiez-le sur votre RIB.",
        prefix: "Préfixe : lettres, chiffres et tirets, 20 au plus.",
        number: "Numéro : un nombre entre 1 et 999 999.",
      },
    },
    admin: {
      title: "Relevés et virements",
      lead: "Les relevés sont édités automatiquement le 25. Factures reçues avant le 28 : virement le dernier jour du mois.",
      month: "Mois",
      figures: {
        statements: (day: string) => `Relevés du ${day}`,
        statementsHint: "édités automatiquement",
        invoices: "Factures reçues",
        invoicesValue: (received: number, total: number) => `${received} sur ${total}`,
        invoicesHint: "avant le 28 : virement en fin de mois",
        toPay: "À virer",
        toPayHint: "factures reçues, pas encore payées",
      },
      columns: {
        commercial: "Conseiller",
        statement: "Relevé",
        invoice: "Facture",
        amount: "Montant",
        transfer: "Virement",
      },
      invoice: {
        preparee: (n: string) => `Émise · ${n}`,
        deposee: "Déposée (PDF)",
        waiting: "En attente",
      },
      ttc: "TTC",
      htOnly: "HT (facture déposée)",
      reference: "Référence du virement",
      markPaid: "Marquer payé",
      marked: "Virement enregistré.",
      paidOn: (day: string) => `Payé le ${day}`,
      afterReceipt: "après réception",
      noIban: "IBAN manquant",
      view: "Relevé",
      viewInvoice: "Facture",
      transfers: "Télécharger le fichier de virement",
      ledger: "Exporter pour le comptable",
      note: "« Marquer payé » enregistre la date et la référence du virement : le conseiller le voit dans « Mes gains ». Le fichier de virement se charge dans la banque ; MENAO ne vire rien automatiquement.",
      empty: "Aucun relevé ce mois-ci.",
    },
  },
  /** Résultats et primes des commerciaux (F-65, lot 3, ADR 0207). */
  commercialResults: {
    title: "Gains",
    intro: "Vos primes, leur relevé du 25 et leur virement en fin de mois.",
    // Ma semaine, objectif commun et classement (F-184, lot 78, ADR 0381).
    pace: {
      weekLabel: (from: string, to: string) => `Ma semaine · du ${from} au ${to}`,
      ringLabel: (done: number, goal: number) =>
        `${done.toLocaleString("fr-FR")} validé${done > 1 ? "s" : ""} sur ${goal.toLocaleString("fr-FR")} cette semaine`,
      validated: "validés",
      remaining: (n: number) => `Encore ${n} validé${n > 1 ? "s" : ""} d'ici dimanche.`,
      reached: "Objectif de la semaine atteint. Bravo !",
      noGoal: "Votre objectif commence la semaine de votre arrivée.",
      pending: (n: number) =>
        n === 0
          ? "Aucun de vos inscrits n'attend la vérification de son dossier."
          : n === 1
            ? "1 de vos inscrits attend la vérification de son dossier : s'il est validé cette semaine, il compte."
            : `${n} de vos inscrits attendent la vérification de leur dossier : s'ils sont validés cette semaine, ils comptent.`,
      signups: "Inscrire un artisan",
      myDay: "Accueil",
      hintLabel: "Repère :",
      hint: (goal: number, visits: number) =>
        `${goal} validés par semaine, c'est en général ${visits} visites par jour, 4 jours par semaine. Vous organisez vos journées comme vous voulez.`,
      hintShort: (visits: number) =>
        `Repère : environ ${visits} visites par jour, 4 jours par semaine. Vos horaires, c'est vous qui les choisissez.`,
      weeksTitle: "Semaine par semaine",
      weeksCaption: "Mes artisans validés des 8 dernières semaines, face à l'objectif",
      week: "Semaine",
      goal: "objectif",
      weeksNote: (weeks: number, ramp: number, goal: number) =>
        weeks > 0
          ? `Les ${weeks} premières semaines : démarrage à ${ramp} par semaine, puis ${goal}. La semaine en cours est en pointillés.`
          : `${goal} par semaine. La semaine en cours est en pointillés.`,
      team: {
        label: "Objectif commun",
        count: (goal: number, day: string | null) =>
          `artisans validés sur ${goal.toLocaleString("fr-FR")}${day ? ` au ${day}` : ""}`,
        expected: (n: number) =>
          `Le trait blanc, c'est où l'équipe devrait en être (${n.toLocaleString("fr-FR")}).`,
        needed: (n: number) => `Il en faut ${n} par semaine d'ici là : chaque validé compte.`,
        done: "Objectif atteint : bravo à toute l'équipe !",
      },
      ranking: {
        title: "L'équipe",
        lead: "validés, moyenne sur 4 semaines",
        you: "(vous)",
        perWeek: "par semaine",
        perWeekShort: "/ sem.",
      },
      email: "Chaque lundi à 8 h, un e-mail : votre semaine passée et l'objectif de la nouvelle.",
      unavailable: "Le suivi de votre semaine est momentanément indisponible.",
    },
    figures: {
      signups: "Inscrits",
      validated: "Validés",
      subscribed: "Abonnés",
      thisMonth: (n: number) => `${n.toLocaleString("fr-FR")} ce mois-ci`,
      total: (n: number) => `${n.toLocaleString("fr-FR")} au total`,
    },
    objective: (done: number, target: number) =>
      `Objectif du mois : ${done.toLocaleString("fr-FR")} validé${done > 1 ? "s" : ""} sur ${target.toLocaleString("fr-FR")}`,
    pipeline: {
      title: "Mes prospects en cours",
      followed: (n: number) => `${n.toLocaleString("fr-FR")} suivi${n > 1 ? "s" : ""}`,
    },
    months: {
      title: "Mois par mois",
      caption: "Inscrits, validés et abonnés des six derniers mois",
      month: "Mois",
    },
    // Secteur et objectifs par métier (ADR 0367).
    sector: {
      title: "Mon secteur",
      named: (n: number, name: string) => `Secteur ${n} · ${name}`,
      custom: (codes: string) => `Codes postaux : ${codes}`,
      none: "Pas encore de secteur attribué : tout le département.",
      balance:
        "Un réseau équilibré entre les métiers : un particulier doit trouver chez MENAO un plombier comme un maçon, près de chez lui.",
    },
    trades: {
      title: "Objectif par métier",
      lead: "Par mois, au rythme de 7 artisans validés par semaine. Réduit de moitié environ en août et en décembre.",
      trade: "Métier",
      perMonth: "Par mois",
      perMonthTotal: (n: number) => `${n} artisans par mois`,
      total: "Total",
    },
    bonuses: {
      title: "Mes primes",
      perValidated: "Par artisan validé",
      notSet: "Les montants des primes ne sont pas encore fixés par l'équipe MENAO.",
      amounts: (validation: string | null, subscription: string | null) =>
        [
          validation ? `${validation} par artisan validé` : null,
          subscription ? `${subscription} par artisan abonné` : null,
        ]
          .filter(Boolean)
          .join(" · "),
      // Barème par formule (ADR 0366) : prime d'abonnement selon l'offre choisie par l'artisan.
      scale: {
        validation: (amount: string) => `${amount} par artisan validé, réglé en fin de mois.`,
        subscription:
          "Puis, quand il devient abonné payant après ses 2 mois offerts, selon son offre :",
        plans: { base: "Offre 150 €", premium: "Offre 350 €", entreprise: "Offre 950 €" },
      },
      pending: (n: number) =>
        n === 0
          ? "Aucune prime en cours de vérification"
          : `${n.toLocaleString("fr-FR")} en attente du délai de vérification`,
      validated: "À payer",
      paid: "Déjà payées",
      empty:
        "Aucune prime pour l'instant : elles apparaissent quand un de vos artisans est validé ou s'abonne.",
      listLabel: "Mes primes",
      kind: { validation: "Dossier validé", abonnement: "Abonnement" } as Record<string, string>,
      status: {
        en_attente: "En attente",
        validee: "À payer",
        annulee: "Annulée",
        payee: "Payée",
      } as Record<string, string>,
      delay: (date: string) => `Vérifiée le ${date}`,
      checkOn: (date: string) => `Vérification à partir du ${date}`,
      // TODO(legal): primes et contrat des commerciaux (question n°3 pour l'avocat).
      rules:
        "Une prime est créée quand un artisan inscrit avec votre code est validé, puis quand il paie son premier mois d'abonnement. Elle est vérifiée après un délai : dossier toujours validé, abonnement toujours actif.",
    },
  },
  /**
   * Tableaux de lancement (F-66, ADR 0208) : « Mon planning » des commerciaux, et libellés du
   * tableau partagés avec le back-office (étapes, catégories, états, filtres).
   */
  /**
   * Espace des conseillers sur le terrain (F-194, lot 83, ADR 0394) : barre du bas sur téléphone,
   * « Bien démarrer » (statut d'agent, formation, badge), tournée et « Montrer à l'artisan ».
   */
  // Fiche artisan et recherche de l'espace commercial (F-325, ADR 0511).
  commercialArtisans: {
    title: "Mes artisans",
    seeAll: "Voir leurs fiches",
    yours: {
      title: "Inscrit avec vous",
      text: "Son activité, son essai, vos primes.",
      action: "Voir sa fiche",
    },
    intro: (n: number, follow: number) =>
      `${n} artisan${n > 1 ? "s" : ""} inscrit${n > 1 ? "s" : ""} avec vous${follow ? ` · ${follow} à suivre de près` : ""}`,
    filters: { suivre: "À suivre", essai: "En essai", abonnes: "Abonnés", tous: "Tous" } as Record<
      string,
      string
    >,
    filtersLabel: "Filtrer mes artisans",
    sections: { suivre: "À suivre de près", recents: "Les plus récents" },
    empty: "Aucun artisan inscrit avec vous pour l'instant. Votre premier arrive vite.",
    emptyFilter: "Aucun artisan dans ce filtre.",
    search: "Rechercher",
    attention: {
      bloque: "Inscription pas finie",
      verification: "Dossier en vérification",
      invisible: "Validé, pas encore visible",
      impaye: "Paiement en retard",
      fin_essai: "Fin d'essai proche",
      calme: "Aucune connexion depuis 3 semaines",
    } as Record<string, string>,
    badges: {
      bloque: "Bloqué",
      verification: "Vérification",
      invisible: "Invisible",
      impaye: "Impayé",
      fin_essai: "Fin d'essai",
      calme: "Calme",
      essai: "Essai",
      abonne: "Abonné",
    } as Record<string, string>,
    trialEnds: (date: string) => `En essai, fin le ${date}`,
    subscribedSince: (plan: string, date: string) => `Abonné ${plan} depuis ${date}`,
    subscribed: (plan: string) => `Abonné ${plan}`,
    plans: { base: "Base", premium: "Premium", entreprise: "Ultimate" } as Record<string, string>,
    statuses: {
      brouillon: "Inscription en cours",
      en_verification: "En vérification",
      valide: "Validé",
      refuse: "Refusé",
      suspendu: "Suspendu",
      radie: "Radié",
    } as Record<string, string>,
    back: "Mes artisans",
    blocked: "Cet artisan n'est pas rattaché à votre compte.",
    fiche: {
      visible: "Validé et visible",
      planBadge: (plan: string) => `Formule ${plan}`,
      call: "Appeler",
      message: "Message",
      publicPage: "Sa fiche",
      prospect: "Fiche prospect",
      tipTitle: "Le bon moment pour l'appeler",
      tips: {
        bloque:
          "Son inscription n'est pas finie. Un appel pour finir ensemble les étapes qui manquent.",
        verification:
          "Son dossier est en vérification chez MENAO. Rassurez-le : la réponse arrive vite.",
        invisible:
          "Son dossier est validé mais sa fiche n'est pas encore visible. Aidez-le à faire l'étape qui manque.",
        impaye: "Son paiement est en retard. Un appel bienveillant évite qu'il perde ses demandes.",
        fin_essai_en_attente:
          "Son essai se termine bientôt et des demandes attendent une réponse. Montrez-lui comment répondre depuis son téléphone.",
        fin_essai:
          "Son essai se termine bientôt. Un appel pour faire le point l'aidera à continuer.",
        en_attente:
          "Des demandes attendent sa réponse. Un rappel rapide peut lui faire gagner un chantier.",
        calme: "Il ne s'est pas connecté depuis trois semaines. Prenez de ses nouvelles.",
        premier_devis:
          "Il n'a pas encore envoyé de devis. Proposez-lui de faire le premier ensemble.",
        abonne: "Tout va bien. Un petit appel de temps en temps garde le lien.",
        essai: "Son essai se passe bien. Gardez le contact jusqu'au premier paiement.",
      } as Record<string, string>,
      activityTitle: "Son activité sur MENAO",
      activityNote: "Des repères seulement : ni clients, ni montants, ni contenu des demandes.",
      activity: {
        demandes: "Demandes reçues",
        reponses: "Réponses aux demandes",
        devis: "Devis envoyés",
        lastSeen: "Dernière connexion",
      },
      levels: {
        demandes: {
          aucune: "Pas encore ce mois-ci",
          quelques: "Quelques-unes",
          regulieres: "Régulières",
        },
        reponses: {
          a_jour: "À jour",
          en_attente: "Quelques-unes en attente",
          none: "Pas encore de demande",
        },
        devis: { ce_mois: "Oui, ce mois-ci", avant: "Pas ce mois-ci", jamais: "Pas encore" },
      } as Record<string, Record<string, string>>,
      never: "Pas encore",
      today: "Aujourd'hui",
      yesterday: "Hier",
      journeyTitle: "Son parcours",
      journey: {
        first_visit_at: "Première visite",
        prepared_at: "Inscription préparée",
        signed_up_at: "Inscrit avec vous",
        submitted_at: "Dossier envoyé",
        validated_at: "Dossier validé",
        first_paid_at: "Premier paiement",
      } as Record<string, string>,
      trialPending: (date: string) => `À la fin de l'essai, le ${date}`,
      bonusesTitle: "Mes primes sur cet artisan",
      bonusesEmpty: "Pas encore de prime sur cet artisan.",
      bonusKinds: {
        validation: "Validation du dossier",
        abonnement: "Premier abonnement",
      } as Record<string, string>,
      bonusStatus: {
        payee: (date: string) => `Payée le ${date}`,
        validee: "Validée, payée au prochain relevé",
        en_attente: (date: string) => `Validée le ${date} si tout va bien`,
      },
      historyTitle: "Historique",
      historyEmpty: "Rien encore.",
      addReport: "Ajouter un compte rendu",
      history: {
        compte_rendu: "Compte rendu",
        visite: "Visite",
        alerte: "Alerte",
        inscription: "Inscription",
      } as Record<string, string>,
      historyAlerts: {
        fin_essai: "Fin d'essai proche",
        bloque: "Inscription bloquée",
        lien: "Lien pas encore ouvert",
      } as Record<string, string>,
      historyVia: {
        code: "Avec votre code",
        contact: "Contact chaud",
        pub: "Venu d'une publicité",
      } as Record<string, string>,
      notesTitle: "Mes notes",
      companyTitle: "L'entreprise",
      company: {
        boss: "Patron",
        phone: "Téléphone",
        zone: "Zone",
        zoneValue: (label: string, km: number | null) => (km ? `${label} et ${km} km` : label),
        created: "Créée en",
        siret: "SIRET",
        legal: "Raison sociale",
      },
      missingTitle: "Ce qui manque",
    },
  },
  // Recherche de l'espace commercial (F-325, ADR 0511).
  commercialSearch: {
    title: "Recherche",
    open: "Rechercher",
    close: "Fermer la recherche",
    label: "Rechercher",
    placeholder: "Nom, commune, téléphone, SIRET…",
    clear: "Effacer",
    recentTitle: "Vus récemment",
    recentEmpty: "Les fiches que vous ouvrez apparaîtront ici.",
    historyTitle: "Dernières recherches",
    shortcutsTitle: "Raccourcis",
    shortcuts: {
      artisans: { title: "Mes artisans", hint: "Inscrits avec moi" },
      prospects: { title: "Mes prospects", hint: "Suivis et relances" },
    },
    groups: {
      artisans: "Mes artisans",
      prepared: "Inscriptions préparées",
      prospects: "Mes prospects",
      hot: "Contacts chauds",
      base: "Base des entreprises",
    } as Record<string, string>,
    all: (n: number) => `Tout · ${n}`,
    filter: (label: string, n: number) => `${label} · ${n}`,
    kinds: {
      artisan: "Artisan",
      prospect: "Prospect",
      prepared: "Inscription préparée",
      hot: "Contact chaud",
    } as Record<string, string>,
    free: "Libre",
    taken: "Pris",
    takenHint: "suivi par un collègue",
    freeHint: "libre",
    relance: "Relance",
    reportMatch: (text: string) => `Compte rendu : « ${text} »`,
    preparedState: { opened: "lien ouvert", sent: "lien envoyé", expired: "lien expiré" } as Record<
      string,
      string
    >,
    baseMore: (n: number) => `Voir les ${n} résultats dans Terrain`,
    loading: "Recherche…",
    none: "Rien trouvé. Essayez une partie du nom, la commune ou le numéro.",
    error: "La recherche n'a pas abouti. Réessayez.",
    tooShort: "Tapez au moins 2 lettres.",
  },
  commercialField: {
    loading: "Chargement…",
    tabs: {
      label: "Navigation principale",
      gains: "Gains",
      // Cinq rubriques (ADR 0427).
      home: "Accueil",
      field: "Terrain",
      tools: "Outils",
      signup: "Inscrire un artisan",
      signupShort: "Inscrire",
    },
    // Rubrique « Terrain » : trois vues d'un même endroit (ADR 0427).
    terrain: {
      title: "Terrain",
      viewsLabel: "Vues du terrain",
      views: { liste: "Liste", carte: "Carte", tournee: "Tournée" },
    },
    // Accueil du conseiller (ADR 0427).
    home: {
      greeting: (firstName: string) => (firstName ? `Bonjour ${firstName}` : "Bonjour"),
      weekOf: (target: number) => `sur ${target} validés`,
      weekDone: (done: number) => (done > 1 ? "validés" : "validé"),
      thisWeek: "cette semaine",
      earned: (month: string) => `gagnés en ${month}`,
      // Accueil allégé (lot 106, ADR 0453) : la semaine, une seule liste « À faire », aujourd'hui.
      week: {
        title: (done: number, target: number | null) =>
          target
            ? `${done} sur ${target} validés cette semaine`
            : `${done} validé${done > 1 ? "s" : ""} cette semaine`,
        money: (earned: string, month: string, upcoming: string | null) =>
          `${earned} gagnés en ${month}${upcoming ? ` · jusqu'à ${upcoming} à venir` : ""}`,
        more: "Ma semaine et le bilan du lundi",
      },
      todo: {
        openFiche: (name: string) => `Voir la fiche de ${name}`,
        title: "À faire",
        count: (n: number) => (n > 1 ? `${n} · dans cet ordre` : `${n}`),
        empty: "Rien d'urgent. Place au terrain : une tournée vous attend.",
        moneyEyebrow: "D'abord · votre argent",
        moneyTitle: (amount: string) => `Toucher vos ${amount} de primes`,
        moneyMissing: (what: string) =>
          `Il manque ${what}. Ensuite, la facture se fait en un toucher.`,
        moneyInvoice: "Votre facture est préparée : vérifiez-la et émettez-la en un toucher.",
        moneyComplete: "Compléter",
        moneyBill: "Facturer",
        later: "Plus tard",
        startTitle: (done: number, total: number) => `Bien démarrer · ${done} sur ${total}`,
        startNext: (step: string) => `Prochaine étape : ${step}`,
        formation: "la formation",
        call: "Appeler",
        relaunch: "Relancer",
        message: "Message",
        resend: "Renvoyer",
        open: "Ouvrir",
        more: (n: number) => `Voir ${n} de plus`,
        // Plusieurs actions du même genre : une ligne qui se déplie (ADR 0510).
        group: {
          fin_essai: (n: number) => `${n} essais se terminent bientôt`,
          bloque: (n: number) => `${n} dossiers à débloquer`,
        } as Record<string, (n: number) => string>,
        groupReason: {
          fin_essai: (first: string) =>
            `D'abord ${first}. Un appel avant la fin de l'essai, c'est votre meilleure chance qu'ils continuent.`,
          bloque: (first: string) =>
            `D'abord ${first}. Un message court suffit souvent à les relancer.`,
        } as Record<string, (first: string) => string>,
        groupOpen: "Voir",
        groupClose: "Replier",
      },
      today: {
        title: "Aujourd'hui",
        empty: "Aucun rendez-vous",
        emptyHint:
          "Une tournée vous attend : MENAO choisit des artisans libres autour de vous, dans le bon ordre.",
        tour: "Préparer une tournée",
        tourHint: "Autour de vous ou depuis une commune",
      },
      tour: {
        title: "Votre tournée du jour",
        count: (done: number, total: number) => `${done} arrêt${done > 1 ? "s" : ""} sur ${total}`,
        next: "Prochain arrêt",
        finished: "Tous les arrêts sont faits.",
        resume: "Y aller",
        prepare: "Préparer ma tournée",
        prepareHint: "Les prospects les plus proches, depuis votre position ou une commune",
      },
    },
    // « Inscrire un artisan » : les trois façons de faire (ADR 0427).
    hub: {
      title: "Inscrire un artisan",
      choices: {
        together: {
          title: "L'inscrire maintenant",
          hint: "Vous préparez, il valide sur son téléphone",
        },
        link: {
          title: "Lui envoyer mon lien",
          hint: "Par WhatsApp ou SMS, il s'inscrit seul",
        },
        qr: {
          title: "Montrer mon QR code",
          hint: "Il le scanne, votre code est déjà rempli",
        },
        // Une seule feuille pour le QR code et le lien (lot 106, ADR 0453).
        share: {
          title: "Mon QR code et mon lien",
          hint: "Il s'inscrit seul, votre code est déjà rempli",
        },
      },
      code: "Votre code",
      codeOpen: "Ouvrir",
    },
    // Rubrique « Outils » (ADR 0427) : tout ce qui n'est pas la journée, rangé par usage.
    tools: {
      title: "Outils",
      groups: { sell: "Pour vendre", team: "L'équipe", me: "Moi" },
      items: {
        show: { title: "Montrer l'appli", hint: "La démo, le calcul, les formules" },
        artisans: { title: "Mes artisans", hint: "Leur fiche : activité, essai, vos primes" },
        objection: {
          title: "Répondre à une objection",
          hint: "« C'est trop cher », « j'ai déjà du travail »",
        },
        training: { title: "M'entraîner", hint: "Un artisan joué par l'IA, noté sur 20" },
        guide: { title: "Guide terrain", hint: "Les rubriques à connaître avant de partir" },
        cards: { title: "Cartes et mémo", hint: "Votre code et votre QR code sur papier" },
        memo: { title: "Mémo pour l'artisan", hint: "La feuille à lui laisser" },
        announcements: { title: "Annonces", hint: "Les nouvelles de l'équipe MENAO" },
        challenge: { title: "Défi d'équipe", hint: "L'objectif commun du moment" },
        planning: { title: "Planning", hint: "Lancement : les dates à retenir" },
        hot: { title: "Contacts chauds", hint: "Des artisans qui ont déjà commencé seuls" },
        start: { title: "Bien démarrer", hint: "Statut, formation et badge" },
        billing: { title: "Ma facturation", hint: "SIRET, adresse et coordonnées bancaires" },
        notifications: { title: "Notifications", hint: "Téléphone et e-mails" },
        account: { title: "Mon compte", hint: "Adresse e-mail et mot de passe" },
        help: { title: "Aide et support", hint: "Une question, un problème" },
      },
      // Aide sans quitter l'espace commercial (ADR 0510).
      help: {
        title: "Aide et support",
        intro: "Une réponse rapide dans vos outils, sinon l'équipe MENAO vous répond par e-mail.",
        shortcutsTitle: "Souvent, la réponse est ici",
        formTitle: "Écrire à l'équipe MENAO",
        formHint:
          "Une question sur une prime, un artisan bloqué, un souci dans l'appli : dites-le-nous.",
      },
      // État affiché à droite d'une ligne de « Moi » (lot 106, ADR 0453).
      status: {
        startCount: (done: number, total: number) => `${done} / ${total}`,
        startReady: "Badge obtenu",
        billingTodo: "À compléter",
        billingDone: "Renseignée",
      },
    },
    nav: { start: "Bien démarrer" },
    start: {
      title: (firstName: string | null) => (firstName ? `Bienvenue, ${firstName}` : "Bienvenue"),
      titleReady: "Bien démarrer",
      intro:
        "Tout ce qu'il faut pour commencer sur le terrain. Comptez environ 2 heures en tout, à votre rythme : vous pouvez vous arrêter et reprendre quand vous voulez.",
      introReady:
        "Vous êtes prêt pour le terrain. Gardez vos pièces à jour : l'attestation Urssaf se renouvelle tous les 6 mois.",
      progress: (done: number, total: number) => `${done} étapes faites sur ${total}`,
      next: "Prochaine étape",
      groups: {
        statut: "Mon statut d'agent",
        telephone: "Mon téléphone",
        formation: "Ma formation",
        prospect: "Mon premier prospect",
      },
      groupCount: (done: number, total: number) => `${done} sur ${total}`,
      steps: {
        contrat: {
          title: "Contrat d'agent commercial",
          todo: "Déposez le contrat signé : MENAO le relit puis le confirme",
          deposited: (date: string) => `Déposé le ${date}, en relecture par MENAO`,
          done: (date: string) => `Signé le ${date}, confirmé par MENAO`,
          action: "Déposer",
          view: "Voir le PDF",
        },
        rsac: {
          title: "Immatriculation au RSAC",
          todo: "Votre numéro au registre spécial des agents commerciaux",
          done: (numero: string, greffe: string | null) =>
            greffe ? `Greffe ${deMot(greffe)} · n° ${numero}` : `N° ${numero}`,
          number: "Numéro RSAC",
          greffe: "Greffe (facultatif)",
          save: "Enregistrer",
          edit: "Modifier",
          saved: "Numéro enregistré.",
          invalidNumber: "Numéro RSAC : entre 3 et 40 caractères.",
          greffeTooLong: "Greffe : 80 caractères au plus.",
        },
        urssaf: {
          title: "Attestation de vigilance Urssaf",
          todo: "À déposer, puis tous les 6 mois",
          valid: (date: string) => `Valable jusqu'au ${date}`,
          soon: (date: string) => `À renouveler : plus valable après le ${date}`,
          expired: (date: string) => `Expirée le ${date} : déposez la nouvelle`,
          action: "Déposer",
          renew: "Renouveler",
          view: "Voir",
        },
        rib: {
          title: "RIB pour vos primes",
          todo: "Vos primes sont virées le dernier jour du mois",
          done: (date: string) => `Déposé le ${date}`,
          action: "Déposer",
          replace: "Remplacer",
          view: "Voir",
        },
        facturation: {
          title: "Informations de facturation",
          todo: "SIRET, adresse, TVA et IBAN : votre facture est préparée chaque mois",
          done: "Renseignées : vos factures sont préparées à votre nom",
          action: "Renseigner",
          edit: "Modifier",
        },
        ecran: {
          title: "MENAO sur l'écran d'accueil",
          todo: "Ouvrez MENAO depuis l'icône de votre téléphone",
          done: (date: string) => `Installée le ${date}`,
          action: "Comment faire",
        },
        rappels: {
          title: "Notifications sur ce téléphone",
          todo: "Pour savoir quand un artisan est validé, bloqué ou en fin d'essai",
          done: "Activées sur votre téléphone",
          action: "Activer",
        },
        simulateur: {
          title: "6 · Simulateur de vente",
          todo: (pass: number) => `Une note ${deMot(pass)}/20 ou plus`,
          done: (score: number) => `Réussi avec ${score}/20`,
          tried: (score: number, pass: number) => `Meilleure note : ${score}/20 (il faut ${pass})`,
          action: "S'entraîner",
        },
        premier_prospect: {
          title: "Préparer une visite avec le copilote",
          todo: "Choisissez un artisan de votre secteur : le copilote prépare la fiche",
          done: "Une fiche de préparation faite",
          action: "Choisir un prospect",
        },
        module: {
          todo: (minutes: number) => `${minutes} min · quiz de 5 questions`,
          done: (score: number) => `Quiz réussi : ${score}/5`,
          tried: (score: number) => `Quiz : ${score}/5, il en faut 4 pour réussir`,
          start: "Commencer",
          retry: "Reprendre",
          review: "Revoir",
        },
      },
      upload: {
        choose: "Choisir un fichier",
        uploading: "Envoi…",
        hint: "PDF, ou photo nette (JPEG ou PNG), 10 Mo au plus.",
        done: "Pièce déposée.",
        errors: {
          too_large: "Fichier trop lourd : 10 Mo au plus.",
          invalid_type: "Format refusé : PDF, JPEG ou PNG.",
          rate_limited: "Trop d'envois d'affilée : réessayez dans un moment.",
          unavailable: "Envoi impossible pour le moment. Réessayez.",
        } as Record<string, string>,
      },
      training: {
        title: "Formation d'équipe",
        dates: "Lundi 4 et mardi 5 janvier 2027",
        text: "L'équipe MENAO vous envoie le lieu et l'horaire. Apportez votre téléphone chargé.",
      },
      badge: {
        title: "Prêt pour le terrain",
        text: (pass: number) =>
          `Le badge s'obtient avec le contrat confirmé, le RSAC, les 5 quiz réussis et une note ${deMot(pass)}/20 au simulateur. C'est un repère : votre code et vos primes marchent dès votre arrivée.`,
        earned: "Badge obtenu",
      },
      contact: { title: "Une question ?", text: "Écrivez à l'équipe MENAO", action: "Écrire" },
      // Invitation à mettre MENAO sur l'écran d'accueil (F-327).
      install: {
        title: "MENAO sur votre écran d'accueil",
        text: "Ouvrez votre espace d'un toucher, en plein écran, comme une appli.",
        close: "Fermer",
        later: "Plus tard",
        install: "Ajouter MENAO",
        ios: {
          share: ["Touchez ", " Partager, dans la barre de Safari"],
          add: ["Choisissez ", " « Sur l'écran d'accueil »"],
          confirm: "Touchez « Ajouter » : l'icône MENAO apparaît.",
        },
        other: {
          menu: ["Ouvrez le menu ", " du navigateur"],
          add: "Choisissez « Ajouter à l'écran d'accueil » ou « Installer l'application ».",
        },
      },
      homeScreenHelp:
        "Sur iPhone : dans Safari, touchez Partager puis « Sur l'écran d'accueil ». Sur Android : dans Chrome, menu ⋮ puis « Ajouter à l'écran d'accueil ». Ouvrez ensuite MENAO depuis l'icône : l'étape se coche toute seule.",
      ready: {
        title: (firstName: string | null) =>
          firstName ? `Prêt pour le terrain, ${firstName} !` : "Prêt pour le terrain !",
        text: (score: number, code: string | null) =>
          `Formation terminée, simulateur réussi avec ${score}/20.${code ? ` Votre code ${code} est actif : chaque artisan inscrit avec lui est rattaché à vous.` : ""}`,
        cta: "Préparer ma première tournée",
        later: "Plus tard",
      },
    },
    formation: {
      back: "Bien démarrer",
      module: (n: number, total: number) => `Module ${n} sur ${total}`,
      readGuide: "Lire la rubrique du guide",
      startQuiz: "Faire le quiz",
      question: (n: number, total: number) => `Question ${n} sur ${total}`,
      check: "Valider ma réponse",
      next: "Question suivante",
      finish: "Voir mon résultat",
      right: "Bonne réponse",
      wrong: "Ce n'est pas la bonne réponse",
      passed: (score: number) => `Module réussi : ${score}/5`,
      failed: (score: number) => `${score}/5 : il en faut 4. Relisez la leçon et recommencez.`,
      retry: "Recommencer le quiz",
      backToStart: "Retour à Bien démarrer",
      unavailable: "Le résultat n'a pas pu être enregistré. Réessayez.",
      choicesLabel: "Réponses possibles",
    },
    tour: {
      title: "Ma tournée",
      intro:
        "MENAO choisit des artisans libres de votre secteur, proches les uns des autres, dans le bon ordre. Vous retirez ou ajoutez ce que vous voulez.",
      where: "Où",
      aroundMe: "Autour de moi",
      locating: "Recherche de votre position…",
      fromCommune: "Depuis une commune",
      communeLabel: "Commune de départ",
      communePlaceholder: "Choisir une commune",
      locationDenied:
        "Position non disponible : autorisez-la pour MENAO dans les réglages du téléphone, ou choisissez une commune.",
      trades: "Quels métiers",
      duration: "Combien de temps",
      durations: { court: "2 h", matinee: "Matinée", journee: "Journée" },
      propose: "Proposer une tournée",
      proposing: "Recherche des artisans…",
      empty:
        "Aucun artisan libre de ces métiers autour de ce point. Essayez un autre métier, une durée plus longue ou une autre commune.",
      summary: (stops: number, km: string, duration: string) =>
        `${stops} arrêt${stops > 1 ? "s" : ""} · ${km} km · environ ${duration}`,
      stopsTitle: (n: number) => `${n} arrêt${n > 1 ? "s" : ""} proposé${n > 1 ? "s" : ""}`,
      remove: (name: string) => `Retirer ${name}`,
      add: "Ajouter",
      addTitle: "Autres artisans proches",
      addOne: (name: string) => `Ajouter ${name}`,
      mine: "À recontacter",
      start: "Commencer la tournée",
      starting: "Préparation…",
      how: "Comment MENAO choisit",
      howText:
        "Des artisans libres (suivis par personne, pas encore sur MENAO) de votre secteur et des métiers choisis, plus vos prospects à recontacter aujourd'hui ; d'abord les vôtres, puis les plus proches. Les arrêts sont suivis par vous pendant la tournée ; ceux que vous n'avez pas vus sont rendus à la fin.",
      privacy:
        "Votre position sert seulement à calculer le parcours, sur votre téléphone. MENAO ne l'enregistre pas et ne suit pas vos déplacements.",
      phoneTip:
        "Préparée sur ordinateur, la tournée vous attend dans Terrain › Tournée, sur votre téléphone.",
      recent: "Mes dernières tournées",
      recentRow: (date: string, stops: number, interested: number) =>
        `${date} · ${stops} arrêts · ${interested} intéressé${interested > 1 ? "s" : ""}`,
      mapLabel: "Carte de la tournée",
      errors: {
        unavailable: "La tournée n'a pas pu être préparée. Réessayez.",
        notFree: "Ces artisans ne sont plus libres : proposez une nouvelle tournée.",
      },
    },
    stop: {
      progress: (n: number, total: number) => `Arrêt ${n} sur ${total}`,
      counts: (seen: number, interested: number) =>
        `${seen} vu${seen > 1 ? "s" : ""} · ${interested} intéressé${interested > 1 ? "s" : ""}`,
      go: "Y aller",
      created: (year: string) => `créée en ${year}`,
      hookTitle: "Accroche du copilote :",
      hookMissing:
        "Pas encore de fiche de préparation. Le copilote la prépare en quelques secondes depuis la fiche du prospect.",
      prepare: "Préparer avec le copilote",
      call: "Appeler",
      show: "Montrer à l'artisan",
      outcomes: {
        interesse: "Intéressé",
        a_rappeler: "À rappeler",
        absent: "Absent",
        pas_interesse: "Pas intéressé",
      },
      absentHint: "on repassera",
      callBackAt: "Rappeler le",
      callBackSave: "Enregistrer le rappel",
      note: "Note vocale",
      noteHint: "Dictez ce qui s'est dit : le copilote en fait le compte rendu, vous le relisez.",
      previous: "Arrêt précédent",
      skip: "Passer cet arrêt",
      nextStop: "Arrêt suivant",
      done: (label: string) => `Noté : ${label}`,
      fix: "Corriger",
      end: "Terminer la tournée",
      endConfirm: "Terminer maintenant ? Les arrêts non vus seront rendus.",
      allDone: "Tous les arrêts sont passés.",
      afterTitle: "Et maintenant ?",
      signup: "Il commence son inscription",
      signupHint: "QR code avec votre code, sur votre écran",
      sms: "Lui envoyer le lien par SMS",
      smsHint: "Message prêt, envoyé depuis votre téléphone",
      smsBody: (link: string) =>
        `Bonjour, comme convenu, voici le lien pour vous inscrire sur MENAO avec mon code : ${link}`,
      errors: {
        unavailable: "Pas enregistré. Réessayez.",
        date: "Choisissez une date de rappel dans les 90 prochains jours.",
      },
      list: "Tous les arrêts",
    },
    summary: {
      title: (firstName: string | null) =>
        firstName ? `Belle tournée, ${firstName}` : "Belle tournée",
      when: (date: string) => `Tournée du ${date}`,
      funnel: { stops: "Arrêts", seen: "Vus", interested: "Intéressés", signups: "Inscriptions" },
      funnelLabel: "Bilan de la tournée",
      atStake: (amount: string) => `Jusqu'à ${amount} en jeu`,
      atStakeText: (n: number, amount: string) =>
        `${n} inscription${n > 1 ? "s" : ""} × ${amount} à la validation du dossier`,
      sorted: "Déjà rangé pour vous",
      callBacks: (n: number) =>
        `${n} rappel${n > 1 ? "s" : ""} ajouté${n > 1 ? "s" : ""} à l'Accueil`,
      absents: (n: number) =>
        `${n} absent${n > 1 ? "s" : ""} à revoir dans une semaine, sur l'Accueil`,
      signups: (n: number) =>
        `${n} inscription${n > 1 ? "s" : ""} commencée${n > 1 ? "s" : ""} avec votre code`,
      signupsHint: "Suivez-les dans « Inscrire un artisan »",
      next: "Préparer la prochaine",
      private:
        "Ce bilan est pour vous : ce n'est pas un rapport à rendre. L'équipe MENAO ne voit que vos résultats (inscrits, validés).",
    },
    show: {
      label: "Montrer à l'artisan",
      close: "Fermer",
      tabs: {
        demo: "La démo",
        calcul: "Le calcul",
        formules: "Les formules",
        inscription: "S'inscrire",
      },
      signupDemoTitle: "L'inscription",
      signupDemoText: "Les 10 étapes, avec une entreprise fictive.",
      signupDemoOpen: "Montrer l'inscription",
      demoTitle: "Son espace",
      demoText: "Une demande, un devis dicté, la signature et le paiement.",
      demoOpen: "Ouvrir la démo",
      calcTitle: "Combien de chantiers pour rembourser MENAO ?",
      job: "Montant moyen d'un chantier",
      margin: "Sa marge",
      marginPerJob: "Marge par chantier",
      plan: (name: string) => `Formule ${name}`,
      perMonth: (amount: string) => `${amount} / mois`,
      paidBy: (name: string) => `${name} remboursée par`,
      calcNote:
        "Calcul indicatif : prix mensuel de la formule comparé à la marge d'un chantier moyen. MENAO ne garantit aucun nombre de demandes.",
      plansTitle: "Les formules",
      plansNote: "Prix HT par mois, sans commission sur ses chantiers. 2 mois d'essai gratuits.",
      signupTitle: "Son inscription, avec votre code",
      signupText:
        "Il scanne ce code avec l'appareil photo de son téléphone : l'inscription vous est rattachée.",
      signupCta: "Je m'inscris",
      noCode: "Votre code n'est pas actif : demandez à l'équipe MENAO.",
    },
    // Inscription préparée par le conseiller (F-195, lot 84, ADR 0395).
    prepare: {
      nav: "Inscriptions",
      cta: "Inscrire un artisan",
      title: "Inscrire un artisan",
      intro:
        "Préparez son inscription avec lui, sur place ou au téléphone. Il recevra un lien personnel pour vérifier et finir lui-même : votre code y est déjà.",
      steps: ["L'entreprise", "Métiers et zone", "Le lien"],
      companyHint: "Le SIRET ou le nom de son entreprise.",
      taken: "Cette entreprise est déjà inscrite sur MENAO : rien à préparer.",
      change: "Changer d'entreprise",
      found: "Trouvée au registre public des entreprises",
      continue: "C'est bien elle, continuer",
      detailsTitle: "Métiers et zone",
      trades: "Ses métiers",
      tradesHint: "Proposés d'après son code APE : il les confirme.",
      zone: "Zone d'intervention",
      zoneValue: (km: number, city: string | null) =>
        city ? `${km} km autour ${deLieu(city)}` : `${km} km autour de son siège`,
      zoneHint: "Il pourra la changer, ou choisir des départements, au moment de finir.",
      contactTitle: "Pour lui envoyer son lien",
      firstName: "Prénom",
      lastName: "Nom",
      email: "E-mail professionnel",
      emailHint: "Son code de vérification arrivera ici : c'est lui qui le saisit.",
      phone: "Téléphone portable",
      consent: (name: string) =>
        `${name} est d'accord pour que je prépare son inscription et qu'il reçoive son lien.`,
      consentHint: "Ses informations sont effacées s'il n'ouvre pas le lien sous 7 jours.",
      consentRequired: "Cochez la case : il doit être d'accord.",
      notListed: "Son entreprise n'apparaît pas",
      invalidEmail: "Adresse e-mail invalide.",
      firstNameRequired: "Indiquez son prénom.",
      invalidPhone: "Téléphone invalide : un portable, par exemple 06 12 34 56 78.",
      create: "Préparer son lien",
      creating: "Préparation…",
      back: "Retour",
      linkTitle: (name: string) => `Le lien ${deMot(name)} est prêt`,
      onSite: "Sur place",
      onSiteText: "Il scanne avec l'appareil photo de son téléphone",
      onSiteHint: "Lien personnel avec votre code · valable 7 jours",
      remote: "À distance",
      sms: "Lui envoyer par SMS",
      smsHint: "Message prêt, envoyé depuis votre téléphone",
      emailSend: "Lui envoyer par e-mail",
      emailSendHint: "Message prêt, envoyé depuis votre messagerie",
      emailSubject: "Votre inscription sur MENAO",
      copy: "Copier le lien",
      copied: "Lien copié",
      rules:
        "Ne lui demandez jamais son mot de passe ni son code reçu par e-mail, et ne recevez aucun document : il les dépose lui-même.",
      follow: "Suivre ses inscriptions",
      another: "Inscrire un autre artisan",
      remoteRulesTitle: "À distance : les règles",
      remoteRules: [
        "Appel vidéo avec partage d'écran conseillé ; jamais de prise en main de son téléphone ou de son ordinateur.",
        "Il vous donne son accord avant la saisie.",
        "Rien n'est enregistré, ni l'appel ni l'écran.",
        "Aucun document par WhatsApp ou e-mail : il les dépose lui-même.",
        "Jamais son mot de passe ni son code.",
      ],
      legalNote:
        "Valable 7 jours, avec votre code. S'il ne l'ouvre pas, ses informations sont effacées.",
      errors: {
        unavailable: "La préparation n'a pas pu être enregistrée. Réessayez.",
      },
      fromTour: "Inscrire maintenant",
      fromTourHint: "L'entreprise est déjà choisie",
    },
    // Suivi des inscriptions du conseiller (F-195, ADR 0395).
    signups: {
      title: "Mes inscriptions",
      intro:
        "Les artisans dont vous avez préparé l'inscription, et où ils en sont. La page se met à jour toute seule.",
      prepared: "Préparées",
      preparedEmpty: "Aucune inscription préparée pour l'instant.",
      all: "Mes inscrits",
      allHint: "Avec votre code, préparés ou non.",
      states: {
        envoye: (days: number) => `Lien envoyé, pas encore ouvert · expire dans ${days} j`,
        ouvert: "Lien ouvert : il finit son inscription",
        expire: "Lien expiré sans être ouvert",
        inscrit: "Inscrit avec votre code",
      },
      missing: (steps: string) => `Il manque : ${steps}`,
      sent: "Dossier envoyé : vérification par l'équipe MENAO",
      validated: "Validé",
      resend: "Renvoyer le lien",
      remove: "Retirer",
      progressLabel: (done: number, total: number) => `Étape ${done} sur ${total}`,
    },
    // Lien de l'artisan (F-195, ADR 0395).
    preparedLanding: {
      metaTitle: "Votre inscription préparée",
      advisor: (name: string) => `${name}, conseiller MENAO`,
      advisorText: "a préparé votre inscription avec vous",
      title: (firstName: string | null) =>
        firstName ? `Bonjour ${firstName}, vérifiez vos informations` : "Vérifiez vos informations",
      rows: {
        company: "Entreprise",
        trades: "Métiers",
        zone: "Zone",
        email: "E-mail",
        phone: "Portable",
      },
      siret: (siret: string) => `SIRET ${siret}`,
      fixHint: "Vous pourrez tout corriger à l'étape suivante.",
      cta: "C'est bien moi, finir mon inscription",
      nextTitle: "Ensuite, à votre rythme",
      nextText:
        "Vous confirmez votre entreprise, vous choisissez votre mot de passe et acceptez les conditions, puis votre photo, la charte, vos documents et vos paiements. C'est vous qui les faites : personne d'autre ne connaît votre mot de passe.",
      forget: "Ce n'est pas vous, ou vous ne voulez pas vous inscrire ?",
      forgetCta: "Supprimer ces informations",
      forgotten: "C'est fait : les informations préparées sont supprimées.",
      invalidTitle: "Ce lien ne marche plus",
      invalidText:
        "Il a expiré, a déjà servi, ou les informations ont été supprimées. Vous pouvez vous inscrire directement, ou demander un nouveau lien à votre conseiller.",
      signup: "M'inscrire",
      privacy:
        "Votre conseiller a saisi ces informations avec votre accord. Elles servent seulement à préparer votre inscription et sont effacées si vous ne la finissez pas.",
    },
    // Moments forts du conseiller (F-196, lot 85, ADR 0396).
    moments: {
      celebration: {
        validation: (name: string) => `${name} est validé !`,
        abonnement: (name: string) => `${name} devient abonné !`,
        kindValidation: "prime de validation",
        kindAbonnement: "prime d'abonnement",
        textValidation:
          "Son dossier est accepté par l'équipe MENAO. Sa fiche peut maintenant être mise en ligne.",
        textAbonnement:
          "Il a payé son abonnement pour la première fois : merci pour votre accompagnement.",
        month: "Gagné ce mois-ci",
        week: "Validés cette semaine",
        toCome: "À venir s'il devient abonné",
        toComeValue: "selon sa formule",
        gains: "Voir mes gains",
        next: "Inscrire le suivant",
        close: "Fermer",
      },
      alerts: {
        title: "Vos artisans",
        count: (n: number) => `${n} à faire`,
        finEssai: (days: number) =>
          days <= 1
            ? "Fin d'essai demain. Un appel pour l'aider à continuer."
            : `Fin d'essai dans ${days} jours. Un appel pour l'aider à continuer.`,
        bloque: (days: number, steps: string) =>
          `Bloqué depuis ${days} jour${days > 1 ? "s" : ""}${steps ? ` : il manque ${steps}` : ""}.`,
        lien: (days: number) => `Lien préparé il y a ${days} jours, pas encore ouvert.`,
        call: "Appeler",
        message: "Message",
        relancer: "Relancer",
        resend: "Renvoyer le lien",
      },
      relance: {
        title: (name: string) => `Relancer ${name}`,
        since: (days: number, step: string | null) =>
          `Bloqué depuis ${days} jour${days > 1 ? "s" : ""}${step ? ` · étape : ${step}` : ""}`,
        ready: "Message prêt, selon l'étape",
        hint: "Vous pouvez le modifier avant l'envoi. Ajoutez « STOP pour ne plus recevoir de messages » si c'est un premier message écrit.",
        sms: "SMS",
        whatsapp: "WhatsApp",
        call: "Appeler",
        snooze: "Me le rappeler dans 2 jours",
        snoozed: "C'est noté : il revient dans 2 jours.",
        close: "Fermer",
        noPhone: "Pas de portable connu pour cet artisan.",
      },
      push: {
        title: "Être prévenu au bon moment",
        intro:
          "Sur ce téléphone, depuis l'icône MENAO de l'écran d'accueil. Vous choisissez ce que vous recevez ; l'e-mail et la cloche restent toujours là.",
        card: "Notifications sur ce téléphone",
        cardText: "Votre téléphone vous demande l'autorisation : touchez « Autoriser ».",
        enable: "Activer sur ce téléphone",
        enabling: "Activation…",
        enabled: "Activées sur ce téléphone",
        disable: "Désactiver sur ce téléphone",
        denied:
          "Les notifications sont refusées pour MENAO sur ce téléphone. Autorisez-les dans les réglages du téléphone, puis revenez ici.",
        unsupported:
          "Ce navigateur ne reçoit pas les notifications. Sur iPhone, ajoutez MENAO à l'écran d'accueil (iOS 16.4 ou plus) et ouvrez-le depuis l'icône.",
        unavailable: "Activation impossible pour le moment. Réessayez plus tard.",
        choose: "Ce que je reçois",
        types: {
          conseiller_prime: ["Un artisan est validé ou devient abonné", "Avec la prime gagnée"],
          conseiller_relance: ["Un dossier est bloqué", "Avec le message prêt pour relancer"],
          conseiller_fin_essai: ["Un essai se termine bientôt", "Pour l'appeler à temps"],
          conseiller_lien: ["Un lien préparé n'est pas ouvert", "Pour le renvoyer"],
        } as Record<string, [string, string]>,
        iphone:
          "Sur iPhone, les notifications marchent seulement depuis l'icône ajoutée à l'écran d'accueil (iOS 16.4 et plus). Sans elles, tout arrive par e-mail et dans la cloche.",
        nav: "Notifications",
      },
      admin: {
        title: "Alertes des conseillers",
        lead: "Quand prévenir les conseillers de leurs artisans à relancer. Les primes, elles, sont prévenues dès qu'elles sont comptées.",
        bloque: "Dossier bloqué après (jours sans avancer)",
        finEssai: "Fin d'essai prévenue (jours avant)",
        lien: "Lien préparé pas ouvert après (jours)",
        save: "Enregistrer les réglages",
        saved: "Réglages enregistrés.",
        error: "Délais invalides : de 1 à 30 jours (1 à 6 pour les liens).",
      },
    },
    // Back-office : arrivée des conseillers (Apporteurs › Commerciaux et fiche).
    admin: {
      title: "Bien démarrer",
      lead: "Où en est chaque conseiller : pièces du statut d'agent, formation et badge « Prêt pour le terrain ». Les pièces sont privées (lecture par le conseiller et les admins).",
      columns: {
        name: "Conseiller",
        contract: "Contrat",
        rsac: "RSAC",
        urssaf: "Urssaf",
        rib: "RIB",
        formation: "Formation",
        state: "État",
      },
      contract: { none: "pas déposé", toConfirm: "à confirmer", signed: "signé" },
      urssaf: {
        manquante: "à déposer",
        valide: "à jour",
        bientot: "à renouveler",
        expiree: "expirée",
      },
      missing: "manquant",
      formation: (quizzes: number, best: number | null) =>
        `${quizzes} / 5${best !== null ? ` · ${best}/20` : ""}`,
      ready: "Prêt",
      inProgress: "En cours",
      empty: "Aucun conseiller pour l'instant.",
      alertsTitle: "À surveiller",
      alerts: {
        contract: (name: string) => `${name} : contrat déposé, à relire et confirmer`,
        urssafSoon: (name: string, date: string) =>
          `${name} : attestation Urssaf plus valable après le ${date}`,
        urssafExpired: (name: string) => `${name} : attestation Urssaf expirée`,
      },
      card: {
        title: "Bien démarrer",
        documents: "Pièces",
        contract: "Contrat signé",
        urssaf: "Attestation Urssaf",
        rib: "RIB",
        view: "Voir",
        none: "pas encore déposé",
        signedOn: "Date de signature",
        confirm: "Confirmer le contrat",
        unconfirm: "Retirer la confirmation",
        confirmed: (date: string) => `Contrat confirmé, signé le ${date}.`,
        toConfirm:
          "Le conseiller a déposé son contrat signé : relisez-le, puis confirmez la date de signature.",
        error: "Confirmation impossible : vérifiez la date.",
      },
      // Dossier artisan : inscription préparée (ADR 0395).
      prepared: {
        title: (name: string) => `Inscription préparée par ${name} (conseiller)`,
        code: (code: string) => `Code ${code}`,
        created: (date: string) => `Préparée le ${date}`,
        opened: (date: string) => `Lien ouvert par l'artisan le ${date}`,
        converted: (date: string) => `Inscription finie par l'artisan le ${date}`,
      },
    },
  },
  commercialLaunch: {
    title: "Mon planning",
    intro:
      "Les dates clés de l'équipe et des idées de tâches, semaine par semaine. Vous organisez votre travail comme vous voulez : cochez ce qui vous sert.",
    notReady: "Votre planning n'est pas encore prêt.",
    notReadyText: "L'équipe MENAO le prépare : il apparaîtra ici.",
    phases: {
      preparation: "Préparation",
      pre_ouverture: "Pré-ouverture",
      lancement: "Lancement",
      essais: "Essais",
      apres: "Après le lancement",
    } satisfies Record<LaunchPhase, string>,
    categories: {
      digital: "Internet",
      terrain: "Terrain",
      reseaux: "Réseaux sociaux",
      contenus: "Contenus",
      presse: "Presse",
      ambassadeurs: "Ambassadeurs",
      produit: "Produit",
      juridique: "Juridique",
      pilotage: "Pilotage",
      equipe: "Équipe",
      validation: "Validation des dossiers",
      evenement: "Événement",
    } satisfies Record<LaunchCategory, string>,
    kinds: {
      associe: "Associé",
      commercial: "Commercial",
      validation: "Validation des dossiers",
      autre: "Autre",
    } satisfies Record<LaunchMemberKind, string>,
    statuses: {
      a_faire: "À faire",
      en_cours: "En cours",
      fait: "Faite",
    } satisfies Record<LaunchTaskStatus, string>,
    board: {
      progressLabel: "Avancement des tâches",
      progress: (done: number, total: number) =>
        `${done.toLocaleString("fr-FR")} tâche${done > 1 ? "s" : ""} faite${done > 1 ? "s" : ""} sur ${total.toLocaleString("fr-FR")}`,
      milestones: "Prochaines dates clés",
      countdown: (days: number) => (days === 0 ? "Aujourd'hui" : `J-${days}`),
      weeks: "Semaines du planning",
      weekCase: (range: string, total: number, done: number, late: number) =>
        `Semaine ${range} : ${
          total === 0
            ? "aucune tâche"
            : [
                `${total} tâche${total > 1 ? "s" : ""}`,
                `${done} faite${done > 1 ? "s" : ""}`,
                late > 0 ? `${late} en retard` : null,
              ]
                .filter(Boolean)
                .join(", ")
        }`,
      thisWeekCase: "cette semaine",
      filters: "Filtrer les tâches",
      filter: {
        a_faire: "À faire",
        retard: "En retard",
        semaine: "Cette semaine",
        faites: "Faites",
        tout: "Tout",
      },
      late: "En retard",
      thisWeek: (range: string) => `Cette semaine · ${range}`,
      week: (range: string) => `Semaine ${range}`,
      range: (from: string, to: string) => `du ${from} au ${to}`,
      regular: "Rendez-vous réguliers",
      regularHint: "Ils reviennent régulièrement et ne comptent pas dans l'avancement.",
      empty: {
        a_faire: "Rien à faire pour l'instant.",
        retard: "Rien en retard.",
        semaine: "Rien de prévu cette semaine.",
        faites: "Aucune tâche faite pour l'instant.",
        tout: "Aucune tâche dans ce planning.",
      },
      markDone: (title: string) => `Marquer comme faite : ${title}`,
      reopen: (title: string) => `Rouvrir : ${title}`,
      edit: (title: string) => `Modifier : ${title}`,
      state: { late: "En retard", inProgress: "En cours", done: "Faite", milestone: "Jalon" },
      team: "Toute l'équipe",
      toggleError: "Pas enregistré. Réessayez.",
    },
  },
  /** Espace partenaire par lien privé (ADR 0139). */
  partnerSpace: {
    metaTitle: "Espace partenaire — MENAO",
    eyebrow: "Espace partenaire",
    suspended:
      "Votre partenariat est suspendu : vos liens ne sont plus attribués. Contactez l'équipe MENAO.",
    resultsTitle: "Vos résultats",
    projects: "Demandes de travaux",
    projectsHint: "arrivées par vos liens",
    qualified: "Demandes qualifiées",
    qualifiedHint: "acceptées par un artisan",
    artisans: "Artisans inscrits",
    artisansHint: "arrivés par vos liens",
    paying: "Abonnés payants",
    payingHint: "premier paiement fait",
    moneyTitle: "Vos primes",
    pending: "En attente",
    pendingHint: (days: number) => `Délai de validation ${deMot(days)} jours`,
    validated: "À facturer",
    validatedHint: "Envoyez-nous votre facture",
    paid: "Payées",
    ratesTitle: "Vos montants",
    rateDemande: (amount: string) => `${amount} par demande qualifiée`,
    rateAbonne: (amount: string) => `${amount} par artisan devenu abonné payant`,
    rateNotSet: "Montant communiqué par l'équipe MENAO",
    invoice: (email: string) =>
      `Pour être payé, envoyez votre facture à ${email}, avec le montant « À facturer ». Paiement par virement.`,
    pageLink: "Votre page de recommandation (à envoyer à vos clients)",
    linksTitle: "Vos liens",
    linkClients: "Pour vos clients et visiteurs (demande de travaux)",
    linkPros: "Pour les artisans (inscription)",
    kitTitle: "Votre kit",
    kitLead:
      "À coller sur votre site. Aucun cookie, aucun traceur : vos visiteurs ne sont jamais suivis.",
    kitLink: "Lien texte",
    kitButton: "Bouton",
    kitWidget: "Widget (formulaire intégré)",
    kitIframe: "Widget sans script (iframe seule)",
    copy: "Copier",
    copied: "Copié",
    disclosure:
      "Créateur de contenu ? Signalez le partenariat avec la mention « Publicité » ou « Collaboration commerciale » (loi du 9 juin 2023).",
    privateLink:
      "Ce lien est personnel : ne le partagez pas. L'équipe MENAO peut le renouveler à tout moment.",
    // Maquette du lot 38 : primes en étapes, kit en onglets avec son aperçu.
    kitTabs: "Formats du kit",
    preview: "Aperçu",
    code: "Code à coller",
    previewNote: "Le widget s'affiche ici tel que vos visiteurs le verront.",
  },
  /** Page co-marquée d'un partenaire (ADR 0142). */
  partnerPage: {
    metaTitle: (nom: string) => `${nom} vous recommande MENAO`,
    metaDescription: (nom: string) =>
      `${nom} vous recommande MENAO pour trouver des artisans du bâtiment vérifiés près de chez vous. Gratuit et sans engagement.`,
    eyebrow: (nom: string) => `Recommandé par ${nom}`,
    title: (nom: string) => `${nom} vous recommande MENAO`,
    lead: "Des artisans du bâtiment vérifiés près de chez vous : décrivez votre projet, jusqu'à 3 artisans vous répondent sous 72\u00a0h.",
    messageFrom: (nom: string) => `Le mot ${deMot(nom)}`,
    formTitle: "Décrivez votre projet",
    formLead:
      "Quelques phrases suffisent : MENAO vous présente les artisans vérifiés qui interviennent chez vous.",
    transparency: (nom: string) =>
      `${nom} est partenaire de MENAO et peut être rémunéré lorsque votre demande aboutit grâce à cette page. ${nom} ne reçoit jamais vos coordonnées.`,
    guarantees: "Nos garanties",
  },
  /** Bannières du kit partenaire (ADR 0141), dans le back-office et l'espace partenaire. */
  partnerBanners: {
    title: "Bannières",
    lead: "Images aux formats standards, hébergées par MENAO, déjà reliées à vos liens. Collez le code tel quel.",
    audiences: {
      particuliers: "Pour vos visiteurs (demande de travaux)",
      artisans: "Pour les artisans (inscription)",
    } as Record<"particuliers" | "artisans", string>,
    size: (width: number, height: number) => `${width} × ${height}`,
    preview: (width: number, height: number) => `Aperçu de la bannière ${width} × ${height}`,
    download: "Télécharger l'image",
    copyCode: "Copier le code",
    code: (width: number, height: number) => `Code de la bannière ${width} × ${height}`,
  },
  /** Widget intégré chez les partenaires (ADR 0138). */
  widget: {
    metaTitle: "MENAO — trouver un artisan du bâtiment vérifié",
    frameTitle: "MENAO : trouver un artisan du bâtiment vérifié",
    title: "Trouvez un artisan du bâtiment vérifié",
    lead: "Décrivez votre projet : jusqu'à 3 artisans vérifiés vous répondent sous 72\u00a0h.",
    trade: "Métier",
    anyTrade: "Je ne sais pas encore",
    description: "Votre projet",
    placeholder: "Ex. : fuite sous l'évier de la cuisine, à Nice",
    submit: "Décrire mon projet sur MENAO",
    opensNewTab: "(ouvre MENAO dans un nouvel onglet)",
    reassurance: ["Gratuit pour vous", "Artisans vérifiés", "Sans engagement"],
    partner: "Lien partenaire",
  },
  llms: {
    intro:
      "MENAO est disponible d'abord dans les Alpes-Maritimes. Le site est en français. Les espaces des clients, des artisans et de l'équipe sont privés et ne doivent pas être explorés.",
    clients: "Pour les particuliers",
    pros: "Pour les artisans",
    trades: "Métiers",
    guides: "Guides",
    about: "À propos",
    full: "Version complète",
    fullLink:
      "Ces liens, avec les faits clés, le fonctionnement et les questions fréquentes, en un seul texte",
    keyFacts: "Faits clés",
    howItWorksClient: "Comment ça marche pour un particulier",
    howItWorksPro: "Comment ça marche pour un artisan",
    faq: "Questions fréquentes",
    communes: "Communes couvertes",
    links: {
      search: "décrire son projet et recevoir la réponse d'artisans vérifiés",
      howItWorks: "le parcours d'un projet, de la demande à la réception du chantier",
      guarantees: "vérification des artisans, paiements sécurisés, avis",
      faq: "projets, paiements, confiance et artisans",
      ranking: "comment les artisans sont présentés et classés",
      pro: "demandes près de chez soi, devis, signature, paiements et factures, sans commission",
      proSignUp: "inscription et vérification de l'entreprise",
      proFaq:
        "toutes les réponses pour les artisans : inscription, abonnement, demandes, devis, paiements",
      partners: "programme partenaires : recommander MENAO contre une prime fixe",
      about: "mission et engagements de MENAO",
      contact: "écrire à l'équipe MENAO",
    },
    tradeLink: (trade: string) =>
      `trouver un ${trade.toLowerCase()} vérifié dans les Alpes-Maritimes`,
    proTradeLink: (trade: string) => `page des artisans ${tradePlural(trade)}`,
  },
  /** Page du QR code des autocollants (F-281, ADR 0477) : artisan ou particulier. */
  qrLanding: {
    metaTitle: "Bienvenue chez MENAO",
    metaDescription:
      "Artisan ou particulier : choisissez votre espace MENAO, la plateforme des artisans du bâtiment vérifiés dans les Alpes-Maritimes.",
    logo: "MENAO, accueil",
    eyebrow: "Bienvenue chez MENAO",
    title: "Vous êtes…",
    artisan: "Artisan",
    artisanText: "Recevez des demandes de chantier dans le 06",
    client: "Particulier",
    clientText: "Trouvez un artisan vérifié près de chez vous",
  },
  /** Page introuvable (404) et erreur inattendue, aux couleurs MENAO. */
  notFound: {
    code: "Erreur 404",
    title: "Cette page est introuvable",
    text: "Le lien est peut-être erroné, ou la page a été déplacée. Votre projet, lui, reste entre de bonnes mains.",
    home: "Retour à l'accueil",
    search: "Trouver un artisan",
    help: "Besoin d'aide ? Contactez-nous",
    logo: "MENAO, accueil",
  },
  /** Page d'attente du mode pré-lancement (ADR 0101) et accès des testeurs. */
  prelaunch: {
    // Seule page indexable pendant le pré-lancement (ADR 0134) : la marque et ce qu'elle propose.
    metaTitle: "MENAO — Artisans du bâtiment vérifiés, bientôt dans les Alpes-Maritimes",
    metaDescription:
      "Artisans du bâtiment vérifiés, devis, signature, paiement sécurisé et suivi de chantier dans un seul outil. Lancement prochain dans les Alpes-Maritimes.",
    badge: "Bientôt disponible",
    title: "MENAO arrive bientôt",
    lead: "Trouvez des artisans du bâtiment vérifiés près de chez vous, et suivez votre projet du devis jusqu'à la fin du chantier, dans un seul outil.",
    points: [
      "Artisans vérifiés",
      "Devis et signature en ligne",
      "Paiement sécurisé par Stripe",
      "Suivi du chantier en photos",
    ],
    area: "Lancement d'abord dans les Alpes-Maritimes.",
    teaser: {
      label: "Teaser de MENAO",
      soundOn: "Activer le son",
      soundOff: "Couper le son",
      fallback: "Votre navigateur ne peut pas lire cette vidéo.",
    },
    contact: { title: "Une question ?", text: "Écrivez-nous à", email: "contact@menao.fr" },
    access: {
      title: "Accès testeurs",
      text: "Vous participez aux essais ? Saisissez votre code.",
      label: "Code d'accès",
      submit: "Entrer",
      wrong: "Ce code n'est pas valable.",
    },
    footer: "© 2026 MENAO",
  },
  errorPage: {
    title: "Un imprévu sur le chantier",
    text: "Une erreur inattendue est survenue. Réessayez dans un instant ; si elle persiste, contactez-nous.",
    retry: "Réessayer",
    home: "Retour à l'accueil",
  },
  nav: {
    home: "MENAO",
    signIn: "Connexion",
    signUp: "Créer un compte",
    mySpace: "Mon espace",
    pro: "Espace Pro",
    // Page carrefour des métiers dans l'en-tête (plan du site du 9 novembre, ADR 0264).
    trades: "Métiers",
    howItWorks: "Comment ça marche ?",
    guarantees: "Garanties & Confiance",
    // En-tête (F-182, ADR 0379) : libellé court dans la barre, la page garde son titre.
    guaranteesShort: "Garanties",
    // Bouton des artisans dans l'en-tête (F-182, ADR 0379) ; sur téléphone, « Espace Pro ».
    proCta: "Vous êtes artisan ?",
    // En-tête des pages Pro (F-348, ADR 0525) : l'inscription à la place des boutons du particulier.
    proPlans: "Formules",
    proFaq: "Questions fréquentes",
    proSignIn: "Se connecter",
    proSignUp: "Créer mon compte pro",
    clientCta: "Vous êtes un particulier ?",
    myClientSpace: "Mon espace client",
    findArtisan: "Trouver un artisan",
    describeProject: "Décrire mon projet",
    closeMenu: "Fermer le menu",
    menu: "Menu",
    main: "Navigation principale",
  },
  form: {
    // Sans « mot de passe » : le libellé du champ doit rester unique (accessibilité, tests).
    showPassword: "Afficher la saisie",
    hidePassword: "Masquer la saisie",
  },
  footer: {
    tagline: "Les artisans du bâtiment vérifiés, du premier contact à la réception du chantier.",
    zone: "Alpes-Maritimes",
    stripe: "Paiements sécurisés par Stripe",
    clients: "Particuliers",
    findArtisan: "Trouver un artisan",
    mySpace: "Mon espace client",
    pros: "Artisans",
    proSignUp: "Créer mon compte pro",
    plans: "Formules",
    signIn: "Connexion",
    trades: "Métiers",
    allTrades: "Tous les métiers",
    legal: "Informations légales",
    faq: "Questions fréquentes",
    contact: "Contact",
    about: "À propos",
    guides: "Guides",
    partners: "Devenir partenaire",
    legalNotice: "Mentions légales",
    terms: "Conditions générales d'utilisation",
    termsPro: "CGV artisans",
    privacy: "Politique de confidentialité",
    cookies: "Politique cookies",
    ranking: "Critères de classement",
  },
  home: {
    // Film « La goutte » (F-372, ADR 0543) : aucun texte visible, seulement les étiquettes lues par les
    // lecteurs d'écran.
    video: {
      label: "Vidéo de présentation de MENAO, avec voix off et sous-titres",
      play: "Lire la vidéo de présentation de MENAO",
      captions: "Français",
      fallback: "Votre navigateur ne peut pas lire cette vidéo.",
    },
    // Cartes qui surgissent devant le téléphone du décor : valeurs d'exemple, celles de ses écrans.
    storyCards: [
      {
        icon: "verified" as const,
        title: "Vérifié par MENAO",
        strong: "Julien Ferrand",
        soft: "Plombier · 25 km autour de Nice",
      },
      {
        icon: "signed" as const,
        title: "Devis signé en ligne",
        strong: "4\u00a0603,50\u00a0€ TTC",
        soft: "Rénovation de la salle de bain",
      },
      {
        icon: "photo" as const,
        title: "Nouvelle photo",
        strong: "Le carrelage est posé",
        soft: "Julien Ferrand · il y a 1 h",
      },
    ],
    title: "Trouvez l'artisan pro du BTP dont vous avez besoin",
    heroTitleStart: "Trouvez l'artisan pro du BTP dont",
    heroTitleAccent: "vous avez besoin",
    heroFree: "MENAO est 100\u00a0% gratuit.",
    heroSubtitle: "De la mise en relation avec votre artisan à la réception du chantier.",
    searchLabel: "Décrivez votre besoin",
    searchPlaceholder: "Ex. : fuite sous l'évier de la cuisine, à Antibes",
    // Exemples qui s'écrivent dans la barre de recherche de l'accueil (F-01).
    searchExamples: [
      "Fuite sous l'évier de la cuisine, à Nice…",
      "Repeindre un salon de 20 m² à Antibes…",
      "Remplacer le chauffe-eau de mon appartement…",
      "Refaire la salle de bain avec une douche à l'italienne…",
      "Installer une borne de recharge dans mon garage…",
    ],
    shortcuts: "Raccourcis par métier",
    moreTrades: "Plus de métiers",
    space: {
      eyebrow: "Votre espace client",
      title: "Tout votre chantier, au même endroit.",
      subtitle: "Devis, signature, paiements, photos et messages, sans papiers ni relances.",
      quote: {
        title: "Signez votre devis en ligne",
        text: "Le devis arrive dans votre espace : demandez une modification, refusez-le ou signez-le en quelques clics.",
      },
      payment: {
        title: "Payez en toute sécurité",
        text: "Acompte et solde par carte, versés directement à votre artisan. MENAO ne touche jamais votre argent.",
      },
      progress: {
        title: "Suivez l'avancement",
        text: "Photos, nouvelles et messages de votre artisan, au fil du chantier.",
      },
      reception: {
        title: "Réceptionnez sereinement",
        text: "Procès-verbal signé en ligne ; avec des réserves, le solde attend leur levée.",
      },
      review: {
        title: "Donnez votre avis",
        text: "Votre avis vérifié guide les prochains clients.",
      },
    },
    tradesTitle: "Tous les métiers du bâtiment.",
    tradesSubtitle: "Des artisans vérifiés pour chaque corps de métier, dans les Alpes-Maritimes.",
    faqTitle: "Vos questions, nos réponses.",
    faqMore: "Toutes les questions",
    proofsMore: (label: string) => `${label} : en savoir plus`,
    allTrades: "Voir tous les métiers",
    controlsTitle: "Contrôlés avant d'apparaître :",
    // Pages carrefour (ADR 0264).
    tradesPage: {
      title: "Tous les métiers du bâtiment",
      breadcrumb: "Métiers",
    },
    citiesPage: {
      title: "Communes couvertes par MENAO",
      breadcrumb: "Villes",
      tradesIn: (city: string) => `Métiers ${aLieu(city)}`,
    },
    zone: {
      all: "Voir toutes les villes",
      communesLabel: "Communes couvertes",
    },
  },
  trust: {
    title: "Des artisans du bâtiment vérifiés",
    subtitle:
      "Chaque artisan est contrôlé avant d'apparaître : entreprise active, décennale, RC Pro, identité.",
    stats: [
      { value: "100\u00a0%", label: "Artisans vérifiés" },
      { value: "0\u00a0%", label: "Commission sur vos chantiers" },
      { value: "72\u00a0h", label: "Pour vous répondre" },
    ],
    tradesLabel: "Métiers du bâtiment",
    allTrades: "Voir tous les métiers",
  },
  site: {
    breadcrumb: "Fil d'Ariane",
    // Mot du fondateur (F-01), tiré de sa propre présentation de MENAO. À faire relire par lui.
    founder: {
      title: "Parole du fondateur",
      name: "Mickaël Lamare",
      role: "Fondateur de MENAO",
      past: "Ancien artisan, 16 ans dans le bâtiment",
      client: [
        "J'ai été artisan, puis client.",
        "J'ai vécu la peur de manquer de travail, et l'attente des devis.",
        "Je sais ce qu'il faut pour que ça marche des deux côtés du chantier.",
      ],
      pro: [
        "J'ai été artisan.",
        "La peur de manquer de travail, je l'ai vécue.",
        "Avec MENAO, je veux donner à l'artisanat la plateforme qu'il mérite.",
      ],
      about: [
        "16 ans dans le bâtiment\u00a0: artisan, puis maître d'ouvrage et maître d'œuvre.",
        "J'ai vécu la peur de manquer de travail et l'attente des devis, des deux côtés.",
        "Avec MENAO, je veux donner à l'artisanat la plateforme qu'il mérite.",
      ],
    },
    // Mockups : vrais écrans de l'application (ADR 0147).
    mockups: {
      screens: {
        clientAccueil:
          "Application MENAO : l'accueil de Camille, avec la recherche de projet et son chantier de salle de bain en cours",
        clientRecherche:
          "Application MENAO : un particulier décrit son projet de salle de bain, l'assistant en déduit le métier",
        clientArtisans:
          "Application MENAO : deux artisans plombiers vérifiés sélectionnés, avec leur photo, leur expérience et leur disponibilité",
        clientRdv:
          "Application MENAO : le chantier avec le rendez-vous planifié et l'artisan choisi",
        clientDevis:
          "Application MENAO : le devis détaillé, ligne par ligne, avec le total TTC et le bouton Signer le devis",
        clientSuivi:
          "Application MENAO : le suivi du chantier avec les photos et les nouvelles de l'artisan",
        proChantier:
          "Application MENAO pour les artisans : un chantier en cours, ses étapes et la prochaine chose à faire",
        webPro:
          "Espace pro MENAO sur ordinateur : la baie de Nice, le chantier du jour, la journée et les choses à faire",
      },
    },
    home: "Accueil",
    clientSteps: {
      title: "Votre projet entre de bonnes mains.",
      subtitle:
        "Décrivez vos travaux : MENAO trouve les artisans vérifiés de votre secteur. Vous gardez la main à chaque étape.",
      items: [
        {
          title: "Décrivez votre projet",
          text: "À l'écrit ou à la voix, avec vos photos. L'assistant en déduit le métier, les travaux et les délais.",
        },
        {
          title: "Choisissez vos artisans",
          text: "MENAO vous présente jusqu'à 5 artisans vérifiés de votre secteur : vous en sollicitez jusqu'à 3.",
        },
        {
          title: "Signez votre devis en ligne",
          text: "L'artisan accepte sous 72\u00a0h, vient voir votre chantier, puis vous envoie son devis détaillé.",
        },
        {
          title: "Suivez jusqu'à la réception",
          text: "Acompte, photos, réception et solde : tout se passe dans votre espace.",
        },
      ],
      cta: "Décrire mon projet",
      more: "Tout savoir sur le fonctionnement",
    },
    guarantees: {
      title: "La confiance, ça se vérifie.",
      subtitle:
        "Avant d'être visible sur MENAO, chaque artisan passe nos contrôles. Ensuite, des règles claires protègent votre chantier.",
      items: [
        {
          title: "Artisans vérifiés",
          text: "Entreprise active et vérifiée au registre, assurance décennale, RC Pro et identité du dirigeant contrôlés par l'équipe MENAO.",
        },
        {
          title: "Paiement direct à l'artisan",
          text: "Par carte, via Stripe : MENAO ne prélève rien sur votre chantier et ne détient jamais votre argent.",
        },
        {
          title: "Avis vérifiés",
          text: "Seuls les clients ayant réalisé un chantier via MENAO peuvent noter un artisan, une fois les travaux réceptionnés.",
        },
        {
          title: "Un recours en cas de problème",
          text: "Un souci sur le chantier ? Signalez-le depuis votre espace : l'équipe MENAO l'examine et vous répond.",
        },
      ],
      more: "Nos garanties en détail",
    },
    cta: {
      title: "Votre projet commence ici.",
      text: "Décrivez vos travaux en quelques minutes : MENAO vous présente les artisans vérifiés qui interviennent chez vous.",
      action: "Décrire mon projet",
      reassurance: ["Gratuit pour vous", "Artisans vérifiés", "Sans engagement"],
    },
    proTeaser: {
      eyebrow: "Vous êtes artisan ?",
      title: "Des chantiers près de chez vous. Sans commission.",
      text: "Demandes qualifiées, devis dictés, signature et paiements dans une seule app. Abonnement fixe, 2 mois offerts.",
      action: "Découvrir l'Espace Pro",
      points: ["Demandes qualifiées", "Paiements sur votre compte", "Zéro commission"],
      // Prix lu dans la table des formules (ADR 0264).
      price: (amount: string) => amount,
      priceUnit: (plan: string) => `HT / mois · formule ${plan}`,
    },
  },
  tradeDomains: {
    electricien: { label: "Électricité", emoji: "⚡" },
    plombier: { label: "Plomberie, chauffage", emoji: "💧" },
    climaticien: { label: "Climatisation", emoji: "❄️" },
    macon: { label: "Maçonnerie", emoji: "🧱" },
    peintre: { label: "Peinture", emoji: "🎨" },
    plaquiste: { label: "Plâtrerie, staff", emoji: "📐" },
    carreleur: { label: "Carrelage", emoji: "🔲" },
    menuisier: { label: "Menuiserie-fermeture", emoji: "🪟" },
    couvreur: { label: "Toiture, charpente", emoji: "🏠" },
    etancheur: { label: "Étanchéité", emoji: "☔" },
    facadier: { label: "Façade", emoji: "🏢" },
    serrurier: { label: "Serrurerie", emoji: "🔑" },
    terrassier: { label: "Terrassement", emoji: "🚜" },
    paysagiste: { label: "Jardin, paysage", emoji: "🌳" },
  } as Record<string, { label: string; emoji: string }>,
  seo: {
    tradeTitle: (trade: string) => `${trade} dans les Alpes-Maritimes`,
    tradeIntro: (trade: string) =>
      `Des artisans ${tradePlural(trade)} vérifiés par MENAO, près de chez vous. Décrivez votre projet : jusqu'à 3 artisans vous répondent sous 72\u00a0h.`,
    tradeMetaDescription: (trade: string) =>
      `Trouvez un ${trade.toLowerCase()} vérifié dans les Alpes-Maritimes : entreprise, assurance décennale et RC Pro contrôlées par MENAO. Nice, Cannes, Antibes, Grasse, Menton…`,
    workTitle: (domain: string) => {
      const d = domain.toLowerCase();
      return `Vos travaux ${deMot(d)}`;
    },
    workSubtitle: "Les prestations proposées par nos artisans vérifiés.",
    citiesTitle: (trade: string) => `${trade} près de chez vous`,
    citiesSubtitle:
      "Choisissez votre commune pour découvrir les artisans vérifiés qui y interviennent.",
    tradeFaq: (trade: string) => [
      {
        q: `Comment trouver un ${trade.toLowerCase()} de confiance ?`,
        a: `Décrivez votre projet sur MENAO : nous vous présentons des artisans ${tradePlural(trade)} vérifiés (entreprise active, assurance décennale et RC Pro contrôlées) qui interviennent chez vous. Vous en sollicitez jusqu'à 3.`,
      },
      {
        q: `Combien coûte l'intervention d'un ${trade.toLowerCase()} ?`,
        a: "Chaque chantier est différent : l'artisan établit un devis détaillé après avoir vu votre projet. Décrire votre projet et recevoir des devis sur MENAO est gratuit pour vous.",
      },
      {
        q: "Sous quel délai un artisan me répond-il ?",
        a: "Chaque artisan sollicité a 72 heures pour accepter votre demande. Dès qu'il accepte, vous échangez vos coordonnées et il fixe un rendez-vous pour voir votre chantier.",
      },
    ],
    cityTitle: (trade: string, city: string) => `${trade} ${aLieu(city)}`,
    cityMetaTitle: (trade: string, city: string, dep: string) =>
      `${trade} ${aLieu(city)} (${dep}) : artisans vérifiés — MENAO`,
    cityDescription: (trade: string, city: string) =>
      `Artisans ${tradePlural(trade)} vérifiés par MENAO ${aLieu(city)} : entreprise, assurance décennale et RC Pro contrôlées. Décrivez votre projet, jusqu'à 3 artisans vous répondent sous 72\u00a0h.`,
    cityIntro: (trade: string, city: string) =>
      `MENAO vérifie chaque artisan avant de le proposer : entreprise en activité, identité du dirigeant, assurance décennale et responsabilité civile professionnelle. Voici les artisans ${tradePlural(trade)} qui interviennent ${aLieu(city)}.`,
    artisansTitle: (trade: string, city: string) => `Artisans ${tradePlural(trade)} ${aLieu(city)}`,
    found: (n: number) =>
      n === 1
        ? "1 artisan vérifié intervient dans cette ville."
        : `${n} artisans vérifiés interviennent dans cette ville.`,
    noneTitle: (trade: string, city: string) =>
      `Pas encore d'artisan ${trade.toLowerCase()} ${aLieu(city)}`,
    none: (trade: string, city: string) =>
      `Aucun artisan ${trade.toLowerCase()} vérifié n'intervient encore ${aLieu(city)} sur MENAO. Décrivez votre projet : nous vous mettrons en relation dès qu'un artisan sera disponible, ou nous chercherons pour vous.`,
    cta: "Décrire mon projet",
    ctaHint: "Gratuit et sans engagement pour les particuliers.",
    otherCities: (trade: string) => `${trade} dans d'autres villes`,
    // Pages métier × ville, contenu propre à chaque ville (lot 22, ADR 0268).
    cityChips: (n: number) => [
      ...(n > 0
        ? [n === 1 ? "1 artisan vérifié disponible" : `${n} artisans vérifiés disponibles`]
        : []),
      "Réponse sous 72\u00a0h",
      "Gratuit pour vous",
    ],
    requestQuote: "Lui demander un devis",
    controlsLink: "Comment MENAO vérifie les artisans",
    worksCityTitle: (domain: string, city: string) => {
      const d = domain.toLowerCase();
      return `Vos travaux ${deMot(d)} ${aLieu(city)}`;
    },
    nearbyTitle: (trade: string, city: string) => `${trade} près ${deLieu(city)}`,
    nearbySubtitle: "Les communes voisines et le nombre d'artisans vérifiés qui y interviennent.",
    nearbyCount: (n: number) => (n === 1 ? "1 artisan vérifié" : `${n} artisans vérifiés`),
    nearbySoon: "Bientôt",
    localFaq: (trade: string, city: string, n: number) =>
      n > 0
        ? {
            q: `Combien ${deMot(tradePlural(trade))} vérifiés interviennent ${aLieu(city)} ?`,
            a: `${n === 1 ? "1 artisan vérifié intervient" : `${n} artisans vérifiés interviennent`} ${aLieu(city)} sur MENAO. Décrivez votre projet : jusqu'à 3 artisans vous répondent sous 72\u00a0h.`,
          }
        : {
            q: `Comment trouver un ${trade.toLowerCase()} ${aLieu(city)} ?`,
            a: `Aucun artisan ${trade.toLowerCase()} vérifié n'intervient encore ${aLieu(city)} sur MENAO. Décrivez votre projet : nous vous mettrons en relation dès qu'un artisan sera disponible, ou nous chercherons pour vous.`,
          },
    faqTitle: "Vos questions, nos réponses.",
    otherTrades: (city: string) => `Autres artisans ${aLieu(city)}`,
    breadcrumbHome: "Accueil",
    noContact: "Les coordonnées des artisans sont communiquées quand ils acceptent votre demande.",
    // Fiche publique d'un artisan, indexée par Google (F-61, ADR 0144).
    artisan: {
      metaTitle: (name: string, trade: string, city: string | null) =>
        `${name}${trade ? `, ${trade.toLowerCase()}` : ""}${city ? ` ${aLieu(city)}` : ""} — MENAO`,
      descriptionLead: (name: string, trade: string, city: string | null) =>
        `${name}${trade ? `, ${trade.toLowerCase()}` : ""}${city ? ` ${aLieu(city)}` : ""}, sur MENAO.`,
      descriptionFallback: (name: string) =>
        `Fiche ${deMot(name)} sur MENAO : zone d'intervention, expertises, assurances vérifiées et avis de clients. Décrivez votre projet, c'est gratuit.`,
      requestHint: (name: string) =>
        `Décrivez vos travaux en quelques minutes : votre demande sera envoyée à ${name} uniquement. En cas d'empêchement, nous vous proposerons d'autres artisans.`,
      nearbyTitle: (trade: string) => `Trouver un ${trade.toLowerCase()} près de chez vous`,
      // Carte fixe de demande (lot 23, ADR 0269).
      cardTitle: (name: string) => `Demandez un devis à ${name}`,
      cardPoints: ["Gratuit pour vous", "Réponse sous 72\u00a0h", "Coordonnées protégées"],
      mobileHint: (name: string) => `Envoyée à ${name} uniquement · gratuit`,
      controlsLink: "Comment MENAO vérifie les artisans",
      nearbyCity: (trade: string, city: string) => `${trade} ${aLieu(city)}`,
      allTrade: (trade: string) => `Tous les artisans ${tradePlural(trade)} vérifiés`,
    },
  },
  pages: {
    /** « À propos » (ADR 0134) : qui est MENAO, pour les visiteurs, Google et les assistants IA. */
    /** Programme Partenaires, page publique (ADR 0139). */
    partners: {
      title: "Devenir partenaire MENAO",
      metaTitle: "Devenir partenaire MENAO : recommandez des artisans vérifiés",
      metaDescription:
        "Agences, syndics, notaires, assureurs, comptables, négoces, créateurs de contenu : recommandez MENAO et recevez une prime pour chaque demande qualifiée et chaque artisan abonné.",
      heroTitle: "Recommandez des artisans vérifiés,",
      heroAccent: "soyez récompensé",
      intro:
        "Proposez MENAO à vos clients ou à votre audience : vous recevez une prime fixe pour chaque demande de travaux qualifiée et pour chaque artisan devenu abonné.",
      audienceTitle: "Pour qui ?",
      audiences: [
        "Agences immobilières et syndics",
        "Notaires et assureurs",
        "Experts-comptables et négoces",
        "Créateurs de contenu sur la maison et les travaux",
      ],
      stepsTitle: "Quatre étapes, aucun traceur",
      steps: [
        {
          title: "Candidatez",
          text: "Le programme est réservé aux professionnels : un numéro SIRET est demandé.",
        },
        {
          title: "Intégrez votre lien",
          text: "Un simple lien, un bouton ou notre widget à coller sur votre site, en une ligne.",
        },
        {
          title: "Suivez vos résultats",
          text: "Votre espace partenaire montre vos demandes, vos artisans et vos primes.",
        },
        {
          title: "Facturez vos primes",
          text: "Après un délai de validation, vous facturez MENAO et êtes payé par virement.",
        },
      ],
      rulesTitle: "Ce qui est récompensé",
      rules: [
        {
          title: "Une demande qualifiée",
          text: "Un visiteur arrivé par votre lien décrit son projet, et au moins un artisan accepte sa demande.",
        },
        {
          title: "Un artisan abonné",
          text: "Un artisan arrivé par votre lien s'inscrit, puis fait son premier paiement après son essai.",
        },
      ],
      amounts: "Les montants des primes vous sont communiqués avec votre inscription.",
      trustTitle: "Transparence",
      trust: [
        "Aucun cookie ni traceur : vos visiteurs ne sont jamais suivis.",
        "Vous ne voyez jamais les coordonnées des clients ni des artisans.",
        "Les créateurs de contenu signalent le partenariat (« Publicité » ou « Collaboration commerciale »).",
      ],
      formTitle: "Candidater",
      formLead: "L'équipe MENAO étudie votre candidature et revient vers vous par e-mail.",
      company: "Nom de l'entreprise",
      siret: "SIRET",
      email: "E-mail professionnel",
      website: "Site web (facultatif)",
      message: "Votre activité et votre audience",
      submit: "Envoyer ma candidature",
      sent: "Candidature envoyée. L'équipe MENAO vous répond par e-mail.",
      subject: (company: string) => `Candidature partenaire : ${company}`,
      body: (fields: { company: string; siret: string; website: string; message: string }) =>
        [
          `Entreprise : ${fields.company}`,
          `SIRET : ${fields.siret}`,
          `Site web : ${fields.website || "non renseigné"}`,
          "",
          fields.message,
        ].join("\n"),
      errors: {
        company: "Indiquez le nom de votre entreprise.",
        message: "Présentez votre activité en quelques mots (1 700 caractères au plus).",
        website: "Adresse de site invalide.",
      },
    },
    // Recrutement des conseillers MENAO (F-183, lot 77, ADR 0380). Montants lus dans le barème.
    recruitment: {
      // Page de recrutement des commerciaux, lot 79 (ADR 0382) : aucun montant, aucune mention
      // d'IA ; candidature en 3 étapes avec CV, plus de réunion à réserver juste après l'envoi.
      title: "Devenir commercial MENAO",
      metaTitle: "Devenir commercial MENAO : indépendant, rémunération sans plafond",
      metaDescription:
        "MENAO arrive dans les Alpes-Maritimes : rejoignez l'équipe de départ des commerciaux. Indépendant, à votre rythme : plus vous travaillez, plus vous gagnez, sans plafond.",
      eyebrow: "MENAO arrive dans les Alpes-Maritimes",
      heroTitle: "Devenez commercial MENAO.",
      introStart:
        "On recrute l'équipe qui va faire entrer les artisans du 06 sur MENAO. Vous êtes indépendant, et ",
      introStrong: "plus vous travaillez, plus vous gagnez",
      introEnd: ".",
      apply: "Je candidate",
      seeTool: "Voir l'outil",
      heroChecks: [
        "Indépendant, à votre rythme",
        "Rémunération sans plafond",
        "Formé avant de démarrer",
      ],
      // Mise en avant dans le bandeau et sous « C'est pour vous si… » (demande du 20/11/2026).
      welcomeWomen: "Les candidatures féminines sont les bienvenues",
      photoAlt:
        "Trois commerciaux MENAO en polo marine marchent devant une voiture aux couleurs de MENAO, sur la Côte d'Azur.",
      why: [
        {
          title: "L'équipe de départ",
          text: "MENAO s'ouvre dans le 06 : vous faites partie des premiers commerciaux.",
        },
        {
          title: "Démarrage en janvier",
          text: "Entretiens début décembre, formation les 4 et 5 janvier, puis le terrain.",
        },
        {
          title: "Un secteur à vous",
          text: "Votre zone, vos artisans, suivis dans votre espace.",
        },
        {
          title: "Sans plafond",
          text: "Chaque artisan que vous faites entrer vous rapporte.",
        },
      ],
      tool: {
        eyebrow: "Votre outil sur le terrain",
        title: "Vous n'êtes jamais seul face à l'artisan.",
        lead: "Les artisans du 06 sur une carte, votre code à partager, vos résultats de la semaine : tout tient dans votre téléphone.",
        checks: [
          "Chaque inscrit rattaché à votre nom",
          "Vos primes suivies en direct",
          "Un guide terrain : appels, objections, règles",
        ],
        phones: [
          {
            caption: "Les artisans de votre secteur",
            alt: "Écran Terrain de l'espace commercial : la liste des artisans du secteur, avec leur métier et la prochaine étape.",
          },
          {
            caption: "Votre code, vos inscrits",
            alt: "Écran Mon QR code et mon lien : le QR code et le code du conseiller, à montrer ou à envoyer.",
          },
          {
            caption: "Votre semaine en direct",
            alt: "Écran Ma semaine : une rue d'ateliers, quatre rideaux levés pour quatre artisans validés sur cinq.",
          },
        ],
        carousel: "Écrans de l'espace commercial",
      },
      earnings: {
        eyebrow: "Vos gains",
        title: "Plus vous travaillez, plus vous gagnez.",
        lead: "Pas de plafond, pas de fixe : votre rémunération suit les artisans que vous faites entrer. Les montants vous sont présentés pendant l'entretien.",
        steps: [
          {
            title: "Un artisan s'inscrit avec votre code",
            text: "Votre lien, votre QR code ou votre code saisi à l'inscription.",
          },
          {
            title: "Son dossier est validé",
            text: "Une prime pour vous, dès que l'équipe l'accepte.",
          },
          {
            title: "Il s'abonne après ses 2 mois offerts",
            text: "Une prime de plus, selon sa formule.",
          },
          {
            title: "Et ainsi de suite, sans plafond",
            text: "Chaque mois, tout est versé et suivi en direct.",
          },
        ],
      },
      profiles: {
        eyebrow: "Pour qui ?",
        title: "C'est pour vous si…",
        items: [
          {
            title: "Vous êtes commercial terrain",
            text: "Vous savez ouvrir une porte et conclure. Ici, vous vendez un outil simple, sans commission sur les chantiers : il se présente en dix minutes.",
          },
          {
            title: "Vous voulez changer de métier",
            text: "Vous aimez le contact et l'autonomie. Une formation et l'accompagnement de l'équipe vous préparent avant votre premier rendez-vous.",
          },
          {
            title: "Vous voyez déjà des artisans",
            text: "Négoce, outillage, assurance… MENAO s'ajoute à ce que vous leur présentez déjà, sans un kilomètre de plus.",
          },
        ],
        checks: [
          "À l'aise au téléphone et en face à face",
          "Un statut d'indépendant, ou prêt à en créer un",
          "Le bâtiment : un plus, pas une obligation",
        ],
      },
      process: {
        title: "De la candidature au terrain, en quatre étapes.",
        steps: [
          { title: "Candidature", text: "3 étapes, 2 minutes, votre CV si vous en avez un." },
          {
            title: "Nous lisons votre candidature",
            text: "Chaque candidature reçoit une réponse.",
          },
          { title: "Entretien", text: "Au téléphone ou en visio, pour se connaître." },
          { title: "Démarrage", text: "Votre code, votre espace, la formation, puis le terrain." },
        ],
      },
      faqTitle: "Avant de candidater.",
      faq: [
        {
          q: "Quel statut faut-il pour devenir commercial MENAO ?",
          a: "Un statut d'indépendant, par exemple auto-entrepreneur ou société. Pas encore de statut ? Dites-le dans le formulaire : nous en parlons pendant l'entretien.",
        },
        {
          q: "Ai-je des horaires ou un nombre d'artisans à atteindre ?",
          a: "Aucun horaire : vous êtes indépendant et vous organisez vos journées et vos tournées comme vous le souhaitez. Un objectif d'artisans validés par semaine est fixé avec vous au démarrage, et votre espace vous montre où vous en êtes.",
        },
        {
          q: "Quand et comment suis-je payé ?",
          a: "Chaque mois, pour les primes acquises : une prime quand le dossier d'un artisan inscrit avec votre code est validé, puis une autre à son premier paiement, après ses 2 mois offerts. Sans plafond : plus vous faites entrer d'artisans, plus vous gagnez. Les montants vous sont présentés pendant l'entretien ; tout est suivi dans votre espace.",
        },
        {
          q: "Sur quel secteur vais-je travailler ?",
          a: "Dans les Alpes-Maritimes, autour de chez vous. Indiquez votre secteur dans le formulaire : nous en parlons ensemble.",
        },
        {
          q: "Faut-il connaître le bâtiment ?",
          a: "Non, c'est un plus. La formation et le guide terrain vous aident à présenter MENAO simplement.",
        },
        {
          q: "Que se passe-t-il si un artisan s'inscrit sans mon code ?",
          a: "Votre lien et votre QR code rattachent l'inscription à votre nom, même plus tard. Sans eux, l'artisan peut saisir votre code lors de son inscription, dans le champ « J'ai un code ».",
        },
      ],
      formEyebrow: "L'équipe de départ se forme maintenant",
      formTitle: "Rejoignez l'équipe de départ.",
      formLead:
        "Trois étapes, deux minutes. Nous lisons chaque candidature et revenons vers vous pour un entretien.",
      formChecks: [
        "3 étapes, 2 minutes",
        "Votre CV en PDF et LinkedIn si vous voulez",
        "Réponse à chaque candidature",
      ],
      form: {
        stepOf: (n: number) => `Étape ${n} sur 3`,
        stepNames: ["Vous", "Votre profil", "Votre CV"],
        stepTitles: [
          "Faisons connaissance.",
          "Votre profil, en quelques clics.",
          "Votre CV si vous voulez, et c'est envoyé.",
        ],
        next: "Continuer",
        back: "Retour",
        sending: "Envoi de votre CV…",
        cv: "Votre CV",
        choose: "Choisir mon CV (PDF)",
        cvHint: "PDF, 5 Mo au plus",
        replace: "Remplacer",
        linkedin: "Profil LinkedIn",
        linkedinPlaceholder: "linkedin.com/in/…",
        errors: {
          too_large: "Votre CV dépasse 5 Mo : enregistrez-le en PDF plus léger.",
          invalid_type: "Votre CV doit être un fichier PDF.",
          unavailable: "Votre CV n'a pas pu être envoyé. Réessayez dans un instant.",
        } as Record<string, string>,
      },
      sent: {
        title: (firstName: string) => `Merci ${firstName}, votre candidature est envoyée.`,
        text: (email: string) =>
          `Nous lisons votre candidature et revenons vers vous pour un entretien, au téléphone ou en visio. Un e-mail de confirmation vient de partir à ${email}.`,
        next: [
          "Nous lisons votre candidature",
          "Nous vous proposons un entretien",
          "Votre code, votre espace et la formation",
        ],
        back: "Revenir à la page",
      },
      fields: {
        firstName: "Prénom",
        lastName: "Nom",
        email: "E-mail",
        phone: "Téléphone",
        sector: "Ville ou secteur",
        sectorHint: "Là où vous aimeriez démarcher les artisans.",
        legalStatus: "Votre statut aujourd'hui",
        seesArtisans: "Vous voyez déjà des artisans pour votre travail ?",
        experience: "Votre expérience de la vente sur le terrain",
        availability: "Votre disponibilité",
        source: "Comment avez-vous connu MENAO ?",
        sourceHint: "Déjà coché si vous arrivez par le lien d'une annonce.",
        motivation: "Pourquoi MENAO ?",
        optional: "(facultatif)",
        consent:
          "J'accepte que MENAO conserve ma candidature et mon CV pour me recontacter, 2 ans au plus.",
        privacy: "Confidentialité",
      },
      options: {
        legalStatus: {
          auto_entrepreneur: "Auto-entrepreneur",
          societe: "Société",
          aucun: "Pas encore de statut",
        },
        seesArtisans: { oui: "Oui", non: "Non" },
        experience: {
          aucune: "Aucune",
          moins_2_ans: "Moins de 2 ans",
          plus_2_ans: "2 ans et plus",
        },
        availability: { temps_plein: "Temps plein", temps_partiel: "Temps partiel" },
        source: {
          linkedin: "LinkedIn",
          facebook: "Facebook",
          indeed: "Indeed",
          leboncoin: "Leboncoin",
          bouche_a_oreille: "Bouche-à-oreille",
          autre: "Autre",
        },
      },
      submit: "Envoyer ma candidature",
      meeting: {
        sent: "Candidature envoyée",
        title: (firstName: string) => `Merci ${firstName}. Choisissez votre réunion d'information.`,
        changeTitle: (firstName: string) => `${firstName}, choisissez votre réunion d'information.`,
        lead: "30 minutes en visio avec l'équipe : MENAO, l'outil du commercial, vos gains, puis vos questions. Caméra facultative.",
        slot: (day: string, from: string, to: string) => ({
          day,
          hours: `${from} – ${to} · en visio`,
        }),
        remaining: (n: number) => (n === 1 ? "1 place restante" : `${n} places restantes`),
        book: (day: string) => `Je réserve ${day}`,
        pick: "Choisissez une réunion",
        none: "Aucune réunion n'est ouverte pour le moment : l'équipe vous rappelle pour en fixer une.",
        noneFits: "Aucun créneau ne vous va ?",
        callback: "Être rappelé par l'équipe",
        callbackDone: "C'est noté : l'équipe vous rappelle très vite pour convenir d'un moment.",
        booked: (day: string, time: string) => `C'est noté : ${day} à ${time}.`,
        bookedText: (email: string) =>
          `Le lien de la visio vient de partir à ${email}. Un rappel arrive la veille et une heure avant.`,
        addToCalendar: "Ajouter à mon agenda",
        change: "Changer de créneau",
        demoTitle: "En attendant",
        demoText: "découvrez ce que MENAO apporte aux artisans :",
        demoLink: "voir l'Espace Pro",
        calendarTitle: "Réunion d'information MENAO",
        calendarDetails:
          "Réunion d'information en visio avec l'équipe MENAO. Le lien est dans l'e-mail de confirmation.",
      },
      invalidLink:
        "Ce lien n'est plus valable. Pour toute question sur votre candidature, écrivez-nous depuis la page Contact.",
      reunionTitle: "Votre réunion d'information",
    },
    about: {
      title: "À propos de MENAO",
      metaDescription:
        "MENAO met en relation les particuliers avec des artisans du bâtiment vérifiés dans les Alpes-Maritimes, et fournit un outil complet : devis, signature, paiement sécurisé et suivi de chantier, sans commission.",
      heroTitle: "Rendre les travaux",
      heroAccent: "simples et sûrs",
      intro:
        "MENAO réunit en un seul endroit les particuliers qui ont un projet et les artisans du bâtiment vérifiés qui peuvent le réaliser, du premier contact à la réception du chantier.",
      missionTitle: "Notre mission",
      mission: [
        "Trouver un artisan de confiance, comparer des devis, suivre l'avancement et payer en toute sécurité : ces étapes sont souvent longues et incertaines. MENAO les réunit dans un outil simple, pour les particuliers comme pour les artisans.",
        "Les particuliers décrivent leur projet et reçoivent la réponse d'artisans vérifiés. Les artisans reçoivent des demandes près de chez eux et disposent d'un outil complet pour leurs devis, leurs factures et le suivi de leurs chantiers.",
      ],
      commitmentsTitle: "Nos engagements",
      commitments: [
        {
          title: "Des artisans vérifiés",
          text: "Entreprise active et vérifiée au registre, assurance décennale, RC Pro et identité du dirigeant contrôlés par l'équipe MENAO, puis surveillés jusqu'à leur échéance.",
        },
        {
          title: "Aucune commission sur les chantiers",
          text: "Les paiements vont directement sur le compte de l'artisan, via Stripe. MENAO ne prélève rien sur les chantiers et ne détient jamais l'argent des clients.",
        },
        {
          title: "Des réponses rapides",
          text: "Jusqu'à 3 artisans par demande, qui ont chacun 72 heures pour répondre.",
        },
        {
          title: "Des avis vérifiés",
          text: "Seuls les clients ayant réalisé un chantier via MENAO peuvent noter un artisan, une fois les travaux réceptionnés.",
        },
      ],
      areaTitle: "Où intervient MENAO ?",
      area: "MENAO démarre dans les Alpes-Maritimes : Nice, Cannes, Antibes, Grasse, Menton et les communes voisines.",
      tradesLink: "Voir les métiers",
      moreTitle: "En savoir plus",
      more: [
        { href: "/comment-ca-marche", label: "Comment ça marche" },
        { href: "/garanties", label: "Garanties et confiance" },
        { href: "/criteres-de-classement", label: "Critères de classement des artisans" },
        { href: "/faq", label: "Questions fréquentes" },
        { href: "/pro", label: "MENAO pour les artisans" },
        { href: "/contact", label: "Nous contacter" },
      ],
      cta: "Trouver un artisan",
    },
    howItWorks: {
      title: "Comment ça marche ?",
      metaDescription:
        "Trouver un artisan du bâtiment vérifié avec MENAO : description du projet, devis et signature en ligne, paiement direct à l'artisan, suivi et réception du chantier.",
      heroTitle: "De la première idée",
      heroAccent: "à la réception du chantier.",
      intro:
        "MENAO vous accompagne à chaque étape, que vous ayez un projet de travaux ou que vous soyez artisan du bâtiment.",
      cta: "Décrire mon projet",
      ctaPro: "Je suis artisan",
      audienceLabel: "Choisir un parcours",
      clientTab: "Particuliers",
      proTab: "Artisans",
      clientTitle: "Six étapes, un seul espace.",
      clientSubtitle: "Gratuit et sans engagement : vous décidez à chaque étape.",
      client: [
        {
          title: "Décrivez votre projet",
          text: "Avec vos mots, à l'écrit ou à la voix, et quelques photos. L'assistant en déduit le métier, le lieu et les délais ; vous corrigez si besoin.",
          tag: "Recherche assistée par IA",
        },
        {
          title: "Choisissez jusqu'à 3 artisans",
          text: "Jusqu'à 5 artisans vérifiés qui interviennent chez vous, classés selon des critères publics. Vous en sollicitez 3 au plus.",
          tag: "Artisans vérifiés",
        },
        {
          title: "Rencontrez votre artisan",
          text: "Chaque artisan a 72\u00a0h pour accepter. Vous échangez alors vos coordonnées et il vient voir votre chantier.",
          tag: "Réponse sous 72\u00a0h",
        },
        {
          title: "Signez votre devis en ligne",
          text: "Le devis détaillé arrive dans votre espace : demandez une modification, refusez-le ou signez-le en ligne.",
          tag: "Signature électronique",
        },
        {
          title: "Réglez l'acompte, suivez les travaux",
          text: "L'acompte se règle par carte, directement à l'artisan. Il confirme le démarrage, puis partage photos et nouvelles.",
          tag: "Paiement sécurisé",
        },
        {
          title: "Réceptionnez, réglez le solde, notez",
          text: "Vous signez le procès-verbal de réception, réglez le solde une fois tout conforme, puis laissez votre avis.",
          tag: "Avis vérifié",
        },
      ],
      roleTitle: "MENAO organise. Votre artisan réalise.",
      roleSubtitle:
        "MENAO vérifie, structure et suit. Le chantier, lui, reste une affaire entre vous et votre artisan.",
      doesTitle: "Ce que fait MENAO",
      does: [
        "Vérifier chaque artisan avant de le rendre visible",
        "Structurer votre demande pour obtenir des devis précis",
        "Réunir devis, signatures, paiements et documents",
        "Examiner les signalements en cas de problème",
      ],
      doesNotTitle: "Ce que MENAO ne fait pas",
      doesNot: [
        "Prendre une commission sur votre chantier",
        "Encaisser ou conserver votre argent",
        "Vendre de meilleures places aux artisans",
        "Réaliser les travaux : votre artisan en répond, devis signé à l'appui",
      ],
      proTitle: "Des chantiers près de chez vous, sans commission.",
      proSubtitle:
        "Un abonnement fixe pour recevoir des demandes qualifiées et gérer chaque chantier, du devis à la facture.",
      pro: [
        {
          title: "Créez votre profil pro",
          text: "SIRET, métiers, zone d'intervention et documents : décennale, RC Pro, pièce d'identité. Le Kbis n'est demandé que si l'entreprise n'a pas pu être vérifiée au registre.",
        },
        {
          title: "Faites vérifier votre dossier",
          text: "L'équipe MENAO contrôle votre entreprise et vos documents avant de vous rendre visible.",
        },
        {
          title: "Recevez des demandes qualifiées",
          text: "Des projets précisés par l'IA, dans votre zone : 24\u00a0h pour accepter ou refuser, 72\u00a0h pour envoyer votre devis.",
        },
        {
          title: "Devis, signature, paiements",
          text: "Devis dicté et signé en ligne ; acompte et solde versés directement sur votre compte.",
        },
      ],
      proCta: "Découvrir l'Espace Pro",
      proNote: "Abonnement fixe, zéro commission, 2 mois offerts.",
      faqTitle: "Questions fréquentes",
    },
    guarantees: {
      title: "Garanties & Confiance",
      metaDescription:
        "Artisans vérifiés (entreprise vérifiée au registre, décennale, RC Pro, identité), paiement direct à l'artisan via Stripe, avis vérifiés, données protégées et recours en cas de problème : les garanties MENAO.",
      heroTitle: "La confiance,",
      heroAccent: "ça se vérifie.",
      intro:
        "Ce que MENAO contrôle avant de vous présenter un artisan, comment votre argent et vos données sont protégés, et ce qui se passe en cas de problème.",
      cta: "Décrire mon projet",
      card: {
        title: "Dossier artisan",
        status: "Vérifié",
      },
      checksTitle: "Aucun artisan n'est visible sans avoir été vérifié.",
      checksSubtitle:
        "Chaque dossier est contrôlé par l'équipe MENAO, document par document, avant la première mise en relation.",
      checks: [
        {
          title: "Entreprise en activité",
          text: "SIRET contrôlé dans le répertoire Sirene de l'INSEE, avec une activité du bâtiment.",
        },
        {
          title: "Entreprise vérifiée au registre",
          text: "Entreprise active et dirigeant reconnu dans l'annuaire public des entreprises (registre national) ; à défaut, Kbis ou extrait de moins de 3 mois.",
        },
        {
          title: "Assurance décennale",
          text: "Attestation en cours de validité, vérifiée par l'équipe MENAO.",
        },
        {
          title: "RC professionnelle",
          text: "Responsabilité civile professionnelle en cours de validité.",
        },
        { title: "Identité du dirigeant", text: "Pièce d'identité contrôlée pour chaque dossier." },
      ],
      expiry:
        "Échéances suivies : un artisan dont l'assurance expire sans être renouvelée n'est plus proposé.",
      paymentTitle: "Votre argent ne transite jamais par MENAO.",
      paymentText:
        "Vous réglez votre artisan par carte, via Stripe, prestataire de paiement agréé. Les fonds sont versés directement sur son compte : MENAO ne prélève aucune commission et ne détient jamais votre argent.",
      paymentFlow: {
        label: "Schéma : le paiement va de votre carte au compte de l'artisan, via Stripe.",
        you: "Vous",
        youDetail: "Carte bancaire",
        stripe: "Stripe",
        stripeDetail: "Paiement sécurisé",
        artisan: "Votre artisan",
        artisanDetail: "Versement direct",
        menao: "MENAO : 0\u00a0€ prélevé sur votre chantier",
      },
      paymentSteps: [
        {
          title: "L'acompte",
          text: "Réglé après la signature du devis, selon les conditions prévues par l'artisan.",
        },
        {
          title: "Le solde",
          text: "Réglé après la réception des travaux, et seulement une fois les éventuelles réserves levées.",
        },
        {
          title: "Vos factures",
          text: "Factures d'acompte et de solde, au nom de votre artisan, rangées dans votre espace.",
        },
      ],
      // Faits relus sur les pages de Stripe le 20/11/2026 (ADR 0384).
      stripe: {
        title: "Stripe, c'est quoi ?",
        text: "Le service qui encaisse votre paiement en ligne, comme le terminal de carte d'un magasin. Des millions d'entreprises dans le monde s'en servent. En Europe, il est agréé et contrôlé par la Banque centrale d'Irlande.",
        why: "Pourquoi MENAO travaille avec Stripe",
        reasons: [
          "Votre argent va droit à votre artisan : MENAO n'y touche jamais.",
          "Votre numéro de carte est saisi chez Stripe : ni MENAO ni votre artisan ne le voient.",
          "Stripe vérifie l'identité de l'artisan qui reçoit l'argent.",
          "Vous réglez l'acompte puis le solde en ligne, en quelques secondes.",
        ],
      },
      reviewsTitle: "Des avis qui ne s'achètent pas.",
      reviews: [
        "Seuls les clients ayant réalisé un chantier via MENAO peuvent laisser un avis, une fois le procès-verbal de réception signé.",
        "Un avis par chantier, daté, avec la date de réception des travaux.",
        "L'artisan peut répondre publiquement, une seule fois.",
        "Un avis n'est jamais masqué parce qu'il est négatif : seulement s'il enfreint la loi ou nos conditions d'utilisation.",
      ],
      dataTitle: "Vos informations restent les vôtres.",
      data: [
        {
          title: "Coordonnées protégées",
          text: "Transmises uniquement aux artisans qui acceptent votre demande.",
        },
        {
          title: "IA sans données personnelles",
          text: "E-mails, téléphones et noms sont retirés de votre description avant son analyse.",
        },
        {
          title: "Photos privées",
          text: "Seuls vous et les artisans que vous contactez y avez accès.",
        },
      ],
      issueTitle: "Un souci sur le chantier ? Vous n'êtes pas seul.",
      issue: [
        {
          title: "Vous signalez",
          text: "Retard, malfaçon, comportement, paiement : décrivez le problème depuis la page du chantier, photos à l'appui.",
        },
        {
          title: "Le chantier est suspendu",
          text: "Pendant un chantier en cours, paiements, démarrage et réception attendent la décision de l'équipe MENAO.",
        },
        {
          title: "MENAO examine et décide",
          text: "L'équipe MENAO examine le signalement et vous répond, puis fait reprendre le chantier ou l'annule.",
        },
      ],
      rankingTitle: "Aucune place ne s'achète.",
      rankingText:
        "Les artisans de proximité passent avant ceux qui couvrent une région ou toute la France. Parmi eux, les disponibles tout de suite passent en premier, puis viennent leur Score MENAO sur 100 (vérifications, expérience, diplômes, profil, réactivité et avis des clients) et leur distance. Une place est réservée à un nouvel artisan, le temps qu'il se fasse connaître. Le classement ne dépend ni de leur formule d'abonnement ni d'un paiement.",
      rankingLink: "Lire les critères de classement",
    },
    faq: {
      title: "Questions fréquentes",
      metaDescription:
        "Toutes les réponses sur MENAO : gratuité, choix des artisans, devis et signature en ligne, paiements, avis vérifiés, données personnelles et Espace Pro.",
      heroTitle: "Questions",
      heroAccent: "fréquentes",
      intro:
        "Tout ce qu'il faut savoir sur MENAO, que vous ayez un projet de travaux ou que vous soyez artisan du bâtiment.",
      categoriesLabel: "Thèmes",
      // Questions des particuliers : partagées avec l'application (ADR 0361).
      project: CLIENT_FAQ.project,
      payments: {
        ...CLIENT_FAQ.payments,
        items: [
          ...CLIENT_FAQ.payments.items.slice(0, 2),
          {
            q: "Stripe, c'est quoi ?",
            a: "Le service de paiement en ligne avec lequel vous réglez votre artisan, comme le terminal de carte d'un magasin. Des millions d'entreprises s'en servent ; en Europe, il est agréé et contrôlé par la Banque centrale d'Irlande. MENAO l'a choisi pour que votre argent aille droit à votre artisan : votre numéro de carte est saisi chez Stripe, qui vérifie aussi l'identité de celui qui reçoit l'argent.",
          },
          ...CLIENT_FAQ.payments.items.slice(2),
        ],
      },
      trust: CLIENT_FAQ.trust,
      pros: {
        title: "Artisans",
        items: [
          {
            q: "Je suis artisan : comment rejoindre MENAO ?",
            a: "Créez votre compte depuis l'Espace Pro avec votre SIRET, complétez votre profil et vos documents : l'équipe MENAO vérifie votre dossier.",
          },
          {
            q: "Combien coûte MENAO pour un artisan ?",
            a: "La formule Base coûte 150\u00a0€ HT par mois, avec 2 mois offerts et sans commission sur vos chantiers. Tous les détails sont dans l'Espace Pro.",
          },
          {
            q: "Comment l'artisan est-il payé ?",
            a: "Directement sur son compte Stripe, ouvert à son nom pendant l'inscription : MENAO ne touche jamais l'argent des chantiers.",
          },
        ],
      },
      contactTitle: "Vous n'avez pas trouvé votre réponse ?",
      contactText: "Écrivez-nous : l'équipe MENAO vous répond sous 7 jours.",
      contactCta: "Nous contacter",
    },
    contact: {
      title: "Contact",
      heroTitle: "Une question ?",
      heroAccent: "Parlons-en.",
      intro:
        "Une question, une suggestion ? Écrivez-nous : l'équipe MENAO vous répond sous 7 jours.",
      formTitle: "Écrire à l'équipe MENAO",
      helpTitle: "Avant de nous écrire",
      help: {
        faq: {
          title: "Une question fréquente ?",
          text: "Gratuité, paiements, avis, Espace Pro : la réponse est peut-être déjà là.",
          link: "Voir les questions fréquentes",
        },
        chantier: {
          title: "Un souci sur un chantier ?",
          text: "Signalez-le depuis la page du chantier, dans votre espace : c'est le plus rapide.",
          link: "Ouvrir mon espace",
        },
        project: {
          title: "Pas d'artisan pour votre projet ?",
          text: "Décrivez-le, puis utilisez « Envoyer mon dossier à MENAO » : nous aurons tous les détails.",
          link: "Décrire mon projet",
        },
        pro: {
          title: "Vous êtes artisan ?",
          text: "Formules, inscription, vérification : tout est dans l'Espace Pro.",
          link: "Découvrir l'Espace Pro",
        },
      },
      email: "Votre adresse e-mail",
      subject: "Sujet (facultatif)",
      message: "Votre message",
      submit: "Envoyer",
      sent: "Votre message est envoyé. L'équipe MENAO vous répond sous 7 jours.",
      follow: "Suivre la réponse dans « Mes échanges avec MENAO »",
      privacy: "Votre adresse e-mail sert uniquement à vous répondre.",
    },
  },
  search: {
    // Demande préparée au téléphone par Manon (F-77, ADR 0227) : page du lien de l'e-mail.
    prepared: {
      metaTitle: "Votre demande de travaux",
      title: (firstName: string) => `${firstName}, votre demande est prête`,
      intro:
        "Manon a préparé votre demande au téléphone. Rien n'est encore envoyé aux artisans : créez votre espace MENAO gratuit ou connectez-vous, puis vérifiez votre demande et envoyez-la.",
      // Lien de l'e-mail « C'est ouvert » (lot 117, ADR 0501) : projet gardé avant l'ouverture.
      titleOpening: "Votre projet vous attend",
      introOpening:
        "Les demandes de devis sont ouvertes. Rien n'est encore envoyé aux artisans : créez votre espace MENAO gratuit ou connectez-vous, puis vérifiez votre demande et envoyez-la.",
      project: "Votre demande",
      expiredTitle: "Ce lien n'est plus valable",
      expired:
        "Il a peut-être déjà servi, ou il date de plus de 7 jours. Si vous avez déjà envoyé votre demande, retrouvez-la dans votre espace MENAO ; sinon, démarrez un chantier en quelques minutes.",
      // Un seul nom pour démarrer : « Démarrer un chantier » (lot 107).
      newRequest: "Démarrer un chantier",
      signIn: "Me connecter",
    },
    rehire: (name: string) =>
      `Nouvelle demande pour ${name} : décrivez vos travaux, elle lui sera envoyée directement.`,
    titleStart: "Trouvez l'artisan du BTP dont",
    titleAccent: "vous avez besoin",
    tagline: "Recherche rapide et intelligente",
    // Refonte de la page de saisie (F-271, ADR 0467), maquette « Refonte de la page recherche ».
    page: {
      intro:
        "Décrivez vos travaux avec vos mots, ou dictez-les. MENAO prépare votre demande et vous propose des artisans vérifiés près de chez vous.",
      placeholder:
        "Ex. : je cherche un plombier pour rénover entièrement ma salle de bain de 8 m² à Nice",
      allTrades: "Tous les métiers",
      fewerTrades: "Moins de métiers",
      understanding: {
        title: "Ce que MENAO comprend",
        preview: "Aperçu",
        note: "Vous relisez et corrigez tout avant de choisir vos artisans.",
        trade: "Métier",
        city: "Lieu",
        room: "Pièce",
        surface: "Surface",
        timing: "Délai",
      },
      // Exemples : remplissent la saisie ; leur aperçu est illustratif (aucune analyse lancée).
      examples: {
        title: "Essayez un exemple",
        items: [
          {
            label: "Rénover ma salle de bain de 8 m² à Nice",
            text: "Je voudrais rénover entièrement ma salle de bain de 8 m² à Nice : douche à l'italienne, carrelage et meuble vasque.",
            rows: [
              ["Métier", "Plombier · Carreleur"],
              ["Lieu", "Nice (06)"],
              ["Pièce", "Salle de bain, 8 m²"],
              ["Délai", "Dans les prochains mois"],
            ],
          },
          {
            label: "Fuite sous l'évier, à Antibes",
            text: "J'ai une fuite sous l'évier de la cuisine à Antibes, l'eau coule dans le meuble.",
            rows: [
              ["Métier", "Plombier"],
              ["Lieu", "Antibes (06)"],
              ["Pièce", "Cuisine"],
              ["Délai", "Urgent"],
            ],
          },
          {
            label: "Poser une climatisation dans 3 chambres",
            text: "Je souhaite installer une climatisation réversible dans 3 chambres d'une maison à Cagnes-sur-Mer.",
            rows: [
              ["Métier", "Climaticien"],
              ["Lieu", "Cagnes-sur-Mer (06)"],
              ["Pièces", "3 chambres"],
              ["Délai", "Avant l'été"],
            ],
          },
        ] as { label: string; text: string; rows: [string, string][] }[],
      },
      steps: {
        label: "Comment ça marche",
        items: [
          {
            number: "01",
            title: "Décrivez votre projet",
            body: "Avec vos mots, à la voix ou en photos. L'IA en tire une demande claire, que vous relisez.",
            short: "Avec vos mots, à la voix ou en photos.",
          },
          {
            number: "02",
            title: "Choisissez vos artisans",
            body: "MENAO vous propose des artisans vérifiés de votre secteur. Vous choisissez à qui envoyer.",
            short: "Des artisans vérifiés de votre secteur.",
          },
          {
            number: "03",
            title: "Recevez leur réponse",
            body: "Les artisans choisis ont 72 heures pour accepter. Tout se suit ensuite dans votre espace.",
            short: "Sous 72 heures, puis tout se suit dans votre espace.",
          },
        ],
      },
      clara: {
        title: "Vous ne savez pas comment décrire votre problème ?",
        body: "L'assistant MENAO vous aide à préparer votre demande en quelques questions.",
        action: "Demander à MENAO",
      },
    },
    label: "Décrivez votre projet",
    /** Assistant des particuliers (F-71, ADR 0220), ouvert depuis la saisie du besoin. */
    assistant: {
      open: "Vous ne savez pas comment décrire votre problème, ou vous avez une question ?",
      openAction: "Demandez à l'assistant",
      // Bouton sur les pages d'information du site : mots du ruban, puis nom complet.
      bubbleText: "Besoin d'aide ?",
      bubbleLabel: "Besoin d'aide ? Demandez à MENAO",
      title: "MENAO",
      subtitle: "IA · répond en quelques secondes",
      close: "Fermer l'assistant",
      greeting:
        "Bonjour ! Décrivez votre problème avec vos mots, ou posez votre question : je vous aide à trouver le bon artisan et à préparer votre demande.",
      quick: [
        "J'ai une fuite ou de l'humidité",
        "Je ne sais pas quel artisan contacter",
        "C'est gratuit pour moi ?",
        "Comment les artisans sont vérifiés ?",
      ],
      placeholder: "Écrivez votre message…",
      inputLabel: "Votre message",
      send: "Envoyer",
      thinking: "L'assistant écrit…",
      you: "Vous",
      suggestionsLabel: "Vous pouvez répondre :",
      unavailable:
        "L'assistant est momentanément indisponible. Décrivez votre besoin directement dans le champ, ou écrivez à l'équipe MENAO.",
      limit:
        "Vous pouvez maintenant décrire votre besoin dans le champ de recherche ; pour une autre question, écrivez à l'équipe MENAO.",
      write: "Écrire à l'équipe",
      draft: {
        title: "Votre demande est prête",
        trade: (label: string) => `Artisan proposé : ${label}`,
        use: "Utiliser cette description",
        hint: "Vous pourrez la relire et la compléter avant de l'envoyer.",
      },
      // Texte de référence de l'assistant (/assistant-particulier.txt) : titres des parties.
      knowledge: {
        trades: "Métiers des artisans sur MENAO",
        guides: "Guides MENAO (à conseiller selon la question)",
      },
    },
    placeholder:
      "Décrivez en détail votre besoin (ex : « Je cherche un plombier pour la rénovation complète de ma salle de bain de 8 m² à Nice »)",
    listening: "Écoute …",
    // Photo → description (ADR 0180).
    photoDescription: {
      reading: "Lecture de votre photo…",
      filled: "Description rédigée d'après votre photo : vérifiez-la et complétez-la.",
      failed: "Cette photo n'a pas pu être décrite : décrivez votre besoin avec vos mots.",
      fromPhoto: "D'après votre photo :",
      add: "Ajouter",
    },
    // Compréhension en direct (ADR 0179).
    understanding: { title: "Compris :" },
    // Propositions instantanées (ADR 0178).
    proposals: { label: "Demandes proposées" },
    // Suggestions pendant la saisie (ADR 0177).
    suggestions: {
      accept: "Compléter",
      acceptAria: (suite: string) => `Compléter avec : ${suite}`,
      ideas: "Précisez :",
      ideasAria: "Idées pour préciser votre demande",
      addIdea: (label: string) => `Ajouter : ${label}`,
    },
    // Urgence (F-128, ADR 0279) : bouton de la saisie, repérage dans la description.
    urgency: {
      button: "Urgent",
      detectedTitle: (reason: string) => `Urgence détectée : ${reason}`,
      detectedBody:
        "Votre demande sera signalée comme urgente aux artisans, et ceux qui sont disponibles tout de suite vous seront présentés d'abord.",
      notUrgent: "Ce n'est pas urgent",
      reasons: {
        fuite: "fuite en cours",
        chauffage: "panne de chauffage ou d'eau chaude",
        electricite: "panne ou danger électrique",
        serrure: "porte ou serrure bloquée",
        vitre: "vitre brisée",
        canalisation: "canalisation bouchée",
        toiture: "toiture endommagée",
        exprimee: "intervention demandée au plus vite",
      },
      // TODO(legal) : numéros d'urgence et formulation à faire relire avant l'ouverture au public.
      danger:
        "Danger immédiat ? Appelez le 18 ou le 112. Odeur de gaz : 0 800 47 33 33 (appel gratuit).",
      searching: "Demande urgente : nous cherchons d'abord les artisans disponibles tout de suite.",
    },
    dropHere: "Déposez vos fichiers ici",
    attach: "Joindre des photos",
    moreTrades: "Afficher plus de métiers",
    lessTrades: "Afficher moins de métiers",
    helpEmpty: "Décrivez vos travaux avec vos mots, ou dictez-les.",
    helpShort:
      "Afin d'obtenir de meilleurs résultats, donnez un maximum de détails sur votre besoin ou votre projet.",
    helpEnough: "Avec ces informations, nous avons de quoi trouver votre artisan idéal !",
    tradesLegend: "Vous savez déjà quel artisan il vous faut ?",
    submit: "Trouver mon artisan",
    // Demande directe (ADR 0198, P2-57) : l'artisan est déjà choisi.
    submitDirect: (name: string) => `Continuer ma demande pour ${name}`,
    analyzing: "Analyse de votre projet en cours",
    uploadingPhotos: "Envoi de vos photos…",
    analysis: {
      steps: {
        read: "Lecture de votre description",
        trade: "Identification du métier et des travaux",
        place: "Repérage du lieu et des pièces",
        criteria: "Préparation de vos critères",
        photos: "Envoi de vos photos",
      },
      // Refonte de l'écran (F-128) : la description et ce qui en est déjà compris.
      yourText: "Votre description",
      understoodTitle: "Ce que nous avons compris",
      understood: { trade: "Métier", place: "Lieu", timing: "Délai" },
      pending: "Travaux…",
      factsTitle: "Le saviez-vous ?",
      facts: [
        "Chaque artisan MENAO est vérifié : SIRET, assurance décennale, responsabilité civile professionnelle et pièce d'identité.",
        "Vous payez l'artisan directement, par paiement sécurisé : MENAO ne prend aucune commission sur vos travaux.",
        "Devis, signature, paiement et suivi du chantier : tout se passe au même endroit.",
        "Votre demande part à 3 artisans au plus, qui ont 72 heures pour vous répondre.",
      ],
    },
    privacy:
      "Votre description est analysée par une intelligence artificielle pour pré-remplir votre recherche. Ne saisissez ni nom, ni téléphone, ni e-mail : ils sont de toute façon retirés avant l'analyse.",
    errors: {
      rate_limited:
        "Vous avez lancé beaucoup d'analyses en peu de temps. Réessayez dans une heure.",
      invalid: "Décrivez votre projet en 5 000 caractères au plus.",
      unavailable: "L'analyse est momentanément indisponible. Réessayez dans quelques instants.",
      session:
        "Impossible de démarrer votre recherche. Vérifiez votre connexion et réessayez dans quelques instants.",
      photos:
        "Certaines photos n'ont pas pu être ajoutées. Vous pourrez les ajouter à l'étape suivante.",
    },
    dictation: {
      start: "Dicter mon projet",
      stop: "Arrêter la dictée",
      listening: (seconds: number) => `Écoute… ${seconds} s`,
      transcribing: "Transcription en cours…",
      denied:
        "Le micro n'est pas autorisé. Autorisez-le dans les réglages de votre navigateur pour dicter votre projet.",
      unsupported: "La dictée n'est pas disponible sur ce navigateur.",
      failed: "La transcription a échoué. Réessayez ou saisissez votre projet au clavier.",
      rate_limited: "Trop de dictées en peu de temps. Réessayez dans une heure.",
      limit: "Dictée limitée à 2 minutes.",
      quiet: "On ne vous entend pas…",
      silent:
        "Aucun son capté : vérifiez que votre micro n'est pas coupé et qu'il est bien choisi dans votre navigateur, puis réessayez.",
    },
    photos: {
      add: "Ajouter des photos",
      drop: "ou glissez-les ici",
      hint: "JPEG, PNG ou HEIC, 10 Mo maximum par photo, 10 photos maximum.",
      remove: (index: number) => `Retirer la photo ${index}`,
      tooMany: "10 photos maximum.",
      tooLarge: (name: string) => `« ${name} » dépasse 10 Mo.`,
      unreadable: (name: string) =>
        `« ${name} » n'a pas pu être lue. Sur ordinateur, convertissez les photos HEIC en JPEG.`,
      count: (n: number) => `${n} photo${n > 1 ? "s" : ""}`,
    },
    review: {
      title: "Vérifiez vos critères de recherche",
      // Refonte « Nette » (ADR 0257) : résumé à droite.
      summaryTitle: "Votre projet",
      summaryPlace: "Ville",
      intro:
        "Assurez-vous que ces informations correspondent à votre besoin et complétez-les si nécessaire.",
      back: "Retour",
      noAnalysis:
        "Nous n'avons pas pu analyser votre description automatiquement. Complétez les rubriques ci-dessous.",
      lowConfidence:
        "Vérifiez bien ces critères : votre description laissait plusieurs interprétations possibles.",
      // Refonte de l'écran (F-128, ADR 0279) : deux groupes, une ligne par information.
      groups: {
        essential: {
          title: "L'essentiel",
          description: "Ces trois informations suffisent pour lancer la recherche.",
        },
        site: {
          title: "Votre chantier",
          description: "Plus vous en dites, plus les réponses des artisans seront précises.",
        },
      },
      ok: "OK",
      add: "Ajouter",
      complete: "Compléter",
      optional: "Non renseigné · facultatif",
      free: "Gratuit pour vous · Sans engagement",
      summaryDelay: "Délai",
      urgency: {
        title: "Demande urgente",
        fromText: (excerpt: string) => `D'après votre description (« ${excerpt} »).`,
        fromAnalysis: "D'après votre description.",
        manual: "Vous l'avez signalée comme urgente.",
        body: "Les artisans la verront comme urgente, et ceux qui sont disponibles tout de suite vous seront présentés d'abord.",
        notUrgent: "Ce n'est pas urgent",
      },
      yourText: "Votre description",
      text: {
        description: "Ce que vous avez écrit ou dicté : l'artisan le lira avec votre demande.",
        label: "Description de votre projet",
        help: "En enregistrant, nous complétons les critères encore vides à partir de votre texte. Les choix déjà faits ne sont jamais remplacés.",
        analyzing: "Analyse en cours…",
        more: "Lire la suite",
        less: "Réduire",
        saved: "Description enregistrée.",
        completed: (sections: string) =>
          `Description enregistrée. Critères complétés : ${sections}.`,
        notAnalysed:
          "Description enregistrée. Nous n'avons pas pu l'analyser : vérifiez les critères ci-dessous.",
        locked: "Cette demande a déjà été envoyée : sa description ne peut plus être modifiée.",
      },
      edit: "Modifier",
      editLabel: (section: string) => `Modifier : ${section}`,
      cancel: "Annuler",
      save: "Enregistrer",
      done: "Terminer",
      saving: "Enregistrement…",
      saved: "Critères enregistrés.",
      notSet: "Non renseigné",
      remove: (label: string) => `Retirer ${label}`,
      noMatch: "Aucun résultat.",
      submit: "Trouver l'artisan idéal",
      submitDirect: (name: string) => `Continuer ma demande pour ${name}`,
      submitHint: "Renseignez au moins le métier et la ville pour lancer la recherche.",
      // Refonte (F-271, ADR 0467) : fil d'étapes, badges, jauge et barre du téléphone.
      steps: {
        label: "Étapes de votre demande",
        items: ["Décrire", "Vérifier", "Choisir vos artisans", "Envoyer"],
        done: "étape terminée",
        current: "étape en cours",
        mobile: (n: number, total: number, label: string) => `Étape ${n} sur ${total} · ${label}`,
        next: "Ensuite : vos artisans",
      },
      detected: "Détecté",
      detectedFeminine: "Détectée",
      completion: "Demande complétée",
      summaryLots: "Autres métiers",
      summaryNoLots: "Aucun",
      summarySingle: "un seul métier",
      summaryPlus: (list: string) => `+ ${list}`,
      lieuxShort: {
        appartement: "Appartement",
        maison: "Maison",
        jardin: "Jardin",
        entreprise: "Entreprise",
      } as Record<string, string>,
      surfaceTitle: "Surface",
      budgetTitle: "Budget (facultatif)",
      budgetPlaceholder: "Indiquer un budget",
      addRooms: "Ajouter une pièce",
      // Chantier à plusieurs métiers (ADR 0167).
      lots: {
        title: "Autres métiers du chantier",
        suggested:
          "Votre chantier fait souvent aussi appel à ces métiers. Cochez ceux dont vous avez besoin : vous pourrez contacter des artisans pour chacun.",
        none: "Votre chantier demande plusieurs métiers ? Ajoutez-les : vous pourrez contacter des artisans pour chacun.",
        add: "Ajouter un métier",
        addPlaceholder: "Choisir un autre métier",
        other: "Choisir un autre métier",
        otherShort: "Autre métier",
        limit: "4 autres métiers au plus.",
        independent: "Chaque artisan intervient pour son métier et établit son propre devis.",
      },
      trade: {
        title: "Artisan recherché",
        description: "Quel type d'artisan conviendrait le mieux à votre besoin ?",
        label: "Métier",
        placeholder: "Choisissez un métier",
        help: "Si vous ne connaissez pas le type d'artisan, indiquez simplement les informations sur votre projet : MENAO se charge de vous trouver l'artisan correspondant à votre besoin.",
      },
      site: {
        title: "Informations sur le chantier",
        description:
          "Assurez-vous des informations du chantier afin de trouver l'artisan qu'il vous faut.",
        lieu: "Où seront réalisés les travaux ?",
        lieuHelp: "Indiquez s'il s'agit de travaux de particulier, d'extérieur, d'entreprise…",
        lieuPlaceholder: "Choisissez un lieu",
        rooms: "Pièce des travaux",
        roomsHelp: "Dans quelle(s) pièce(s) les travaux auront-ils lieu ?",
        roomsFilter: "Recherchez les pièces des travaux (ex : « Cuisine, Salle de bain… »)",
        works: "Travaux attendus",
        worksHelp: "Quels travaux seront réalisés ?",
        worksFilter: "Saisissez des mots-clés (ex : « Peinture murale, Carrelage… »)",
        worksNeedTrade: "Choisissez d'abord le métier recherché.",
        place: "Lieu et pièces",
        placeMissing: "Appartement ou maison ?",
        size: "Surface et budget",
        surface: "Surface estimée des travaux",
        surfaceHelp:
          "Indiquez la surface estimée des travaux : cela aidera l'artisan à préparer son devis.",
        surfacePlaceholder: "Choisissez une surface",
        // Budget approximatif (ADR 0163), facultatif.
        budget: "Budget approximatif",
        budgetHelp:
          "Facultatif : un ordre d'idée aide l'artisan à vous proposer une solution adaptée.",
        budgetPlaceholder: "Je ne sais pas encore",
      },
      address: {
        title: "Adresse",
        description: "Préciser votre adresse permet de trouver un artisan proche de chez vous.",
        city: "Votre ville",
        cityHint: "Indiquez dans quelle ville l'artisan devra intervenir.",
        street: "Adresse exacte",
        streetHint:
          "Une adresse exacte permet d'affiner la recherche d'artisans. Elle ne sera communiquée qu'aux artisans qui acceptent votre demande.",
        streetPlaceholder: "Commencez à saisir une adresse (ex : « 1 rue de France, Nice »)",
        streetNeedCity: "Choisissez d'abord la ville.",
        noStreet: "adresse exacte non renseignée",
        specify: "Préciser l'adresse",
        clear: "Retirer l'adresse exacte",
      },
      date: {
        title: "Date de début souhaitée",
        description: "Quand souhaitez-vous que le chantier démarre ?",
        legend: "Quand souhaitez-vous commencer ?",
        asap: "Dès que possible",
        unknown: "Date de début inconnue",
        // Les quatre choix du délai (F-128) : « Urgent » d'abord.
        urgent: "Urgent",
        urgentHelp: "Fuite, panne, mise en sécurité",
        asapHelp: "Sans urgence",
        from: "À partir d'une date",
        fromHelp: "Vous choisissez le jour",
        later: "Je ne sais pas encore",
        laterHelp: "À voir avec l'artisan",
        pick: "Date de début",
        startsOn: (date: string) => `Début le ${date}`,
      },
      photos: {
        title: "Photos supplémentaires",
        description: "Ajouter des photos permet une analyse plus précise de votre besoin.",
        add: "Ajouter une photo",
        addHelp: "Vous pouvez ajouter jusqu'à 10 photos.",
        none: "Aucune photo · jusqu'à 10",
        alt: (index: number) => `Photo ${index} du chantier`,
        delete: "Supprimer",
        limit: "Vous avez atteint la limite de 10 photos.",
        // Zone de dépôt toujours visible (F-271).
        zone: "Ajoutez des photos",
        zoneHelp: "Glissez-les ici ou choisissez-les · jusqu'à 10",
        zoneHelpMobile: "Appareil photo ou galerie · jusqu'à 10",
        choose: "Choisir des photos",
        sending: "Envoi de vos photos…",
        // Description encore vague (ADR 0163) : un conseil, jamais une obligation.
        advice:
          "Votre demande est encore peu détaillée : ajoutez quelques photos, les artisans comprendront mieux vos travaux et vous répondront plus vite.",
      },
      urgent: "Urgent",
    },
    lieux: {
      appartement: "En appartement",
      maison: "En maison",
      jardin: "Dans un jardin",
      entreprise: "En entreprise",
    },
    surfaces: {
      moins_10: "Surface < 10 m²",
      "10_20": "Surface entre 10 m² et 20 m²",
      "20_50": "Surface entre 20 m² et 50 m²",
      plus_50: "Surface > 50 m²",
    },
    surfacesShort: {
      moins_10: "< 10 m²",
      "10_20": "10 à 20 m²",
      "20_50": "20 à 50 m²",
      plus_50: "> 50 m²",
    },
    // Budget approximatif, en euros TTC (ADR 0163).
    budgets: {
      moins_1000: "Moins de 1\u00a0000\u00a0€",
      "1000_5000": "De 1\u00a0000 à 5\u00a0000\u00a0€",
      "5000_15000": "De 5\u00a0000 à 15\u00a0000\u00a0€",
      "15000_50000": "De 15\u00a0000 à 50\u00a0000\u00a0€",
      plus_50000: "Plus de 50\u00a0000\u00a0€",
    },
    results: {
      title: "Sélectionnez votre artisan idéal",
      found: (n: number) =>
        n === 1
          ? "Nous avons trouvé 1 artisan vérifié qui correspond à votre projet."
          : `Nous avons trouvé ${n} artisans vérifiés qui correspondent à votre projet.`,
      noneTitle: "Aucun artisan disponible pour l'instant",
      // Chantier à plusieurs métiers (ADR 0167).
      lots: {
        title: "Les autres métiers de votre chantier",
        found: (n: number) =>
          n === 0
            ? "Aucun artisan disponible pour l'instant"
            : n === 1
              ? "1 artisan vérifié trouvé"
              : `${n} artisans vérifiés trouvés`,
        see: "Voir les artisans",
        sent: "Demande envoyée",
        lotOf: (trade: string) => `${trade} : un des métiers de votre chantier`,
        back: "Retour au chantier",
        workOrder: (trades: string) => `Ordre habituel des travaux : ${trades}.`,
        // Date propre au métier (ADR 0169).
        start: {
          label: (when: string) => `Début souhaité : ${when}`,
          same: "comme le reste du chantier",
          edit: "Modifier",
          editLabel: (trade: string) => `Modifier la date de début : ${trade}`,
          legend: (trade: string) => `Date de début souhaitée : ${trade}`,
          asap: "dès que possible",
          unknown: "date inconnue",
          options: {
            chantier: "Comme le reste du chantier",
            des_que_possible: "Dès que possible",
            date: "Préciser une date de début",
            inconnue: "Date de début inconnue",
          },
          pick: "Date de début",
          save: "Enregistrer",
          cancel: "Annuler",
        },
      },
      // Zone élargie (ADR 0165) : artisans dont la zone s'arrête un peu avant le chantier.
      wider: {
        emptyTitle: "Aucun artisan dans votre secteur pour l'instant",
        emptyLead:
          "Ces artisans vérifiés interviennent habituellement un peu plus loin : ils peuvent accepter votre demande ou la décliner.",
        title: "Un peu plus loin",
        lead: "Les artisans de votre secteur ont déjà reçu votre demande. Ces artisans vérifiés interviennent habituellement un peu plus loin : ils peuvent accepter votre demande ou la décliner.",
        badge: "Un peu hors de sa zone",
      },
      none: "Aucun artisan vérifié ne couvre encore votre secteur pour ce métier. Envoyez-nous votre dossier : nous cherchons pour vous.",
      summary: "Votre projet",
      edit: "Modifier",
      ranking: "Comment les artisans sont-ils classés ?",
      knownArtisan: "Déjà venu chez vous",
      // Partenaire recommandé par un artisan du chantier (ADR 0174), hors du classement.
      recommended: {
        title: "Recommandés par vos artisans",
        lead: "Un artisan que vous avez contacté vous recommande un de ses partenaires MENAO. Il ne voit rien de votre demande tant que vous ne le contactez pas, et chacun établit son propre devis.",
        by: (name: string) => `Recommandé par ${name}, son partenaire`,
        someone: "un de vos artisans",
      },
      score: (n: number) => `Score MENAO ${n}/100`,
      // Demande directe (ADR 0198) : l'artisan choisi par le client reçoit seul la demande.
      direct: {
        title: (name: string) => `Votre demande pour ${name}`,
        lead: (name: string) =>
          `Votre demande ne sera envoyée qu'à ${name}. En cas d'empêchement, nous vous proposerons d'autres artisans vérifiés.`,
        sentLead: (name: string) =>
          `Si ${name} ne peut pas intervenir, nous vous proposerons d'autres artisans vérifiés.`,
        hint: (name: string) => `Votre demande n'ira qu'à ${name}.`,
        submit: (name: string) => `Envoyer ma demande à ${name}`,
      },
      knownUnavailable: (name: string) =>
        `${name} n'est pas disponible pour cette demande (métier, zone d'intervention ou congés) : voici d'autres artisans vérifiés.`,
      viewProfile: (name: string) => `Voir le profil ${deMot(name)}`,
      viewProfileShort: "Voir le profil",
      experience: (years: number) =>
        years <= 1 ? `${years} an d'expérience` : `${years} ans d'expérience`,
      zoneRadius: (km: number, city: string | null) =>
        city ? `${km} km autour ${deLieu(city)}` : `Rayon ${deMot(km)} km`,
      zoneCommunes: (communes: string[]) =>
        communes.length > 3
          ? `${communes.slice(0, 3).join(", ")} et ${communes.length - 3} autre${communes.length > 4 ? "s" : ""}`
          : communes.join(", "),
      distance: (km: number) => `à ${km.toLocaleString("fr-FR")} km`,
      verified: "Assuré et vérifié",
      availableNow: "Dispo immédiate",
      availableFrom: (date: string) => `Disponible à partir du ${date}`,
      paused: "Indisponible pour le moment",
      more: (n: number) => `+${n}`,
      date: { des_que_possible: "Dès que possible", inconnue: "Date inconnue" },
      ticket: {
        title: "Vous ne trouvez pas votre artisan idéal ?",
        intro: "Envoyez votre dossier à l'équipe MENAO : nous vous répondons sous 7 jours.",
        message: "Votre message (facultatif)",
        email: "Votre adresse e-mail",
        emailHint: "Pour que l'équipe MENAO puisse vous répondre.",
        submit: "Envoyer mon dossier à MENAO",
        sent: "Votre dossier est transmis à l'équipe MENAO. Nous vous répondons sous 7 jours.",
      },
    },
    summary: {
      title: "Résumé de mon besoin",
      edit: "Modifier",
      trade: "Artisan recherché",
      site: "Informations sur le chantier",
      address: "Adresse",
      date: "Date de début",
      photos: "Photos du projet",
      photoCount: (n: number) => (n <= 1 ? "1 photo" : `${n} photos`),
      editLabel: "Modifier mon besoin",
    },
    selection: {
      select: (name: string) => `Sélectionner ${name}`,
      selectShort: "Sélectionner",
      selected: "Sélectionné",
      hint: "Sélectionnez jusqu'à 3 artisans : ils recevront votre demande en même temps.",
      submit: (n: number) =>
        n <= 1 ? "Envoyer ma demande" : `Envoyer ma demande aux ${n} artisans`,
      limit: "Vous pouvez contacter 3 artisans au plus pour ce projet.",
      // Chantier à plusieurs métiers (ADR 0170) : un seul envoi pour tous les métiers.
      hintLots:
        "Sélectionnez jusqu'à 3 artisans par métier : ils recevront tous votre demande en un seul envoi.",
      limitLots: "Vous pouvez contacter 3 artisans au plus par métier.",
      alreadySent: "Demande envoyée",
      sentBanner: (names: string) => `Votre demande est déjà envoyée à ${names}.`,
      noSlot: "Vous avez déjà contacté 3 artisans pour ce projet.",
    },
    request: {
      title: (names: string) => `Envoyez votre demande de chantier à ${names}`,
      intro:
        "Assurez-vous que toutes les informations relatives à votre chantier sont correctes, et ajoutez un message personnalisé si vous le souhaitez.",
      back: "Retour",
      accountTitle: "Dernière étape avant d'envoyer votre demande",
      accountIntro:
        "Créez votre espace MENAO pour envoyer votre demande. Vous pourrez ensuite suivre l'intégralité de vos travaux depuis votre tableau de bord : réponses des artisans, devis, planning et échanges.",
      personalTitle: "Informations personnelles",
      personalIntro:
        "MENAO a besoin d'en savoir un peu plus sur vous avant de vous mettre en relation avec un artisan.",
      phoneHint: "Recommandé pour que l'artisan puisse vous rappeler rapidement.",
      lastName: "Nom",
      lastNameHint: "Il figure sur les devis des artisans.",
      spaceTitle: "Créer mon espace client MENAO",
      spaceIntro:
        "Votre espace client MENAO vous permettra de rechercher des artisans, d'échanger avec eux, de suivre vos chantiers et de recevoir vos devis.",
      passwordHint: "Doit contenir au moins 8 caractères.",
      free: "La création d'espace client MENAO et la mise en relation avec un artisan sont 100 % gratuites.",
      signUpSubmit: "Créer mon espace et continuer",
      haveAccountTitle: "Vous avez déjà un espace MENAO ?",
      haveAccountText: "Connectez-vous et accédez à vos demandes et à vos chantiers.",
      haveAccountButton: "Me connecter à mon espace",
      signInTitle: "Me connecter à mon espace",
      signInSubmit: "Me connecter et continuer",
      backToSignUp: "Créer un espace client",
      checkEmail: `Nous venons de vous envoyer un e-mail de confirmation. Cliquez sur le lien qu'il contient : vous reviendrez ici pour envoyer votre demande. ${SPAM_HINT}`,
      selected: "Artisan sélectionné",
      selectedMany: "Artisans sélectionnés",
      responseBands: {
        deux_heures: "Répond en général en moins de 2 h",
        six_heures: "Répond en général en moins de 6 h",
        journee: "Répond en général dans la journée",
      } as Record<string, string>,
      changeSelection: "Modifier",
      project: "Votre projet",
      messageTitle: "Ajouter un message personnalisé",
      messageIntro: (names: string) =>
        `Ajoutez un message personnalisé à votre demande : cela pourrait aider ${names} pour le chantier et la réalisation du devis.`,
      messageAdd: "Ajouter un message personnalisé",
      messageRemove: "Ne pas ajouter de message personnalisé",
      message: "Votre message",
      messageCount: (n: number) => `${n.toLocaleString("fr-FR")} / 10 000 caractères max.`,
      contactTitle: "Vérifiez vos coordonnées",
      contactIntro:
        "Vous suivrez l'évolution du projet dans votre espace MENAO ; l'artisan pourra aussi vous contacter par téléphone ou par e-mail. Vérifiez qu'elles sont exactes : elles ne sont transmises qu'aux artisans qui acceptent votre demande.",
      email: "E-mail",
      phone: "Téléphone",
      callbackTitle: "Quand souhaitez-vous être recontacté ?",
      callbackIntro: (names: string) =>
        `Indiquez votre préférence afin de permettre à ${names} de vous recontacter quand vous le souhaitez.`,
      callback: "Préférence de rappel",
      callbackAsap: "Dès que possible",
      callbackRange: "Indiquer une plage horaire",
      from: "À partir de",
      to: "Jusqu'à",
      submit: (n: number) =>
        n <= 1 ? "Envoyer ma demande" : `Envoyer ma demande aux ${n} artisans`,
      deadline: (many: boolean) =>
        many
          ? "Chaque artisan a 72 heures pour vous répondre."
          : "Réponse attendue sous 72 heures.",
      // Code SMS avant le premier envoi (lot 117, ADR 0501).
      codeTitle: "Confirmez votre numéro",
      codeText: (phone: string) => `Nous avons envoyé un code par SMS au ${phone}.`,
      codeLabel: "Code reçu",
      codeSubmit: "Confirmer et envoyer",
      codeResend: "Renvoyer le code",
      codeResent: "Nouveau code envoyé.",
      codeInvalid: "Saisissez les 6 chiffres du code.",
      codeWrong: "Code incorrect.",
      codeExpired: "Code expiré : demandez-en un nouveau.",
      transferError:
        "Nous n'avons pas pu rattacher votre projet à votre compte. Recommencez votre recherche depuis l'accueil.",
      notParticulier: "Connectez-vous avec un compte particulier pour envoyer une demande.",
      sentTitle: (names: string) => `Votre demande est envoyée à ${names}\u00a0!`,
      sentText: (names: string, many: boolean) =>
        many
          ? `${names} ont bien reçu votre demande dans leur espace MENAO. Chacun a 72 heures pour l'accepter.`
          : `${names} a bien reçu votre demande dans son espace MENAO, avec 72 heures pour l'accepter.`,
      reminder: "Rappel",
      sentCallbackAsap: "Vous avez demandé un rappel dès que possible.",
      sentCallbackRange: (from: string, to: string) =>
        `Vous avez indiqué être joignable par téléphone entre ${from} et ${to}.`,
      sentNext: (many: boolean) =>
        many
          ? "Vous recevrez les coordonnées de chaque artisan dès son acceptation."
          : "Vous recevrez ses coordonnées dès son acceptation.",
      // Demande directe (ADR 0198) : le client connaît déjà l'artisan et ses coordonnées.
      sentNextDirect: "Vous suivez sa réponse et vos échanges depuis votre espace MENAO.",
      // Délai de réponse habituel (ADR 0221) : une information, pas une garantie.
      responseNote: "Délais indicatifs, tirés des réponses passées de chaque artisan.",
      follow: "Suivre ma demande depuis mon espace",
      // Chantier à plusieurs métiers (ADR 0168) : les métiers qui restent à contacter.
      otherLots: {
        title: "Les autres métiers de votre chantier",
        lead: "Choisissez maintenant les artisans des autres métiers :",
        choose: (trade: string) => `Choisir un artisan : ${trade}`,
      },
      workOrder: (trades: string) => `Ordre habituel des travaux : ${trades}.`,
    },
    profile: {
      breadcrumb: {
        label: "Fil d'Ariane",
        criteria: "Vérification des critères",
        selection: "Sélection d'artisan",
      },
      title: (name: string, trade: string) => (trade ? `${name} - ${trade}` : name),
      request: "Envoyer une demande",
      requestHint: "Vous pourrez encore modifier votre besoin et ajouter un message personnalisé.",
      // Refonte « Nette » (lot 48, ADR 0317).
      backToResults: "Artisans trouvés",
      projectTitle: "Votre projet",
      select: "Sélectionner cet artisan",
      selectHint: "Jusqu'à 3 artisans par demande.",
      requestOnly: "Lui envoyer une demande à lui seul",
      experience: "Expérience",
      experienceValue: (years: number) => (years <= 1 ? `${years} an` : `${years} ans`),
      zone: "Zone d'intervention",
      insurance: "Assurance décennale",
      insuranceValue: "Vérifiée par MENAO",
      insuranceRcPro: "Assurance",
      insuranceRcProValue: "RC Pro vérifiée par MENAO",
      verifiedBadge: "Assuré et vérifié",
      // Réseau du parrainage (ADR 0161).
      recommendedBy: "Recommandé par",
      partners: "Artisans partenaires",
      partnersHint: (name: string) =>
        `Des artisans recommandés par ${name}, souvent d'autres métiers.`,
      // Badge du temps de réponse moyen (ADR 0160), absent au-delà de 2 h.
      fastResponse: "Répond en moyenne en moins de 2\u00a0h",
      about: (name: string) => `À propos ${deMot(name)}`,
      expertise: "Expertises",
      guarantees: "Garanties & Assurances",
      verifiedTitle: "Assuré et vérifié par MENAO",
      // Fiche publique (lot 23, ADR 0269).
      verifiedOn: (date: string, detail: string) => `Dernier contrôle le ${date}. ${detail}`,
      reviewsRule:
        "Seuls les clients ayant réalisé un chantier via MENAO peuvent noter un artisan, une fois les travaux réceptionnés.",
      reviewsHow: "Comment nous contrôlons les avis",
      verifiedDetail: (exempt: boolean) =>
        exempt
          ? "Responsabilité civile professionnelle, entreprise en activité (INSEE) et attestation URSSAF à jour, vérifiées par l'équipe MENAO."
          : "Décennale, responsabilité civile professionnelle, entreprise en activité (INSEE) et attestation URSSAF à jour, vérifiées par l'équipe MENAO.",
      decennaleTitle: "Assurance décennale vérifiée",
      decennaleUntil: (date: string, insurer: string | null) =>
        `Valable jusqu'au ${date}${insurer ? ` · ${insurer}` : ""}`,
      decennaleExemptTitle: "Activité non soumise à la décennale",
      decennaleExemptDetail: "Déclaration vérifiée par l'équipe MENAO",
      rcProTitle: "Responsabilité civile professionnelle vérifiée",
      certificationTitle: (label: string) => `Certifié ${label}`,
      certificationDetail: (numero: string, date: string) =>
        `N° ${numero} · valable jusqu'au ${date}`,
      rgeTitle: "Reconnu Garant de l'Environnement (RGE)",
      rgeDetail: "Vérifié dans l'annuaire officiel des entreprises RGE",
      score: "Score MENAO",
      scoreOutOf: "/ 100",
      scoreParts: {
        verifie: "Assuré et vérifié",
        experience: "Expérience",
        diplomes: "Diplômes et qualifications",
        profil: "Profil complet",
        reactivite: "Réactivité",
        avis: "Avis des clients",
      },
      scorePoints: (points: string, max: number) => `${points} / ${max}`,
      scoreHow: "Comment est-il calculé ?",
      clientReviews: "Avis des clients",
      scoreEmpty:
        "Pas encore d'avis MENAO : cet artisan vient de rejoindre la plateforme. Ses clients pourront le noter après la réception de leur chantier.",
      google: (rating: string, count: number) => `Note Google : ${rating}/5 (${count} avis)`,
      googleLink: "Voir la fiche Google",
      diplomaTitle: (label: string) => `Diplôme : ${label}`,
      diplomaDetail: "Déclaré par l'artisan",
      recent: "Chantiers récents",
      recentEmpty: "Aucune photo de chantier pour l'instant.",
      reviews: "Derniers avis clients",
      reviewsEmpty: "Pas encore d'avis vérifié.",
      scoreRows: {
        quality: "Qualité des prestations",
        delays: "Respect des délais",
        communication: "Communication",
        value_for_money: "Rapport qualité/prix",
      },
      scoreCleanliness: "Propreté du chantier",
      scoreGlobal: "Note globale",
      scoreBasis: (n: number) =>
        n <= 1 ? "Calculé sur 1 avis vérifié" : `Calculé sur ${n} avis vérifiés`,
      verified: "Avis vérifié",
      stars: (score: number, stars: number) => `Note : ${score}\u00a0% (${stars} sur 5)`,
      receivedOn: (date: string) => `Chantier réceptionné le ${date}`,
      replyFrom: (name: string) => `Réponse ${deMot(name)}`,
      showAllReviews: (n: number) => `Afficher les ${n} avis`,
      report: "Signaler cet avis",
      reportTitle: "Signaler cet avis à l'équipe MENAO",
      reportLabel: "Motif du signalement",
      reportHint:
        "Propos injurieux, données personnelles, faux avis… L'équipe MENAO examinera l'avis.",
      reportSubmit: "Envoyer le signalement",
      reportCancel: "Annuler",
      reportSent: "Signalement envoyé à l'équipe MENAO. Merci.",
      reportSignIn: "Signaler un contenu (page Contact)",
      photoAlt: (index: number, name: string) => `Chantier ${index} réalisé par ${name}`,
      photoCounter: (index: number, total: number) => `${index} / ${total}`,
      close: "Fermer",
      previous: "Photo précédente",
      next: "Photo suivante",
      company: "Entreprise",
      unavailable: "Indisponible pour le moment",
    },
    upload: {
      ok: "Photo ajoutée.",
      invalid: "Photo invalide.",
      invalid_type: "Format non pris en charge (JPEG ou PNG).",
      too_large: "Photo trop lourde (10 Mo maximum).",
      not_found: "Photo introuvable, réessayez.",
      locked: "Ce projet n'est plus modifiable.",
      limit: "Vous avez atteint la limite de 10 photos.",
      forbidden: "Action non autorisée.",
      rate_limited: "Trop d'envois en peu de temps. Réessayez plus tard.",
      unavailable: "Service momentanément indisponible. Réessayez plus tard.",
    },
  },
  signUp: {
    title: "Créer mon compte",
    firstName: "Prénom",
    lastName: "Nom",
    phone: "Téléphone (optionnel)",
    optional: "(optionnel)",
    phoneHint: "Indicatif +33 par défaut.",
    email: "Adresse e-mail",
    password: "Mot de passe",
    passwordHint: "8 caractères minimum.",
    acceptTermsBefore: "J'accepte les ",
    terms: "conditions générales d'utilisation",
    acceptTermsMiddle: " et la ",
    privacy: "politique de confidentialité",
    marketing: "J'accepte de recevoir les actualités de MENAO (optionnel).",
    submit: "Créer mon compte",
    haveAccount: "Déjà un compte ?",
    signInLink: "Me connecter à mon espace",
  },
  verifyEmail: {
    title: "Vérifiez votre boîte mail",
    body: "Si cette adresse n'a pas encore de compte, nous venons d'y envoyer un lien de confirmation. Cliquez dessus pour activer votre compte.",
    spam: SPAM_HINT,
  },
  signIn: {
    title: "Me connecter",
    email: "Adresse e-mail",
    password: "Mot de passe",
    submit: "Me connecter",
    magicLinkLink: "Recevoir un lien de connexion par e-mail",
    noAccount: "Pas encore de compte ?",
    signUpLink: "Créer un compte",
    invalidLink: "Ce lien est invalide ou a expiré. Connectez-vous ou demandez un nouveau lien.",
    forgotPassword: "Mot de passe oublié ?",
    passwordUpdated: "Votre mot de passe a été modifié.",
    signedOutEverywhere: "Vous êtes déconnecté de tous vos appareils.",
    // Jeton encore valide d'une session fermée (connexion bloquée, déconnexion partout), F-261.
    sessionClosed:
      "Votre session a été fermée : reconnectez-vous. Si votre accès a été bloqué, le motif vous a été envoyé par e-mail.",
    oauthError:
      "La connexion avec Google ou Apple n'a pas abouti. Réessayez, ou utilisez votre adresse e-mail.",
  },
  /** Connexion avec Google ou Apple, pour les clients (ADR 0108). */
  oauth: {
    google: "Continuer avec Google",
    apple: "Continuer avec Apple",
    orEmail: "ou avec votre adresse e-mail",
    group: "Se connecter avec un compte Google ou Apple",
    // Boutons côte à côte (refonte de la connexion, ADR 0426).
    continueWith: "Continuer avec",
    short: { google: "Google", apple: "Apple" },
  },
  /** Coque des pages de connexion et d'inscription (F-228, ADR 0426). */
  authShell: {
    back: "Retour au site",
    home: "MENAO, retour à l'accueil",
    // Pourquoi on se connecte, selon la page demandée (?next=).
    context: {
      client: "Pour retrouver votre espace client",
      demande: "Pour suivre votre demande",
      pro: "Pour retrouver votre espace pro",
      signUp: "Pour envoyer votre demande aux artisans",
    },
    signInTitle: "Bon retour parmi nous",
    signInIntro: {
      client: "Connectez-vous pour suivre vos demandes et vos chantiers.",
      pro: "Connectez-vous pour retrouver vos demandes, vos devis et vos chantiers.",
    },
    signUpTitle: "Créez votre espace client",
    signUpIntro: "Une minute suffit. C'est gratuit.",
    continue: "Continuer",
    noAccount: "Pas encore de compte ?",
    createAccount: "Créer un compte",
    methodTitle: "Comment vous connecter ?",
    methodIntro: "Avec votre mot de passe, ou par un lien reçu par e-mail.",
    edit: "Modifier",
    editLabel: "Modifier l'adresse e-mail",
    orLink: "ou sans mot de passe",
    sendLink: "Recevoir un lien de connexion",
    sendLinkHint: "Un clic dans l'e-mail et vous êtes connecté.",
    sentTitle: "Consultez votre boîte",
    sentSteps: [
      "Ouvrez l'e-mail de MENAO et cliquez sur le lien.",
      "Le lien ne sert qu'une fois, sur cet appareil ou un autre.",
    ],
    resend: "Renvoyer le lien",
    resendIn: (seconds: number) => `Renvoyer le lien dans 0:${String(seconds).padStart(2, "0")}`,
    usePassword: "Utiliser mon mot de passe",
    emailPlaceholder: "vous@exemple.fr",
    emailInvalid: "Saisissez une adresse e-mail valide.",
    // Les artisans se connectent sur la même page.
    proQuestion: "Vous êtes artisan ?",
    proHere: "Connectez-vous ici aussi.",
    proLink: "Découvrir l'espace pro",
    panel: {
      client: {
        title: "Votre espace client, à portée de main",
        lines: [
          ["Suivez votre demande", "et les artisans qui y répondent."],
          ["Échangez avec eux", "au même endroit, sans donner votre numéro."],
          ["Signez et payez votre devis", "en ligne, en toute sécurité."],
        ],
      },
      nouveau: {
        title: "Trouvez le bon artisan, sans mauvaise surprise",
        lines: [
          ["Des artisans vérifiés :", "SIRET, assurances et identité."],
          ["Jusqu'à 3 artisans", "choisis par vous, près de chez vous."],
          ["Gratuit pour vous,", "sans engagement."],
        ],
      },
      pro: {
        title: "Votre espace pro, à portée de main",
        lines: [
          ["Vos demandes", "de particuliers, dans votre zone."],
          ["Vos devis et vos factures", "au même endroit."],
          ["Vos paiements", "directement sur votre compte."],
        ],
      },
    },
  },
  completeSignup: {
    title: "Finaliser mon compte",
    intro: (provider: string, email: string | null) =>
      `Vous êtes connecté avec ${provider}${email ? ` (${email})` : ""}. Vérifiez vos informations et acceptez les conditions d'utilisation pour accéder à votre espace.`,
    submit: "Accéder à mon espace",
    notYou: "Ce n'est pas vous ? Se déconnecter",
  },
  forgotPassword: {
    title: "Mot de passe oublié",
    intro:
      "Saisissez votre adresse e-mail : nous vous enverrons un lien pour choisir un nouveau mot de passe.",
    email: "Adresse e-mail",
    submit: "Recevoir le lien",
    sent: "Si un compte existe pour cette adresse, un lien de réinitialisation vient d'être envoyé.",
  },
  resetPassword: {
    title: "Nouveau mot de passe",
    password: "Nouveau mot de passe",
    passwordHint: "8 caractères minimum.",
    submit: "Enregistrer mon mot de passe",
  },
  magicLink: {
    title: "Connexion par lien magique",
    intro:
      "Saisissez votre adresse e-mail : nous vous enverrons un lien de connexion valable une heure.",
    email: "Adresse e-mail",
    submit: "Recevoir mon lien",
    sent: `Si un compte existe pour cette adresse, un lien de connexion vient d'être envoyé. ${SPAM_HINT}`,
    back: "Revenir à la connexion par mot de passe",
  },
  myRequests: {
    title: "Mes demandes",
    empty: "Vous n'avez pas encore envoyé de demande.",
    emptyHint:
      "Décrivez votre projet : nous vous proposons des artisans vérifiés près de chez vous.",
    status: {
      envoyee: "En attente de réponse",
      acceptee: "Acceptée",
      refusee: "Refusée",
      expiree: "Sans réponse",
      annulee: "Annulée",
      a_verifier: "En cours de vérification",
    },
    // Chantier à plusieurs métiers (ADR 0168).
    lotOf: (chantier: string) => `Un des métiers de votre chantier : ${chantier}`,
    verificationHint:
      "L'équipe MENAO vérifie votre demande avant de la transmettre à l'artisan : vous serez prévenu de sa réponse.",
    // Comme dans l'appli (ADR 0439) : en jours au-delà de 24 h, sinon en heures, puis en minutes.
    timeLeft: (h: number, m: number) => {
      if (h >= 24) {
        const days = Math.round((h + m / 60) / 24);
        return `Réponse attendue d'ici ${days} jour${days > 1 ? "s" : ""}`;
      }
      if (h >= 1) return `Réponse attendue d'ici ${h} h`;
      return `Réponse attendue d'ici ${Math.max(m, 1)} min`;
    },
    slotsWaiting: (artisan: string) =>
      `${artisan} vous propose des créneaux : choisissez-en un dans «\u00a0Rendez-vous à choisir\u00a0».`,
    yourArtisans: "Vos artisans",
    chooseAnother: "Choisir un autre artisan",
    cancelledByArtisan: "L'artisan a annulé le rendez-vous.",
    cancelledByYou: "Vous avez annulé cette demande.",
    seeArtisans: "Voir les artisans",
    seeChantier: "Voir le chantier",
  },
  myChantiers: {
    title: "Mes chantiers",
    subtitle: "Suivez vos chantiers MENAO, en toute simplicité",
    start: "Démarrer un chantier",
    countActive: (n: number) => (n <= 1 ? `${n} chantier en cours` : `${n} chantiers en cours`),
    // Accepter en un toucher (ADR 0222) : créneaux proposés par les artisans.
    slots: {
      title: "Rendez-vous à choisir",
      from: (artisan: string) => `${artisan} vous propose de venir voir votre projet :`,
      hint: "Touchez le créneau qui vous convient : le rendez-vous est fixé aussitôt, et ses coordonnées vous sont communiquées.",
    },
    countToSign: (n: number) => `${n} devis à signer`,
    // Refonte « Nette » (ADR 0251) : chiffres de l'accueil et colonne de droite.
    toDoCount: (n: number) =>
      n === 1
        ? "1 chose à faire pour que vos chantiers avancent."
        : `${n} choses à faire pour que vos chantiers avancent.`,
    figuresLabel: "Vos chantiers en chiffres",
    figActive: "Chantiers en cours",
    figActiveShort: "en cours",
    figActiveHint: "suivis ici, étape par étape",
    figToDo: "À faire",
    figToDoShort: "à faire",
    figNext: "Prochain rendez-vous",
    figNextShort: "prochain RDV",
    figNextHint: (artisan: string, time: string) => `${artisan} · ${time}`,
    figNextNone: "aucun pour le moment",
    figPaid: "Payé via MENAO",
    figPaidHint: "directement à vos artisans",
    protectedTitle: "Comment vous payez",
    protectedText:
      "Par carte, en ligne, directement sur le compte de votre artisan : MENAO ne prend rien sur vos chantiers. Le solde se paie après la réception des travaux.",
    // « À faire maintenant » (ADR 0132), comme l'accueil de l'application (ADR 0082).
    todoTitle: "À faire maintenant",
    todo: {
      signer_devis: "Signer le devis",
      payer_acompte: "Payer l'acompte",
      payer_demarrage: "Payer au démarrage",
      valider_reception: "Réceptionner les travaux",
      confirmer_levee: "Confirmer la levée des réserves",
      payer_solde: "Payer le solde",
      donner_avis: (artisan: string) => `Noter ${artisan}`,
    },
    todoDetail: (title: string, artisan: string) => `${title} · ${artisan}`,
    allDone: "Tout est à jour",
    allDoneHint: "Rien à faire de votre côté pour le moment : votre artisan avance.",
    inProgress: "Mes chantiers en cours",
    pending: "Mes demandes en attente",
    finished: "Mes chantiers terminés",
    noActive: "Aucun chantier en cours pour le moment.",
    drafts: {
      title: "Recherches non envoyées",
      intro:
        "Vous avez commencé ces recherches sans envoyer de demande : reprenez-les quand vous voulez.",
      started: (date: string) => `Commencée le ${date}`,
      untitled: "Recherche sans titre",
      resume: "Reprendre",
      delete: "Supprimer",
      deleteLabel: (title: string) => `Supprimer la recherche « ${title} »`,
    },
    rehire: (name: string) => `Redemander un devis à ${name}`,
    newRequest: {
      intro:
        "Décrivez vos travaux, avec vos mots ou à la voix : nous vous proposons des artisans vérifiés près de chez vous.",
      // Refonte « Nette » (lot 48, ADR 0317).
      howTitle: "Comment ça marche",
      howSteps: [
        ["Décrivez vos travaux", "Avec vos mots, à la voix ou en photo."],
        ["Choisissez vos artisans", "Jusqu'à 3 artisans vérifiés près de chez vous."],
        ["Recevez vos devis", "Ils vous répondent sous 72\u00a0h."],
      ] as [string, string][],
      guaranteesTitle: "Vos garanties",
      verifiedTitle: "Artisans vérifiés",
      verifiedText: "Assurés, déclarés et à jour de leurs documents.",
      freeTitle: "100 % gratuit",
      freeText: "Aucun frais pour vous, sans engagement.",
    },
  },
  warranties: {
    title: "Vos garanties après la réception",
    intro: (date: string) =>
      `Selon la nature des travaux, la loi prévoit ces garanties à compter de la réception du ${date} :`,
    kinds: {
      parfaitAchevement: {
        label: "Garantie de parfait achèvement",
        what: "L'artisan répare les défauts signalés dans l'année qui suit la réception, y compris les réserves du procès-verbal.",
      },
      bonFonctionnement: {
        label: "Garantie de bon fonctionnement",
        what: "Équipements installés qui peuvent être retirés sans abîmer l'ouvrage (robinetterie, radiateurs, volets…).",
      },
      decennale: {
        label: "Garantie décennale",
        what: "Dommages qui compromettent la solidité de l'ouvrage ou le rendent impropre à son usage.",
      },
    },
    until: (date: string) => `jusqu'au ${date}`,
    ended: (date: string) => `terminée le ${date}`,
    insurer: (insurer: string, policy: string | null) =>
      `Assurance décennale de l'artisan : ${insurer}${policy ? `, contrat n° ${policy}` : ""}.`,
    // Attestation vérifiée de l'artisan, par URL signée (F-269).
    attestation: "Voir l'attestation",
    attestationFailed: "L'attestation ne s'ouvre pas pour le moment. Réessayez dans un instant.",
    advice:
      "En cas de problème, prévenez d'abord l'artisan par la messagerie, puis signalez-le à l'équipe MENAO depuis cette page.",
  },
  // « Invitez votre artisan de confiance » (ADR 0162).
  inviteArtisan: {
    title: "Invitez votre artisan de confiance",
    intro:
      "Un artisan vous a donné satisfaction et n'est pas encore sur MENAO ? Donnez-nous ses coordonnées : l'équipe MENAO le contacte de votre part pour lui présenter MENAO.",
    company: "Nom de l'artisan ou de son entreprise",
    contactName: "Personne à contacter",
    phone: "Téléphone",
    email: "E-mail",
    contactHint: "Le téléphone ou l'e-mail, au moins l'un des deux.",
    trade: "Métier",
    tradeChoose: "Choisir un métier",
    city: "Ville",
    message: "Ce que vous avez apprécié",
    optional: "(facultatif)",
    submit: "Envoyer l'invitation",
    sent: "Merci ! L'équipe MENAO va contacter cet artisan de votre part.",
    privacy:
      "Ces coordonnées servent seulement à contacter cet artisan ; elles sont effacées sous 12 mois s'il ne rejoint pas MENAO.",
    listTitle: "Vos invitations",
    sentOn: (date: string) => `Envoyée le ${date}`,
    status: { envoyee: "Transmise à l'équipe MENAO", inscrit: "Inscrit sur MENAO" },
    // Carte de l'accueil « Mes chantiers ».
    cardText: "Un artisan vous a donné satisfaction et n'est pas encore sur MENAO ?",
    cardAction: "Inviter un artisan",
  },
  clientCancel: {
    reasonsLegend: "Pourquoi annulez-vous ?",
    reasons: {
      plus_besoin: "Je n'ai plus besoin de ces travaux",
      autre_artisan: "J'ai choisi un autre artisan",
      delai: "Le délai ne me convient pas",
      budget: "Le budget ne me convient pas",
      autre: "Autre raison",
    },
    comment: "Un mot pour l'artisan ?",
    optional: "(facultatif)",
    back: "Retour",
    request: {
      open: "Annuler ma demande",
      openLabel: (artisan: string) => `Annuler ma demande à ${artisan}`,
      title: "Annuler votre demande ?",
      intro: (artisan: string) =>
        `Nous prévenons ${artisan}, qui n'aura plus à vous répondre. Vous pourrez solliciter un autre artisan.`,
      submit: "Annuler ma demande",
      done: "Votre demande est annulée.",
    },
    chantier: {
      open: "Annuler le chantier",
      title: "Annuler ce chantier ?",
      intro: (artisan: string) =>
        `Le rendez-vous avec ${artisan} sera annulé et nous l'en prévenons. Cette annulation est définitive.`,
      submit: "Annuler le chantier",
      done: "Le chantier est annulé.",
    },
  },
  chantier: {
    back: "Retour",
    // Photos prises par l'artisan pendant la visite (F-270, ADR 0466).
    visitPhotos: "Photos de la visite",
    visitPhotosBy: (name: string) => `Prises par ${name} pendant la visite.`,
    visitPhotoAlt: (n: number) => `Photo de la visite ${n}`,
    // Fiche du chantier côté particulier (refonte « Nette », ADR 0251).
    yourProject: "Votre projet",
    steps: {
      signature: "Signature",
      paiement: "Paiement",
      planification: "Planification",
      travaux: "Travaux",
      reception: "Réception",
    },
    stepsLabel: "Avancement du chantier",
    stepState: { done: "étape franchie", current: "étape en cours", upcoming: "étape à venir" },
    yourArtisan: "Votre artisan",
    yourClient: "Votre client",
    verified: "Artisan vérifié par MENAO",
    call: "Appeler",
    tabsLabel: "Sections du chantier",
    tabs: {
      suivi: "Suivi du chantier",
      argent: "Argent du chantier",
      dossier: "Dossier du chantier",
    },
    startPlanned: (date: string) => `Démarrage prévu le ${date}`,
    startPlannedFor: (date: string, days: number) =>
      `Démarrage prévu le ${date} · ${days === 1 ? "1 jour" : `${days} jours`}`,
    inProgress: "Chantier en cours",
    clientStatus: {
      demande_envoyee: "Demande envoyée",
      rdv_planifie: "Rendez-vous planifié",
      devis_envoye: "Devis à signer",
      devis_en_revision: "Nouvelle version du devis en préparation",
      devis_refuse: "Devis refusé",
      devis_signe: "Acompte à payer",
      acompte_paye: "Date de démarrage à confirmer",
      planifie: "Chantier planifié",
      en_cours: "Chantier en cours",
      travaux_termines: "Travaux terminés",
      reserves_a_lever: "Réserves à lever",
      receptionne: "Chantier réceptionné",
      cloture: "Chantier terminé",
      en_litige: "Litige en cours",
      annule: "Chantier annulé",
    },
    finishedOn: (date: string) => `Travaux terminés le ${date}`,
    receivedOn: (date: string) => `Réceptionné le ${date}`,
    closedOn: (date: string) => `Terminé le ${date}`,
    cancelledOn: (date: string) => `Annulé le ${date}`,
    quoteRefused: "Devis refusé",
    depositReceived: "Acompte reçu",
    journal: {
      title: "Suivi du chantier",
      lastUpdate: (ago: string) => `Dernière mise à jour : ${ago}`,
      clientIntro: (artisan: string) =>
        `Vous pourrez suivre ici toutes les photos et messages laissés par ${artisan} concernant votre chantier.`,
      clientWaiting: (artisan: string) =>
        `Le suivi de chantier débutera dès ${queMot(artisan)} commencera les travaux.`,
      clientEmpty: (artisan: string) =>
        `Les photos et messages du chantier laissés par ${artisan} seront affichés ici.`,
      artisanIntro: (client: string) =>
        `Ajoutez des photos et des nouvelles pour ${queMot(client)} puisse suivre son chantier.`,
      artisanLocked:
        "Vous pourrez ajouter des photos et des nouvelles sur ce chantier une fois celui-ci en cours.",
      seePhotos: (n: number) => (n <= 1 ? "Voir la photo" : `Voir les ${n} photos`),
      photosTitle: "Photos du chantier",
      photoAlt: (i: number, n: number) => `Photo du chantier ${i} sur ${n}`,
      you: "Vous",
      messageLeft: (ago: string) => `Message laissé ${ago}`,
      showAllMessages: "Afficher tous les messages",
      showFewerMessages: "Afficher moins de messages",
      close: "Fermer",
    },
    next: {
      title: "Prochaine intervention",
      appointmentOn: (day: string, time: string) => `Rendez-vous le ${day} à ${time}`,
      startOn: (day: string, time: string) => `Démarrage le ${day} à ${time}`,
      // Prochain jour de travaux posé par l'artisan (F-268).
      workOn: (day: string, time: string) => `Travaux le ${day} à ${time}`,
      addToCalendar: "Ajouter à mon agenda",
      google: "Ajouter à Google Agenda",
      outlook: "Ajouter à Outlook",
      apple: "Ajouter à Calendrier",
      newTab: "(nouvel onglet)",
      close: "Fermer",
    },
    dossier: {
      documents: "Documents liés",
      quote: "Devis",
      signedQuote: "Devis signé",
      invoice: {
        acompte: "Facture d'acompte",
        demarrage: "Facture d'acompte (démarrage)",
        acompte_avenant: "Facture d'acompte",
        solde: "Facture de solde",
        libre: "Facture",
        situation: "Facture de situation",
        avoir: "Avoir",
      },
      /** Facture d'un avenant (lot 112 F2) : acompte d'avenant ou avoir de trop-perçu. */
      invoiceAmendment: (title: string, n: number) => `${title} · Avenant n° ${n}`,
      meta: (numero: string, date: string) => `${numero} · ${date}`,
      openPdf: "PDF, nouvel onglet",
      // Refonte « Nette » (ADR 0256) : Mes documents.
      count: (n: number) => (n <= 1 ? `${n} document` : `${n} documents`),
      kinds: { devis: "Devis", facture: "Facture", pv: "PV" },
      noDocuments: "Les documents du chantier (devis, factures) apparaîtront ici.",
      schedule: "Échéancier de paiement",
      paid: "Déjà payé",
      remaining: "Restant à payer",
      noSchedule: "L'échéancier de paiement apparaîtra avec le devis signé.",
      /** Échéancier daté du particulier (lot 107) : chaque tranche, payée ou à venir. */
      tranche: {
        signature: "Acompte à la signature",
        demarrage: "Paiement au démarrage",
        reception: "Solde à la réception",
      },
      paidOn: (date: string) => `Payé le ${date}`,
      paidUndated: "Payé",
      due: {
        signature: "À payer à la signature du devis",
        demarrage: "À payer au démarrage des travaux",
        reception: "À payer après la signature du PV",
      },
      dueStart: (date: string) => `À payer au démarrage, prévu le ${date}`,
      dueAfterLift: "À payer une fois les réserves levées",
      totalTtc: (amount: string) => `${amount} TTC`,
    },
    action: {
      signTitle: "Votre devis est prêt",
      signText: "Consultez le devis et signez-le pour lancer votre chantier.",
      sign: "Voir et signer le devis",
      payTitle: "Vous avez un paiement à effectuer",
      payText: "Effectuez le paiement pour démarrer le chantier",
      payBalanceText: "Réglez le solde pour clôturer votre chantier",
      // Paiement au démarrage (F-146, lot 40).
      startChip: "Travaux commencés",
      startTitle: "Paiement au démarrage",
      startText: (percent: number) =>
        `Votre artisan a prévu ${percent} % au démarrage des travaux.`,
      payNow: "À payer maintenant",
      total: "Total du chantier",
      pay: "Payer maintenant",
    },
    reception: {
      validate: "Valider la réception du chantier",
      addReserves: "Ajouter des réserves sur ce chantier",
      conformTitle: "Tout est conforme ?",
      conformText: (artisan: string) =>
        `En validant la réception, vous confirmez que les travaux ${deMot(artisan)} sont terminés et ne présentent aucune malfaçon visible.`,
      important: "Information importante :",
      conformNext: (balance: string) =>
        `vous allez signer le procès-verbal de réception. Le solde ${deMot(balance)} vous sera demandé ensuite.`,
      signPv: "Signer le PV de réception",
      back: "Retour",
      close: "Fermer",
      reservesQuestion: "Un détail vous semble incomplet ou une finition nécessite une retouche ?",
      reservesText: (artisan: string) =>
        `En ajoutant des réserves, vous pourrez lister les points ${queMot(artisan)} doit corriger pour finaliser parfaitement votre projet. Ces réserves seront inscrites sur votre PV de réception et ${artisan} en sera immédiatement informé pour intervenir.`,
      addReservesSubmit: "Ajouter des réserves",
      processing:
        "Signature reçue : son enregistrement est en cours. Actualisez la page dans quelques instants.",
      yourReserves: "Vos réserves",
      reservesNext: "Le paiement du solde vous sera demandé une fois les réserves levées.",
      received: (date: string) =>
        `Réception validée le ${date}. Prochaine étape : le paiement du solde.`,
      pvDocument: "PV de réception",
      liftSignaled: (artisan: string, date: string) =>
        `${artisan} a signalé la levée des réserves le ${date} : vérifiez les reprises, puis confirmez.`,
      confirmLift: "Confirmer la levée des réserves",
      perfectTitle: "Le chantier est-il parfait ?",
      perfectText: (balance: string) =>
        `En confirmant la levée des réserves, vous validez la fin définitive de vos travaux. Le solde ${deMot(balance)} vous sera ensuite demandé.`,
      lifted: "Levée des réserves confirmée.",
      balanceProcessing:
        "Paiement reçu : sa confirmation est en cours. Actualisez la page dans quelques instants.",
      // Retour de Stripe, paiement confirmé (F-268, point 80).
      paymentThanks: "Paiement reçu, merci. Il est versé directement à l'entreprise de l'artisan.",
      closed: (date: string) => `Vous avez finalisé le paiement de ce chantier le ${date}`,
    },
    reviewInvite: {
      title: (artisan: string) => `Noter ${artisan} pour son chantier`,
      text: (artisan: string) =>
        `Vous avez fait confiance à ${artisan} pour votre chantier. D'autres personnes pourraient faire appel à ses services : prenez un court instant pour noter son intervention et aider la communauté MENAO à choisir les meilleurs artisans.`,
      cta: (artisan: string) => `Noter ${artisan}`,
    },
    report: "Signaler un problème lié au chantier",
    chooseAnother: "Choisir un autre artisan",
  },
  reception: {
    title: "Réception des travaux",
    back: "Retour au chantier",
    stepsLabel: "Étapes de la réception",
    steps: {
      reserves: "Ajout des réserves",
      pv: "Signature du PV",
      solde: "Paiement du solde",
      avis: "Votre avis",
    },
    reservesTitle: "Ajouter des réserves",
    reservesHelp: (artisan: string) =>
      `Décrivez ici les points ${queMot(artisan)} doit corriger pour finaliser votre projet. Ces réserves seront inscrites sur votre PV de réception et ${artisan} en sera immédiatement informé.`,
    reservesLabel: "Vos réserves",
    reservesPlaceholder:
      "Ex. : peinture à retoucher sur la plinthe, prise de courant mal fixée, nettoyage de fin de chantier à compléter…",
    reservesTooShort: "Décrivez vos réserves en 10 caractères au moins.",
    continue: "Continuer",
    editReserves: "Modifier mes réserves",
    noReserves: "Finalement, pas de réserves",
    pvTitle: "Signature du PV de réception",
    pvIntro:
      "Relisez attentivement le procès-verbal de réception pour vous assurer que tout est conforme, puis cochez les cases : vous signerez chez notre prestataire de signature électronique, DocuSeal.",
    pvLabel: "Aperçu du procès-verbal de réception",
    numberPending: "Numéro attribué à la signature",
    consents: {
      document: "J'ai lu et j'accepte le procès-verbal de réception.",
      cgu_prestataire:
        "J'accepte les conditions d'utilisation de DocuSeal, prestataire de signature électronique.",
      cgu_menao:
        "J'accepte les conditions générales d'utilisation et la politique de confidentialité de MENAO.",
      echeancier: (balance: string) =>
        `Je prends note que le solde restant à payer s'élève à ${balance}, selon l'échéancier du devis signé.`,
    },
    otp: "Un code à usage unique vous sera demandé pour confirmer votre identité.",
    submit: "Signer le PV de réception",
    unavailable:
      "La signature électronique est momentanément indisponible. Réessayez dans un instant.",
    balanceNext: "Le paiement du solde vous sera proposé après la signature.",
  },
  balance: {
    title: "Paiement du solde",
    back: "Retour au chantier",
    intro:
      "Réglez le solde de votre chantier. Le paiement est fait directement à l'entreprise de l'artisan, par Stripe.",
    // Refonte « Nette » (ADR 0256).
    summaryTitle: "Votre chantier",
    paid: "Montant déjà payé",
    today: "Montant à payer aujourd'hui",
    total: "Total du chantier",
    beneficiary: (name: string) => `Bénéficiaire : ${name}`,
    direct: "Le solde est versé directement à l'entreprise, dès la réception de votre paiement.",
    submit: (amount: string) => `Payer ${amount}`,
    submitting: "Ouverture du paiement…",
    unavailable: "Le paiement est momentanément indisponible. Réessayez dans un instant.",
    inProgress: "Votre paiement du solde est en cours de confirmation.",
    retentionSubmit: "Payer la retenue de garantie",
    retentionInProgress: "Votre paiement de la retenue de garantie est en cours de confirmation.",
    // Page du solde (F-308) : la retenue gardée par le client, le solde en est net.
    retention: "Retenue de garantie · un an après la réception",
  },
  /** Paiement au démarrage des travaux (F-146, maquette lot 40). */
  startPayment: {
    title: "Paiement au démarrage",
    back: "Retour au chantier",
    intro:
      "Les travaux ont commencé : réglez la part prévue au démarrage. Le paiement est fait directement à l'entreprise de l'artisan, par Stripe.",
    chip: "Travaux commencés",
    started: (date: string | null, percent: number) =>
      `${date ? `Les travaux ont commencé le ${date}.` : "Les travaux ont commencé."} Votre artisan a prévu ${percent} % au démarrage.`,
    scheduleTitle: "Échéancier",
    steps: {
      signature: "Signature",
      demarrage: "Démarrage des travaux",
      reception: "Réception",
    },
    depositPaid: (amount: string) => `Acompte payé · ${amount}`,
    depositDue: (amount: string) => `Acompte · ${amount}`,
    noDeposit: "Sans acompte",
    startNow: (amount: string) => `À payer aujourd'hui · ${amount}`,
    balance: (amount: string) => `Solde · ${amount}`,
    today: "Montant à payer aujourd'hui",
    beneficiary: (name: string) => `Bénéficiaire : ${name}`,
    secure:
      "Paiement sécurisé par Stripe, versé directement à l'entreprise. MENAO ne prend aucune commission.",
    submit: (amount: string) => `Payer ${amount}`,
    submitting: "Ouverture du paiement…",
    unavailable: "Le paiement est momentanément indisponible. Réessayez dans un instant.",
    inProgress: "Votre paiement au démarrage est en cours de confirmation.",
  },
  /** Maquette « Mes chantiers - Modale » : fenêtre de l'application mobile (QR code). */
  appDownload: {
    title: "Suivez tous vos chantiers, depuis votre poche.",
    features: [
      "Recherchez et échangez facilement avec un artisan",
      "Signature de devis et factures rapides",
      "Suivi détaillé de chaque étape de vos chantiers",
    ],
    qrAlt: "QR code de l'application MENAO",
    scan: "Scannez avec votre téléphone",
    appStore: "Télécharger dans l'App Store",
    playStore: "Disponible sur Google Play",
    close: "Fermer",
  },
  messages: {
    title: "Messages",
    subtitleClient: "Vos échanges avec vos artisans, chantier par chantier.",
    subtitlePro: "Vos échanges avec vos clients, chantier par chantier.",
    emptyClient:
      "Aucun message pour le moment. Écrivez à votre artisan depuis la page de votre chantier (bouton « Message »).",
    emptyPro:
      "Aucun message pour le moment. Écrivez à votre client depuis la fiche du chantier (bouton « Message »).",
    unread: (n: number) => (n <= 1 ? "1 message non lu" : `${n} messages non lus`),
    you: "Vous : ",
    photo: "Photo",
    file: "Document PDF",
    hiddenPreview: "Message masqué",
    closedTag: "Conversation fermée",
    back: "Messages",
    seeChantier: "Voir le chantier",
    // Vue en deux colonnes de l'espace pro (refonte « Nette », ADR 0249).
    search: "Rechercher un client, un chantier…",
    searchClient: "Rechercher un artisan, un chantier…",
    searchLabel: "Rechercher une conversation",
    filtersLabel: "Filtrer les conversations",
    all: "Tous",
    unreadFilter: "Non lus",
    noMatch: "Aucune conversation ne correspond.",
    pick: "Choisissez une conversation pour la lire ici.",
    call: (name: string) => `Appeler ${name}`,
    conversation: (name: string) => `Conversation avec ${name}`,
    noMessages: (name: string) =>
      `Aucun message pour l'instant : écrivez à ${name} pour préparer votre chantier.`,
    today: "Aujourd'hui",
    yesterday: "Hier",
    read: "Lu",
    hidden: "Message masqué par l'équipe MENAO.",
    openPhoto: "Photo envoyée (ouvrir dans un nouvel onglet)",
    openFile: "Document PDF (ouvrir dans un nouvel onglet)",
    composerLabel: "Votre message",
    composerPlaceholder: "Écrivez votre message…",
    send: "Envoyer",
    // Messagerie fiable (F-330) : envoi instantané, historique par pages, nouveaux messages.
    sending: "Envoi…",
    notSent: "Non envoyé",
    retry: "Réessayer",
    older: "Voir les messages précédents",
    olderLoading: "Chargement…",
    olderFailed: "Les messages précédents n'ont pas pu être chargés. Réessayez.",
    newBelow: "Nouveau message",
    // Messagerie riche (F-331, ADR 0514) : vocaux, notes internes, actions, réponses, recherche.
    voicePreview: "Message vocal",
    slotsPreview: "Créneaux de visite proposés",
    photosPreview: "Demande de photos",
    notePreview: "Note interne",
    voice: {
      record: "Enregistrer un message vocal",
      recording: "Enregistrement…",
      stop: "Arrêter et envoyer",
      cancel: "Annuler l'enregistrement",
      play: "Écouter le message vocal",
      pause: "Mettre en pause",
      sending: "Envoi du vocal…",
      max: "2 minutes au plus",
      denied:
        "Le micro n'est pas autorisé. Autorisez-le dans les réglages du navigateur pour envoyer un vocal.",
      unsupported: "Votre navigateur ne permet pas d'enregistrer un vocal.",
      failed: "Le vocal n'a pas pu être envoyé. Réessayez.",
      unavailable: "Ce vocal ne peut pas être lu ici.",
    },
    note: {
      label: (author: string | null) => (author ? `Note interne · ${author}` : "Note interne"),
      teamOnly: "Vue par l'équipe seulement",
      mode: "Note interne : vue par votre équipe seulement, jamais par le client.",
      placeholder: "Écrivez une note pour votre équipe…",
      leave: "Revenir au message",
      send: "Enregistrer la note",
    },
    actions: {
      open: "Actions",
      title: "Ajouter au fil",
      close: "Fermer",
      slots: "Rendez-vous",
      photos: "Demander des photos",
      quote: "Envoyer le devis",
      attach: "Photo ou fichier",
      address: "Adresse",
      note: "Note interne",
      addressText: (address: string) => `Adresse du chantier : ${address}`,
    },
    slots: {
      title: "Proposer des créneaux",
      hint: "Tirés de votre agenda. Touchez pour en retirer ou en ajouter un (3 au plus).",
      loading: "Recherche de créneaux libres…",
      none: "Aucun créneau libre trouvé : ajoutez-en un à la main.",
      custom: "Autre créneau",
      customDate: "Date",
      customTime: "Heure",
      add: "Ajouter",
      send: (n: number) => (n <= 1 ? "Envoyer 1 créneau" : `Envoyer ${n} créneaux`),
      cardTitle: "Visite proposée",
      cardHintClient: "Choisissez le créneau qui vous arrange",
      cardHintArtisan: "En attente du choix du client",
      chosen: (slot: string) => `Visite fixée : ${slot}`,
      replaced: "Remplacée par une proposition plus récente",
      expired: "Ces créneaux sont passés",
      choose: (slot: string) => `Choisir ${slot}`,
      noneFits: "Aucun ne me va",
      noneFitsText: "Aucun de ces créneaux ne me convient, pouvez-vous m'en proposer d'autres ?",
      failed: "Le créneau n'a pas pu être choisi. Réessayez.",
    },
    photos: {
      title: "Demander des photos",
      label: "Ce que vous voulez voir",
      default: "Pouvez-vous m'envoyer 2 ou 3 photos, dont une de loin ?",
      send: "Envoyer la demande",
      cardTitle: "Photos demandées",
      reply: "Envoyer des photos",
    },
    templates: {
      open: "Réponses toutes faites",
      title: "Réponses toutes faites",
      manage: "Gérer",
      edit: (title: string) => `Retoucher « ${title} » avant d'envoyer`,
      hint: "Le prénom du client et la date de la visite se remplissent tout seuls.",
      manageTitle: "Gérer les réponses",
      manageHint:
        "Communes à toute l'entreprise. Écrivez {prénom} ou {date de visite} pour les remplir à l'envoi.",
      itemTitle: "Titre",
      itemBody: "Texte",
      add: "Nouvelle réponse",
      remove: (title: string) => `Supprimer « ${title} »`,
      save: "Enregistrer",
      saved: "Réponses enregistrées.",
      cancel: "Annuler",
    },
    searchResults: "Dans les messages",
    searching: "Recherche dans les messages…",
    noMessageMatch: "Aucun message ne contient ces mots.",
    /** Carte « Messagerie avec … » du suivi côté artisan (maquette « Vue d'un chantier »). */
    card: {
      title: (name: string) => `Messagerie avec ${name}`,
      last: (ago: string) => `Dernier message ${ago}`,
      none: "Aucun message pour l'instant",
      unread: (n: number) => (n <= 1 ? "1 non lu" : `${n} non lus`),
      open: (name: string) => `Ouvrir la conversation avec ${name}`,
      placeholder: "Envoyer un message…",
      sent: "Message envoyé.",
    },
    attach: "Joindre une photo ou un PDF",
    uploading: "Envoi de la pièce jointe…",
    closed: "Conversation fermée : le chantier a été annulé ou le devis refusé.",
    // Bloquer une personne (F-344, ADR 0527).
    block: {
      menu: "Options de la conversation",
      action: (name: string) => `Bloquer ${name}`,
      title: (name: string) => `Bloquer ${name} ?`,
      effects: {
        client: [
          "Vous ne pourrez plus vous écrire, dans aucune de vos conversations.",
          "Cet artisan ne vous sera plus proposé et ne recevra plus vos demandes.",
          "Le chantier continue : devis, paiements, rendez-vous et documents restent accessibles.",
          "Les appels téléphoniques ne sont pas bloqués.",
        ],
        artisan: [
          "Votre entreprise et ce client ne pourront plus s'écrire, dans aucune conversation.",
          "Ce client ne pourra plus vous envoyer de demande.",
          "Le chantier continue : devis, paiements, rendez-vous et documents restent accessibles.",
          "Les appels téléphoniques ne sont pas bloqués.",
        ],
      },
      confirm: "Bloquer",
      cancel: "Annuler",
      undo: "Débloquer",
      mine: (name: string) => `Vous avez bloqué ${name}.`,
      company: (name: string) => `Votre entreprise a bloqué ${name}.`,
      theirs: "Vous ne pouvez plus écrire dans cette conversation.",
      tag: "Bloqué",
    },
    attachErrors: {
      too_large: "Fichier trop lourd : 10 Mo au plus.",
      invalid_type: "Format non pris en charge : photo JPEG ou PNG, ou document PDF.",
      locked: "Cette conversation est fermée.",
      limit: "Nombre maximal de pièces jointes atteint pour ce chantier.",
      rate_limited: "Trop d'envois : réessayez dans un moment.",
      failed: "La pièce jointe n'a pas pu être envoyée. Réessayez.",
    },
    report: "Signaler ce message",
    reportLabel: "Motif du signalement",
    reportHint:
      "Propos injurieux, demande de paiement hors MENAO, spam… L'équipe MENAO examinera le message.",
    reportSubmit: "Envoyer le signalement",
    reportCancel: "Annuler",
    reportSent: "Signalement envoyé à l'équipe MENAO. Merci.",
    button: "Message",
    writeClient: "Écrire au client",
  },
  clientApp: {
    home: "MENAO, mes chantiers",
    searchLabel: "Démarrer un chantier : décrivez votre besoin",
    account: "Mon compte",
    chantiers: "Mes chantiers",
    documents: "Mes documents",
    messagesLink: "Messages",
    notifications: "Notifications",
    help: "Aide et contact",
    signOut: "Me déconnecter",
  },
  // Espace du particulier « vivant » (F-237, lot 96, ADR 0435).
  clientSpace: {
    nav: {
      home: "Accueil",
      messages: "Messages",
      documents: "Mes documents",
      artisans: "Mes artisans",
      logement: "Mon logement",
      isNew: "Nouveau",
      help: "Aide et support",
      app: "Application MENAO",
    },
    top: {
      start: "Démarrer un chantier",
      startShort: "Démarrer",
    },
    hello: (name: string | null) => (name ? `Bonjour ${name}` : "Bonjour"),
    hero: {
      intro:
        "Quels travaux pour votre logement ? Décrivez-les ici : nous vous proposons des artisans vérifiés près de chez vous.",
      introShort: "Quels travaux pour votre logement ?",
      submit: "Trouver mon artisan",
      chipsLabel: "Choisir un métier",
    },
    steps: {
      title: "Comment ça se passe",
      items: [
        ["Décrivez vos travaux", "Avec vos mots, à la voix ou en photo."],
        ["Choisissez vos artisans", "Jusqu'à 3 artisans vérifiés près de chez vous."],
        ["Recevez vos devis", "Ils vous répondent sous 72 h, ici même."],
      ] as const,
    },
    ideas: {
      title: (month: string) => `Idées de travaux pour ${month}`,
      titleShort: (month: string) => `Idées pour ${month}`,
      all: "Tous les métiers",
      ask: (title: string) => `Demander des devis : ${title}`,
    },
    logementCard: {
      title: "Mon logement",
      progress: (done: number, total: number) => `${done} sur ${total} renseignés`,
      text: "Renseigné une fois, repris dans chaque demande : les artisans chiffrent plus vite et plus juste.",
      items: {
        adresse: "Adresse",
        type: "Type de logement",
        surface: "Surface et année",
        chauffage: "Chauffage",
      },
      toComplete: "À compléter",
      complete: "Compléter mon logement",
      see: "Voir mon logement",
    },
    guarantees: {
      title: "Vos garanties",
      items: [
        ["Artisans vérifiés", "Assurés, déclarés et à jour de leurs documents."],
        ["100 % gratuit pour vous", "Aucuns frais, sans engagement."],
        ["Vous payez l'artisan directement", "MENAO ne prend rien sur vos chantiers."],
      ] as const,
    },
    todoCount: (n: number) =>
      n === 1 ? "Une chose à faire aujourd'hui." : `${n} choses à faire aujourd'hui.`,
    upToDate: "Tout est à jour : votre artisan avance.",
    /** « À faire » en lignes compactes, l'argent d'abord (lot 107) : quoi faire, et pour qui. */
    todoHeadline: {
      signer_devis: (artisan: string) => `Signer le devis ${deMot(artisan)}`,
      payer_acompte: (artisan: string) => `Payer l'acompte ${deMot(artisan)}`,
      payer_demarrage: (artisan: string) => `Payer le démarrage des travaux ${deMot(artisan)}`,
      valider_reception: (artisan: string) => `Réceptionner les travaux ${deMot(artisan)}`,
      confirmer_levee: (artisan: string) => `Confirmer la levée des réserves ${deMot(artisan)}`,
      payer_solde: (artisan: string) => `Payer le solde à ${artisan}`,
      donner_avis: (artisan: string) => `Donner votre avis sur ${artisan}`,
    },
    todoAction: {
      signer_devis: "Lire et signer",
      payer_acompte: "Payer",
      payer_demarrage: "Payer",
      valider_reception: "Voir",
      confirmer_levee: "Voir",
      payer_solde: "Payer",
      donner_avis: "Noter",
    },
    /** Action courte sur téléphone, quand elle diffère (lot 107). */
    todoActionShort: { signer_devis: "Lire" } as Partial<Record<string, string>>,
    todoTitle: "À faire",
    finishedOn: (date: string) => `terminés le ${date}`,
    figures: {
      label: "Vos chantiers en chiffres",
      next: "Prochain passage",
      today: "Aujourd'hui",
      tomorrow: "Demain",
      paid: "Déjà payé",
      paidHint: "à vos artisans",
    },
    filters: {
      label: "Afficher",
      active: "En cours",
      requests: "Demandes",
      finished: "Terminés",
      search: "Rechercher un chantier…",
      searchLabel: "Rechercher un chantier",
      none: "Aucun chantier ne correspond à votre recherche.",
      empty: {
        active: "Aucun chantier en cours pour le moment.",
        requests: "Aucune demande en attente.",
        finished: "Aucun chantier terminé pour le moment.",
      },
    },
    gauge: {
      label: "Avancement",
      steps: { devis: "Devis", signe: "Signé", travaux: "Travaux", reception: "Réception" },
    },
    card: {
      verified: "Artisan vérifié",
      write: (name: string) => `Écrire à ${name}`,
      next: "Prochain passage",
      quoteReceived: (date: string) => `Devis reçu le ${date}`,
      signBefore: (date: string) => `à signer avant le ${date}`,
    },
    pending: "Demandes en attente",
    artisans: {
      title: "Mes artisans",
      intro:
        "Les artisans avec qui vous avez travaillé : redemandez-leur un devis ou écrivez-leur.",
      verified: "Vérifié",
      rehire: "Redemander un devis",
      write: (name: string) => `Écrire à ${name}`,
      chantier: "Chantier",
      rated: (n: number) => `Votre note : ${n} / 5`,
      state: {
        0: "devis en cours",
        1: "devis signé",
        2: "travaux en cours",
        3: "réception en cours",
      } as Record<number, string>,
      finishedIn: (year: string) => `terminé en ${year}`,
      emptyTitle: "Vos artisans apparaîtront ici",
      empty:
        "Dès votre premier chantier, retrouvez ici vos artisans pour leur redemander un devis ou leur écrire.",
    },
    logement: {
      title: "Mon logement",
      intro:
        "Ces informations sont reprises dans chaque demande. Vous n'avez plus à les répéter, et les artisans chiffrent plus juste.",
      introShort: "Repris dans chaque demande : plus besoin de le répéter.",
      complete: "Complet",
      progress: (done: number, total: number) => `${done} sur ${total} renseignés`,
      updated: (date: string) => `mis à jour le ${date}`,
      principale: "Résidence principale",
      secondaire: "Résidence secondaire",
      secondaryHint: "Plusieurs logements ? Ajoutez une résidence secondaire.",
      secondaryAdd: "Ajouter une résidence secondaire",
      secondaryEdit: "Voir ma résidence secondaire",
      backToMain: "Revenir à ma résidence principale",
      edit: "Modifier",
      save: "Enregistrer",
      cancel: "Annuler",
      saved: "Logement enregistré.",
      error: "Enregistrement impossible. Réessayez dans un instant.",
      toComplete: "À compléter",
      fields: {
        adresse: "Adresse",
        type: "Type",
        surface: "Surface",
        annee: "Construit en",
        chauffage: "Chauffage",
        statut: "Statut",
      },
      form: {
        adresse: "Adresse",
        codePostal: "Code postal",
        ville: "Ville",
        type: "Type de logement",
        etage: "Étage",
        etageHint: "0 pour le rez-de-chaussée",
        ascenseur: "Ascenseur",
        surface: "Surface (m²)",
        pieces: "Nombre de pièces",
        annee: "Année de construction",
        chauffage: "Chauffage",
        statut: "Vous êtes",
        choose: "Choisir…",
        yes: "Oui",
        no: "Non",
      },
      types: { appartement: "Appartement", maison: "Maison" } as Record<string, string>,
      chauffages: {
        gaz_individuel: "Chaudière gaz individuelle",
        gaz_collectif: "Chauffage collectif",
        electrique: "Électrique",
        pompe_a_chaleur: "Pompe à chaleur",
        fioul: "Chaudière fioul",
        bois_granules: "Bois ou granulés",
        reseau_chaleur: "Réseau de chaleur",
        autre: "Autre",
      } as Record<string, string>,
      statuts: {
        proprietaire_occupant: "Propriétaire occupant",
        proprietaire_bailleur: "Propriétaire bailleur",
        locataire: "Locataire",
      } as Record<string, string>,
      floor: (n: number) => (n === 0 ? "rez-de-chaussée" : n === 1 ? "1er étage" : `${n}e étage`),
      withLift: "avec ascenseur",
      surfaceValue: (m2: number | null, rooms: number | null) =>
        [m2 ? `${m2} m²` : null, rooms ? `${rooms} pièce${rooms > 1 ? "s" : ""}` : null]
          .filter(Boolean)
          .join(" · "),
      // Travaux réalisés et garanties en cours (F-269, ADR 0465).
      works: {
        title: "Travaux réalisés",
        receivedOn: (date: string) => `Réceptionné le ${date}`,
        by: (name: string) => `par ${name}`,
        warrantyUntil: (label: string, date: string) => `${label} jusqu'au ${date}`,
        noWarranty: "Garanties légales terminées",
        open: "Voir le dossier",
      },
    },
    documents: {
      filtersLabel: "Type de document",
      all: "Tous",
      quotes: "Devis",
      invoices: "Factures",
      pv: "PV",
      signed: "Signé",
      none: "Aucun document de ce type.",
    },
    help: {
      title: "Aide et support",
      intro: "Les réponses d'abord, puis l'équipe.",
      search: "Rechercher une question…",
      searchLabel: "Rechercher dans l'aide",
      none: "Aucune question ne correspond. Posez-la à l'assistant ou écrivez-nous.",
      askAssistant: "Poser ma question à l'assistant",
      writeTeam: "Écrire à l'équipe",
      note: "L'assistant répond tout de suite, jour et nuit ; l'équipe MENAO vous répond par e-mail.",
    },
    app: {
      title: "Application MENAO",
      intro: "Suivez vos chantiers sur votre téléphone",
      text: "Messages, photos et signature des devis, avec une notification à chaque étape.",
      scan: "Scannez le code avec l'appareil photo de votre téléphone.",
      appStore: "App Store",
      playStore: "Google Play",
      soon: "Bientôt sur les magasins d'applications.",
    },
    messages: {
      seeChantier: "Voir le chantier",
      quoteTitle: (numero: string) => `Devis ${numero.replace(/^DEVIS-/, "")}`,
      quoteDetail: (amount: string, date: string | null) =>
        date ? `${amount} TTC · à signer avant le ${date}` : `${amount} TTC`,
      quoteSigned: (amount: string) => `${amount} TTC · signé`,
      quoteOpen: "Lire et signer",
      quoteSee: "Voir le devis",
      team: "Équipe",
    },
  },
  appShell: {
    skip: "Aller au contenu",
    collapse: "Réduire le menu",
    expand: "Déplier le menu",
    openMenu: "Ouvrir le menu",
    closeMenu: "Fermer le menu",
    messages: (n: number) => (n === 0 ? "Messages" : `Messages : ${n} non lu${n > 1 ? "s" : ""}`),
    spaces: {
      client: "Espace client",
      pro: "Espace pro",
      admin: "Back-office",
      exemples: "Exemples",
      commercial: "Espace commercial",
    },
    /** Étiquette du menu quand le bouton de repli la côtoie (ADR 0262). */
    spacesShort: {
      client: "Espace client",
      pro: "Espace pro",
      admin: "Back-office",
      exemples: "Exemples",
      commercial: "Commercial",
    },
    nav: {
      client: "Navigation de mon espace",
      pro: "Navigation de l'espace pro",
      admin: "Navigation du back-office",
      exemples: "Navigation des exemples",
      commercial: "Navigation de l'espace commercial",
    },
    sections: {
      activity: "Activité",
      profile: "Profil",
      account: "Mon compte",
      tools: "Pilotage",
      // Back-office par pôle (ADR 0133), rangé en six sections (ADR 0283).
      verification: "Vérification",
      support: "Support",
      money: "Argent",
      settings: "Réglages",
      artisans: "Artisans",
      clients: "Clients et chantiers",
      growth: "Croissance",
      system: "Système",
    },
    help: "Aide et support",
    toDo: (n: number) => (n === 1 ? "1 élément à traiter" : `${n} éléments à traiter`),
    badge: (n: number) => (n > 99 ? "99+" : String(n)),
    visibility: {
      visible: "Disponible · fiche visible",
      visibleShort: "Fiche visible",
      visibleText: "Les particuliers de votre zone peuvent vous envoyer leurs demandes.",
      hidden: "Profil masqué",
      hiddenText: "Pour apparaître dans les recherches, il reste :",
      // Fiche retirée du site public par l'équipe (point 130 du test de A à Z).
      masked: "Fiche masquée du site public",
      maskedText: "Les particuliers ne la trouvent pas pour l'instant.",
      maskedAction: "Écrire à l'équipe MENAO",
    },
    availability: {
      disponible: "Disponible",
      pause: "En pause",
      conges: (until: string) => `En congés jusqu'au ${until}`,
      aPartirDu: (date: string) => `Nouveaux chantiers à partir du ${date}`,
      hiddenText: "Vous n'apparaissez plus dans les recherches.",
      manage: "Mes disponibilités",
    },
  },
  documentLogo: {
    alt: (name: string) => `Logo ${deMot(name)}`,
  },
  clientDocuments: {
    title: "Mes documents",
    subtitle: "Devis, factures et procès-verbaux de vos chantiers.",
    empty: "Vos documents (devis, factures, PV de réception) apparaîtront ici.",
  },
  notificationCenter: {
    title: "Notifications",
    subtitle: "Les dernières nouvelles de vos demandes et de vos chantiers.",
    subtitleCommercial: "Vos artisans, vos primes et les nouvelles de l'équipe MENAO.",
    commercialPhoneTitle: "Sur votre téléphone",
    commercialPhoneIntro:
      "Artisan validé, dossier bloqué, fin d'essai : choisissez ce qui arrive sur votre téléphone.",
    commercialPhoneLink: "Régler mes alertes",
    empty: "Aucune notification pour le moment.",
    // Préférences dans « Mon compte » (F-332, ADR 0515).
    settingsLink: "Régler",
    // Refonte « Nette » (ADR 0258).
    today: "Aujourd'hui",
    // Par pages (ADR 0441).
    yesterday: "Hier",
    week: "Cette semaine",
    earlier: "Plus tôt",
    more: "Afficher les notifications plus anciennes",
    loadingMore: "Chargement…",
    moreError: "Impossible de charger la suite. Réessayez.",
    allShown: "Vous avez tout vu.",
    bell: (n: number) =>
      n === 0 ? "Notifications" : `Notifications : ${n} non lue${n > 1 ? "s" : ""}`,
    unread: "Non lue",
    count: (n: number) => `${n} notifications`,
    // Lecture choisie (F-267) : rien n'est marqué lu à l'ouverture du centre.
    markAllRead: "Tout marquer comme lu",
    prefsTitle: "Mes e-mails",
    prefsIntro:
      "Devis, paiements, réception, litiges et avis reçus sont toujours envoyés. Le reste peut être désactivé ; tout reste visible ici.",
    activite: "Activité du chantier : nouvelles photos et nouveaux messages",
    rappels:
      "Rappels : rendez-vous de la veille, acompte à régler, avis à laisser, levée des réserves à confirmer, planning à mettre à jour",
    /** Actualités, dans le même formulaire que les e-mails de suivi (lot 107). */
    news: "Actualités et conseils de MENAO",
    save: "Enregistrer",
    saved: "Préférences enregistrées.",
    /** Récapitulatifs de l'artisan (F-234, ADR 0432) : patron et chefs d'équipe. */
    // Lot A (ADR 0446) : le consentement aux actualités rejoint les autres choix d'e-mails.
    newsTitle: "Actualités de MENAO",
    recapTitle: "Récapitulatifs",
    recapIntro:
      "Chaque soir, ce qui vous attend le lendemain. Le dimanche, votre semaine. Par notification et par e-mail.",
    recapSoir: "Chaque soir : ma journée du lendemain",
    recapSemaine: "Le dimanche : ma semaine",
    recapHeure: "Heure d'envoi",
    recapHour: (hour: number) => `${hour} h`,
    recapSave: "Enregistrer",
    recapSaved: "Récapitulatifs enregistrés.",
  },
  dispute: {
    reportTitle: "Signaler un problème",
    back: "Retour au chantier",
    // Refonte « Nette » (ADR 0255) : à droite du formulaire.
    chantierLabel: "Chantier",
    nextTitle: "Ce qui se passe ensuite",
    intro:
      "Décrivez le problème rencontré sur ce chantier. L'équipe MENAO l'examine et vous répond dans votre espace.",
    suspends:
      "Le chantier passera en litige : ses étapes (paiements, démarrage, réception) sont suspendues jusqu'à la décision de l'équipe MENAO, qui peut faire reprendre le chantier ou l'annuler.",
    noSuspension:
      "Le chantier n'étant plus en cours, votre signalement est transmis à l'équipe MENAO.",
    categoryLegend: "Nature du problème",
    categories: {
      retard: "Retard",
      malfacon: "Malfaçon",
      comportement: "Comportement",
      paiement: "Paiement",
      autre: "Autre",
    },
    descriptionLabel: "Description du problème",
    descriptionHint: "20 caractères au moins. Vous pourrez ajouter des photos ensuite.",
    submit: "Envoyer le signalement",
    ticketTitle: "Votre signalement",
    ticketMeta: (category: string, date: string) => `${category} · signalé le ${date}`,
    chantierLink: (title: string) => `Chantier : ${title}`,
    statuses: { ouvert: "Envoyé à l'équipe", en_cours: "En cours de traitement", resolu: "Clos" },
    description: "Votre description",
    thread: "Échanges avec l'équipe MENAO",
    you: "Vous",
    support: "Équipe MENAO",
    noMessages: "L'équipe MENAO vous répondra ici.",
    photoAlt: (i: number) => `Photo du signalement ${i}`,
    messageLabel: "Votre message à l'équipe MENAO",
    messageSubmit: "Envoyer",
    addPhoto: "Ajouter une photo",
    photoAdded: "Photo ajoutée au signalement.",
    photoErrors: {
      too_large: "Photo trop lourde : 10 Mo au plus.",
      invalid_type: "Format non pris en charge : photo JPEG ou PNG.",
      locked: "Ce signalement est clos.",
      limit: "20 photos au plus par signalement.",
      failed: "La photo n'a pas pu être ajoutée. Réessayez.",
    },
    closed: "Ce signalement est clos.",
    ongoing:
      "Litige en cours : l'équipe MENAO examine la situation. Les étapes du chantier sont suspendues.",
    follow: "Suivre mon signalement",
    pending: "Votre signalement est en cours de traitement par l'équipe MENAO.",
  },
  review: {
    pageTitle: "Votre avis",
    back: "Retour au chantier",
    title: (artisan: string) => `Comment s'est passée votre expérience avec ${artisan} ?`,
    intro:
      "Partagez votre expérience pour aider la communauté MENAO à faire le bon choix pour leurs chantiers.",
    yourArtisan: "Votre artisan",
    criteria: {
      quality: "Qualité des prestations",
      delays: "Respect des délais",
      communication: "Communication",
      cleanliness: "Propreté du chantier",
    },
    unset: "--\u00a0%",
    percent: (value: number) => `${value}\u00a0%`,
    dragToRate: "Faites glisser pour noter",
    bands: {
      quality: ["Inacceptable", "Décevant", "Correct", "Très soigné", "Irréprochable"],
      delays: ["Inacceptable", "Retard important", "Quelques retards", "Léger retard", "À l'heure"],
      communication: [
        "Inacceptable",
        "Peu réactif",
        "Échanges corrects",
        "Très réactif",
        "Irréprochable",
      ],
      cleanliness: ["Inacceptable", "Peu soigné", "Correct", "Propre", "Impeccable"],
    },
    valueTitle: "Rapport qualité/prix",
    values: {
      excellent: "Excellent rapport qualité/prix",
      convenable: "Prix convenable",
      trop_cher: "Trop cher pour la qualité fournie",
    },
    commentTitle: "Votre avis fait la qualité MENAO",
    commentHelp:
      "Votre retour est essentiel pour nous aider à proposer les meilleurs artisans à la communauté.",
    commentLabel: "Votre commentaire",
    commentPlaceholder: (artisan: string) =>
      `Qu'avez-vous particulièrement apprécié ? Le soin ${deMot(artisan)}, ses conseils techniques, sa ponctualité ? Dites-nous tout…`,
    // Minimum atteint (point 107) : le compteur ne parle plus du minimum.
    commentCount: (n: number) =>
      n < REVIEW_COMMENT_LIMITS.min
        ? `${n}/${REVIEW_COMMENT_LIMITS.min} caractères minimum`
        : `${n.toLocaleString("fr-FR")} caractères`,
    submit: "Publier mon avis",
    visibility: (artisan: string) =>
      `Votre avis sera visible par la communauté MENAO et aidera ${artisan} à améliorer ses services.`,
    thanksTitle: "Merci d'avoir fait confiance à MENAO",
    thanksText:
      "MENAO vous remercie : votre retour aide la communauté à maintenir le meilleur niveau de qualité.",
    seeProfile: (artisan: string) => `Voir la fiche ${deMot(artisan)}`,
  },
  clientQuote: {
    // Attestation décennale dès le devis (F-270, ADR 0466). TODO(legal): intitulé à valider.
    decennaleAttestation: "Voir l'attestation d'assurance décennale",
    // Un seul nom pour la page d'accueil du particulier : « Accueil » (lot 107).
    back: "Accueil",
    title: (artisan: string) => `Devis ${deMot(artisan)}`,
    titleFallback: "Votre devis",
    statuses: {
      brouillon: "Brouillon",
      envoye: "À consulter",
      signe: "Signé",
      refuse: "Refusé",
      revision_demandee: "Modification demandée",
      renouvellement_devis: "Nouvelle version du devis",
      remplace: "Remplacé",
    },
    validUntil: (date: string) => `Valable jusqu'au ${date}`,
    // F-265 (P2-26) : une question sur le devis, dans la conversation avec l'artisan.
    ask: (artisan: string) => `Poser une question à ${artisan}`,
    // Refonte « Nette » (ADR 0251) : total et échéancier à droite.
    totalTtc: "Total TTC",
    totalHt: "Total HT",
    totalTva: "TVA",
    toPay: "À payer",
    trancheSignature: (percent: number) => `Acompte à la signature · ${percent} %`,
    trancheDemarrage: (percent: number) => `Au démarrage des travaux · ${percent} %`,
    trancheReception: "Solde à la réception",
    // Retenue de garantie (lot 114) : gardée par le client, payée un an après la réception.
    trancheRetention: "Retenue de garantie · un an après la réception",
    retentionCaution: "Retenue de garantie remplacée par une caution bancaire",
    // Devis sans acompte (F-146, maquette lot 40).
    noDeposit: {
      chip: "Sans acompte",
      title: "Rien à payer à la signature",
      text: (amount: string) => `Vous payez tout à la réception des travaux : ${amount}.`,
      next: "Après la signature, votre artisan fixe tout de suite la date des travaux.",
    },
    // Échéancier accepté à la signature (case « échéancier »), tranche par tranche.
    scheduleParts: {
      signature: (amount: string) => `acompte ${deMot(amount)} à la signature`,
      demarrage: (amount: string) => `${amount} au démarrage des travaux`,
      reception: (amount: string) => `solde ${deMot(amount)} à la réception des travaux`,
      retenue: (amount: string) => `retenue de garantie ${deMot(amount)} un an après la réception`,
      noDeposit: "sans acompte",
    },
    document: "Contenu du devis",
    viewPdf: "Voir le PDF",
    newTab: "(nouvel onglet)",
    revisionNotice:
      "Vous avez demandé une modification. L'artisan va vous envoyer une nouvelle version :",
    refusedNotice: "Vous avez refusé ce devis.",
    replacedNotice: "Ce devis a été remplacé par une nouvelle version.",
    seeNewVersion: "Voir la nouvelle version",
    requestChange: "Demander une modification",
    refuse: "Refuser le devis",
    sign: "Signer le devis",
    signedNotice: (date: string) => `Vous avez signé ce devis le ${date}.`,
    payDeposit: (amount: string) => `Payer l'acompte (${amount})`,
    depositPaid: (amount: string, date: string) => `Acompte ${deMot(amount)} payé le ${date}.`,
    depositInvoice: (numero: string) => `Facture d'acompte ${numero} (PDF)`,
    depositAdvice: (percent: number) =>
      `Conseil MENAO : l'acompte demandé est ${deMot(percent)} %. Nous vous conseillons de ne pas verser plus de 30 % du montant avant le début des travaux. N'hésitez pas à en parler avec l'artisan.`,
    depositInProgress:
      "Votre paiement de l'acompte est en cours de confirmation par Stripe (virement ou prélèvement en attente).",
    paymentReturned:
      "Merci ! Votre paiement est en cours de confirmation : actualisez la page dans quelques instants.",
    deposit: {
      title: "Paiement de l'acompte",
      intro:
        "L'acompte est versé directement à l'artisan, sur son compte Stripe. MENAO ne perçoit aucune commission.",
      start: (date: string) => `Démarrage prévu le ${date}`,
      startFor: (date: string, duration: string) => `Démarrage prévu le ${date}, pour ${duration}`,
      // Refonte « Nette » (ADR 0256).
      scheduleTitle: "Votre échéancier",
      today: "À payer aujourd'hui",
      // Tranches suivantes de l'échéancier (F-262).
      later: {
        demarrage: "Au démarrage des travaux",
        reception: "À la réception des travaux",
      } as Record<string, string>,
      beneficiary: (name: string) => `Bénéficiaire : ${name}`,
      methods: "Carte bancaire, Apple Pay ou Google Pay, selon les moyens acceptés par l'artisan.",
      secure: "Paiement sécurisé par Stripe",
      submit: (amount: string) => `Payer ${amount}`,
      submitting: "Ouverture du paiement…",
      unavailable: "Le paiement est momentanément indisponible. Réessayez dans un instant.",
    },
    downloadSigned: "Télécharger le devis signé",
    signatureReturned:
      "Merci ! Votre signature est en cours d'enregistrement : actualisez la page dans quelques instants.",
    signature: {
      title: "Signature du devis",
      tabs: {
        label: "Étapes de la signature",
        sign: "Signature du devis",
        deposit: "Paiement de l'acompte",
      },
      intro:
        "Vérifiez le devis et cochez les cases ci-dessous : vous signerez ensuite chez notre prestataire de signature électronique, DocuSeal.",
      summary: (numero: string, amount: string) => `Devis n° ${numero} · ${amount} TTC`,
      start: (date: string) => `Début prévisionnel des travaux : ${date}`,
      consents: {
        document: "J'ai lu et j'accepte le devis.",
        cgu_prestataire:
          "J'accepte les conditions d'utilisation de DocuSeal, prestataire de signature électronique.",
        cgu_menao:
          "J'accepte les conditions générales d'utilisation et la politique de confidentialité de MENAO.",
        echeancier: (schedule: string) => `J'accepte l'échéancier : ${schedule}.`,
      },
      links: {
        provider: "Conditions DocuSeal",
        terms: "CGU",
        privacy: "Confidentialité",
      },
      otp: "Un code à usage unique vous sera demandé pour confirmer votre identité.",
      submit: "Signer le devis",
      submitting: "Ouverture de la signature…",
      unavailable:
        "La signature électronique est momentanément indisponible. Réessayez dans un instant.",
      depositNext: "Le paiement de l'acompte vous sera proposé après la signature.",
    },
    revision: {
      title: "Demander une modification",
      intro:
        "Expliquez à l'artisan ce que vous souhaitez changer : il vous enverra une nouvelle version du devis.",
      label: "Modification souhaitée",
      submit: "Envoyer la demande",
      done: "Votre demande a été envoyée à l'artisan.",
    },
    refusal: {
      title: "Refuser le devis",
      intro: "L'artisan sera prévenu. Ce choix est définitif.",
      reason: "Raison du refus",
      reasons: {
        trop_cher: "Le prix est trop élevé",
        autre_artisan: "J'ai choisi un autre artisan",
        projet_reporte: "Je reporte mon projet",
        autre: "Autre raison",
      },
      comment: "Message pour l'artisan",
      optional: "(facultatif)",
      submit: "Refuser le devis",
      done: "Vous avez refusé le devis.",
    },
    backToQuote: "Retour au devis",
  },
  /** Devis reçu par lien par le client d'un artisan, sans compte (F-285, ADR 0480). */
  // Lien du rappel de la veille, sans connexion (/r/<code>, F-333, ADR 0516).
  visitConfirmation: {
    metaTitle: "Votre rendez-vous",
    someone: "votre artisan",
    title: (artisan: string) => `Votre rendez-vous avec ${artisan}`,
    when: (day: string, time: string) => `${day} à ${time}`,
    where: (city: string) => `à ${city}`,
    question: "Serez-vous là ?",
    confirm: "Je confirme",
    postpone: "Je dois décaler",
    confirmed: (artisan: string) => `C'est noté : ${artisan} sait que vous serez là.`,
    postponed: (artisan: string) =>
      `C'est noté : ${artisan} est prévenu. Il va vous proposer d'autres créneaux dans votre messagerie MENAO : vous choisirez d'un toucher.`,
    changeToPostpone: "Finalement, je dois décaler",
    changeToConfirm: "Finalement, je serai là",
    cancelledTitle: "Ce rendez-vous est annulé",
    cancelledText: "Retrouvez la suite dans votre espace MENAO.",
    closedTitle: "Ce lien ne sert plus",
    closedText:
      "Le rendez-vous a commencé ou a changé d'heure. En cas de besoin, écrivez à l'artisan depuis votre espace MENAO.",
    goneTitle: "Lien introuvable",
    goneText: "Vérifiez le lien reçu par SMS ou par e-mail, ou ouvrez votre espace MENAO.",
    space: "Ouvrir mon espace",
  },
  quoteLink: {
    metaTitle: "Votre devis",
    from: (artisan: string) => `${artisan} vous envoie un devis`,
    chantier: (title: string, numero: string | null) => (numero ? `${title} · ${numero}` : title),
    goneTitle: "Ce lien ne fonctionne plus",
    goneText:
      "Le devis a peut-être été remplacé ou retiré. Demandez à l'artisan de vous renvoyer son devis.",
    superseded:
      "Une nouvelle version de ce devis vous a été envoyée : ouvrez le lien du dernier e-mail reçu, ou demandez-le à l'artisan.",
    expired: (date: string) =>
      `Ce devis n'est plus valable depuis le ${date}. Demandez une nouvelle version à l'artisan.`,
    signed: (date: string) => `Devis signé le ${date}.`,
    afterSign: (artisan: string) => `${artisan} revient vers vous pour la suite des travaux.`,
    depositDue: (amount: string, artisan: string) =>
      `Il reste l'acompte de ${amount} à verser à ${artisan}, qui vous indiquera comment le régler.`,
    noMoney: "MENAO ne touche jamais à l'argent de vos travaux.",
    revisionSent:
      "Votre demande de modification est partie : l'artisan vous enverra une nouvelle version.",
    refused: "Vous avez refusé ce devis. L'artisan est prévenu.",
    signatureReturned:
      "Merci ! Votre signature est en cours d'enregistrement : actualisez la page dans quelques instants.",
    contact: "Une question ?",
    call: "Appeler",
    write: "Écrire",
    email: "Votre adresse e-mail",
    emailHint: "Pour recevoir le devis signé.",
    signTitle: "Accepter et signer",
    secure: "Lien personnel et sécurisé",
  },
  // Lot 113 (F-298, ADR 0491) : payer depuis le lien, sans compte (maquette lot 113).
  linkPayment: {
    payNow: "À payer maintenant",
    due: {
      acompte: "Acompte",
      demarrage: "Paiement au démarrage",
      solde: "Solde",
      acompte_avenant: (n: number | null) =>
        n ? `Acompte de l'avenant n° ${n}` : "Acompte de l'avenant",
      situation: (n: number | null) => `Situation n° ${n ?? 1}`,
      retenue: "Retenue de garantie libérée",
    },
    // Retenue de garantie (lot 114, maquette P114Alerte).
    retentionHint: "Un an après la réception, sans réserve en cours",
    reserveTitle: "Une réserve n'est pas levée ?",
    reserveText: (company: string) =>
      `Dites-le à ${company} avant de payer : la retenue reste bloquée le temps de régler le problème.`,
    reserveOpen: "Signaler une réserve",
    reserveLabel: "Votre réserve",
    reserveSend: "Envoyer",
    reserveSending: "Envoi…",
    reserveCancel: "Annuler",
    reserveSent: (date: string) => `Réserve signalée le ${date}.`,
    before: (date: string) => `avant le ${date}`,
    payCard: "Payer par carte",
    paying: "Ouverture du paiement…",
    unavailable: "Le paiement n'a pas pu s'ouvrir. Réessayez dans quelques instants.",
    transferTitle: "Payer par virement",
    transferTo: (company: string) => `Sur le compte de ${company}`,
    iban: (iban: string) => `IBAN ${iban}`,
    reference: (reference: string) => `Référence : ${reference}`,
    asAgreed: (company: string) => `Réglez ${company} comme convenu avec lui`,
    announce: "J'ai fait le virement",
    announcing: "Envoi…",
    announced: (date: string, company: string) =>
      `Virement annoncé le ${date} : ${company} confirme dès qu'il l'a reçu.`,
    payments: "Les paiements du chantier",
    // Page de remerciement après un paiement par carte (maquette « C'est payé »).
    thanksTitle: "Paiement reçu",
    thanks: (firstName: string | null) =>
      firstName ? `Paiement reçu. Merci ${firstName}.` : "Paiement reçu. Merci.",
    paidDirect: (amount: string, company: string, email: string | null) =>
      `${amount} versés directement à ${company}.${email ? ` Le reçu part à ${email}.` : ""}`,
    pending: "Paiement en cours de confirmation : actualisez la page dans quelques instants.",
    paidOn: "Payé le",
    paidOnCard: (date: string) => `${date}, par carte`,
    remaining: "Reste à payer",
    invoice: "La facture acquittée",
    appInvite: "Suivre le chantier et ses photos dans l'appli MENAO",
    createAccess: "Créer mon accès",
    backToQuote: "Revenir au chantier",
  },
  // Lot 112 F1 (F-295, ADR 0488) : avenant reçu par le client, maquette P112Client.
  clientAmendment: {
    proposes: (artisan: string) => `${artisan} vous propose un avenant`,
    numbered: (n: number | null, numero: string | null) =>
      `${n ? `Avenant n° ${n}` : "Avenant"}${numero ? ` au ${numero}` : ""}`,
    changes: "Ce qui change (TTC)",
    quote: "Devis signé",
    amendment: "Avenant",
    after: "Nouveau total",
    planning: (days: number) =>
      days > 0
        ? `Les travaux durent ${days} jour${days > 1 ? "s" : ""} ouvré${days > 1 ? "s" : ""} de plus.`
        : `Les travaux durent ${-days} jour${days < -1 ? "s" : ""} ouvré${days < -1 ? "s" : ""} de moins.`,
    payment: "Paiement : ajouté au solde, à la réception.",
    readPdf: "Lire le PDF",
    ask: "Poser une question",
    sign: "Signer l'avenant",
    submitting: "Ouverture de la signature…",
    consent: "J'ai lu et j'accepte l'avenant.",
    checkAll: "Cochez toutes les cases pour signer l'avenant.",
    emailHint: "Pour recevoir l'avenant signé.",
    refuse: "Refuser",
    refuseConfirm: "Confirmer le refus",
    refusing: "Envoi…",
    refused: "Vous avez refusé l'avenant. L'artisan est prévenu.",
    signedReturn:
      "Merci ! Votre signature est en cours d'enregistrement : actualisez la page dans quelques instants.",
    document: (n: number) => `Avenant n° ${n}`,
    // Lot 112 F2 (F-296) : paiement de l'avenant, acompte après la signature, trop-perçu.
    paymentDeposit: (percent: number, deposit: string) =>
      `Paiement : acompte de ${percent} % (${deposit}) à la signature, le reste au solde, à la réception.`,
    signed: (n: number | null) => (n ? `Avenant n° ${n} signé` : "Avenant signé"),
    depositTitle: "Acompte de l'avenant",
    depositIntro: (percent: number, n: number | null) =>
      `${percent} % de l'avenant${n ? ` n° ${n}` : ""}, le reste avec le solde à la réception.`,
    amendmentTtc: (n: number | null) => (n ? `Avenant n° ${n} TTC` : "Avenant TTC"),
    depositLine: (percent: number) => `Acompte ${percent} %`,
    withBalance: "Avec le solde",
    payNow: "À payer maintenant",
    payCard: "Payer par carte",
    paying: "Ouverture du paiement…",
    direct: (artisan: string) =>
      `Paiement versé directement à ${artisan}. La facture d'acompte arrive par e-mail.`,
    depositPaid: (date: string) => `Acompte payé le ${date}`,
    depositPending: "Paiement de l'acompte en cours de confirmation.",
    depositAtBalance: "L'acompte est compris dans le solde, à la réception.",
    depositUnavailable: "Le paiement n'a pas pu s'ouvrir. Réessayez dans quelques instants.",
    owes: (artisan: string, amount: string) => `${artisan} vous doit ${amount}`,
    refunded: (date: string | null) => (date ? `Remboursé le ${date}` : "Remboursé"),
  },
  /** Page de retour après une signature ou un paiement ouverts depuis l'application (ADR 0060). */
  /** Aperçu de la zone d'intervention sur le Plan IGN (ADR 0126, 0127). */
  zoneMap: {
    // Source du Plan IGN, exigée par la Licence Ouverte.
    credit: "© IGN",
  },
  appReturn: {
    title: "Retour à l'application",
    states: {
      signature: "Merci\u00a0! Votre signature est en cours d'enregistrement.",
      reception: "Merci\u00a0! Votre signature du PV est en cours d'enregistrement.",
      paiement: "Merci\u00a0! Votre paiement est en cours de confirmation.",
      annule: "Le paiement n'a pas été effectué.",
      connect: "Merci\u00a0! L'état de votre compte de paiement est en cours de mise à jour.",
      connect_expire: "Le lien Stripe a expiré : reprenez la configuration depuis l'application.",
      facture_electronique:
        "Raccordement à la facture électronique terminé : retour dans l'application.",
      facture_electronique_siren:
        "Ce n'est pas l'entreprise de votre fiche MENAO : rien n'a été relié. Retour dans l'application.",
    },
    redirecting: "Retour à l'application MENAO…",
    open: "Ouvrir l'application MENAO",
    site: "Continuer sur le site",
    invalid: "Ce lien de retour n'est pas valide.",
    mySpace: "Aller à mon espace",
  },
  agenda: {
    summary: (title: string) => `Rendez-vous MENAO : ${title}`,
    startSummary: (title: string) => `Démarrage des travaux : ${title}`,
    feedName: "MENAO",
    visitSummary: (title: string) => `Visite : ${title}`,
    workDaySummary: (title: string) => `Chantier : ${title}`,
    blockedSummary: (label: string | null) => (label ? `Occupé : ${label}` : "Occupé"),
    absenceSummary: (label: string | null) => (label ? `Absent : ${label}` : "Absent"),
    feedDescription: (url: string) => `Détails sur MENAO : ${url}`,
    description: (artisan: string | null, client: string | null) =>
      [artisan && `Artisan : ${artisan}`, client && `Client : ${client}`, "Suivi sur MENAO"]
        .filter(Boolean)
        .join("\n"),
  },
  mySpace: {
    role: "Type de compte",
    signOut: "Me déconnecter",
  },
  exchanges: {
    title: "Mes échanges avec MENAO",
    intro:
      "Vos messages à l'équipe MENAO et ses réponses : page Contact, dossiers de recherche, signalements et demande de suppression du compte.",
    empty: "Aucun échange pour le moment.",
    emptyHint: "Une question ? Écrivez-nous depuis la page Contact : la réponse arrivera ici.",
    write: "Écrire à l'équipe MENAO",
    types: {
      contact: "Message",
      dossier_recherche: "Dossier de recherche",
      litige: "Signalement sur un chantier",
      suppression_compte: "Suppression du compte",
      avis: "Avis signalé",
      message: "Message signalé",
      expertise: "Expertise signalée",
      recompense: "Récompense MENAO",
      demande_sans_reponse: "Demande sans réponse",
      faux_particulier: "Signalement d'un faux particulier",
      invitation_artisan: "Invitation d'un artisan",
    },
    statuses: { ouvert: "En attente de réponse", en_cours: "Réponse de l'équipe", resolu: "Clos" },
    untitled: "Sans objet",
    sentOn: (date: string) => `Envoyé le ${date}`,
    lastReply: (date: string) => `Dernière réponse le ${date}`,
    back: "Mes échanges avec MENAO",
    yourMessage: "Votre message",
    thread: "Échanges avec l'équipe MENAO",
    you: "Vous",
    support: "Équipe MENAO",
    noMessages: "L'équipe MENAO vous répondra ici.",
    messageLabel: "Votre message à l'équipe MENAO",
    messageSubmit: "Envoyer",
    closed:
      "Cet échange est clos. Pour une nouvelle question, écrivez-nous depuis la page Contact.",
  },
  account: {
    title: "Mon compte",
    intro: "Vous, votre connexion et vos données.",
    introPro:
      "Vous, votre connexion et vos données. Votre entreprise se règle dans Mon entreprise.",
    // Lot 1 de la refonte (F-322, ADR 0508) : en-tête d'identité, trois blocs en lignes, tiroirs.
    memberSince: (date: string) => `Membre depuis ${date}`,
    blocks: {
      identity: { title: "Identité", hint: "Comment vos clients et votre équipe vous voient" },
      identityClient: { title: "Identité", hint: "Comment les artisans vous voient" },
      security: { title: "Connexion et sécurité", hint: "Ce qui protège l'accès à votre compte" },
      data: {
        title: "Données et confidentialité",
        hint: "Vos droits, vos documents, vos échanges avec MENAO",
      },
    },
    rows: {
      name: "Nom",
      phone: "Téléphone",
      phoneNone: "Non renseigné",
      photo: "Photo",
      photoPro: "Celle de votre fiche, elle se change dans Ma vitrine",
      photoNone: "Aucune photo",
      photoSet: "Visible des artisans de vos demandes",
      email: "Adresse e-mail",
      password: "Mot de passe",
      devices: "Appareils connectés",
      devicesValue: (n: number) => (n > 1 ? `${n} appareils` : "Cet appareil seulement"),
      notifications: "Notifications et e-mails",
      notificationsValue: "Mes e-mails et récapitulatifs",
      communicationsValue: "Actualités et conseils de MENAO",
      exchanges: "Mes échanges avec MENAO",
      exchangesValue: "Vos demandes à l'équipe MENAO",
      legal: "Conditions et confidentialité",
      legalValue: "Conditions d'utilisation, confidentialité, mentions légales",
      edit: "Modifier",
      see: "Voir",
      open: "Ouvrir",
      read: "Lire",
      myFiche: "Ma fiche",
    },
    devices: {
      title: "Appareils connectés",
      current: "Cet appareil",
      unknown: "Appareil inconnu",
      lastActive: (ago: string) => `Actif ${ago}`,
      signOut: "Déconnecter",
      signOutOthers: "Déconnecter tous les autres",
      hint: "Un appareil que vous ne reconnaissez pas ? Déconnectez-le, puis changez votre mot de passe.",
      revoked: "Appareil déconnecté.",
      othersRevoked: "Vos autres appareils sont déconnectés.",
      failed: "L'appareil n'a pas pu être déconnecté. Réessayez.",
    },
    legal: {
      cgu: "Conditions générales d'utilisation",
      cgvPro: "Conditions générales de vente (artisans)",
      privacy: "Politique de confidentialité",
      notice: "Mentions légales",
    },
    signOut: "Me déconnecter",
    close: "Fermer",
    proNav: "Paramètres du compte",
    // Photo de profil du particulier (ADR 0360), facultative.
    photo: {
      title: "Photo de profil",
      privacy:
        "Facultative. Seuls les artisans à qui vous envoyez une demande la voient, jamais le public.",
      alt: "Votre photo de profil",
      file: "Photo",
      drop: "Glissez votre photo ici",
      hint: "JPEG ou PNG, 10 Mo maximum. Vous cadrez la photo avant l'envoi.",
      send: "Envoyer ma photo",
      change: "Changer ma photo",
      remove: "Retirer ma photo",
      saved: "Photo enregistrée.",
      failed: "La photo n'a pas pu être enregistrée. Réessayez.",
    },
    profile: {
      title: "Mes informations",
      firstName: "Prénom",
      lastName: "Nom",
      phone: "Téléphone",
      phoneOptional: "(facultatif)",
      phoneHintClient:
        "Utilisé pour le code de signature envoyé par SMS et pour que l'artisan puisse vous rappeler.",
      phoneHintPro: "Visible de vos clients une fois leur demande acceptée.",
      // Conseiller (ADR 0394) : le numéro n'est jamais montré aux artisans par MENAO.
      phoneHintCommercial:
        "Pour que l'équipe MENAO puisse vous joindre. Les artisans voient votre numéro seulement quand vous les appelez ou leur écrivez depuis votre téléphone.",
      save: "Enregistrer mes informations",
      saved: "Vos informations sont enregistrées.",
    },
    email: {
      title: "Adresse e-mail",
      current: "Adresse actuelle",
      label: "Nouvelle adresse e-mail",
      hint: "Un lien de confirmation est envoyé à vos deux adresses : le changement prend effet une fois les deux liens ouverts.",
      submit: "Changer d'adresse e-mail",
      sent: (email: string) =>
        `C'est presque fini : ouvrez les liens envoyés à votre adresse actuelle et à ${email} pour confirmer le changement.`,
      pending: (email: string) =>
        `Changement en attente vers ${email} : ouvrez les liens reçus par e-mail pour le confirmer.`,
      confirmed: "C'est noté : votre adresse e-mail est confirmée.",
      partial:
        "Premier lien confirmé : ouvrez aussi le lien envoyé à votre autre adresse pour terminer le changement.",
      same: "C'est déjà l'adresse de votre compte.",
      taken: "Cette adresse est déjà utilisée par un autre compte.",
    },
    password: {
      title: "Mot de passe",
      current: "Mot de passe actuel",
      new: "Nouveau mot de passe",
      hint: "8 caractères minimum.",
      submit: "Changer mon mot de passe",
      wrong: "Mot de passe actuel incorrect.",
      changed: "Mot de passe modifié. Vos autres appareils devront se reconnecter.",
      weak: "Ce mot de passe est trop facile à deviner : choisissez-en un autre.",
      forgot: "Mot de passe oublié ?",
    },
    communications: {
      title: "Communications",
      marketing: "Recevoir par e-mail les actualités et conseils de MENAO",
      marketingHint:
        "Vous pouvez changer d'avis à tout moment. Les e-mails liés à vos demandes et à vos chantiers ne dépendent pas de ce choix.",
      save: "Enregistrer mes choix",
      subscribed: "C'est noté : vous recevrez les actualités de MENAO.",
      unsubscribed: "C'est noté : vous ne recevrez plus les actualités de MENAO.",
      notifications: "Choisir les e-mails de suivi",
      // Particulier et artisan : tous les choix d'e-mails sont dans Notifications (lot A, ADR 0446).
      elsewhere:
        "Tous vos choix d'e-mails, suivi des chantiers et actualités de MENAO, sont réunis dans Notifications.",
      elsewhereLink: "Choisir mes e-mails",
    },
    data: {
      title: "Mes données",
      intro:
        "Téléchargez une copie de vos données personnelles, dans un fichier lisible par ordinateur (JSON) : compte, demandes, chantiers, devis, paiements, messages et avis.",
      download: "Télécharger mes données",
    },
    deletion: {
      title: "Supprimer mon compte",
      intro:
        "L'équipe MENAO traite votre demande sous un mois et vous écrit à l'adresse de votre compte. Certains documents liés à vos chantiers, comme les factures, doivent être conservés pendant une durée fixée par la loi.",
      open: "Demander la suppression de mon compte",
      message: "Une remarque ?",
      messageNote: "(facultatif)",
      confirm: "Je demande la suppression de mon compte MENAO.",
      submit: "Envoyer ma demande",
      sent: "Votre demande est enregistrée : l'équipe MENAO vous répond sous un mois.",
      pending: (date: string) =>
        `Demande de suppression envoyée le ${date}. L'équipe MENAO vous répond sous un mois à l'adresse de votre compte.`,
      /** Page publique exigée par Google Play (ADR 0526). */
      page: {
        eyebrow: "Votre compte",
        title: "Supprimer mon compte MENAO",
        intro: "La demande se fait ici, sans l'application.",
        stepsTitle: "Comment faire",
        steps: [
          "Connectez-vous à votre compte MENAO avec le bouton ci-dessous.",
          "Cochez la case de confirmation et envoyez votre demande.",
          "L'équipe MENAO la traite sous un mois et vous écrit à l'adresse de votre compte.",
        ],
        action: "Demander la suppression",
        noAccessTitle: "Vous ne pouvez plus vous connecter ?",
        noAccessBefore: "Écrivez à ",
        noAccessAfter:
          " depuis l'adresse e-mail de votre compte, avec « Supprimer mon compte » en objet.",
        removedTitle: "Ce qui est supprimé",
        removed: [
          "Votre nom, votre e-mail, votre téléphone et votre photo de profil",
          "Vos demandes qui n'ont pas donné lieu à un chantier, avec leurs photos",
          "Vos notifications et les téléphones reliés à votre compte",
        ],
        keptTitle: "Ce qui est conservé",
        kept: [
          "Les devis signés et le suivi du chantier, 10 ans après la réception",
          "Les factures et les documents comptables, 10 ans",
          "Les litiges et les signalements, 5 ans après leur clôture",
          "Vos avis publiés, sans votre nom ; ils sont retirés si vous le demandez",
        ],
        privacy: "Lire la politique de confidentialité",
      },
    },
    errors: {
      unavailable: "Le service est momentanément indisponible. Réessayez dans quelques minutes.",
      rateLimited: "Trop de tentatives en peu de temps. Réessayez dans quelques minutes.",
    },
  },
  roles: {
    particulier: "Particulier",
    artisan: "Artisan",
    artisan_en_attente: "Artisan (vérification en cours)",
    admin: "Administrateur MENAO",
    support: "Support MENAO",
    commercial: "Commercial MENAO",
    verification: "Vérification MENAO",
    visiteur: "Visiteur",
  },
  /** Noms des clics suivis dans Umami (F-189, ADR 0388), tels qu'ils s'affichent dans Umami. */
  analytics: {
    events: {
      requestQuote: "Demander un devis",
      proSignup: "Créer mon profil artisan",
      proPlans: "Voir les formules",
      proSpace: "Découvrir l'Espace Pro",
      recruitment: "Devenir conseiller",
      signIn: "Mon espace / connexion",
      signUp: "Créer un compte particulier",
      phone: "Appel téléphonique",
      email: "E-mail",
      app: "Télécharger l'application",
    },
  },
  /** Ouverture progressive (F-188, ADR 0387) : demandes de devis et paiements fermés. */
  launch: {
    // Annonce du lancement (lot 110, F-283) : fenêtre de la recherche, demande préparée, widget.
    // Date lue dans la base (lot 117, ADR 0501) : « 1er avril », « 1er avril 2027 ».
    requestsTitleBefore: "Rendez-vous le ",
    requestsTitleAfter: ".",
    requestsTitle: (day: string) => `Rendez-vous le ${day}.`,
    daysLeft: (n: number) => (n <= 1 ? "jour avant l'ouverture" : "jours avant l'ouverture"),
    requestsText: (date: string) => `MENAO ouvre au public le ${date}. Ce qui vous attend :`,
    promises: [
      "Des artisans vérifiés un à un",
      "Jusqu'à 3 devis, gratuitement",
      "Devis, paiement et suivi au même endroit",
    ],
    emailLabel: "Votre adresse e-mail",
    emailPlaceholder: "Votre e-mail",
    notify: "Me prévenir",
    notifyPending: "Inscription…",
    notifyNote: "Un seul e-mail, le jour de l'ouverture, puis plus rien.",
    notifyInvalid: "Indiquez une adresse e-mail valide.",
    notifyFailed: "L'inscription n'a pas abouti. Réessayez dans un instant.",
    notifyDone: (day: string) =>
      `C'est noté ! Vous recevrez un e-mail le ${day} pour envoyer votre demande.`,
    notifyDoneProject: (day: string) =>
      `C'est noté ! Le ${day}, vous recevrez un e-mail avec votre projet pour l'envoyer aux artisans.`,
    artisanQuestion: "Vous êtes artisan ?",
    artisanLink: "Rejoindre MENAO",
    close: "Fermer",
    requestsArtisan: "Vous êtes artisan ? Rejoindre MENAO",
    requestsClosed: (date: string) => `Les demandes de devis ouvrent le ${date}.`,
    paymentsTitle: "Ouvre au lancement de MENAO",
    paymentsText:
      "Le choix de la formule et le compte de paiement s'ouvriront au lancement. Rien à faire pour l'instant : nous vous préviendrons par e-mail.",
    paymentsClosed: "Le paiement en ligne ouvrira au lancement de MENAO.",
    soon: "Au lancement",
  },
  legal: {
    eyebrow: "Informations légales",
    navTitle: "Informations légales",
    draftBadge: "Version provisoire",
    terms: "Conditions générales d'utilisation",
    privacy: "Politique de confidentialité",
    cgv: "Conditions générales de vente artisans",
    // Textes des pages légales : `apps/web/src/content/legal` (F-180, ADR 0377).
    version: (date: string) => `Version du ${date}`,
  },
  pro: {
    /** Gamification artisan (F-24) : maquettes « Mon grade Menao », mêmes textes que l'application. */
    /** Notation du client par l'artisan (F-23, ADR 0106). */
    clientRating: {
      title: (name: string) => `Comment s'est passé ce chantier avec ${name} ?`,
      intro:
        "Notez votre client : comme la charte qualité vous y engage, votre avis protège les autres artisans du réseau.",
      privacy: "Votre note n'est jamais montrée au client ni publiée.",
      privacyNetwork:
        "Les artisans MENAO qui reçoivent une demande de ce client voient la moyenne des notes, jamais votre commentaire.",
      privacyTeam: "Seule l'équipe MENAO peut la consulter pour l'instant.",
      criteria: {
        welcome: "Accueil et accès au chantier",
        clarity: "Clarté du besoin",
        payment: "Délai des paiements",
      },
      bands: {
        welcome: ["Très difficile", "Difficile", "Correct", "Bon accueil", "Excellent accueil"],
        clarity: ["Très confus", "Confus", "Correct", "Clair", "Parfaitement clair"],
        payment: ["Très en retard", "En retard", "Correct", "Rapide", "Immédiat"],
      },
      commentTitle: "Votre commentaire",
      commentHelp: "Décrivez en quelques mots le déroulement du chantier avec ce client.",
      commentPlaceholder:
        "Ex. Client accueillant, accès facile, échanges clairs, solde réglé rapidement.",
      submit: "Enregistrer ma note",
      done: (date: string, welcome: number, clarity: number, payment: number) =>
        `Vous avez noté ce client le ${date} : accueil ${welcome}\u00a0%, clarté ${clarity}\u00a0%, paiements ${payment}\u00a0%.`,
      saved: "Merci, votre note est enregistrée.",
      reputationTitle: "Ce client sur MENAO",
      reputation: (n: number) =>
        n === 1
          ? "Noté par 1 artisan après un chantier."
          : `Noté par ${n} artisans après leurs chantiers.`,
    },
    /** Charte qualité demandée à un artisan déjà inscrit (ADR 0109), en tutoiement comme la charte. */
    charterRenewal: {
      title: "Charte qualité MENAO",
      intro:
        "Nouveau : la charte qualité MENAO. Prends quelques minutes pour la lire et la signer, ton espace pro s'ouvre juste après.",
      continue: "Accéder à mon espace pro",
    },
    /** Score MENAO de l'artisan (ADR 0155), critère par critère, avec les points à gagner. */
    score: {
      title: "Votre score MENAO",
      outOf: "/ 100",
      intro:
        "Affiché sur votre fiche, il détermine aussi votre place quand un client cherche un artisan.",
      tipsTitle: "Pour gagner des points",
      tips: {
        verifie: "Faites valider votre décennale, votre RC Pro et votre attestation URSSAF",
        diplome: "Indiquez votre diplôme du métier",
        qualification: "Ajoutez une qualification (Qualibat, Qualifelec…)",
        profil: "Complétez votre fiche : photo, réalisations, présentation, spécialités",
      },
      tipPoints: (n: number) => `+${n} point${n > 1 ? "s" : ""}`,
      progressHint:
        "Vos avis et votre réactivité feront progresser votre score au fil de vos chantiers.",
      planningUpdated: (date: string) => `Planning confirmé le ${date}.`,
      planningNever: "Planning jamais confirmé.",
      planningHint: "Confirmez-le chaque semaine, même sans changement.",
      confirm: "Mon planning est à jour",
      confirmed: "Merci, votre planning est confirmé.",
      learnMore: "Comprendre le classement",
    },
    grade: {
      title: "Mon niveau",
      subtitle: "Vos objectifs, vos badges et vos récompenses.",
      xp: (xp: number, next: number | null) =>
        next === null ? `${xp}\u00a0points` : `${xp} / ${next}\u00a0points`,
      level: (n: number) => `Niv. ${n}`,
      levelLong: (n: number) => `Niveau ${n}`,
      yourLevel: "Votre niveau",
      maxLevel: "Niveau maximal atteint",
      nextReward: "Prochaine récompense de niveau :",
      outfitAlt:
        "Illustration de l'ensemble de chantier MENAO : veste et pantalon bleus, logo brodé",
      /** La tenue n'existe pas encore : le dessin est indicatif (aucune promesse sur son aspect). */
      illustrationNote: "Illustration : la tenue définitive peut différer.",
      rewardReady: "Votre récompense vous attend\u00a0!",
      claim: "Réclamer ma récompense",
      claimed: "Récompense demandée : l'équipe MENAO prépare son envoi.",
      tabs: { objectives: "Mes objectifs", badges: "Mes badges MENAO" },
      tabsLabel: "Mon niveau",
      objectivesTitle: "Mes objectifs",
      noObjective: "Tous vos objectifs sont atteints. Bravo\u00a0!",
      achievedTitle: "Objectifs atteints",
      achievedOn: (date: string) => `Objectif atteint le ${date}`,
      xpGain: (xp: number) => `+${xp}\u00a0pts`,
      // Lot 103 (F-247, ADR 0445) : bandeau doré, paliers, objectifs en cartes, badges en grille.
      board: {
        points: (n: number) => `${n.toLocaleString("fr-FR")}\u00a0points`,
        toNext: (n: number, level: number) =>
          `Encore ${n.toLocaleString("fr-FR")}\u00a0points pour le niveau ${level}`,
        levelsLabel: "Paliers des niveaux",
        threshold: (n: number) => `${n.toLocaleString("fr-FR")}\u00a0pts`,
        rewardOf: (level: number) => `Récompense du niveau ${level}`,
        unlockedAt: (level: number) => `Débloquée au niveau ${level}`,
        howTitle: "Comment gagner des points",
        badgesTitle: "Mes badges",
        badgesCount: (earned: number, total: number) => `${earned} sur ${total}`,
      },
      progress: (done: number, target: number) => `${done}/${target}`,
      badgesToEarn: "Badges MENAO à obtenir",
      badgesEarned: "Badges MENAO obtenus",
      noBadge: "Aucun badge pour l'instant : vos chantiers vous en feront gagner.",
      inProgress: "En cours d'acquisition",
      earnedOn: (date: string) => `Obtenu le ${date}`,
      progression: "Progression",
      remaining: (n: number) => `Plus ${queMot(n)} pour obtenir ce badge\u00a0!`,
      continue: "Continuer mes quêtes",
      close: "Fermer",
      error: "Votre grade n'a pas pu être chargé. Réessayez dans un instant.",
      card: (level: number) => `Niveau ${level}`,
      newBadgeShort: "Nouveau badge\u00a0!",
      newBadge: {
        title: "Nouveau badge MENAO débloqué\u00a0!",
        congrats: "MENAO vous félicite\u00a0!",
        continue: "Continuer sur MENAO",
      },
      reward: {
        waiting: "Votre récompense vous attend\u00a0!",
        title: (name: string | null) =>
          name ? `Félicitations, ${name}\u00a0!` : "Félicitations\u00a0!",
        intro: (level: number) =>
          `Vous avez atteint le niveau ${level} sur MENAO. Votre excellence est désormais reconnue par toute la communauté.`,
        sizesTitle: "Sélectionnez votre taille pour l'envoi",
        jacket: "Veste",
        pants: "Pantalon",
        delivery: "Adresse de livraison",
        address: "Adresse",
        city: "Ville",
        country: "Pays",
        countryDefault: "France",
        phone: "Numéro de téléphone",
        submit: "Recevoir ma récompense",
        note: "Envoi organisé par l'équipe MENAO, qui vous recontacte si besoin.",
        done: "Demande envoyée : l'équipe MENAO prépare votre récompense.",
        // Maquette du lot 37 : récompense en grand en haut de « Mon grade ».
        levelReached: (level: number) => `Niveau ${level} atteint`,
        companyAddress: "Adresse de votre entreprise",
        editAddress: "Modifier l'adresse",
      },
    },
    space: {
      grade: "Mon niveau",
      dashboard: "Tableau de bord",
      requests: "Demandes",
      chantiers: "Chantiers",
      agenda: "Agenda",
      reviews: "Avis",
      publicProfile: "Ma fiche",
      myProfile: "Mon profil",
      // Lot B (lot 104, ADR 0447) : « Mon profil » devient « Mon entreprise », en bas du menu.
      myCompany: "Mon entreprise",
      quotes: "Devis",
      messages: "Messages",
      file: "Mon dossier",
      signOut: "Me déconnecter",
      account: "Mon compte",
      // Menu regroupé (ADR 0188) : accueil, argent (devis, factures, dépenses), vitrine.
      home: "Accueil",
      money: "Argent",
      storefront: "Ma vitrine",
      // Rubrique de la secrétaire dédiée (ADR 0244).
      secretary: "Secrétaire",
      moneyTabs: {
        argent: "Vue d'ensemble",
        devis: "Devis",
        factures: "Factures",
        // Carnet de clients (F-285, ADR 0480).
        clients: "Clients",
        depenses: "Dépenses",
      },
      moneyIntro: "Vos encaissements, vos devis, vos factures et vos dépenses.",
      // Lot B (lot 104, ADR 0447) : un seul bouton « Réglages » pour l'échéancier (lot 40), les
      // réglages de devis et l'envoi au comptable, rangés avant à trois endroits.
      moneySettings: {
        label: "Réglages",
        items: [
          // Lot 116 : l'échéancier est réglé dans « Mes réglages de devis › Mes conditions ».
          {
            slug: "devis/reglages",
            label: "Devis",
            hint: "Prix, conditions, échéancier et document",
          },
          {
            slug: "comptable",
            label: "Comptable",
            hint: "Factures et dépenses envoyées à votre comptable",
          },
        ],
      },
      moneyAddExpense: { label: "Ajouter une dépense", slug: "depenses/nouvelle" },
      // La bibliothèque quitte les onglets : elle s'ouvre depuis les devis.
      library: "Mes ouvrages",
      storefrontTabs: {
        profil: "Ma fiche",
        avis: "Avis",
        grade: "Mon niveau",
        partager: "Partager",
      },
      storefrontIntro: "Ce que voient les particuliers quand ils vous cherchent.",
    },
    /** Exemples de l'espace (ADR 0184) : données fictives, en lecture seule. */
    examples: {
      badge: "Exemple",
      banner: {
        title: "Données d'exemple",
        /** Montré par un commercial ou l'équipe (ADR 0522). */
        demoTitle: "Espace de démonstration",
        text: "Les demandes, chantiers et clients de cet espace sont fictifs : rien n'est envoyé et les boutons sont désactivés.",
        more: "En savoir plus",
        backToFile: "Revenir à mon dossier",
        backToSpace: "Revenir à mon espace",
        backToCommercial: "Revenir à mon espace commercial",
        backToTeam: "Revenir aux commerciaux",
      },
      inSpace: {
        text: "Voici des exemples pour découvrir votre espace. Ils disparaissent dès votre première demande.",
        hide: "Masquer les exemples",
        hideError: "Les exemples n'ont pas pu être masqués. Réessayez.",
      },
      dashboardCard: {
        title: "Découvrez votre espace avec des exemples",
        text: "Des demandes, un rendez-vous, un devis et un chantier en cours, pour voir comment tout fonctionne.",
        open: "Voir les exemples",
      },
      onboardingCard: {
        title: "Découvrez votre futur espace",
        text: "Parcourez votre espace avec des demandes et des chantiers d'exemple, en attendant de recevoir les vôtres.",
        open: "Découvrir mon espace",
      },
      locked: "Exemple : les boutons sont désactivés.",
    },
    /**
     * « Mon profil » de l'artisan (ADR 0131), comme dans l'application (ADR 0129) : fiche,
     * entreprise, conformité, argent et compte, avec l'état de chaque rubrique.
     */
    hub: {
      /** Parrainage entre artisans (F-60, ADR 0137 et 0154). */
      referral: {
        title: "Parrainez un confrère",
        // Avantage, score et étapes : mêmes textes dans l'application (point 134 du test de A à Z).
        lead: REFERRAL_TEXTS.advantage,
        linkLabel: "Votre lien de parrainage",
        copy: "Copier le lien",
        copied: "Lien copié",
        joined: (n: number) =>
          n === 0
            ? "Aucun confrère inscrit pour l'instant"
            : `${n} confrère${n > 1 ? "s" : ""} inscrit${n > 1 ? "s" : ""}`,
        thisYear: (n: number, cap: number) =>
          `${n} mois offert${n > 1 ? "s" : ""} sur ${cap} cette année`,
        capped: (cap: number) =>
          `Plafond ${deMot(cap)} mois offerts atteint cette année : merci pour vos recommandations\u00a0!`,
        // Réseau du parrain (ADR 0161) : QR code, WhatsApp, score de fidélité, suivi des filleuls.
        qrAlt: "QR code de parrainage",
        whatsApp: "Envoyer par WhatsApp",
        shareMessage: (link: string, code: string) =>
          `Je t'invite sur MENAO, l'outil des artisans du bâtiment : des demandes de particuliers, et devis, signature et paiement au même endroit. Inscris-toi avec mon lien : ${link} (ou mon code ${code}).`,
        loyalty: (n: number) => `Score de fidélité : ${n}`,
        loyaltyHint: REFERRAL_TEXTS.loyaltyHint,
        listTitle: "Vos filleuls",
        joinedOn: (date: string) => `Inscrit le ${date}`,
        steps: REFERRAL_TEXTS.steps,
      },
      /** Carte de visite et parrainage (ADR 0191), comme dans l'application. */
      share: {
        label: "Montrer ma fiche ou parrainer un confrère",
        tabs: { card: "Ma carte de visite", referral: "Parrainage" },
        expand: "Agrandir",
        close: "Fermer",
        card: {
          qrAlt: "QR code de votre fiche MENAO",
          hint: "Votre client scanne ce code avec l'appareil photo de son téléphone : il voit votre fiche et vos avis vérifiés.",
          shareMessage: (name: string, url: string) =>
            `${name} sur MENAO : ma fiche et mes avis vérifiés. ${url}`,
          print: "Imprimer mes cartes de visite",
        },
        referral: {
          hint: "Votre confrère scanne ce code pour créer son compte MENAO, votre code déjà rempli. Ou il saisit le code à l'inscription.",
          orCode: "ou le code",
        },
        whatsApp: "WhatsApp",
        invite: {
          title: "Parrainer un confrère",
          hint: "Il s'inscrit avec votre lien",
          action: "Inviter",
        },
        fullscreen: {
          referral: "Rejoignez MENAO",
          cardHint: "Scannez pour voir ma fiche et mes avis vérifiés.",
          referralHint: "Scannez pour créer votre compte avec mon code.",
        },
      },
      /** Cadeau de bienvenue du filleul (F-60, ADR 0154). */
      welcomeGift: {
        title: "Votre cadeau de bienvenue",
        lead: (referrer: string) =>
          `${referrer} vous a recommandé MENAO. Choisissez votre cadeau : nous vous l'envoyons.`,
        itemLegend: "Votre cadeau",
        items: { tshirt: "T-shirt MENAO", casquette: "Casquette MENAO" } as Record<
          "tshirt" | "casquette",
          string
        >,
        sizeLegend: "Taille du t-shirt",
        delivery: "Adresse de livraison",
        recipient: "Destinataire",
        address: "Adresse",
        postalCode: "Code postal",
        city: "Commune",
        submit: "Recevoir mon cadeau",
        note: "Envoi organisé par l'équipe MENAO, qui vous recontacte si besoin.",
        done: "C'est noté : l'équipe MENAO prépare votre cadeau.",
        summary: (item: string, size: string | null) => (size ? `${item}, taille ${size}` : item),
        pending: "En préparation par l'équipe MENAO.",
        sent: (date: string) => `Envoyé le ${date}.`,
        // Maquette du lot 37 : grands choix illustrés, adresse en résumé, suivi de l'envoi.
        companyAddress: "Adresse de votre entreprise",
        editAddress: "Modifier l'adresse",
        statusPending: "En préparation",
        statusSent: "Envoyé",
        stepsLabel: "Suivi de votre cadeau",
        steps: {
          chosen: "Choisi",
          preparing: "En préparation",
          preparingHint: "Par l'équipe MENAO",
          sent: "Envoyé",
          sentLater: "La date s'affichera ici",
          sentOn: (date: string) => `Le ${date}`,
        },
      },
      title: "Mon profil",
      lead: "Tout ce qui concerne votre fiche, votre entreprise et votre compte, avec ce qui reste à faire.",
      seeProfile: "Voir ma fiche",
      changePhoto: "Changer ma photo de profil",
      strength: (percent: number) => `Fiche complète à ${percent} %`,
      complete: "Votre fiche est complète",
      completeHint: "Elle donne aux particuliers toutes les raisons de vous choisir.",
      // Refonte « Nette », lot 5 (ADR 0250).
      nextStep: "Prochaine étape",
      businessCard: "Carte de visite",
      tips: {
        assure_verifie: "Faites valider votre décennale et votre RC Pro",
        photo_profil: "Ajoutez une photo de profil",
        realisations: "Ajoutez des photos de vos réalisations",
        presentation: "Développez votre présentation",
        specialites: "Précisez vos spécialités",
        certifications: "Ajoutez une certification",
      },
      verified: "Assuré et vérifié",
      score: (percent: number, count: number) =>
        `Note ${percent} % · ${count === 1 ? "1 avis" : `${count} avis`}`,
      status: {
        brouillon: "Dossier à compléter",
        en_verification: "Dossier en vérification",
        refuse: "Dossier à corriger",
        suspendu: "Profil suspendu",
        radie: "Entreprise radiée",
      },
      sections: {
        profile: "Ma fiche",
        company: "Mon entreprise",
        compliance: "Conformité",
        money: "Argent",
        account: "Mon compte",
      },
      rows: {
        photo: "Ma fiche",
        portfolio: "Réalisations",
        reviews: "Avis clients",
        grade: "Mon niveau",
        company: "Entreprise et SIRET",
        // Un seul logo, réglé dans « Mon entreprise » (F-332, ADR 0515).
        logo: "Logo de l'entreprise",
        trades: "Métiers et certifications",
        zone: "Zone d'intervention",
        availability: "Mes disponibilités",
        team: "Mon équipe",
        documents: "Documents",
        charter: "Charte qualité",
        payments: "Paiements",
        subscription: "Abonnement",
        invoices: "Factures",
        identity: "Identité et connexion",
        notifications: "Notifications",
        help: "Aide et support",
        businessCards: "Cartes de visite clients",
        examples: "Voir des données d'exemple",
      },
      values: {
        upToDate: "À jour",
        toComplete: "À compléter",
        photos: (n: number) => (n === 0 ? "Aucune photo" : n === 1 ? "1 photo" : `${n} photos`),
        toAnswer: (n: number) => `${n} à répondre`,
        reviews: (n: number) => (n === 0 ? "Aucun avis" : n === 1 ? "1 avis" : `${n} avis`),
        level: (n: number) => `Niveau ${n}`,
        verifiedCompany: "Vérifiée",
        toVerify: "À vérifier",
        logoAdded: "Ajouté",
        logoToAdd: "À ajouter",
        trades: (n: number, rge: boolean) =>
          `${n === 1 ? "1 métier" : `${n} métiers`}${rge ? " · RGE" : ""}`,
        radius: (km: number) => `${km} km`,
        communes: (n: number) => (n === 1 ? "1 commune" : `${n} communes`),
        departements: (n: number) => (n === 1 ? "1 département" : `${n} départements`),
        regions: (n: number) => (n === 1 ? "1 région" : `${n} régions`),
        france: "Toute la France",
        toDefine: "À définir",
        paused: "En pause",
        from: (date: string) => `Dès le ${date}`,
        available: "Disponible",
        toRenew: (n: number) => (n === 1 ? "1 à renouveler" : `${n} à renouveler`),
        refused: (n: number) => (n === 1 ? "1 refusé" : `${n} refusés`),
        inReview: "En vérification",
        signed: "Signée",
        toSign: "À signer",
        active: "Activés",
        toActivate: "À activer",
        subscriptionActive: "Active",
        subscriptionToChoose: "À choisir",
        team: (used: number, seats: number) => `${used} sur ${seats}`,
        teamNotIncluded: "Premium et Ultimate",
      },
    },
    /** « Mon entreprise » (lot 104, ADR 0447), à la place de « Mon profil ». */
    company: {
      title: "Mon entreprise",
      intro: "Votre entreprise en règle, vos paiements, votre formule et votre équipe.",
      // Chef d'équipe ou ouvrier (F-267) : l'entreprise n'est pas la sienne.
      introMember: "L'entreprise pour laquelle vous travaillez.",
      // Retour d'un réglage enregistré (F-332, ADR 0515).
      saved: {
        entreprise: "Entreprise enregistrée.",
        metiers: "Métiers enregistrés.",
        zone: "Zone enregistrée.",
      },
      siret: (siret: string) => `SIRET ${siret}`,
      verified: "Entreprise vérifiée",
      insured: "Décennale et RC Pro à jour",
      plan: (name: string) => `Formule ${name}`,
      activity: {
        title: "Mon activité",
        hint: "Ce qui décide des demandes que vous recevez",
      },
      compliance: {
        title: "Dossier et conformité",
        hint: "Vérifié par l'équipe MENAO, surveillé à chaque échéance",
        until: (date: string) => `Jusqu'au ${date}`,
        expiresIn: (days: number) =>
          days < 0 ? "Expiré" : `Expire dans ${days} jour${days > 1 ? "s" : ""}`,
        verified: "Vérifié",
        inReview: "En vérification",
        refused: "Refusé",
        missing: "À déposer",
        registry: "Vérifiée au registre",
        names: {
          kbis: "Kbis",
          decennale: "Décennale",
          rc_pro: "RC Pro",
          identite: "Pièce d'identité",
          urssaf: "Attestation URSSAF ou MSA",
        } as Record<string, string>,
      },
      money: {
        title: "Être payé",
        hint: "L'argent des chantiers va directement sur votre compte",
        online: "Paiement en ligne",
        onlineHint: "Compte Stripe à votre nom",
        // Grand rangement (F-332, ADR 0515) : les réglages eux-mêmes, un nom par chose.
        settings: "Réglages de devis et échéancier",
        accountant: "Envoi au comptable",
        // Lot 113 (ADR 0491) : IBAN facultatif, sur les liens de paiement et les factures.
        iban: "IBAN pour les virements",
        ibanHint: "Facultatif : affiché sur vos liens de paiement et vos factures",
        ibanAdd: "Ajouter",
        ibanEdit: "Modifier",
        ibanLabel: "IBAN",
        ibanSave: "Enregistrer",
        ibanSaving: "Enregistrement…",
        ibanCancel: "Annuler",
        ibanSaved: "IBAN enregistré.",
        ibanRemoved: "IBAN retiré.",
        ibanEmptyHint: "Laissez vide pour le retirer.",
      },
      planCard: {
        title: "Ma formule",
        none: "Aucune formule choisie pour l'instant.",
        choose: "Choisir ma formule",
        see: "Voir les formules",
        price: (euros: string) => `${euros} € HT par mois`,
      },
      teamCard: {
        invite: "Inviter un membre",
      },
      // Lot 118 (F-311, ADR 0502) : régime de TVA et mentions des factures, confirmés une fois.
      vat: {
        title: "Ma TVA et mes factures",
        hint: "Ce qui s'imprime sur vos devis et vos factures",
        readOnly: "Seul le responsable de l'entreprise peut modifier ces réglages.",
        regime: {
          label: "Régime de TVA",
          help: "Proposé d'après votre forme juridique. Votre comptable le connaît : en cas de doute, demandez-lui.",
          options: {
            franchise: { title: "Franchise", hint: "Pas de TVA facturée" },
            reel_simplifie: { title: "Réel simplifié", hint: "Le plus courant" },
            reel_normal: { title: "Réel normal", hint: "Déclaration mensuelle" },
          },
        },
        due: {
          label: "Quand la TVA est due",
          help: "Pour des travaux, la TVA est due quand vous êtes payé, sauf si vous avez choisi l'option sur les débits.",
          receipts: { title: "À l'encaissement", hint: "Par défaut pour les travaux" },
          debits: { title: "Sur les débits", hint: "Option choisie aux impôts" },
        },
        mentions: {
          label: "Mentions sur vos factures",
          immatriculation: "Immatriculation",
          immatriculationHint: "Répertoire des métiers ou RCS",
          immatriculationPlaceholder: "RM de Nice 912 345 678",
          capital: "Capital social",
          capitalSuffix: "€",
          capitalNone: "Sans objet pour une EI",
          individualHelp:
            "« EI » est ajouté à votre nom d'office, comme le demande la loi pour un entrepreneur individuel.",
        },
        save: "Enregistrer ma TVA",
        saving: "Enregistrement…",
        saved: "TVA enregistrée.",
        // Bandeau d'Argent tant que le régime n'est pas confirmé (jamais bloquant).
        banner: {
          title: "Confirmez votre TVA",
          text: "Une question, une seule fois. Elle prépare vos factures à la facture électronique.",
          action: "Confirmer",
        },
      },
      // Bloc « Facture électronique » (lot 120, F-313, ADR 0504, maquette P120Relier) : le
      // responsable relie son entreprise à la plateforme agréée SUPER PDP, une fois pour toutes.
      einvoice: {
        title: "Facture électronique",
        platform: "Plateforme agréée : SUPER PDP",
        platformShort: "SUPER PDP",
        badges: {
          bientot: "Bientôt",
          a_relier: "À relier",
          en_cours: "Vérification en cours",
          transfert: "Transfert en cours",
          reliee: "Reliée",
          ailleurs: "Reçoit ailleurs",
          refusee: "Non validée",
          a_reconnecter: "À reconnecter",
        },
        soon: "Bientôt, vos factures fournisseurs arriveront seules dans Dépenses, par la plateforme agréée SUPER PDP.",
        points: [
          {
            title: "Vos factures fournisseurs arrivent seules dans Dépenses",
            text: "Point P, Rexel, Kiloutou… plus rien à saisir ni à photographier",
          },
          {
            title: "L'obligation de recevoir est remplie",
            text: "En vigueur depuis le 1er septembre 2026 pour toutes les entreprises",
          },
          { title: "Gratuit pour vous", text: "Plateforme agréée SUPER PDP, payée par MENAO" },
        ],
        connect: "Relier mon entreprise",
        connectHint: "5 minutes · pièce d'identité du dirigeant",
        opening: "Ouverture de SUPER PDP…",
        before: {
          title: "Avant de commencer",
          points: [
            { title: "Le dirigeant le fait", text: "C'est lui que SUPER PDP vérifie" },
            {
              title: "Sa pièce d'identité à portée de main",
              text: "Carte d'identité ou passeport",
            },
            { title: "Rien à payer", text: "Ni abonnement, ni vérification" },
          ],
          note: "Seul le responsable de l'entreprise voit ce bouton.",
        },
        pending:
          "SUPER PDP vérifie votre pièce d'identité et votre entreprise au registre. En général quelques minutes, parfois jusqu'à un jour. Vous serez prévenu.",
        resume: "Reprendre chez SUPER PDP",
        transfer:
          "SUPER PDP vous a envoyé un e-mail : confirmez-le pour recevoir vos factures dans MENAO. Votre ancienne plateforme a ensuite 5 jours pour transférer. Aucune facture perdue entre les deux.",
        refused:
          "SUPER PDP n'a pas pu valider votre identité ou votre entreprise. Reprenez chez SUPER PDP pour compléter ou corriger.",
        reconnect: "Reconnecter",
        reconnectText:
          "MENAO n'a plus accès à votre compte SUPER PDP (accès retiré, ou un an sans relève). Vos factures continuent d'arriver chez SUPER PDP : reconnectez pour les retrouver ici.",
        elsewhere: {
          text: "Votre SIREN reçoit déjà ses factures sur une autre plateforme (votre banque, votre comptable…). Elles n'arrivent donc pas dans MENAO.",
          receiveHere: "Recevoir dans MENAO",
          keep: "Garder l'autre",
          help: "« Recevoir dans MENAO » : SUPER PDP vous demande de confirmer par e-mail, puis l'ancienne plateforme a 5 jours pour transférer. Aucune facture perdue entre les deux.",
          kept: "Vos factures arrivent sur une autre plateforme.",
        },
        linked: {
          address: "Adresse de facturation",
          siren: (identifier: string) => `${identifier} · votre SIREN`,
          directory: "Annuaire officiel",
          registered: (day: string) => `Inscrite le ${day}`,
          lastSync: "Dernière relève",
          noSync: "Bientôt",
          received: "Factures reçues",
          receivedValue: (n: number) => `${n} ce mois-ci`,
          help: "Donnez simplement votre SIREN à vos fournisseurs : leur plateforme trouve la vôtre dans l'annuaire.",
          see: "Voir les factures reçues",
          disconnect: "Délier",
          disconnectConfirm:
            "Délier votre entreprise de SUPER PDP ? Les factures déjà reçues restent dans MENAO ; les suivantes resteront chez SUPER PDP.",
        },
        // Ventes aux particuliers (lot 121, F-315, ADR 0505) : une question au responsable, puis
        // MENAO transmet ses factures aux particuliers et ses encaissements à SUPER PDP.
        ereporting: {
          title: "Ventes aux particuliers",
          question: "Qui déclare vos ventes aux particuliers ?",
          questionHelp:
            "Depuis 2027, vos ventes aux particuliers sont déclarées au fisc. Un seul déclarant, pour éviter un doublon.",
          menao: "MENAO, automatiquement",
          menaoHint: "Recommandé",
          other: "Mon comptable ou un autre logiciel",
          otherHint: "MENAO ne déclare rien",
          by: "Déclarées par",
          byMenao: "MENAO, automatiquement",
          byOther: "Votre comptable ou un autre logiciel",
          vat: "Votre TVA",
          vatValue: (regime: string, debits: boolean | null) =>
            debits === null
              ? regime
              : `${regime} · ${debits ? "sur les débits" : "à l'encaissement"}`,
          firstSend: "Premier envoi",
          firstSendValue: "septembre 2027",
          ready:
            "Tout est prêt. L'obligation commence le 1er septembre 2027 : vos ventes à partir de cette date seront déclarées sans rien faire.",
          lastDeclaration: "Dernière déclaration",
          declaration: {
            envoyee: (day: string) => `Période au ${day} · envoyée au fisc`,
            acceptee: (day: string) => `Période au ${day} · acceptée par le fisc`,
            refusee: (day: string) => `Période au ${day} · en correction`,
          },
          noDeclaration: "Pas encore",
          thisMonth: "Ce mois-ci",
          thisMonthValue: (sales: number, payments: number) =>
            `${sales} facture${sales > 1 ? "s" : ""} · ${payments} encaissement${payments > 1 ? "s" : ""} transmis`,
          correction:
            "Un élément est en correction : l'équipe MENAO s'en occupe, vous n'avez rien à faire.",
          otherHelp:
            "MENAO ne déclare rien, pour éviter un doublon. Pensez à transmettre vos factures MENAO à celui qui déclare : l'export d'Argent les contient toutes.",
          outside:
            "Seules les ventes faites dans MENAO sont déclarées. Une vente hors de MENAO : saisissez-la en facture libre.",
          toMenao: "Confier à MENAO",
          toOther: "Confier à mon comptable",
          toOtherConfirm:
            "Confier la déclaration de vos ventes aux particuliers à votre comptable ou à un autre logiciel ? MENAO n'enverra plus rien à partir de maintenant.",
        },
        // Bandeau d'Argent (décision 8), comme celui de la TVA : jamais bloquant.
        banner: {
          title: "Recevez vos factures fournisseurs dans MENAO",
          text: "Reliez votre entreprise à la plateforme agréée SUPER PDP : 5 minutes, une fois pour toutes.",
          action: "Relier",
        },
        // Retour de SUPER PDP (?fe=…).
        returns: {
          retour:
            "Entreprise reliée : vos prochaines factures fournisseurs arriveront dans Dépenses › À vérifier.",
          annule: "Raccordement annulé : rien n'a changé.",
          erreur: "Le raccordement n'a pas abouti. Réessayez dans un instant.",
          expire: "Le lien a expiré : relancez « Relier mon entreprise ».",
          autre_siren:
            "L'entreprise choisie chez SUPER PDP n'a pas le SIREN de votre fiche MENAO : rien n'a été relié. Relancez « Relier mon entreprise » avec votre propre SIREN.",
        },
        errors: {
          closed: "La facture électronique n'est pas encore ouverte.",
          unavailable: "SUPER PDP ne répond pas pour l'instant. Réessayez dans un instant.",
          not_validated: "Votre dossier doit d'abord être validé par MENAO.",
          not_connected: "Votre entreprise n'est plus reliée. Relancez le raccordement.",
          rate_limited: "Trop d'essais en une heure. Réessayez un peu plus tard.",
          forbidden: "Seul le responsable de l'entreprise peut le faire.",
        },
      },
    },
    /** Ma vitrine › « Partager » (lot 104, ADR 0447) : se faire connaître, au même endroit. */
    share: {
      title: "Partager",
      cardsTitle: "Mes cartes de visite",
      cardsText: "Le QR code de votre fiche sur des cartes à imprimer, pour chaque client.",
      cardsAction: "Choisir un modèle",
      unavailable: "Le partage s'ouvre quand votre fiche est visible des particuliers.",
      // Fiche retirée du site public par l'équipe (masque_public) : le QR code et le lien mènent
      // à une page introuvable (point 130 du test de A à Z). Seule l'équipe peut la remettre.
      hidden: {
        title: "Votre fiche est masquée du site public",
        text: "Ce QR code et ce lien mènent pour l'instant à une page introuvable. Écrivez à l'équipe MENAO pour rendre votre fiche visible.",
        action: "Écrire à l'équipe MENAO",
      },
    },
    dashboard: {
      title: "Tableau de bord",
      /** Accueil d'un ouvrier (ADR 0241) : ses rendez-vous et ses chantiers, sans montants. */
      worker: {
        subtitle: (company: string | null) =>
          company ? `Vos chantiers chez ${company}.` : "Vos chantiers.",
        chantiers: "Mes chantiers",
        empty:
          "Aucun chantier ne vous est attribué pour l'instant. Votre patron ou votre chef d'équipe vous l'attribue depuis la fiche du chantier.",
      },
      /** Activité de l'artisan (ADR 0185) : raccourcis, chiffre d'affaires, devis, chantiers. */
      activity: {
        shortcuts: {
          title: "Raccourcis",
          quote: "Préparer un devis",
          /** Menu du bouton : un client du carnet ou un nouveau (F-291). */
          forMyClient: "Pour un de mes clients",
          forMyClientHint: "Carnet ou nouveau client",
          /** Menu du bouton : les chantiers qui attendent un devis, puis tous les devis. */
          quoteMenu: "Chantiers en attente de devis",
          allQuotes: "Tous mes devis",
          block: "Bloquer un créneau",
          share: "Partager ma fiche",
        },
        revenue: {
          title: "Chiffre d'affaires",
          titleYear: (year: number) => `Chiffre d'affaires ${year}`,
          collected: "Encaissé :",
          years: "Année",
          year: (year: number) => `Encaissé en ${year}`,
          upcoming: "À venir",
          upcomingHint: "Reste à payer sur vos devis signés",
          toCollect: "À recevoir",
          toCollectHint: "Soldes des chantiers réceptionnés",
          chart: (year: number) => `Encaissé chaque mois en ${year}`,
          month: "Mois",
          amount: "Encaissé",
          bar: (month: string, amount: string) => `${month} : ${amount}`,
          empty: (year: number) => `Aucun paiement reçu en ${year}.`,
          note: "Acomptes et soldes payés par vos clients, versés directement sur votre compte.",
        },
        quotes: {
          title: "Devis en attente",
          summary: (count: number, total: string) =>
            count === 1 ? `1 devis · ${total}` : `${count} devis · ${total}`,
          sentOn: (day: string) => `Envoyé le ${day}`,
          empty: "Aucun devis en attente de réponse.",
          signRate: "Taux de signature (6 mois)",
          average: "Devis signé moyen",
          all: "Voir tous mes devis",
        },
        inProgress: {
          title: "Chantiers en cours",
          paid: (paid: string, total: string) => `${paid} payés sur ${total}`,
          empty: "Aucun chantier en cours.",
          all: "Voir mes chantiers",
        },
        receivables: {
          title: "Soldes à recevoir",
          hint: "Chantiers réceptionnés dont le solde n'est pas encore payé.",
          empty: "Aucun solde en attente.",
        },
      },
      /** Artisan sans photo de profil : invitation à en ajouter une (aucun chiffre avancé). */
      photo: {
        title: "Une photo rassure vos futurs clients",
        text: "Ajoutez votre photo de profil : vos clients sauront qui viendra chez eux.",
        add: "Ajouter ma photo",
      },
      greeting: (firstName: string | null) => (firstName ? `Bonjour ${firstName}` : "Bonjour"),
      /** « Vous avez **2 choses à faire**. » sous la salutation (refonte « Nette », ADR 0245). */
      todoLead: "Vous avez",
      /** Bandeau des trois chiffres de l'argent, en haut de l'accueil (ADR 0245). */
      money: "Argent",
      // « À faire maintenant » (ADR 0131), comme dans l'application (ADR 0130).
      todoTitle: "À faire maintenant",
      todoCount: (n: number) => (n === 1 ? "1 chose à faire" : `${n} choses à faire`),
      allDone: "Tout est à jour",
      allDoneHint: "Aucune action en attente. Les nouvelles demandes apparaîtront ici.",
      todo: {
        demande: "Nouvelle demande",
        hoursLeft: (h: number) => (h < 1 ? "< 1 h" : `${h} h`),
        hoursLeftLabel: (h: number) =>
          h < 1 ? "moins d'une heure pour répondre" : `${h} heures pour répondre`,
        visite: (time: string) => `Visite à ${time}`,
        demarrage: (time: string) => `Démarrage à ${time}`,
        devis: "Devis à envoyer",
        devisAction: "Préparer",
        documents: "À renouveler",
        urssaf: "Attestation URSSAF ou MSA",
        urssafHint: "Désormais demandée à tous les artisans MENAO.",
        paiements: "Activez vos paiements",
        paiementsHint: "Pour recevoir l'argent de vos chantiers.",
        avis: (n: number) => (n === 1 ? "1 avis à répondre" : `${n} avis à répondre`),
        avisHint: "Une réponse rassure vos futurs clients.",
        respond: "Répondre",
        cadeau: "Votre cadeau de bienvenue",
        cadeauHint: "Offert grâce à votre parrain : t-shirt ou casquette MENAO.",
        choose: "Choisir",
        add: "Ajouter",
        activate: "Activer",
        renew: "Renouveler",
        today: "Aujourd'hui",
      },
      awaitingQuote: "En attente de devis",
      clients: (n: number) => (n <= 1 ? `${n} client` : `${n} clients`),
      revenue: "Encaissé ce mois",
      trend: {
        hausse: (percent: number, month: string) =>
          `+${percent}\u00a0% par rapport à la même période en ${month}`,
        baisse: (percent: number, month: string) =>
          `−${percent}\u00a0% par rapport à la même période en ${month}`,
        stable: (month: string) => `Stable par rapport à la même période en ${month}`,
        nouveau: (amount: string, month: string) =>
          `+${amount} par rapport à la même période en ${month}`,
      },
      responseTime: "Temps de réponse",
      responseDetail: (n: number) =>
        n === 1 ? "Sur 1 demande, 6 derniers mois" : `Moyenne sur ${n} demandes, 6 derniers mois`,
      noResponse: "Pas encore de réponse sur 6 mois",
      upcoming: "À venir",
      openAgenda: "Voir l'agenda",
      noUpcoming: "Aucune visite ni aucun démarrage de chantier à venir.",
      kinds: { visite: "Visite", demarrage: "Démarrage du chantier" },
      latestRequests: "Dernières demandes de devis",
      noRequests: "Aucune nouvelle demande pour le moment.",
      allRequests: "Toutes mes demandes",
      allChantiers: "Tous mes chantiers",
      hiddenProfile: "Votre profil n'est pas encore visible des particuliers.",
      completeFile: "Compléter mon dossier",
      documents: "Mes documents",
    },
    chantiers: {
      title: "Chantiers",
      subtitle: "Vos rendez-vous et vos chantiers en cours.",
      empty:
        "Aucun chantier pour le moment. Fixez un rendez-vous depuis une demande pour créer votre premier chantier.",
      appointmentOn: (day: string, time: string) => `Rendez-vous le ${day} à ${time}`,
      startOn: (day: string, time: string) => `Démarrage le ${day} à ${time}`,
      // Travaux encore prévus : « Fin des travaux à déclarer » attend le dernier jour (F-268).
      worksUntil: (day: string) => `Travaux jusqu'au ${day}`,
      status: {
        demande_envoyee: "Demande reçue",
        rdv_planifie: "Rendez-vous planifié",
        devis_envoye: "Devis envoyé",
        devis_en_revision: "Devis à revoir",
        devis_refuse: "Devis refusé",
        devis_signe: "Devis signé",
        acompte_paye: "Acompte payé",
        planifie: "Chantier planifié",
        en_cours: "Travaux en cours",
        travaux_termines: "Travaux terminés",
        reserves_a_lever: "Réserves à lever",
        receptionne: "Chantier réceptionné",
        cloture: "Chantier clôturé",
        en_litige: "Litige en cours",
        annule: "Chantier annulé",
      },
    },
    agenda: {
      title: "Agenda",
      subtitle:
        "Vos visites, démarrages de chantier, créneaux bloqués et absences, semaine par semaine.",
      // Écran « Agenda » (F-201, ADR 0401) : vues, création en glissant, glisser-déposer, fiche.
      board: {
        views: { jour: "Jour", semaine: "Semaine", mois: "Mois", liste: "Liste" },
        viewsLabel: "Affichage de l'agenda",
        today: "Aujourd'hui",
        previous: "Période précédente",
        next: "Période suivante",
        weekNumber: (n: number) => `Semaine ${n}`,
        summary: (visits: number, chantiers: number) =>
          [
            visits > 0 ? `${visits} RDV` : "",
            chantiers > 0
              ? chantiers === 1
                ? "1 jour de chantier"
                : `${chantiers} jours de chantier`
              : "",
          ]
            .filter(Boolean)
            .join(" · ") || "Rien de prévu",
        daySummary: (visits: number, chantiers: number, proposed: number) =>
          [
            visits > 0 ? `${visits} RDV` : "",
            chantiers > 0 ? "Chantier" : "",
            proposed > 0 ? (proposed === 1 ? "1 proposé" : `${proposed} proposés`) : "",
          ]
            .filter(Boolean)
            .join(" · "),
        firstAt: (time: string) => `Début à ${time}`,
        searchPlaceholder: "Client, ville, chantier…",
        searchLabel: "Chercher dans l'agenda",
        searchEmpty: "Rien ne correspond dans cette période.",
        newItem: "Nouveau",
        miniMonth: "Mois en cours",
        previousMonth: "Mois précédent",
        nextMonth: "Mois suivant",
        show: "Afficher",
        layers: {
          visite: "Visites et devis",
          chantier: "Chantiers",
          secretaire: "Pris par Manon",
          creneau: "Perso et bureau",
          occupe: "Téléphone (occupé)",
          propose: "Créneaux proposés",
        },
        // Couleurs franches et réponse du client au rappel (lot 6, F-333, ADR 0516).
        legendLabel: "Légende des couleurs",
        legend: {
          visite: "Visite",
          chantier: "Chantier",
          secretaire: "Manon",
          creneau: "Perso",
          occupe: "Occupé",
          propose: "Proposé",
        },
        confirmation: {
          confirme: "Confirmé par le client",
          en_attente: "En attente de réponse du client",
          a_decaler: "À décaler : le client ne pourra pas être là",
        },
        confirmationShort: {
          confirme: "Confirmé",
          en_attente: "En attente",
          a_decaler: "À décaler",
        },
        pendingTitle: "En attente du client",
        pendingText: (who: string, n: number) =>
          `${who} n'a pas encore choisi entre vos ${n} créneaux.`,
        pendingSomeone: "Le client",
        pendingOpen: "Voir la demande",
        shortcuts: "Raccourcis clavier",
        shortcutViews: "vues",
        shortcutNew: "nouveau",
        shortcutToday: "aujourd'hui",
        availability: "Mes disponibilités",
        allDay: "Journée",
        workDay: (index: number, count: number) => `J${index}/${count}`,
        daysCount: (n: number) => (n === 1 ? "1 jour" : `${n} jours`),
        workDayLong: (index: number, count: number) => `jour ${index} sur ${count}`,
        absent: "Absent",
        now: "Maintenant",
        freeSlot: "Cliquer ou glisser pour ajouter",
        more: (n: number) => (n === 1 ? "+1 autre" : `+${n} autres`),
        freeDay: "Journée libre",
        monthTitle: (month: string) => `${month} en bref`,
        monthStats: {
          visits: "visites",
          chantiers: "chantiers",
          workDays: "de chantier",
          freeDays: "jours libres",
        },
        fillTitle: "Remplissage par semaine",
        fillWeek: (n: number) => `Sem. ${n}`,
        nextFree: (day: string) => `Prochain jour libre : ${day}`,
        nextFreeText: "Manon et vos créneaux proposés s'en servent en priorité.",
        noFreeDay: "Aucun jour libre dans les 60 prochains jours.",
        listEmpty: "Rien de prévu sur ces 30 jours.",
        hint: {
          create: "Glissez dans la grille, ou appuyez sur N, pour ajouter un rendez-vous.",
          move: "Glissez un rendez-vous pour le déplacer, tirez son bas pour l'allonger.",
        },
        // Saisie rapide et modification.
        editor: {
          titleNew: "Nouveau",
          titleEdit: "Modifier",
          close: "Fermer",
          quickLabel: "Écrivez comme vous parlez",
          quickPlaceholder: "Visite Mme Leroy terrasse 1h30",
          quickHint:
            "Par exemple : « chantier Martin lundi à mercredi 8h », « dentiste jeudi 9h ».",
          types: { visite: "Visite", chantier: "Chantier", creneau: "Perso / bureau" },
          typeLabel: "Type",
          date: "Jour",
          until: "Jusqu'au",
          start: "Début",
          end: "Fin",
          duration: "Durée",
          durations: {
            30: "30 min",
            60: "1 h",
            90: "1 h 30",
            120: "2 h",
            240: "½ journée",
            480: "Journée",
          } as Record<number, string>,
          request: "Demande ou client",
          requestPick: "Choisir la demande ou le client…",
          requestNone:
            "Aucune demande ni client n'attend de visite : choisissez « Perso / bureau ».",
          chantier: "Chantier",
          chantierPick: "Choisir le chantier…",
          chantierNone: "Aucun chantier à planifier pour l'instant.",
          label: "Motif",
          labelPlaceholder: "Retrait Point P, dentiste…",
          place: "Lieu",
          placePlaceholder: "Facultatif",
          repeat: "Chaque semaine",
          repeatUntil: "Jusqu'au",
          notifyChantier: "Prévenir le client (e-mail et notification)",
          notifyVisit: "Le client est prévenu par e-mail et notification.",
          free: "Libre, dans vos horaires",
          days: (n: number) => (n === 1 ? "1 jour de travaux" : `${n} jours de travaux`),
          save: "Enregistrer",
          saving: "Enregistrement…",
          saved: "C'est noté dans votre agenda.",
          errors: {
            time: "Vérifiez le jour et les heures.",
            request: "Choisissez la demande ou le client.",
            chantier: "Choisissez le chantier.",
            until: "La fin doit suivre le premier jour.",
          },
        },
        // Trajets, « En route », vue Équipe (F-203, ADR 0403).
        travel: {
          block: (minutes: number) => `≈ ${minutes} min de route`,
          detail: (minutes: number, fromHome: boolean, depart: string) =>
            `≈ ${minutes} min de route depuis ${fromHome ? "votre point de départ" : "le rendez-vous d'avant"} · partez à ${depart}`,
          day: (minutes: string, depart: string) => `${minutes} de route · départ ${depart}`,
          week: (minutes: string) => `${minutes} de route`,
          estimate: "Temps estimé à vol d'oiseau, pour vous donner l'ordre de grandeur.",
        },
        team: {
          label: "Agenda de qui ?",
          me: "Moi",
          all: "Équipe",
          roles: { patron: "patron", chef: "chef d'équipe", ouvrier: "ouvrier" } as Record<
            string,
            string
          >,
          you: "vous",
        },
        onMyWay: {
          button: "En route",
          title: "Prévenir le client que vous arrivez",
          arrival: "Arrivée dans",
          minutes: (n: number) => `${n} min`,
          estimated: (n: number) => `${n} min (estimé)`,
          send: "Prévenir le client",
          sent: (time: string) => `Le client est prévenu : arrivée vers ${time}.`,
          how: "Par e-mail et notification.",
        },
        // Déplacement d'un rendez-vous client.
        move: {
          titleVisit: (who: string) => `Déplacer la visite${who ? ` ${deMot(who)}` : ""} ?`,
          titleWorkDay: "Déplacer ce jour de travaux ?",
          notify: (who: string) => `Prévenir ${who || "le client"} par e-mail et notification`,
          notifyVisit: (who: string) =>
            `${who || "Le client"} est prévenu par e-mail et notification.`,
          cancel: "Annuler",
          confirm: "Déplacer",
          confirmNotify: "Déplacer et prévenir",
          moved: "Rendez-vous déplacé.",
          undo: "Annuler",
          undone: "Retour à l'horaire d'avant.",
        },
        // Fiche d'un élément.
        panel: {
          close: "Fermer la fiche",
          route: "Itinéraire",
          openChantier: "Ouvrir le chantier",
          openRequest: "Ouvrir la demande",
          write: "Écrire",
          call: "Appeler",
          edit: "Modifier",
          deleteWorkDay: "Retirer ce jour",
          deleteSlot: "Supprimer",
          deleteDay: "Supprimer ce jour",
          deleteSeries: "Supprimer la série",
          deleted: "Retiré de votre agenda.",
          repeats: (until: string) => `Chaque semaine jusqu'au ${until}`,
          proposedText: "Proposé au client : il choisit l'un de vos créneaux.",
          busyText:
            "Pris dans le calendrier de votre téléphone : MENAO n'en connaît pas le détail.",
          startText: "Démarrage des travaux. Planifiez les jours de travaux pour les voir ici.",
          readOnly: "Lecture seule : le patron ou le chef d'équipe modifie l'agenda.",
          // Réponse du client au rappel de la veille et annulation de la visite (F-333).
          confirmationTitle: "Réponse au rappel de la veille",
          confirmationText: {
            confirme: "Le client a confirmé qu'il serait là.",
            en_attente: "Le rappel est parti : le client n'a pas encore répondu.",
            a_decaler:
              "Le client ne pourra pas être là : proposez-lui d'autres créneaux dans la conversation.",
          },
          cancelVisit: "Annuler la visite",
          cancelTitle: "Annuler la visite ?",
          cancelReason: "Motif",
          cancelReasons: {
            empechement: "Empêchement",
            meteo: "Météo",
            client: "Le client a annulé",
            autre: "Autre",
          },
          cancelPropose: "Proposer tout de suite d'autres créneaux",
          cancelNotify: "Le client est prévenu par e-mail et notification.",
          cancelNotifyNone: "Ce client n'est pas sur MENAO : prévenez-le vous-même.",
          cancelConfirm: "Annuler la visite",
          cancelBack: "Garder la visite",
          cancelled: "Visite annulée : le chantier revient en « Rendez-vous à fixer ».",
          proposeSlots: "Proposer d'autres créneaux",
          proposed: "Créneaux envoyés au client.",
        },
      },
      tabs: { agenda: "Agenda", availability: "Mes disponibilités" },
      weekdays: ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"],
      weekdaysShort: ["Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam.", "Dim."],
      weekdayInitials: ["L", "M", "M", "J", "V", "S", "D"],
      tabsLabel: "Rubriques de l'agenda",
      week: (from: string, to: string) => `Du ${from} au ${to}`,
      previousWeek: "Semaine précédente",
      nextWeek: "Semaine suivante",
      // Téléphone (refonte « Nette », ADR 0249) : bande des jours et jour choisi.
      daysLabel: "Jours de la semaine",
      dayLabel: (day: string, n: number) =>
        `${day}, ${n === 0 ? "rien de prévu" : n === 1 ? "1 rendez-vous" : `${n} rendez-vous`}`,
      dayCount: (n: number) => (n === 0 ? "" : n === 1 ? "1 rendez-vous" : `${n} rendez-vous`),
      later: "Plus tard cette semaine",
      free: (ranges: readonly string[]) =>
        `Libre : ${ranges.length > 1 ? `${ranges.slice(0, -1).join(", ")} et ${ranges[ranges.length - 1]}` : (ranges[0] ?? "")}`,
      upcoming: "À venir",
      upcomingEmpty: "Aucune visite ni aucun démarrage à venir.",
      seeChantier: "Voir le chantier",
      calendarTitle: "Calendrier du téléphone",
      calendarText: "Vos rendez-vous MENAO s'y ajoutent tout seuls.",
      calendarCta: "Brancher mon calendrier",
      thisWeek: "Aujourd'hui",
      allDay: "Journée",
      closed: "Fermé",
      kinds: {
        visite: "Visite",
        demarrage: "Démarrage",
        chantier: "Chantier",
        creneau: "Occupé",
        propose: "Proposé au client",
        occupe: "Pris ailleurs",
        absence: "Absent",
      },
      // Détail d'un créneau (ADR 0232) : fenêtre ouverte au clic.
      details: {
        secretaryKind: "RDV client",
        open: (what: string) => `Voir le détail : ${what}`,
        close: "Fermer",
        titles: {
          secretaire: "Rendez-vous pris par votre secrétaire",
          creneau: "Créneau bloqué",
          occupe: "Rendez-vous de votre téléphone",
        } as Record<string, string>,
        when: (day: string, range: string) => `${day} · ${range}`,
        client: "Client",
        phone: "Téléphone",
        city: "Commune",
        reason: "Motif",
        urgent: "Urgent",
        takenAt: (date: string) => `Pris par votre secrétaire ${date}.`,
        label: "Motif",
        noLabel: "Sans motif.",
        phoneBusy:
          "Plage occupée de l'agenda de votre téléphone : elle n'est plus proposée pour vos rendez-vous.",
        call: (phone: string) => `Appeler le ${phone}`,
        messages: "Voir les messages de votre secrétaire",
        release: "Libérer le créneau",
        released: "Créneau libéré.",
      },
      legendLabel: "Légende",
      legend: {
        visite: "Visite chez le client",
        demarrage: "Démarrage de chantier",
        creneau: "Créneau bloqué",
        occupe: "Rendez-vous de votre téléphone",
        absence: "Absence",
        hours: "Vos horaires",
      },
      emptyDay: "Rien de prévu",
      emptyWeek: "Rien de prévu cette semaine.",
      hoursMissing: "Renseignez vos horaires de travail pour les voir dans l'agenda.",
      setHours: "Renseigner mes horaires",
      openChantier: (title: string) => `Ouvrir le chantier « ${title} »`,
      at: (time: string) => `à ${time}`,
      range: (from: string, to: string) => `${from} – ${to}`,
      upcomingAbsence: (period: string) => `Absence prévue ${period}`,
      block: {
        open: "Bloquer un créneau",
        title: "Bloquer un créneau",
        intro:
          "Rendez-vous personnel, chantier hors MENAO… Le créneau s'affiche dans votre agenda et n'est plus proposé pour vos rendez-vous.",
        date: "Date",
        start: "De",
        end: "À",
        label: "Motif",
        labelNote: "(facultatif, visible par vous seul)",
        labelPlaceholder: "Ex. : chantier hors MENAO",
        submit: "Bloquer ce créneau",
        added: "Créneau bloqué.",
        remove: (what: string) => `Libérer le créneau ${what}`,
        removed: "Créneau libéré.",
        errors: {
          invalide: "Choisissez la date et les heures du créneau.",
          ordre: "L'heure de fin doit suivre l'heure de début.",
          passe: "Ce créneau est déjà passé.",
          trop_loin: "Un créneau se bloque au plus un an à l'avance.",
        },
      },
      availability: {
        title: "Mes disponibilités",
        intro:
          "Choisissez quand vous recevez de nouvelles demandes, vos horaires de travail, vos absences, et retrouvez votre agenda MENAO dans celui de votre téléphone.",
        status: {
          title: "Votre statut",
          disponible: {
            title: "Vous recevez de nouvelles demandes",
            text: "Vous apparaissez dans les recherches des particuliers de votre zone.",
          },
          pause: {
            title: "En pause",
            text: "Vous n'apparaissez plus dans les recherches. Vos chantiers en cours et vos rendez-vous ne changent pas.",
          },
          conges: {
            title: (until: string) => `En congés jusqu'au ${until}`,
            text: "Vous n'apparaissez plus dans les recherches pendant votre absence, et vous y réapparaissez de vous-même le lendemain.",
          },
          aPartirDu: {
            title: (date: string) => `Nouveaux chantiers à partir du ${date}`,
            text: "Vous apparaissez dans les recherches avec la mention « Disponible à partir du » et cette date.",
          },
          pauseAction: "Me mettre en pause",
          resumeAction: "Reprendre les demandes",
          paused: "Vous êtes en pause : vous n'apparaissez plus dans les recherches.",
          resumed: "Vous recevez de nouveau des demandes.",
          visibilityHidden:
            "Votre profil n'est pas encore visible : terminez votre dossier pour apparaître dans les recherches.",
        },
        from: {
          title: "Nouveaux chantiers à partir du",
          text: "Carnet bien rempli ? Indiquez quand vous pouvez commencer un nouveau chantier : vous restez visible, avec cette date sur votre profil.",
          choices: {
            maintenant: "Dès maintenant",
            semaine: "Dans 1\u00a0semaine",
            deux_semaines: "Dans 2\u00a0semaines",
            mois: "Dans 1\u00a0mois",
          },
          choiceLabel: (label: string, date: string) => `${label} (${date})`,
          other: "Autre date",
          otherLabel: "Date de disponibilité",
          save: "Enregistrer la date",
          saved: "Date enregistrée.",
          current: (date: string) => `Enregistré : à partir du ${date}`,
          now: "Enregistré : dès maintenant",
          errors: {
            invalide: "Choisissez une date valide.",
            tropLoin: "Choisissez une date dans l'année à venir.",
          },
        },
        hours: {
          title: "Horaires de travail",
          text: "Ils servent à vous proposer des créneaux de rendez-vous libres et s'affichent dans votre agenda. Ils ne sont pas publiés sur votre profil.",
          open: (day: string) => `Ouvert le ${day}`,
          openShort: "Ouvert",
          closed: "Fermé",
          addRange: "Ajouter une plage",
          addRangeTo: (day: string) => `Ajouter une plage le ${day}`,
          removeRange: (day: string, n: number) => `Retirer la plage ${n} du ${day}`,
          from: (day: string, n: number) => `Début de la plage ${n} du ${day}`,
          to: (day: string, n: number) => `Fin de la plage ${n} du ${day}`,
          presetsLabel: "Modèles d'horaires",
          presets: {
            semaine: "Lun – ven, 8\u00a0h – 17\u00a0h\u00a030",
            samedi: "Lun – sam matin",
            continue: "Journée continue",
            vide: "Tout effacer",
          },
          copyMonday: "Appliquer les horaires du lundi au mardi, mercredi, jeudi et vendredi",
          copyMondayShort: "Copier le lundi sur la semaine",
          save: "Enregistrer mes horaires",
          saved: "Horaires enregistrés.",
          unsaved: "Modifications non enregistrées",
          none: "Aucun horaire enregistré : les créneaux proposés suivent les horaires courants, du lundi au vendredi, 8\u00a0h – 12\u00a0h et 13\u00a0h\u00a030 – 17\u00a0h\u00a030.",
          total: (h: number, m: number) =>
            m
              ? `${h}\u00a0h\u00a0${String(m).padStart(2, "0")} par semaine`
              : `${h}\u00a0h par semaine`,
          errors: {
            format: "Vérifiez les heures saisies.",
            ordre: "Chaque plage doit commencer avant de finir.",
            chevauchement: "Les plages d'une même journée ne doivent pas se chevaucher.",
            trop_de_plages: "Trois plages par jour au plus.",
          },
        },
        absences: {
          title: "Congés et absences",
          text: "Pendant une absence, vous n'apparaissez plus dans les recherches et votre profil indique que vous êtes indisponible. Vos chantiers en cours et vos rendez-vous ne changent pas.",
          empty: "Aucune absence prévue.",
          from: "Premier jour",
          to: "Dernier jour",
          label: "Motif",
          labelNote: "(facultatif, visible par vous seul)",
          suggestionsLabel: "Motifs fréquents",
          suggestions: ["Congés", "Formation", "Fermeture annuelle", "Salon professionnel"],
          add: "Ajouter l'absence",
          added: "Absence ajoutée.",
          remove: (period: string) => `Supprimer l'absence ${period}`,
          removed: "Absence supprimée.",
          period: (from: string, to: string) =>
            from === to ? `le ${from}` : `du ${from} au ${to}`,
          days: (n: number) => (n === 1 ? "1\u00a0jour" : `${n}\u00a0jours`),
          ongoing: "En cours",
          errors: {
            invalide: "Choisissez le premier et le dernier jour.",
            ordre: "Le dernier jour doit suivre le premier.",
            passee: "Cette absence est déjà terminée.",
            trop_longue: "Une absence dure un an au plus.",
            trop_loin: "Une absence se déclare au plus un an à l'avance.",
          },
        },
        sync: {
          title: "Synchroniser avec votre agenda",
          text: "Retrouvez vos visites, démarrages, créneaux bloqués et absences MENAO dans Google Agenda, Apple Calendrier ou Outlook, mis à jour automatiquement.",
          create: "Créer mon lien d'abonnement",
          created: "Lien créé : ajoutez-le à votre agenda.",
          link: "Lien d'abonnement",
          copy: "Copier le lien",
          copied: "Lien copié",
          google: "Google Agenda",
          apple: "Apple Calendrier",
          outlook: "Outlook",
          addTo: "Ajouter à :",
          privacy:
            "Ce lien est personnel : il donne accès à votre agenda (titres des chantiers et communes, sans adresse ni nom de client). Ne le partagez pas.",
          delay:
            "Les applications d'agenda relisent l'abonnement d'elles-mêmes, en général toutes les quelques heures.",
          lastRead: (ago: string) => `Dernière lecture par votre agenda : ${ago}.`,
          neverRead: "Pas encore lu par une application d'agenda.",
          renew: "Renouveler le lien",
          renewHint: "L'ancien lien cessera aussitôt de fonctionner.",
          renewed: "Nouveau lien créé : remplacez l'ancien dans votre agenda.",
          disable: "Désactiver l'abonnement",
          disabled: "Abonnement désactivé.",
        },
      },
    },
    // Cartes de visite à donner aux clients, avec le QR code de la fiche (ADR 0161).
    businessCards: {
      title: "Cartes de visite pour vos clients",
      intro:
        "Donnez une carte à chaque client, y compris ceux trouvés hors MENAO : le QR code mène à votre fiche, avec vos réalisations et vos avis vérifiés.",
      printHint:
        "Deux pages : les rectos puis les versos, 10 cartes de 85 × 55 mm par feuille A4. Imprimez en recto-verso (bord long), à 100 %, sans mise à l'échelle.",
      printNoDuplex:
        "Sans recto-verso : imprimez la page 1, remettez la feuille dans l'imprimante, puis imprimez la page 2.",
      print: "Imprimer la planche",
      // Refonte « Nette » (ADR 0253).
      printTitle: "Imprimer",
      screenTitle: "Ou montrez-la à l'écran",
      screenText:
        "Dans l'application, Ma vitrine puis Partager : votre client scanne le QR code avec son téléphone.",
      back: "Partager",
      unavailable: "Vos cartes seront disponibles quand votre fiche sera visible des particuliers.",
      qrAlt: "QR code de votre fiche MENAO",
      scan: "Mes réalisations et mes avis vérifiés",
      // Modèles aux couleurs de MENAO (ADR 0263).
      verified: "Artisan vérifié",
      modelTitle: "Modèle",
      // Modèles du lot 39 (ADR 0299), recto et verso.
      models: {
        signature: {
          label: "Signature",
          text: "Le dégradé bleu nuit de MENAO, le symbole en filigrane.",
        },
        sourire: { label: "Sourire", text: "Le sourire du logo traverse la carte en bleu." },
        bleu: { label: "Bleu vif", text: "Tout en bleu MENAO, votre nom en grand." },
        label: { label: "Label", text: "Crème et quadrillé, le sceau « Artisan vérifié »." },
      },
      faces: { recto: "Recto", verso: "Verso" },
      previewTitle: "Votre carte",
      scanHint: "Scannez pour voir ma fiche MENAO et me demander un devis.",
      seal: "ARTISAN VÉRIFIÉ · MENAO · ARTISAN VÉRIFIÉ · MENAO ·",
    },
    publicProfile: {
      // Adresse publique de la fiche, choix pour Google et badge pour son site (F-61, ADR 0144).
      web: {
        title: "Votre fiche sur internet",
        lead: "Votre fiche a sa propre adresse : partagez-la, mettez-la sur vos devis, vos réseaux ou votre site.",
        hidden:
          "Votre fiche aura son adresse publique dès que vous serez visible des particuliers (dossier validé, abonnement et paiements actifs).",
        link: "Adresse de votre fiche",
        open: "Ouvrir ma fiche",
        google: "Afficher ma fiche dans Google",
        googleHint:
          "Recommandé : les particuliers qui cherchent un artisan près de chez eux vous trouvent plus facilement. Votre fiche ne montre jamais votre téléphone, votre e-mail ni votre adresse.",
        googleOff:
          "Votre fiche reste accessible par son adresse, mais Google ne la propose plus. Le retrait peut prendre quelques semaines.",
        save: "Enregistrer",
        saved: "Choix enregistré.",
        badgeTitle: "Badge pour votre site",
        badgeShow: "Voir le code",
        badgeLead:
          "Collez ce code sur votre site : le badge renvoie vers votre fiche et se met à jour tout seul.",
        badgeVerified:
          "Il affiche « Assuré et vérifié par MENAO » tant que vos documents sont à jour.",
        badgeNeutral:
          "Il affichera « Assuré et vérifié par MENAO » dès que votre décennale, votre RC Pro et votre attestation URSSAF seront vérifiées et à jour.",
        badgePreview: "Aperçu du badge",
        badgeCode: "Code du badge",
        copy: "Copier",
        copied: "Copié",
      },
      title: "Ma fiche",
      previewTitle: "Aperçu de votre fiche",
      previewVisible:
        "Voici votre fiche telle que la voient les particuliers depuis leurs résultats de recherche.",
      previewHidden:
        "Votre fiche n'est pas encore visible des particuliers. Voici comment elle apparaîtra.",
      previewPaused:
        "Vous êtes en pause : votre fiche n'apparaît plus dans les recherches. Voici comment elle s'affichera à votre retour.",
      previewConges:
        "Vous êtes en congés : votre fiche n'apparaît plus dans les recherches pendant votre absence.",
      completeFile: "Terminer mon dossier",
      manageAvailability: "Mes disponibilités",
      editLabel: "Modifier",
      edit: {
        profil: "Photo, présentation et réalisations",
        metiers: "Métiers, spécialités et certifications",
        zone: "Zone d'intervention",
      },
      ctaHint: "Le bouton que voient les particuliers pour vous envoyer leur demande.",
      tipsTitle: "Pour une fiche plus convaincante",
      tips: {
        assure_verifie: {
          text: "Obtenez le badge «\u00a0Assuré et vérifié\u00a0» : décennale (si vos métiers y sont soumis), RC Pro et attestation URSSAF validées et à jour.",
          action: "Voir mes documents",
        },
        photo_profil: {
          text: "Ajoutez une photo de vous ou votre logo : les particuliers choisissent plus volontiers un visage.",
          action: "Ajouter ma photo",
        },
        realisations: {
          text: "Montrez au moins 3\u00a0photos de chantiers réalisés.",
          action: "Ajouter des photos",
        },
        presentation: {
          text: "Développez votre présentation (300\u00a0caractères ou plus) : spécialités, expérience, secteur.",
          action: "Compléter ma présentation",
        },
        specialites: {
          text: "Indiquez vos spécialités : elles s'affichent sur votre fiche et dans les résultats.",
          action: "Choisir mes spécialités",
        },
        certifications: {
          text: "Ajoutez vos certifications (RGE, Qualibat…) : elles rassurent et apparaissent dans «\u00a0Garanties\u00a0».",
          action: "Ajouter une certification",
        },
      },
      tipsDone:
        "Votre fiche est complète : photo, réalisations, présentation, spécialités et certifications.",
      unavailable: "Votre fiche n'est pas disponible pour le moment.",
      // Refonte « Nette », lot 5 (ADR 0250) : chiffres clés, liste à cocher, cadre d'aperçu.
      figuresLabel: "Chiffres de votre fiche",
      completion: "Fiche complétée",
      completionShort: "complétée",
      completionHint: (n: number) =>
        n === 0
          ? "rien à ajouter"
          : n === 1
            ? "1 étape pour la compléter"
            : `${n} étapes pour la compléter`,
      rating: "Note de vos clients",
      ratingShort: "note",
      ratingHint: (n: number) => (n <= 1 ? `${n} avis vérifié` : `${n} avis vérifiés`),
      noRating: "avec votre premier avis",
      responseTime: "Temps de réponse",
      responseShort: "temps de réponse",
      responseHint: "sur les 6 derniers mois",
      noResponse: "pas encore assez de réponses",
      tipsLead: (n: number) =>
        n === 0
          ? "Tout y est : votre fiche est prête à convaincre."
          : n === 1
            ? "Encore 1 étape pour une fiche plus convaincante."
            : `Encore ${n} étapes pour une fiche plus convaincante.`,
      tipLabels: {
        assure_verifie: "Assuré et vérifié",
        photo_profil: "Photo de profil",
        realisations: "Photos de chantiers",
        presentation: "Présentation",
        specialites: "Métiers et certifications",
        certifications: "Certifications",
      },
      tipDone: "Fait",
      previewStrip: "Aperçu : votre fiche telle que la voient les particuliers",
      // Lot 103 (F-247, ADR 0445) : la fiche en grand, modifiable sur l'aperçu, et le Score MENAO.
      board: {
        completion: "Fiche complète",
        score: "Score MENAO",
        scoreValue: (n: number) => `${n} / 100`,
        scoreHint: "votre place dans les résultats",
        noScore: "calculé dès votre fiche en ligne",
        view: "Voir ma fiche",
        share: "Partager ma fiche",
        shared: "Lien copié",
        bannerAdd: "Ajouter des réalisations",
        presentationEdit: "Modifier",
        presentationShort: (n: number) =>
          `Présentation trop courte : ${n} caractère${n > 1 ? "s" : ""} sur 300 conseillés`,
        presentationEmpty:
          "Pas encore de présentation : quelques lignes sur vous, vos spécialités et votre secteur.",
        photos: (n: number) => `Réalisations · ${n} photo${n > 1 ? "s" : ""}`,
        addPhotos: "Ajouter",
        reviewsLine: (n: number) => `${n} avis vérifié${n > 1 ? "s" : ""}`,
        stepsLeft: (n: number) =>
          n === 0 ? "Fiche complète" : n === 1 ? "Encore 1 étape" : `Encore ${n} étapes`,
        stepsLead: "Une fiche complète reçoit plus de demandes",
        scoreHow: "Comment est-il calculé ?",
      },
    },
    reviews: {
      title: "Mes avis",
      subtitle:
        "Les avis de vos clients après la réception de leur chantier, et leur note moyenne.",
      scoreTitle: "La note de vos clients",
      scoreEmpty: "Votre note apparaîtra avec votre premier avis publié.",
      toAnswer: (n: number) =>
        n === 0
          ? "Vous avez répondu à tous vos avis."
          : n === 1
            ? "1\u00a0avis attend votre réponse."
            : `${n}\u00a0avis attendent votre réponse.`,
      howTitle: "Comment ça marche",
      how: [
        "Votre client est invité à donner son avis une fois le chantier clôturé, puis relancé une seule fois 3\u00a0jours plus tard.",
        "Chaque avis porte sur un vrai chantier réceptionné sur MENAO : il est marqué «\u00a0Avis vérifié\u00a0».",
        "Vous pouvez répondre publiquement à chaque avis, une seule fois.",
        "Un avis contraire aux règles peut être signalé à l'équipe MENAO. Un avis n'est jamais masqué au seul motif qu'il est négatif.",
      ],
      empty:
        "Aucun avis pour le moment. Vos clients pourront vous noter après la réception de leur chantier.",
      listTitle: "Tous vos avis",
      publishedOn: (date: string) => `Publié le ${date}`,
      chantier: (title: string) => `Chantier « ${title} »`,
      noReply: "Sans réponse",
      hidden: "Masqué",
      seePublic: "Voir ma fiche publique",
      // Refonte « Nette », lot 5 (ADR 0250).
      figuresLabel: "Chiffres de vos avis",
      global: "Note globale",
      globalShort: "note globale",
      globalHint: "moyenne des avis publiés",
      globalEmpty: "dès votre premier avis",
      count: "Avis vérifiés",
      countShort: "avis vérifiés",
      countHint: "sur de vrais chantiers MENAO",
      unanswered: "Sans réponse",
      unansweredShort: "sans réponse",
      unansweredHint: (n: number) =>
        n === 0 ? "vous avez répondu à tout" : "répondre montre votre sérieux",
      filtersLabel: "Filtrer les avis",
      filterAll: "Tous",
      filterUnanswered: "Sans réponse",
      noneUnanswered: "Aucun avis n'attend votre réponse.",
      filterLow: "4 étoiles ou moins",
      noneLow: "Aucun avis à 4 étoiles ou moins.",
      // Lot 103 (F-247, ADR 0445) : avis en cartes, chantier en vignette, critères en barres.
      received: "Chantier réceptionné",
      short: {
        quality: "Qualité",
        delays: "Délais",
        communication: "Communication",
        cleanliness: "Propreté",
      } as Record<string, string>,
      valueForMoney: (value: string) => `Qualité/prix : ${value}`,
    },
    appointment: {
      // Photos de la visite, visibles du client (F-270, ADR 0466).
      visitPhotos: "Photos de la visite",
      visitPhotosHint: "Votre client les retrouve dans le suivi de son projet.",
      visitPhotoAlt: (n: number) => `Photo de la visite ${n}`,
      addVisitPhotos: "Ajouter des photos de la visite",
      visitPhotosAdded: (n: number) =>
        n <= 1 ? "Photo de la visite ajoutée." : `${n} photos de la visite ajoutées.`,
      visitPhotosLimit: "30 photos au plus pour la visite.",
      // Visite encore à venir après l'envoi du devis (F-270) : l'artisan peut l'annuler.
      cancelVisit: "Annuler la visite",
      cancelVisitTitle: "Annuler la visite ?",
      cancelVisitText: "Votre client est prévenu par e-mail. Votre devis reste valable.",
      cancelVisitConfirm: "Oui, annuler la visite",
      cancelVisitKeep: "Garder la visite",
      visitCancelled: "Visite annulée.",
      // Accepter en un toucher (ADR 0222) : créneaux proposés au client, qui en choisit un.
      propose: (n: number) => `Proposer ${n} créneaux`,
      proposeTitle: (name: string | null) =>
        name ? `Proposer des créneaux à ${name}` : "Proposer des créneaux à votre client",
      proposeHint:
        "Votre client choisit l'un de ces créneaux : le rendez-vous est fixé aussitôt, et vos coordonnées sont échangées.",
      proposeLegend: "Vos créneaux libres",
      proposeCount: (n: number) =>
        n < 2 ? "Choisissez 2 ou 3 créneaux." : `${n} créneaux seront proposés.`,
      proposeSubmit: "Proposer ces créneaux",
      proposeSent: "Créneaux envoyés : votre client va choisir.",
      proposeErrors: {
        nombre: "Choisissez 2 ou 3 créneaux différents.",
        passe: "Proposez des créneaux à venir, au moins une heure plus tard.",
        trop_loin: "Les créneaux doivent être dans les 6 prochains mois.",
      },
      proposedTitle: "Créneaux proposés",
      proposedWaiting: (name: string | null) =>
        name ? `En attente du choix ${deMot(name)}.` : "En attente du choix de votre client.",
      proposeOther: "Proposer d'autres créneaux",
      title: "Informations du rendez-vous",
      // Titre de l'onglet du navigateur : la même page sert au rendez-vous puis au chantier.
      pageTitle: "Fiche du chantier",
      back: "Mes chantiers",
      client: "Client",
      place: "Lieu du rendez-vous",
      reminder: "Rappel du chantier",
      reschedule: "Modifier",
      rescheduleTitle: "Modifier le rendez-vous",
      rescheduleSubmit: "Enregistrer la nouvelle date",
      rescheduled: "Rendez-vous modifié.",
      fixTitle: (name: string | null) =>
        name ? `Fixer un rendez-vous avec ${name}` : "Fixer un rendez-vous",
      date: "Date du rendez-vous",
      time: "Heure d'arrivée estimée",
      fixSubmit: "Envoyer le rendez-vous",
      fixHint: "Le client voit la date dans son espace et vos coordonnées lui sont communiquées.",
      notes: "Notes privées",
      addNotes: "Ajouter des notes",
      editNotes: "Modifier mes notes",
      notesHint: "Visibles par vous seul : code d'accès, matériel à prévoir…",
      saveNotes: "Enregistrer les notes",
      notesSaved: "Notes enregistrées.",
      cancel: "Annuler le chantier",
      cancelTitle: "Annuler le chantier",
      cancelIntro:
        "Le client sera informé de l'annulation et pourra contacter un autre artisan. Cette action est définitive.",
      // Motif de l'annulation (ADR 0145) : pour l'équipe, jamais montré au client.
      cancelCauseLegend: "Pourquoi annulez-vous ?",
      cancelCauses: {
        client_injoignable: "Je n'arrive pas à joindre le client",
        client_absent: "Le client n'était pas là au rendez-vous",
        fausse_demande: "La demande n'est pas sérieuse",
        autre: "Autre raison",
      } as Record<"client_injoignable" | "client_absent" | "fausse_demande" | "autre", string>,
      cancelCauseHint:
        "Votre réponse reste entre vous et l'équipe MENAO : le client ne la voit pas.",
      cancelReason: "Message pour le client",
      cancelReasonNote: "(facultatif)",
      cancelConfirm: "Annuler le chantier",
      cancelled: (date: string) => `Chantier annulé le ${date}.`,
      addToCalendar: "Ajouter à mon agenda",
      backToForm: "Retour",
      suggestions: "Créneaux libres",
      suggestionsHint: "D'après vos horaires et votre agenda.",
      suggestion: (day: string, time: string) =>
        `${day.charAt(0).toUpperCase()}${day.slice(1)} à ${time}`,
      warnings: {
        absence: "Vous êtes absent ce jour-là.",
        hors_horaires: "En dehors de vos horaires de travail.",
        conflit: (what: string) => `Déjà prévu à ce moment : ${what}.`,
      },
      errors: {
        passe: "Choisissez une date et une heure à venir.",
        trop_loin: "Le rendez-vous doit avoir lieu dans les 6 prochains mois.",
      },
    },
    followUp: {
      confirmTitle: "Confirmer la date de démarrage",
      confirm: "Confirmer la date de démarrage",
      edit: "Modifier",
      editTitle: "Modifier la date de démarrage",
      editSubmit: "Enregistrer la nouvelle date",
      saved: "Date de démarrage enregistrée : votre client est informé.",
      startDate: "Date de démarrage",
      startTime: "Heure de démarrage",
      quoteStart: (day: string) => `Date de début prévue au devis : ${day}.`,
      confirmedTitle: "Date de démarrage des travaux confirmée",
      confirmed: (day: string, time: string, client: string) =>
        `Vous avez confirmé le début des travaux le ${day} à ${time}. Une notification a bien été envoyée à ${client}.`,
      dashboard: "Retourner à mon tableau de bord",
      errors: {
        passe: "Choisissez une date et une heure à venir.",
        trop_loin: "Le démarrage doit avoir lieu dans les 12 prochains mois.",
      },
      addPhoto: "Ajouter une photo",
      addPhotos: "Ajouter des photos",
      photosHint: "JPEG ou PNG, 10 photos à la fois, 10 Mo au plus par photo.",
      uploading: (done: number, total: number) => `Envoi des photos : ${done} sur ${total}…`,
      photosAdded: (n: number) =>
        n <= 1
          ? "Photo ajoutée au suivi du chantier."
          : `${n} photos ajoutées au suivi du chantier.`,
      photoErrors: {
        tooMany: "Ajoutez 10 photos au plus à la fois.",
        tooLarge: (name: string) => `« ${name} » dépasse 10 Mo.`,
        failed: (n: number) =>
          n <= 1
            ? "Une photo n'a pas pu être ajoutée. Réessayez."
            : `${n} photos n'ont pas pu être ajoutées. Réessayez.`,
        limit: "Ce chantier a atteint 100 photos.",
        rate_limited: "Trop de photos envoyées en peu de temps : réessayez dans un moment.",
      },
      // Fil du suivi, visible par le client : distinct de la conversation (lot A, ADR 0446).
      addMessage: "Donner des nouvelles du chantier",
      messageLabel: "Nouvelles pour votre client",
      messageSubmit: "Publier dans le suivi",
      messageCancel: "Annuler",
      messageSent: "Publié dans le suivi du chantier.",
      finish: "Déclarer le chantier terminé",
      finishTitle: "Ce chantier est-il terminé ?",
      finishClose: "Fermer",
      finishIntro: (client: string) =>
        `En déclarant ce chantier comme terminé, ${client} recevra une notification l'invitant à réceptionner les travaux.`,
      finishImportant: "Information importante :",
      finishReminder:
        "Avant de déclarer le chantier comme terminé, assurez-vous d'avoir ajouté des photos du chantier une fois terminé.",
      // Refonte « Nette » (ADR 0255) : ce qui suit la fin du chantier.
      finishNext: (client: string) => [
        `${client} réceptionne les travaux et signe le procès-verbal.`,
        "Des réserves peuvent être émises : vous les levez ensuite.",
        "Le solde est réglé, puis la facture de solde est émise.",
      ],
      finished: "Chantier déclaré terminé.",
      awaitingReception: (client: string) =>
        `En attente de la réception des travaux par ${client} (signature du procès-verbal).`,
      reservesTitle: (client: string) => `Réserves émises par ${client}`,
      // Photos des réserves du client, avant la signature du PV (F-270, ADR 0466).
      reservePhotos: "Photos des réserves",
      reservePhotoAlt: (n: number) => `Photo des réserves ${n}`,
      reservesNext:
        "Intervenez pour lever ces réserves : votre client confirmera ensuite leur levée, puis réglera le solde.",
      received: (client: string, date: string, balance: string) =>
        `Réception validée par ${client} le ${date}. Prochaine étape : le paiement du solde (${balance}).`,
      signalLift: "Signaler la levée des réserves",
      liftTitle: "Les réserves sont-elles levées ?",
      liftText: (client: string) =>
        `Nous invitons ${client} à vérifier les reprises, puis à confirmer la levée des réserves. Pensez à ajouter des photos des reprises dans le suivi du chantier.`,
      liftMessage: "Message pour votre client",
      liftMessageNote: "(facultatif)",
      liftSubmit: "Signaler la levée",
      liftSignaled: (client: string, date: string) =>
        `Levée signalée le ${date} : en attente de la confirmation ${deMot(client)}.`,
      liftSent: "Levée des réserves signalée à votre client.",
      closed: (date: string, amount: string) =>
        `Chantier clôturé le ${date} : solde ${deMot(amount)} reçu, facture de solde émise.`,
      reviewTitle: (client: string) => `Avis ${deMot(client)}`,
      reviewPending: (client: string) =>
        `${client} a été invité à donner son avis sur votre intervention. Il sera publié sur votre fiche MENAO.`,
      reviewHidden: (reason: string) => `Avis masqué par l'équipe MENAO : ${reason}`,
      replyLabel: "Votre réponse publique",
      replyHint: "Une seule réponse possible, visible sur votre fiche MENAO sous l'avis.",
      replySubmit: "Publier ma réponse",
      replyPlaceholder: (name: string) => `Répondre à ${name}, une seule fois, en public…`,
      replySent: "Réponse publiée sur votre fiche.",
      yourReply: "Votre réponse",
      yourClientFallback: "votre client",
    },
    // « Mes réglages de devis » (F-235, ADR 0433), maquette du lot 94.
    quoteSettings: {
      title: "Mes réglages de devis",
      back: "Argent",
      link: "Mes réglages de devis",
      autoTitle: "Préparer un brouillon dès que j'accepte une demande",
      autoText:
        "Demandes reçues et demandes directes de vos clients. Inclus dans Premium et Ultimate.",
      autoLocked: "Compris dans les formules Premium et Ultimate.",
      plans: "Voir les formules",
      autoSaved: (on: boolean) =>
        on ? "Brouillon automatique activé." : "Brouillon automatique coupé.",
      orderTitle: "Les prix utilisés, dans cet ordre",
      order: [
        {
          title: "Votre bibliothèque d'ouvrages",
          chip: "Bibliothèque",
        },
        {
          title: "Vos anciens devis",
          text: "Le dernier prix que vous avez donné, sur 12 mois",
          chip: "Anciens devis",
        },
        {
          title: "La bibliothèque MENAO, chiffrée avec vos réglages",
          text: "Temps de pose × votre prix de l'heure, fournitures × votre coefficient",
          chip: "Bibliothèque MENAO",
        },
        {
          title: "Sinon : « À chiffrer », à 0 €",
          text: "MENAO n'invente jamais un prix",
          chip: "À chiffrer",
        },
      ],
      works: (n: number) =>
        n > 1 ? `${n} ouvrages` : n === 1 ? "1 ouvrage" : "Aucun ouvrage pour l'instant",
      libraryLink: "Bibliothèque",
      linesTitle: "Ajouté à chaque brouillon",
      linesText: "Les lignes que vous mettez sur tous vos devis.",
      lineDesignation: "Désignation",
      linePrice: "Prix HT",
      lineActive: (designation: string) => `Ajouter « ${designation} » à chaque brouillon`,
      lineRemove: (designation: string) => `Retirer « ${designation} »`,
      addLine: "Ajouter une ligne",
      saveLines: "Enregistrer les lignes",
      linesSaved: "Lignes enregistrées.",
      linesInvalid: "Vérifiez les lignes : désignation et prix.",
      max: "Dix lignes au plus.",
      // Lot 95 (F-236, ADR 0434) : trois onglets et la présentation du devis.
      tabsLabel: "Rubriques des réglages de devis",
      tabs: {
        brouillon: "Brouillon automatique",
        chiffrage: "Chiffrage",
        presentation: "Présentation",
      },
      presentation: {
        title: "Présentation du devis",
        intro: "Ce que vos clients lisent sur chaque devis. Toutes les formules.",
        vatTitle: "TVA proposée sur vos devis",
        vatOptions: [
          {
            bp: 1000,
            title: "Rénovation d'un logement",
            text: "Amélioration, aménagement et entretien d'un logement achevé depuis plus de 2 ans.",
          },
          {
            bp: 550,
            title: "Rénovation énergétique",
            text: "Isolation, chauffage performant… dans un logement de plus de 2 ans.",
          },
          {
            bp: 2000,
            title: "Taux normal",
            text: "Construction neuve, logement de moins de 2 ans, locaux professionnels.",
          },
        ],
        vatNone: "Pas de taux proposé",
        vatNoneText: "Chaque ligne garde le taux de votre bibliothèque.",
        vatHint:
          "Le taux de départ de chaque nouveau devis et du brouillon préparé par MENAO. Vous le changez pour un devis ou pour une ligne.",
        vatExempt: "Votre entreprise ne facture pas la TVA.",
        vatExemptText: "Vos devis portent la mention « TVA non applicable, art. 293 B du CGI ».",
        vatExemptSource: "D'après vos informations d'entreprise.",
        vatExemptLink: "Modifier dans Mon entreprise",
        validityTitle: "Validité de vos devis",
        validityHint:
          "Écrite sur le devis : « Valable jusqu'au … ». Passé cette date, le client ne peut plus signer. Vous pouvez la changer à l'envoi.",
        scheduleTitle: "Échéancier de paiement",
        scheduleSource: "Réglé dans Argent › Réglages › Échéancier",
        scheduleLink: "Modifier",
        noteTitle: "Note en bas de vos devis",
        optional: "Facultatif",
        noteLabel: "Note en bas de vos devis",
        noteHint: "Vos conditions habituelles : garanties, accès au chantier, fournitures.",
        noteCount: (n: number, max: number) => `${n} / ${max}`,
        footer: "S'applique aux prochains devis, pas à ceux déjà envoyés.",
        save: "Enregistrer",
        saving: "Enregistrement…",
        saved: "Présentation enregistrée.",
        previewTitle: "Aperçu de votre devis",
        previewHint: "Mis à jour pendant que vous réglez. Exemple avec un devis fictif.",
        previewLabel: "Exemple de devis avec vos réglages",
        sampleCompany: "Votre entreprise",
      },
      // Lot 116 (F-307, ADR 0499) : trois blocs sur une page, aperçu fidèle, modèles de document.
      sampleCompany: "Votre entreprise",
      lead: "Vos prix, vos conditions et l'allure de vos devis. Pour les prochains devis.",
      status: { saving: "Enregistrement…", saved: "Enregistré", error: "Non enregistré" },
      footer:
        "Chaque changement est enregistré tout de suite. Il vaut pour les prochains devis, pas pour ceux déjà envoyés.",
      backToList: "Réglages de devis",
      blocks: {
        prix: "Mes prix",
        conditions: "Mes conditions",
        document: "Mon document",
      },
      summary: {
        hour: (price: string) => `${price} de l'heure`,
        hourMissing: "Prix de l'heure à régler",
        coef: (coef: string) => `fournitures × ${coef}`,
        auto: (on: boolean) =>
          on ? "brouillon automatique activé" : "brouillon automatique coupé",
        vat: (rate: string) => `TVA ${rate}`,
        vatNone: "TVA selon la ligne",
        vatExempt: "Sans TVA",
        validity: (label: string) => `valable ${label}`,
        reminder: (days: number) =>
          days > 0 ? `relance après ${days} jour${days > 1 ? "s" : ""}` : "sans relance",
        logo: (has: boolean) => (has ? "logo de Mon entreprise" : "sans logo"),
        retention: (percent: number | null) =>
          percent === null ? "caution bancaire" : `retenue ${percent} %`,
      },
      prices: {
        hourPrice: "Prix de l'heure",
        hourPriceHint: "Hors taxes. Chiffre la main-d'œuvre de vos ouvrages.",
        perHour: "€ / h",
        coef: "Coefficient des fournitures",
        coefHint: "Prix d'achat × coefficient = prix de vente (1,30 par exemple).",
        more: "Plus d'options : coût de l'heure et alerte de marge",
        hourCost: "Coût de l'heure",
        hourCostHint: "Salaire chargé, ou la rémunération que vous visez.",
        alert: "Alerte de marge",
        alertHint: "En %. Facultatif : sans seuil, pas d'alerte.",
      },
      conditions: {
        vatTitle: "TVA proposée",
        vatChoices: [
          { bp: 1000, rate: "10 %", hint: "Rénovation" },
          { bp: 550, rate: "5,5 %", hint: "Énergie" },
          { bp: 2000, rate: "20 %", hint: "Neuf, pro" },
          { bp: null, rate: "Aucun", hint: "Selon la ligne" },
        ],
        vatHint: "Le taux de départ de chaque devis. Vous le changez pour un devis ou une ligne.",
        validityTitle: "Validité",
        validityAside: "« Valable jusqu'au… » sur le devis",
        validityShort: (days: number) =>
          days === 60 ? "2 mois" : days === 90 ? "3 mois" : `${days} j`,
        scheduleTitle: "Échéancier de paiement",
        scheduleAside: (total: string) => `Exemple sur un devis ${deMot(total)} TTC`,
        presetsLabel: "Échéanciers tout faits",
        presets: [
          { deposit: 30, start: 0, label: "30 / 70" },
          { deposit: 30, start: 40, label: "30 / 40 / 30" },
          { deposit: 50, start: 0, label: "50 / 50" },
          { deposit: 0, start: 0, label: "Sans acompte" },
        ],
        custom: "Sur mesure",
        rows: {
          signature: { title: "À la signature", hint: "Payé en ligne dès que le client signe" },
          demarrage: { title: "Au démarrage", hint: "Demandé le jour où le chantier commence" },
          reception: { title: "À la réception", hint: "Le reste, calculé" },
        },
        remindersTitle: "Relances",
        remindersAside: "Par e-mail, au nom de votre entreprise",
        reminderAfter: "Relancer le client s'il n'a pas signé, après",
        reminderDays: (days: number) => `${days} j`,
        reminderDaysLabel: (days: number) => `${days} jour${days > 1 ? "s" : ""}`,
        beforeEnd: "Et 3 jours avant la fin de validité",
        more: "Plus d'options : texte de la relance, retenue de garantie",
        message: "Votre mot, ajouté aux relances",
        messageHint: "Facultatif, 500 caractères au plus.",
        // F-308 : retenue de garantie proposée sur chaque nouveau devis.
        retentionTitle: "Retenue de garantie par défaut",
        retentionHint:
          "Proposée sur chaque nouveau devis ; vous pouvez la changer devis par devis.",
        retentionChoices: { none: "Aucune", retenue: "Retenue", caution: "Caution bancaire" },
        retentionChoiceLabel: "Retenue de garantie par défaut",
        retentionPercent: "Taux de la retenue",
        retentionPercentLabel: (percent: number) => `${percent} %`,
        retentionPercentMax: "5 % au plus, pris sur les situations et le solde.",
        retentionCaution: "Rien n'est retenu, la caution est citée sur le devis.",
      },
      document: {
        templateTitle: "Modèle",
        templates: {
          classique: { name: "Classique", hint: "Sobre, sur fond blanc" },
          moderne: { name: "Moderne", hint: "Bandeau de couleur, tableau marqué" },
          compact: { name: "Compact", hint: "Plus de lignes par page, colonnes détaillées" },
        },
        templateHint:
          "Seul l'habillage change : les mentions, l'ordre et les montants sont les mêmes.",
        colorTitle: "Couleur",
        colorAside: "Six teintes lisibles à l'impression",
        colors: {
          bleu: "Bleu MENAO",
          marine: "Marine",
          sapin: "Vert sapin",
          terracotta: "Terracotta",
          anthracite: "Anthracite",
          bordeaux: "Bordeaux",
        },
        logoTitle: "Logo",
        logoName: "Logo de l'entreprise",
        logoHint: "Le même sur vos devis, factures et avenants",
        logoNone: "Aucun logo pour l'instant",
        logoChange: "Changer",
        logoAdd: "Ajouter",
        noteTitle: "Note en bas de vos devis",
        noteAside: (n: number, max: number) => `Facultatif · ${n} / ${max}`,
        noteHint: "Vos conditions habituelles : garanties, accès au chantier, fournitures.",
      },
      preview: {
        title: "Votre devis",
        enlarge: "Agrandir",
        pdf: "PDF",
        caption: (pages: number) => `Page 1 sur ${pages} · le vrai PDF, réduit. Exemple fictif.`,
        loading: "Préparation de l'aperçu…",
        pageLabel: (n: number, total: number) => `Devis d'exemple, page ${n} sur ${total}`,
        modalTitle: (template: string, color: string) =>
          `Exemple de devis · ${template} · ${color}`,
        mobileTitle: "Votre devis, tel quel",
        mobileLead: "Le vrai PDF avec vos réglages",
        open: "Voir l'aperçu",
        zoom: "100 %",
        download: "Télécharger l'exemple",
        close: "Fermer l'aperçu",
        pinch: (pages: number) => `Pincez pour agrandir · page 1 sur ${pages}`,
        templatesLabel: "Modèle du document",
        filename: "exemple-devis.pdf",
      },
    },
    // Brouillon de devis prêt dès l'acceptation (F-235, ADR 0433), maquette du lot 94.
    quoteDraft: {
      checksTitle: "À vérifier pendant la visite",
      checksHint: "Ce que la demande ne dit pas et qui change le prix. Repris dans le brouillon.",
      readyTitle: "Votre devis est prêt à relire",
      readyChip: "Brouillon",
      readyIntro: (seconds: number | null, photos: number) =>
        [
          seconds ? `Préparé en ${seconds} seconde${seconds > 1 ? "s" : ""}` : "Préparé",
          photos > 0
            ? ` à partir de la demande, ${photos > 1 ? `des ${photos} photos` : "de la photo"} et de vos prix.`
            : " à partir de la demande et de vos prix.",
        ].join(""),
      groups: (lines: number, groups: string[]) =>
        `${lines} ligne${lines > 1 ? "s" : ""}${
          groups.length > 1
            ? ` en ${groups.length} parties : ${groups.map((g) => g.toLowerCase()).join(", ")}`
            : ""
        }`,
      priced: (n: number) =>
        n > 1 ? `${n} lignes chiffrées avec vos prix` : `${n} ligne chiffrée avec vos prix`,
      pricedHint: "Votre bibliothèque, vos anciens devis et vos réglages",
      pricedMenao: (n: number) =>
        `${n} ligne${n > 1 ? "s" : ""} chiffrée${n > 1 ? "s" : ""} avec la bibliothèque MENAO et vos réglages`,
      toPrice: (n: number) =>
        n > 1
          ? `${n} lignes à chiffrer : pas de prix chez vous pour elles`
          : "1 ligne à chiffrer : pas de prix chez vous pour elle",
      toPriceNew: (n: number) =>
        n > 1
          ? `${n} lignes à chiffrer : pas encore de prix chez vous`
          : "1 ligne à chiffrer : pas encore de prix chez vous",
      estimated: (n: number) =>
        n > 1
          ? `${n} quantités estimées d'après la demande, à mesurer sur place`
          : "1 quantité estimée d'après la demande, à mesurer sur place",
      hourPrice:
        "Indiquez votre prix de l'heure (2 minutes) : MENAO chiffrera plus de lignes, sur vos prochains brouillons et si vous préparez celui-ci à nouveau.",
      hourPriceLink: "Mes réglages de devis",
      total: "Total provisoire",
      totalHt: (amount: string) => `${amount} HT`,
      review: "Relire le brouillon",
      hide: "Masquer le brouillon",
      manon: "Compléter avec Manon",
      empty: "Devis vide",
      nothingSent: (client: string) =>
        `Rien n'est envoyé à ${client} : vous relisez, ajustez, puis envoyez.`,
      afterVisit: "Vous l'ouvrirez dans l'éditeur dès que la visite est fixée.",
      preparingTitle: "Votre devis se prépare",
      preparingSteps: [
        "Demande et photos lues",
        "Lignes posées d'après la demande",
        "Recherche de vos prix…",
      ],
      preparingHint:
        "Environ 30 secondes. Vous pouvez fermer cette page : une notification vous prévient.",
      failedTitle: "Le brouillon n'a pas pu être préparé",
      failed: {
        trop_court: "La demande est trop courte pour en tirer des lignes. Rien n'est perdu.",
        vide: "Aucune ligne n'a pu être tirée de la demande. Rien n'est perdu.",
        indisponible: "La préparation a échoué. Rien n'est perdu.",
      } as Record<string, string>,
      retry: "Réessayer",
      idleTitle: "Préparer le devis",
      idleText: "MENAO pose les lignes d'après la demande et les chiffre avec vos prix.",
      prepare: "Préparer le brouillon",
      lockedText: "Dictez-le en 2 minutes : MENAO pose les lignes, vous mettez les prix.",
      dictate: "Dicter mon devis",
      createEmpty: "Créer un devis vide",
      lockedUpsell: "Avec Premium, ce devis serait déjà prêt, chiffré avec vos prix.",
      plans: "Voir les formules",
      // Éditeur du devis.
      banner: (client: string) =>
        `Brouillon préparé par MENAO d'après la demande ${deMot(client)} et vos prix. Chaque ligne reste « À vérifier » jusqu'à ce que vous la relisiez.`,
      bannerChip: "Brouillon préparé par MENAO",
      clear: "Tout effacer",
      clearConfirm: "Effacer toutes les lignes du brouillon ?",
      pending: (n: number) =>
        n > 1
          ? `MENAO a préparé ${n} lignes d'après la demande, avec vos prix.`
          : "MENAO a préparé 1 ligne d'après la demande, avec vos prix.",
      pendingAdd: "Ajouter au devis",
      pendingDiscard: "Écarter",
      sources: {
        bibliotheque: "Votre bibliothèque",
        devis: "Vos anciens devis",
        menao: "Bibliothèque MENAO",
        reglages: "Vos réglages",
        a_chiffrer: "À chiffrer",
      } as Record<string, string>,
      estimatedShort: "estimée",
      originTitle: (position: number, designation: string) =>
        `D'où vient la ligne ${position} ${designation}`,
      originShow: "D'où vient la ligne",
      originRequest: (extract: string) => `La demande : « ${extract} »`,
      originQuantity: (quantity: string, note: string | null) =>
        `Quantité estimée : ${quantity}.${note ? ` ${note.trim().replace(/\.$/, "")}.` : ""} À mesurer pendant la visite.`,
      originPrice: {
        bibliotheque: (ref: string, price: string) =>
          `Prix : votre ouvrage « ${ref} », ${price}, dans votre bibliothèque.`,
        devis: (ref: string, price: string) =>
          `Prix : le dernier que vous avez donné pour « ${ref} », ${price}, dans vos anciens devis.`,
        menao: (ref: string, price: string) =>
          `Prix : l'ouvrage MENAO « ${ref} », ${price}, chiffré avec votre prix de l'heure et votre coefficient.`,
        reglages: (_ref: string, price: string) =>
          `Prix : ${price}, ligne ajoutée à chaque brouillon dans vos réglages de devis.`,
      },
      originNoPrice: "Prix : MENAO ne le connaît pas. Indiquez le vôtre, ou retirez la ligne.",
      pricePer: (price: string, unit: string) => `${price} ${unit}`,
      perUnit: {
        u: "l'unité",
        h: "l'heure",
        jour: "le jour",
        m: "le mètre",
        ml: "le mètre linéaire",
        m2: "le m²",
        m3: "le m³",
        kg: "le kilo",
        l: "le litre",
        forfait: "le forfait",
      } as Record<string, string>,
      edit: "Modifier",
      blocked: (n: number) =>
        n > 1
          ? `${n} lignes à 0 €. Chiffrez-les ou retirez-les : l'envoi reste bloqué tant qu'une ligne est à 0 €.`
          : "1 ligne à 0 €. Chiffrez-la ou retirez-la : l'envoi reste bloqué tant qu'une ligne est à 0 €.",
      // F-265 (point 37) : ce que veut dire « À vérifier », et tout valider d'un coup.
      reviewHint: (n: number) =>
        `${n > 1 ? `${n} lignes « À vérifier » : relisez-les` : "1 ligne « À vérifier » : relisez-la"}, puis validez. « À vérifier » ne bloque pas l'envoi, seule une ligne à 0 € le bloque.`,
      validateAll: "Tout valider",
      groupFallback: "Divers",
    },
    quote: {
      title: "Envoyer un devis",
      // Retenue de garantie du devis (lot 114, F-299).
      retention: {
        title: "Retenue de garantie",
        hint: "Le client garde une part jusqu'à un an après la réception",
        toggle: "Retenue de garantie sur ce devis",
        onInvoices: "Retenue sur les factures",
        onInvoicesHint: "Prise sur les situations et le solde, jamais sur les acomptes",
        percent: "Taux de la retenue",
        percentMax: "5 % au plus",
        caution: "Remplacée par une caution bancaire",
        cautionHint: "Rien n'est retenu, la caution est citée sur le devis",
        amount: "Retenue sur ce devis",
        release: "Libérable",
        releaseWhen: "un an après la réception",
        invalid: "Retenue de garantie : de 1 à 5 %.",
      },
      // Bibliothèque d'ouvrages et marge dans le devis (ADR 0294) : pour l'artisan seul.
      library: {
        heading: "Votre bibliothèque",
        detailed: "détaillé",
        suppliesSuffix: "(fournitures)",
        laborSuffix: "(main d'œuvre)",
        marginTitle: "Votre marge",
        private: "Vous seul",
        counted: (counted: number, total: number) =>
          `Calculée sur ${counted} ligne${counted > 1 ? "s" : ""} sur ${total}.`,
        none: "Ajoutez des ouvrages de votre bibliothèque pour voir votre marge.",
        loss: "Vendu à perte",
        lineMargin: (rate: string) => `Marge ${rate}`,
        threshold: (rate: string) => `Votre seuil : ${rate}`,
        below: (rate: string, threshold: string) =>
          `Ce devis vous laisse ${rate} de marge, sous votre seuil ${deMot(threshold)}. L'envoi reste possible : vous décidez.`,
        // Maquette du lot 36 : jauge, lignes sans coût, recherche, fenêtre avant l'envoi.
        withoutCost: (n: number) => (n > 1 ? `${n} lignes sans coût.` : "1 ligne sans coût."),
        addCost: "Ajouter leur coût",
        cost: "Votre coût unitaire (€)",
        gaugeLabel: (max: string) => `Votre marge sur l'échelle de 0 à ${max}`,
        gaugeThreshold: (rate: string) => `votre seuil : ${rate}`,
        confirmTitle: (client: string) => `Envoyer le devis à ${client}`,
        confirmTotal: "Total TTC",
        confirmClient: "votre client",
        belowTitle: (rate: string, threshold: string) =>
          `Ce devis vous laisse ${rate} de marge, sous votre seuil ${deMot(threshold)}.`,
        belowText: "L'envoi reste possible : vous décidez.",
        review: "Revoir les prix",
        sendAnyway: "Envoyer quand même",
        privacy: "Le client ne voit ni vos coûts ni votre marge.",
      },
      back: "Rendez-vous",
      statusDraft: "Brouillon",
      statusDirty: "Modifications apportées",
      statusSaved: "Enregistré et à jour",
      save: "Enregistrer",
      generate: "Générer le devis",
      generating: "Génération du devis…",
      saving: "Enregistrement…",
      lines: "Lignes du devis",
      lineCount: (n: number) => (n <= 1 ? `${n} ligne` : `${n} lignes`),
      addManual: "Ajouter manuellement",
      // Saisie rapide (F-377) : les mots de l'application.
      nextLine: "Ligne suivante",
      details: "Plus de détails",
      duplicate: "Dupliquer",
      duplicateLine: (designation: string) => `Dupliquer « ${designation} »`,
      duplicated: "Ligne dupliquée.",
      validateLine: (designation: string) => `Valider « ${designation} »`,
      priceOf: (designation: string) => `Prix unitaire HT de « ${designation} »`,
      removeConfirm: "Supprimer",
      undo: "Annuler",
      lineAmount: (quantity: string, price: string) => `${quantity} × ${price} HT`,
      ht: "HT",
      // Mes articles : la liste où piocher, les plus utilisés d'abord.
      articles: {
        back: "Retour au devis",
        search: "Rechercher l'article",
        inQuotes: (n: number) => `Dans ${n} de vos devis`,
        empty: "Aucun article pour l'instant. Ils arrivent avec vos devis.",
        add: (designation: string) => `Ajouter « ${designation} »`,
        remove: (designation: string) => `Retirer « ${designation} »`,
        quantity: (designation: string) => `Quantité de « ${designation} »`,
        submit: (n: number) => (n > 1 ? `Ajouter ${n} articles au devis` : "Ajouter au devis"),
        added: (n: number) => (n > 1 ? `${n} lignes ajoutées.` : "1 ligne ajoutée."),
      },
      addLine: "Ajout d'une ligne",
      editLine: "Modification de la ligne",
      lineType: "Type de ligne",
      types: { materiel: "Matériel", main_oeuvre: "Main d'œuvre", autre: "Autre" },
      designation: "Désignation",
      noResult: "Aucun article de vos devis ne correspond.",
      description: "Description",
      optional: "(optionnel)",
      quantity: "Quantité",
      unit: "Unité",
      units: {
        u: "Unités (u)",
        h: "Heures (h)",
        jour: "Jours",
        m: "Mètres (m)",
        ml: "Mètres linéaires (ml)",
        m2: "Mètres carrés (m²)",
        m3: "Mètres cubes (m³)",
        kg: "Kilogrammes (kg)",
        l: "Litres (l)",
        forfait: "Forfait",
      },
      unitsShort: {
        u: "u",
        h: "h",
        jour: "j",
        m: "m",
        ml: "ml",
        m2: "m²",
        m3: "m³",
        kg: "kg",
        l: "l",
        forfait: "forfait",
      },
      unitPrice: "Prix unitaire HT",
      hourlyRate: "Taux horaire HT",
      price: "Prix HT",
      totalHt: "Total HT",
      vat: "TVA",
      totalTtc: "Total TTC",
      ttc: "TTC",
      none: "-- €",
      vatExempt: "TVA non applicable, art. 293 B du CGI",
      vatHint:
        "Taux réduits (5,5 % et 10 %) : travaux dans un logement achevé depuis plus de 2 ans, sous conditions.",
      validate: "Valider la ligne",
      cancelLine: "Annuler",
      edit: (designation: string) => `Modifier « ${designation} »`,
      remove: (designation: string) => `Supprimer « ${designation} »`,
      removed: (designation: string) => `Ligne supprimée : ${designation}`,
      saved: "Devis enregistré.",
      create: "Créer un devis",
      resume: "Reprendre le devis",
      toReview: "À vérifier",
      tabs: {
        label: "Étapes de l'envoi du devis",
        preview: "Aperçu du devis",
        send: "Envoi du devis",
      },
      next: "Suivant",
      // « TVA du devis » en tête de l'éditeur (F-236, lot 95).
      // Éditeur élite (lot 111, F-284) : parties, options, remise, note, modèles, oublis.
      elite: {
        savedAgo: "Enregistré",
        autosaving: "Enregistrement…",
        autosaveError: "Pas encore enregistré",
        undo: "Annuler",
        undoLabel: "Annuler la dernière modification",
        addSection: "Ajouter une partie",
        addOption: "Ajouter une option",
        sectionShort: "Partie",
        optionShort: "Option",
        sectionName: "Nom de la partie",
        sectionPlaceholder: "Préparation, Salle de bains…",
        sectionCreate: "Créer la partie",
        sectionRename: (name: string) => `Renommer la partie ${name}`,
        sectionAddLine: (name: string) => `Ajouter une ligne dans ${name}`,
        sectionSubtotal: (name: string) => `Sous-total ${name}`,
        noSection: "Sans partie",
        section: "Partie",
        sectionHint:
          "Les lignes qui se suivent avec le même nom forment une partie, avec son sous-total.",
        option: "Ligne en option",
        optionHint: "Montrée au client, hors du total.",
        optionBadge: "Option",
        unitOther: "Autre unité",
        unitLabel: "Unité affichée",
        unitLabelPlaceholder: "le lot, la pièce…",
        unitList: "Revenir à la liste",
        moveUp: (d: string) => `Monter ${d}`,
        moveDown: (d: string) => `Descendre ${d}`,
        drag: (d: string) => `Glisser pour déplacer ${d}`,
        arrange: "Ranger",
        arrangeDone: "Terminé",
        moved: (d: string, position: number) => `${d} déplacée en position ${position}.`,
        discount: "Remise commerciale",
        discountAdd: "Ajouter une remise",
        discountRemove: "Retirer la remise",
        discountPercent: "En %",
        discountAmount: "En €",
        discountInvalid: "Remise invalide.",
        discountLine: (percent: string | null) =>
          percent ? `Remise commerciale (${percent} %)` : "Remise commerciale",
        linesTotal: "Total des lignes HT",
        withOptions: "Si les options sont prises",
        note: "Note du devis",
        noteAdd: "Ajouter une note à ce devis",
        noteHint: "Imprimée sur ce devis seulement, avant la note de vos réglages.",
        templates: "Modèles et anciens devis",
        templatesHint: "Repartir d'un modèle ou d'un devis déjà envoyé",
        templatesTitle: "Repartir d'un modèle ou d'un devis",
        templatesBack: "Retour au devis",
        templatesLoading: "Chargement…",
        myTemplates: "Mes modèles",
        noTemplate: "Aucun modèle pour l'instant.",
        pastQuotes: "Mes derniers devis envoyés",
        noPastQuote: "Aucun devis envoyé pour l'instant.",
        reuse: "Ajouter ses lignes",
        reused: (n: number) =>
          n > 1
            ? `${n} lignes ajoutées au devis, à relire.`
            : "1 ligne ajoutée au devis, à relire.",
        saveTemplate: "Enregistrer ce devis comme modèle",
        templateName: "Nom du modèle",
        templateSave: "Enregistrer le modèle",
        templateSaved: "Modèle enregistré.",
        templateEmpty: "Ajoutez au moins une ligne avant d'enregistrer un modèle.",
        templateDelete: (name: string) => `Supprimer le modèle ${name}`,
        templateDeleteConfirm: (name: string) => `Supprimer le modèle « ${name} » ?`,
        templateLines: (n: number) => (n > 1 ? `${n} lignes` : "1 ligne"),
        forgotten: "Oublis possibles",
        forgottenHint: "Comparé à vos devis qui ressemblent à celui-ci",
        forgottenCount: (count: number, of: number) =>
          `Dans ${count} de vos ${of} devis semblables`,
        forgottenAdd: "Ajouter",
        forgottenAdded: (d: string) => `${d} ajoutée, à relire.`,
      },
      quoteVat: {
        title: "TVA du devis",
        hint: "Change toutes les lignes d'un coup. Les lignes à un autre taux le gardent.",
        changed: (n: number, rate: string) =>
          n > 1 ? `${n} lignes passées à ${rate}.` : `1 ligne passée à ${rate}.`,
        kept: (n: number) => (n > 1 ? `${n} lignes gardent leur taux.` : "1 ligne garde son taux."),
        lineOther: "Taux changé pour cette ligne",
      },
      send: {
        title: "Envoi du devis",
        scheduleTitle: "Échéancier de paiement",
        defaultSchedule: "Mon échéancier par défaut",
        customSchedule: "Échéancier personnalisé",
        customHint: "Acompte, démarrage et solde, pour ce devis",
        deposit: "Acompte à la signature (%)",
        // Lot 40 (F-146) : trois tranches, barre et montants en direct.
        customRows: {
          // F-265 (P2-24) : la légende suit la part saisie (montant de la tranche, ou « 0 % »).
          signature: {
            title: "Acompte à la signature",
            hint: (percent: number, amount: string | null) =>
              percent > 0
                ? amount
                  ? `Soit ${amount}`
                  : "À la signature"
                : "0\u00a0% : sans acompte",
          },
          demarrage: {
            title: "Au démarrage des travaux",
            hint: (percent: number, amount: string | null) =>
              percent > 0 ? (amount ? `Soit ${amount}` : "Au démarrage") : "0\u00a0% : aucun",
          },
          reception: {
            title: "Solde à la réception",
            hint: (_percent: number, amount: string | null) =>
              amount ? `Calculé, soit ${amount}` : "Calculé",
          },
        },
        defaultsLink: "Régler mon échéancier par défaut",
        short: (percent: number, trigger: "signature" | "demarrage" | "reception") =>
          `${percent} % ${trigger === "signature" ? "à la signature" : trigger === "demarrage" ? "au démarrage" : "à la réception"}`,
        // F-308 : retenue de garantie du devis, annoncée à part (la réception est nette).
        retentionLine: (percent: number) => `Retenue de garantie ${percent} %`,
        retentionWhen: "Un an après la réception",
        retentionCaution: "Retenue de garantie remplacée par une caution bancaire.",
        tranche: (
          percent: number,
          trigger: "signature" | "demarrage" | "reception",
          amount: string | null,
        ) =>
          `${percent} % ${trigger === "signature" ? "à la signature du devis" : trigger === "demarrage" ? "au démarrage des travaux" : "à la réception du chantier"}${amount ? `, soit ${amount}` : ""}`,
        saveDefault: "En faire mon échéancier par défaut",
        datesTitle: "Dates des travaux",
        startDate: "Date de début prévisionnelle",
        duration: "Durée estimée (en jours)",
        datesHint:
          "Indiquées sur le devis. Vous confirmerez la date de démarrage après le paiement de l'acompte (dès la signature pour un devis sans acompte).",
        // Lot 95 (F-236) : la validité se change pour un devis, à l'envoi.
        validityTitle: "Validité du devis",
        validityLabel: (days: number) =>
          days === 60 ? "2 mois" : days === 90 ? "3 mois" : `${days} jours`,
        validUntil: (day: string) => `Valable jusqu'au ${day}`,
        validityFromSettings: (label: string) => `${label}, comme dans vos réglages`,
        validityChosen: (label: string) => `${label} à compter de l'envoi`,
        validityCustom: "Date choisie pour ce devis",
        validityOther: "Autre date…",
        validityDate: "Fin de validité",
        validityHint:
          "Si le devis n'est pas signé, MENAO relance votre client 3 jours avant la fin de la validité.",
        attachTitle: "Ce devis sera rattaché au chantier suivant",
        client: "Client",
        clientNotice:
          "Le client recevra une notification et pourra consulter le devis dans son espace personnel.",
        // Client du carnet (F-285, ADR 0480).
        clientLinkNotice:
          "Votre client reçoit le devis par e-mail avec un lien personnel : il le lit, le signe ou demande une modification, sans créer de compte.",
        clientLinkNoEmail:
          "Pas d'e-mail dans sa fiche : après l'envoi, copiez le lien du devis depuis la fiche du chantier pour le lui envoyer par SMS ou WhatsApp.",
        chantier: "Rappel du chantier",
        insuranceMissing:
          "Votre assurance décennale est incomplète ou expirée : elle doit figurer sur le devis.",
        insuranceLink: "Mettre à jour mes documents",
        submit: "Envoyer le devis",
        sending: "Envoi du devis…",
        footer: "Retrouvez tous vos devis dans l'onglet « Devis ».",
        chooseSchedule: "Choisissez l'échéancier de paiement pour envoyer le devis.",
      },
      sent: {
        title: "Devis envoyé",
        summary: (numero: string, amount: string) => `N° ${numero} · ${amount} TTC`,
        sentOn: (day: string, until: string) => `Envoyé le ${day}, valable jusqu'au ${until}`,
        waiting: "En attente de la réponse du client.",
        // Lot 95 (F-236) : après la date de validité.
        expiredTitle: "Devis expiré",
        expiredOn: (day: string) => `Expiré le ${day}`,
        expiredText:
          "Le devis n'a pas été signé à temps : votre client ne peut plus le signer. Renvoyez le même devis avec une nouvelle date, ou revoyez vos prix avant.",
        renew: "Renvoyer avec une nouvelle date",
        review: "Revoir le devis",
        renewing: "Préparation…",
        revision: "Le client demande une modification :",
        edit: "Modifier le devis",
        refused: (reason: string) => `Le client a refusé le devis : ${reason}.`,
        signed: (date: string) => `Le client a signé le devis le ${date}.`,
        depositPaid: (amount: string, date: string) => `Acompte ${deMot(amount)} payé le ${date}.`,
        depositInvoice: (numero: string) => `Facture d'acompte ${numero} (PDF)`,
        depositInProgress: "Paiement de l'acompte en cours (virement ou prélèvement en attente).",
        depositWaiting: "En attente du paiement de l'acompte par le client.",
        viewSigned: "Voir le devis signé",
        viewPdf: "Voir le PDF",
        newTab: "(nouvel onglet)",
      },
      refusalReasons: {
        trop_cher: "prix trop élevé",
        autre_artisan: "un autre artisan a été choisi",
        projet_reporte: "projet reporté",
        autre: "autre raison",
      },
      preview: {
        title: "Aperçu du devis",
        back: "Lignes du devis",
        ready: "Votre devis est prêt !",
        check: (firstName: string | null) =>
          firstName
            ? `Vérifiez une dernière fois votre devis avant de l'envoyer à ${firstName}.`
            : "Vérifiez une dernière fois votre devis avant de l'envoyer.",
        miniature: "Miniature du devis",
        viewPdf: "Voir le PDF",
        newTab: "(nouvel onglet)",
        savedNote: "Votre devis est enregistré dans l'onglet « Devis ».",
        toSend: "Continuer vers l'envoi",
        recap: {
          client: "Client",
          lines: "Lignes",
          totalHt: "Total HT",
          totalTtc: "Total TTC",
        },
      },
      dictation: {
        open: "Dictée intelligente",
        title: "Dictez votre devis",
        example:
          "Dites par exemple : « 4 prises de courant Legrand Céliane à 22,50 euros et 3 heures de pose à 55 euros de l'heure ».",
        transcriptLabel: "Texte de la dictée",
        placeholder: "Ce que vous dicterez s'affichera ici…",
        record: "Dicter",
        resume: "Reprendre la dictée",
        pause: "Mettre en pause",
        discard: "Effacer la dictée",
        timer: (seconds: number, max: number) =>
          `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} / ${Math.floor(max / 60)}:${String(max % 60).padStart(2, "0")}`,
        recording: "Enregistrement…",
        transcribing: "Transcription…",
        save: "Sauvegarder cet enregistrement",
        saveHint:
          "Vous pourrez générer les lignes plus tard à partir d'un enregistrement sauvegardé.",
        saved: "Enregistrement sauvegardé.",
        generate: "Générer les lignes",
        generating: "Génération des lignes…",
        // Attente racontée, mots de l'application (ADR 0194).
        steps: [
          "Je lis votre description…",
          "Je découpe le travail en lignes…",
          "Je repère les quantités et les unités…",
          "Je mets le devis en forme…",
        ],
        generated: (n: number) =>
          n <= 1 ? "1 ligne ajoutée : vérifiez-la." : `${n} lignes ajoutées : vérifiez-les.`,
        // F-265 : la dictée peut modifier une ligne du devis au lieu d'en ajouter une.
        applied: (added: number, updated: number, toPrice: number) =>
          [
            added > 0 ? (added > 1 ? `${added} lignes ajoutées` : "1 ligne ajoutée") : "",
            updated > 0 ? (updated > 1 ? `${updated} lignes modifiées` : "1 ligne modifiée") : "",
          ]
            .filter(Boolean)
            .join(", ") + (toPrice > 0 ? `. ${toPrice} prix à compléter.` : "."),
        back: "Retour",
        denied:
          "Le micro n'est pas autorisé. Autorisez-le dans les réglages de votre navigateur pour dicter.",
        unsupported: "La dictée n'est pas disponible sur ce navigateur.",
        failed: "La transcription a échoué. Réessayez ou écrivez le texte.",
        limit: "Dictée limitée à 2 minutes.",
        rateLimited: "Trop de dictées en peu de temps. Réessayez dans une heure.",
        quiet:
          "On ne vous entend pas : rapprochez-vous du micro ou vérifiez qu'il n'est pas coupé.",
        silent:
          "Aucun son capté : vérifiez que votre micro n'est pas coupé et qu'il est bien choisi dans votre navigateur, puis réessayez.",
        empty:
          "Aucune ligne n'a pu être tirée de la dictée. Citez les fournitures, les quantités et les prix.",
        unavailable: "La génération des lignes a échoué. Réessayez dans un instant.",
        // Dictée multilingue (F-292, ADR 0485) : langue, vérification avant d'appliquer.
        language: {
          label: "Langue de la dictée",
          auto: "Automatique",
          hint: "Parlez dans votre langue : le devis reste en français.",
          saveFailed: "La langue n'a pas pu être enregistrée. Réessayez.",
          names: {
            fr: "Français",
            pt: "Português",
            es: "Español",
            it: "Italiano",
            en: "English",
            de: "Deutsch",
            nl: "Nederlands",
          } as Record<string, string>,
          // Langue reconnue par le modèle (code ISO), en français.
          detected: {
            fr: "français",
            pt: "portugais",
            es: "espagnol",
            it: "italien",
            en: "anglais",
            de: "allemand",
            nl: "néerlandais",
            ro: "roumain",
            pl: "polonais",
            tr: "turc",
            ar: "arabe",
          } as Record<string, string>,
        },
        review: {
          title: (n: number) => (n <= 1 ? "1 changement proposé" : `${n} changements proposés`),
          said: (language: string | null) =>
            language ? `Ce que vous avez dit · ${language}` : "Ce que vous avez dit",
          understood: "Compris en français",
          added: "Nouveau",
          updated: "Modifié",
          removed: "Retiré",
          libraryPrice: "Prix de vos ouvrages",
          quotePrice: "Prix de vos devis",
          toPrice: "Prix à compléter",
          keepPrice: "Prix gardé",
          pick: (designation: string) => `Garder : ${designation}`,
          redo: "Redicter",
          apply: (n: number) => (n <= 1 ? "Appliquer au devis" : `Appliquer ${n} changements`),
          none: "Cochez au moins un changement.",
        },
        removedNotice: (n: number) => (n > 1 ? `${n} lignes retirées.` : "1 ligne retirée."),
      },
      // Devis en conversation avec Manon (F-85, ADR 0234).
      // Reprise d'un DPGF chiffré (F-138, ADR 0289).
      fromTender: {
        label: "Reprendre un DPGF",
        hint: "Les postes chiffrés d'un appel d'offres arrivent en lignes de devis, à relire.",
        select: "Appel d'offres",
        add: "Reprendre les postes",
        added: (count: number, skipped: number, truncated: number) =>
          [
            `${count} poste${count > 1 ? "s" : ""} repris du DPGF : relisez-les puis enregistrez le devis.`,
            skipped > 0
              ? `${skipped} poste${skipped > 1 ? "s" : ""} sans quantité ou sans prix laissé${skipped > 1 ? "s" : ""} de côté.`
              : "",
            truncated > 0 ? `${truncated} au-delà de la limite de 200 lignes.` : "",
          ]
            .filter(Boolean)
            .join(" "),
        none: "Aucun poste chiffré dans ce DPGF.",
      },
      conversation: {
        start: "Dicter avec Manon",
        hint: "elle vous pose les questions",
        live: "Manon vous écoute : les lignes s'ajoutent pendant l'appel",
        speaking: "Manon parle…",
        updated: (n: number) =>
          n <= 1
            ? "Manon a proposé 1 ligne : vérifiez-la."
            : `Manon a proposé ${n} lignes : vérifiez-les.`,
        draft: (n: number) =>
          n <= 1
            ? "Lors de votre dernier appel, Manon a préparé 1 ligne."
            : `Lors de votre dernier appel, Manon a préparé ${n} lignes.`,
        draftAdd: "Ajouter au devis",
        draftDiscard: "Écarter",
        errors: {
          non_inclus: "Le devis avec Manon est inclus dans les formules Premium et Ultimate.",
          minutes_epuisees:
            "Vos minutes de voix du mois sont épuisées : vous pouvez en recharger dans « Ma formule ».",
          invalid: "Ce chantier n'attend plus de devis.",
          unavailable: "Manon n'est pas disponible pour le moment. Réessayez dans un instant.",
          generic: "L'appel n'a pas pu démarrer. Réessayez dans un instant.",
        } as Record<string, string>,
        // Page intégrée à l'application (ADR 0235) : aucun achat évoqué (CLAUDE.md règle 10).
        outsideApp: "Ouvrez cette page depuis l'application MENAO.",
        appMinutes: "Vos minutes de voix du mois sont épuisées.",
      },
      list: {
        title: "Devis",
        subtitle: "Suivez vos devis MENAO.",
        toSend: "Devis à envoyer",
        sent: "Devis envoyés",
        emptyToSend: "Vous n'avez aucun devis à envoyer.",
        emptySent: "Vous n'avez encore envoyé aucun devis.",
        visit: (day: string, time: string) => `Visite le ${day} à ${time}`,
        updated: (date: string) => `Modifié le ${date}`,
        sentOn: (day: string, time: string) => `Envoyé le ${day} à ${time}`,
        version: (n: number) => `Version ${n}`,
        statuses: {
          brouillon: "Brouillon",
          envoye: "Envoyé",
          signe: "Signé",
          refuse: "Refusé",
          revision_demandee: "Modification demandée",
          renouvellement_devis: "Nouvelle version du devis",
          remplace: "Remplacé par une nouvelle version",
        },
        sentNotice: (client: string | null) =>
          client ? `Votre devis a bien été envoyé à ${client}.` : "Votre devis a bien été envoyé.",
        // Liste en lignes (ADR 0189).
        filtersLabel: "Filtrer les devis",
        filterToSend: "À envoyer",
        filterSent: "Envoyés",
        replaced: "Remplacé",
        open: (title: string) => `Ouvrir le devis ${title}`,
      },
    },
    invoices: {
      title: "Factures",
      subtitle:
        "Factures émises en votre nom à chaque paiement reçu, numérotées sans interruption.",
      link: "Mes factures",
      empty:
        "Aucune facture pour le moment : elles sont émises à chaque paiement reçu, ou en facture libre.",
      export: "Exporter pour le comptable (CSV)",
      kinds: {
        acompte: "Acompte",
        demarrage: "Acompte au démarrage",
        acompte_avenant: "Acompte",
        solde: "Solde",
        libre: "Facture libre",
        situation: "Situation",
        avoir: "Avoir",
      },
      toPay: "À régler",
      dueBy: (date: string) => `à régler avant le ${date}`,
      // F-308 : situation ou solde avec retenue de garantie (la facture garde son TTC).
      // Déclaration des ventes aux particuliers (lot 121, F-315) : mention discrète sous la facture.
      ereporting: {
        declaree: "Déclarée",
        transmise: "Transmise",
        a_transmettre: "À transmettre",
        correction: "En correction",
        pro: "Client pro",
      },
      // Facture électronique d'un client pro (lot 122, F-317) : état de l'envoi, et le message du
      // client pour un refus ou un litige.
      einvoiceSend: {
        states: {
          a_envoyer: "Facture électronique à envoyer",
          sans_plateforme: "Copie PDF · client sans plateforme",
          en_correction: "Facture électronique en correction",
          deposee: "Déposée · en route",
          recue: "Reçue par le client",
          prise_en_charge: "Prise en charge par le client",
          approuvee: "Approuvée par le client",
          litige: "En litige",
          suspendue: "Suspendue par le client",
          refusee: "Refusée par le client",
          rejetee: "Rejetée par la plateforme",
          encaissee: "Encaissée · signalée",
        } as Record<string, string>,
        withNote: (label: string, note: string) => `${label} : « ${note} »`,
        correct: "Corriger et renvoyer",
        correctReason: (note: string | null) =>
          note ? `Facture refusée par le client : ${note}` : "Facture refusée par le client",
        correctNotice:
          "L'avoir annule la facture refusée. Émettez ensuite la facture corrigée : elle partira toute seule au client.",
      },
      netOfRetention: (net: string, retention: string) =>
        `net à payer ${net} · retenue ${retention}`,
      credited: "annulée par avoir",
      partlyCredited: (amount: string) => `avoir de ${amount}`,
      creditOf: (numero: string) => `sur ${numero}`,
      rowMenu: (numero: string) => `Actions de la facture ${numero}`,
      viewPdf: "Voir le PDF",
      settle: "J'ai reçu le règlement",
      line: (kind: string, date: string, client: string | null) =>
        [kind, date, client].filter(Boolean).join(" · "),
      view: (numero: string) => `Voir la facture ${numero} (PDF)`,
      csv: {
        filename: "factures-menao.csv",
        headers: [
          "Numéro",
          "Date",
          "Type",
          "Client",
          "Chantier",
          "Devis",
          "Total HT",
          "TVA",
          "Total TTC",
          "Encaissée le",
          "Mode d'encaissement",
          // Lot 112 F2 : avenants de la facture, en dernière colonne.
          "Avenant",
          // Lot 114 : retenue de garantie de la facture, après.
          "Retenue de garantie",
        ],
        // Une facture n'est émise qu'au paiement en ligne de la tranche (F-267).
        paymentMode: "Paiement en ligne (Stripe)",
      },
    },
    // Listes de l'espace pro (ADR 0189) : menu « … » des actions secondaires.
    lists: {
      more: "Plus d'actions",
      add: "Ajouter",
      search: "Rechercher",
    },
    // Envoi au comptable (F-63, ADR 0187) : factures et dépenses de la période, par un lien sécurisé.
    // Suivi de l'argent, agent comptable avancé (F-87, ADR 0237).
    /** « Mes paiements » (F-146, maquette lot 40) : échéancier par défaut de l'artisan. */
    payments: {
      title: "Mon échéancier de paiement",
      metaTitle: "Mon échéancier de paiement — MENAO",
      scheduleTitle: "Mon échéancier par défaut",
      scheduleHint: "Proposé à chaque devis, modifiable devis par devis",
      templatesLabel: "Modèles d'échéancier",
      templates: [
        { deposit: 30, start: 0, label: "30 / 70", hint: "Acompte et solde" },
        { deposit: 30, start: 40, label: "30 / 40 / 30", hint: "Avec le démarrage" },
        { deposit: 0, start: 0, label: "0 / 100", hint: "Sans acompte" },
        { deposit: 50, start: 0, label: "50 / 50", hint: "Moitié-moitié" },
      ],
      rows: {
        signature: {
          title: "Acompte à la signature",
          hint: "Payé en ligne dès que le client signe. 0\u00a0% : sans acompte.",
        },
        demarrage: {
          title: "Au démarrage des travaux",
          hint: "Demandé au client le jour où le chantier commence. 0\u00a0% : aucun.",
        },
        reception: {
          title: "Solde à la réception",
          hint: "Le reste, calculé : payé à la fin des travaux, après la réception.",
        },
      },
      percentLabel: (title: string) => `${title}, en pourcentage`,
      total: "Total : 100 %. Le solde est toujours calculé.",
      save: "Enregistrer",
      saving: "Enregistrement…",
      saved: "Échéancier par défaut enregistré.",
      exampleTotalCents: 480_000,
      exampleTitle: (total: string) => `Sur un devis ${deMot(total)} TTC`,
      exampleLines: {
        signature: "À la signature",
        demarrage: "Au démarrage",
        reception: "À la réception",
      },
      exampleNote:
        "Chaque paiement a sa facture, et le client reçoit un rappel le jour où il est dû.",
      tipTitle: "Bon à savoir",
      tip: "Avec un paiement au démarrage, vos chantiers longs sont mieux financés. Sans acompte, le client signe plus facilement les petits travaux : la date se fixe dès la signature.",
    },
    moneyOverview: {
      title: "Suivi",
      monthTitle: (month: string) => `${month.charAt(0).toUpperCase()}${month.slice(1)} en bref`,
      ttc: "Montants TTC, tirés de votre espace : ils ne remplacent pas votre comptabilité.",
      collected: "Encaissé",
      signed: "Devis signés",
      signedCount: (n: number) => `${n} devis`,
      open: "À encaisser",
      openCount: (n: number) => (n <= 1 ? `${n} paiement` : `${n} paiements`),
      expenses: "Dépenses",
      previous: (month: string, value: string) => `${month} : ${value}`,
      openTitle: "À encaisser",
      openEmpty: "Rien à encaisser : tous vos paiements sont à jour.",
      kinds: {
        acompte: "Acompte",
        demarrage: "Démarrage",
        solde: "Solde",
        acompte_avenant: "Acompte avenant",
        libre: "Facture libre",
        situation: "Situation",
        retenue: "Retenue de garantie",
      } as Record<string, string>,
      situationNumber: (n: number) => `Situation n° ${n}`,
      amendmentDeposit: (n: number) => `Acompte avenant n° ${n}`,
      // Retenues de garantie (lot 114, F-299, maquette P114Alerte).
      retentions: {
        title: "Retenues de garantie",
        total: (amount: string, n: number) =>
          `${amount} retenus sur ${n} chantier${n > 1 ? "s" : ""}`,
        item: (client: string, chantier: string) => [client, chantier].filter(Boolean).join(" · "),
        releaseOn: (day: string) => `Libérable le ${day}`,
        releaseIn: (day: string, days: number) =>
          `Libérable le ${day}, dans ${days} jour${days > 1 ? "s" : ""}`,
        releaseToday: "Libérable aujourd'hui",
        releaseSince: (day: string) => `Libérable depuis le ${day}`,
        afterReception: "Libérable un an après la réception",
        claimedOn: (day: string) => `Réclamée le ${day}`,
        reserveOn: (day: string) => `Réserve signalée par le client le ${day}`,
        claim: "Réclamer",
        seeReserve: "Voir la réserve",
        reserveBy: (client: string) => `${client || "Votre client"} signale une réserve`,
        reserveQuote: (text: string, day: string) => `« ${text} » · ${day}`,
        lift: "Réserve levée",
        answer: "Répondre",
        receptionAsk: "Indiquer la date de réception",
        receptionLabel: "Date de réception des travaux",
        receptionSave: "Enregistrer",
      },
      // Trop-perçus à rembourser (lot 112 F2) : avoir émis à la signature d'un avenant.
      refundsTitle: "À rembourser",
      refundItem: (numero: string, n: number | null) =>
        `${n ? `Avenant n° ${n} · ` : ""}Avoir ${numero}`,
      refundOpen: "Rembourser",
      // Virements annoncés par le client depuis le lien ou son espace (lot 113, ADR 0491).
      transfersTitle: "Virements annoncés",
      transferItem: (client: string, item: string) => `${client} · ${item}`,
      transferAnnounced: (when: string) => `Virement annoncé ${when} · à vérifier`,
      transferReceived: "Je l'ai reçu",
      transferNotYet: "Pas encore",
      transferDoneReceived: "Règlement noté.",
      transferDoneNotYet: "C'est noté : le paiement reste à encaisser.",
      transfersNote:
        "Un virement annoncé n'est jamais compté comme payé : c'est l'artisan qui confirme.",
      dueOn: (date: string) => `À régler avant le ${date}`,
      dueSince: (days: number) =>
        days === 0
          ? "Dû depuis aujourd'hui"
          : days === 1
            ? "Dû depuis 1 jour"
            : `Dû depuis ${days} jours`,
      failed: "Dernier paiement échoué",
      checkTitle: "À vérifier",
      withoutInvoice: (kind: string) => `${kind} reçu sans facture`,
      withoutInvoiceHint:
        "La facture n'a pas pu être émise : écrivez à l'équipe MENAO pour la régénérer.",
      help: "Aide et support",
      // Relance des impayés (ADR 0238).
      remind: "Relancer",
      reminding: "Envoi…",
      reminded: "Relance envoyée au client.",
      lastReminder: (date: string, n: number) =>
        `Relancé le ${date}${n > 1 ? ` · ${n} relances` : ""}`,
      remindTooSoon: "Relancé il y a moins de 3 jours",
      remindHint: "Le client reçoit un e-mail courtois, en votre nom, avec le lien pour payer.",
      autoTitle: "Relances automatiques",
      autoText:
        "À J+7, J+15 et J+30 après l'échéance, MENAO envoie un rappel courtois à votre client, en votre nom, avec le lien pour payer.",
      autoLabel: "Activer les relances automatiques",
      autoOn: "Relances automatiques activées.",
      autoOff: "Relances automatiques désactivées.",
      // Maquette du lot 37 : écarts sur le mois précédent, frise des relances, réglage à droite.
      autoShort:
        "MENAO envoie un rappel courtois à votre client, en votre nom, avec le lien pour payer.",
      autoSteps: [
        ["J+7", "7 jours après l'échéance"],
        ["J+15", "15 jours après l'échéance"],
        ["J+30", "30 jours après l'échéance"],
      ] as const,
      autoManual: "Vous pouvez aussi relancer à la main, au plus une fois tous les 3 jours.",
      deltaVs: (month: string) => `par rapport à ${month}`,
      openLate: (n: number, late: number) =>
        late > 0
          ? `${n <= 1 ? `${n} paiement` : `${n} paiements`}, dont ${late} en retard`
          : n <= 1
            ? `${n} paiement`
            : `${n} paiements`,
      openTotal: (total: string, n: number) =>
        `${total} · ${n <= 1 ? `${n} paiement` : `${n} paiements`}`,
      columns: { item: "Chantier et paiement", reminders: "Relances", amount: "Montant" },
      remindersDone: (n: number) => `${n} relance${n > 1 ? "s" : ""} sur 3`,
      nextAuto: (date: string) => `Prochain rappel automatique le ${date}`,
    },
    /**
     * Comptes d'équipe (F-89, ADR 0240) : « Mon équipe » du patron (places de la formule, membres,
     * invitation), et page d'un membre dont l'accès est suspendu.
     */
    /** Rubrique « Secrétaire » (ADR 0244) : appels à traiter, historique, essai, réglages. */
    // Fonction comprise dans une formule supérieure (ADR 0363).
    /** Carnet de clients et devis « Mon client » (F-285, ADR 0480, maquette lot 111). */
    // Règlements notés par l'entreprise (lot 111 C1, ADR 0481).
    // Facture libre (lot 111 C2a, ADR 0482) : petit travail sans devis, client du carnet.
    freeInvoice: {
      open: "Facture libre",
      title: "Nouvelle facture libre",
      cancel: "Retour",
      client: "Client",
      subject: "Objet",
      subjectPlaceholder: "Dépannage, petite réparation…",
      lines: "Lignes",
      vat: "TVA",
      addLine: "Ajouter une ligne",
      addArticles: (n: number) =>
        n > 1 ? `Ajouter ${n} articles à la facture` : "Ajouter à la facture",
      totalHt: "Total HT",
      totalTtc: "Total TTC",
      alreadyPaid: "Déjà réglée",
      dueOn: "À régler avant le",
      lineError: "Ajoutez au moins une ligne.",
      clientError: "Choisissez un client.",
      subjectError: "Donnez un objet à la facture.",
      totalError: "Le total de la facture doit être positif.",
      submit: "Émettre la facture",
      saving: "Émission…",
      done: (numero: string) => `Facture ${numero} émise.`,
      notice:
        "Même numérotation que vos autres factures. Une fois émise, elle ne se modifie plus : un avoir l'annule si besoin.",
    },
    // Avoir (lot 111 C2a) : annule tout ou partie d'une facture émise.
    creditNote: {
      open: "Faire un avoir",
      title: (numero: string) => `Avoir sur la facture ${numero}`,
      cancel: "Retour",
      all: (amount: string) => `Toute la facture (${amount})`,
      part: "Une partie",
      amount: "Montant TTC de l'avoir",
      reason: "Motif",
      reasonPlaceholder: "Bloc-porte non posé, geste commercial…",
      notice:
        "Sur un chantier en cours, l'avoir réduit le solde à régler. Après la clôture, c'est à vous de rembourser le client.",
      amountError: "Montant invalide.",
      reasonError: "Indiquez le motif de l'avoir.",
      submit: "Émettre l'avoir",
      saving: "Émission…",
      done: (numero: string) => `Avoir ${numero} émis.`,
    },
    // Lot 111 D (F-289, ADR 0484) : signature du devis sur place, sur le téléphone de l'artisan.
    onsiteSignature: {
      open: "Faire signer sur place",
      title: "Signature sur place",
      cancel: "Retour",
      loading: "Préparation du devis…",
      yourClient: "votre client",
      handOver: (name: string) =>
        `Tendez le téléphone à ${name}. Il relit le devis, coche les cases, puis signe avec le doigt.`,
      quote: (numero: string) => `Devis n° ${numero}`,
      readQuote: "Lire le devis (PDF)",
      consents: {
        document: "J'ai lu et j'accepte le devis.",
        retractation:
          "J'ai reçu l'information sur mon droit de rétractation et le formulaire de rétractation.",
        echeancier: (schedule: string) => `J'accepte l'échéancier : ${schedule}.`,
        cgu_prestataire:
          "J'accepte les conditions d'utilisation de DocuSeal, prestataire de signature électronique.",
        cgu_menao:
          "J'accepte les conditions générales d'utilisation et la politique de confidentialité de MENAO.",
      },
      withdrawalOpen: "Lire l'information et le formulaire de rétractation",
      withdrawalAttached: "Ils sont joints au devis signé, envoyé par e-mail.",
      email: "Adresse e-mail du client",
      emailHint: "Il y reçoit le code de confirmation et le devis signé.",
      emailError: "Adresse e-mail invalide.",
      otp: "Un code est envoyé par e-mail au client pour confirmer sa signature.",
      checkAll: "Le client doit cocher toutes les cases pour signer.",
      submit: "Continuer vers la signature",
      submitting: "Ouverture de la signature…",
      returned:
        "Signature reçue. Elle s'enregistre en quelques secondes : actualisez la page, le devis passera à « Signé ».",
      // TODO(legal) : L221-10, aucun paiement avant 7 jours après une signature hors établissement.
      paymentWait: (date: string) =>
        `Devis signé chez le client : la loi interdit de demander ou d'encaisser un paiement avant le ${date} inclus (7 jours).`,
    },
    // Lot 112 F1 (F-295, ADR 0488) : avenant au devis signé, maquette P112Avenant.
    amendment: {
      blockTitle: "Avenants",
      add: "Avenant",
      numbered: (n: number) => `Avenant n° ${n}`,
      draftName: "Brouillon d'avenant",
      title: "Avenant",
      statuses: {
        brouillon: "Brouillon",
        envoye: "Envoyé",
        signe: "Signé",
        refuse: "Refusé",
        annule: "Annulé",
      },
      signedReturn:
        "Signature reçue. Elle s'enregistre en quelques secondes : actualisez la page, l'avenant passera à « Signé ».",
      invalid: "Lignes de l'avenant invalides.",
      back: "Chantier",
      toQuote: (numero: string | null, signedOn: string | null) =>
        `Au ${numero ?? "devis"}${signedOn ? ` signé le ${signedOn}` : " signé"}`,
      saveState: {
        saved: "brouillon enregistré",
        saving: "enregistrement…",
        error: "brouillon non enregistré",
      },
      onsite: {
        open: "Signer sur place",
        loading: "Préparation de l'avenant…",
        title: (n: number | null, numero: string | null) =>
          `${n ? `Avenant n° ${n}` : "Avenant"}${numero ? ` au ${numero}` : ""}`,
        read: "Lire l'avenant (PDF)",
        consent: "J'ai lu et j'accepte l'avenant.",
        handOver: (name: string) =>
          `Tendez le téléphone à ${name}. Il relit l'avenant, coche les cases, puis signe avec le doigt.`,
        emailHint: "Il y reçoit le code de confirmation et l'avenant signé.",
        withdrawalAttached: "Ils sont joints à l'avenant signé, envoyé par e-mail.",
      },
      send: (name: string) => `Envoyer à ${name}`,
      sending: "Envoi…",
      yourClient: "votre client",
      cancel: "Annuler l'avenant",
      cancelling: "Annulation…",
      remove: "Supprimer le brouillon",
      removing: "Suppression…",
      readPdf: "Lire le PDF",
      notStarted:
        "Tant que l'avenant n'est pas signé, les travaux en plus restent à ne pas commencer.",
      dictated: "Phrase dictée",
      redictate: "Redicter",
      dictate: "Dicter",
      dictationTitle: "Dicter l'avenant",
      // Mots de l'application.
      dictationExample:
        "Exemple : « 6 m² de faïence en plus, on retire 4 mètres de plinthes, et un jour de plus. »",
      dictationBack: "Retour",
      lines: "Ce qui change",
      columns: {
        type: "Type",
        designation: "Désignation",
        quantity: "Qté",
        unitPrice: "PU HT",
        total: "Total HT",
      },
      directions: { plus: "Plus-value", moins: "Moins-value" },
      addPlus: "Ajouter une plus-value",
      addMinus: "Ajouter une moins-value",
      takeLine: "Reprendre une ligne",
      editLine: (designation: string) => `Modifier ${designation}`,
      lineForm: { direction: "Sens", quantityError: "Quantité invalide." },
      take: {
        title: "Reprendre une ligne du devis",
        back: "Retour",
        intro: "Choisissez une ligne du devis signé.",
        newQuantity: "Nouvelle quantité",
        change: "Changer la quantité",
        removeLine: "Retirer la ligne",
        same: "La quantité n'a pas changé.",
        other: "Autre ligne",
      },
      planning: "Effet sur le planning",
      planningHint: "Jours ouvrés en plus (+) ou en moins (−).",
      days: (n: number) =>
        n === 0
          ? "Aucun"
          : `${n > 0 ? "+" : "−"}${Math.abs(n)} jour${Math.abs(n) > 1 ? "s" : ""} ouvré${Math.abs(n) > 1 ? "s" : ""}`,
      fewerDays: "Un jour de moins",
      moreDays: "Un jour de plus",
      totals: {
        title: "Total de l'avenant",
        plus: "Plus-values HT",
        minus: "Moins-values HT",
        ht: "Avenant HT",
        tva: "TVA",
        ttc: "Avenant TTC",
      },
      contract: {
        title: "Le chantier, avant et après",
        quote: "Devis signé",
        signedAmendments: "Avenants déjà signés",
        amendment: "Avenant",
        after: "Nouveau total",
        paid: "Déjà encaissé",
        payment: "Paiement de l'avenant",
        toBalance: "Ajouté au solde",
        deposit: (percent: number) => `Acompte ${percent} %`,
        balance: "Solde à la réception",
      },
      // Lot 112 F2 (F-296, ADR 0489) : acompte d'avenant, trop-perçu, avoir et remboursement.
      payment: {
        title: "Paiement de l'avenant",
        solde: "Ajouté au solde",
        soldeHint: "Tout à la réception, avec le solde",
        acompte: "Acompte à la signature",
        acompteHint: "Le reste s'ajoute au solde",
        percent: "Part de l'acompte, en pourcentage",
        proposed: "Proposé : le % d'acompte du devis",
        atSignature: "À la signature",
        toBalance: "Ajouté au solde",
        percentError: "Indiquez un pourcentage entre 1 et 99.",
      },
      howPays: {
        title: (name: string) => `Comment ${name} paie`,
        card: "Carte bancaire, sur votre compte Stripe",
        noted: "Ou virement, chèque : vous notez le règlement",
        same: "Mêmes moyens que l'acompte du devis.",
      },
      deposit: {
        title: "Acompte de l'avenant",
        statuses: {
          a_payer: "À payer",
          en_cours: "Paiement en cours",
          paye: "Payé",
          au_solde: "Compris dans le solde",
        },
        requested: (percent: number) => `Acompte demandé : ${percent} %`,
        paidOn: (date: string) => `Payé le ${date}`,
        invoice: (numero: string) => `Facture d'acompte ${numero}`,
        settle: (n: number) => `Acompte de l'avenant n° ${n}`,
        onsiteWait: (date: string) =>
          `Avenant signé chez le client : la loi interdit de demander ou d'encaisser un paiement avant le ${date} inclus (7 jours).`,
      },
      overpayment: {
        title: "Ce que fait MENAO",
        restBefore: "Reste à facturer avant l'avenant",
        amendment: (n: number | null) => (n ? `Avenant n° ${n} TTC` : "Avenant TTC"),
        balance: "Solde à régler",
        excess: "Trop-perçu",
        atSignature: "Avoir émis à la signature",
        credit: (numero: string) => `Avoir ${numero} à la signature`,
      },
      refund: {
        title: (name: string) => `Rembourser ${name}`,
        todo: "À faire",
        done: "Remboursé",
        card: "Par carte, via Stripe",
        cardHint: "Sur la carte payée via MENAO, depuis votre compte",
        noted: "Virement ou chèque",
        notedHint: "Vous notez le remboursement fait",
        submit: (amount: string) => `Rembourser ${amount}`,
        confirm: (amount: string) => `Confirmer : rembourser ${amount} par carte`,
        confirmHint: "Le remboursement part de votre compte Stripe. Il ne peut pas être annulé.",
        back: "Retour",
        method: "Moyen du remboursement",
        date: "Remboursé le",
        note: "Noter le remboursement",
        saving: "Remboursement…",
        refundedOn: (date: string) => `Remboursé le ${date}`,
        error: "Le remboursement n'a pas pu être fait. Réessayez dans quelques instants.",
      },
      chips: {
        depositDue: "Acompte à payer",
        depositPaid: "Acompte payé",
        refund: "À rembourser",
      },
    },
    // Lot 111 C2b (F-288, ADR 0483) : facture de situation sur un chantier en cours.
    situation: {
      open: "Facture de situation",
      title: (n: number) => `Situation n° ${n}`,
      cancel: "Retour",
      loading: "Chargement du devis…",
      loadError: "Impossible de charger le devis. Réessayez.",
      locked:
        "Les factures de situation (avancement des travaux, acomptes repris) sont comprises dans les formules Premium et Ultimate.",
      intro:
        "Indiquez l'avancement de chaque partie du devis, depuis le début du chantier. Seule la différence avec la situation précédente est facturée.",
      noSection: "Travaux",
      progressOf: (title: string) => `Avancement : ${title}`,
      already: (percent: number) => `Déjà facturé : ${percent} %`,
      work: (amount: string, percent: number) =>
        `Travaux réalisés : ${amount} HT, soit ${percent} % du devis`,
      deposits: (amount: string) => `Acomptes versés (${amount}) repris au prorata`,
      // Lot 112 F2 : avenants signés, une partie chacun ; moins-values déduites en entier.
      amendments: "Avenants signés",
      amendmentPart: (n: number | null) => (n ? `Avenant n° ${n}` : "Avenant"),
      removed: "Retiré : déduit en entier",
      amendmentsWork: (amount: string) => `Travaux faits · avenants : ${amount} HT`,
      totalHt: "Total HT",
      vat: (rate: string) => `TVA ${rate}`,
      totalTtc: "Montant de la situation",
      // F-308 : retenue de garantie du devis, comme sur la facture.
      retention: (percent: number) => `Retenue de garantie ${percent} %`,
      netToPay: "Net à payer",
      retentionCaution: "Retenue de garantie remplacée par une caution bancaire.",
      dueOn: "À régler avant le",
      complete:
        "Tout est à 100 % : le dernier pourcentage se facture avec le solde, à la réception.",
      nothing: "Augmentez l'avancement d'au moins une partie.",
      notice:
        "La facture est numérotée et envoyée dans les documents du chantier. Son montant sera déduit de la facture de solde.",
      submit: "Émettre la situation",
      saving: "Émission…",
      done: (numero: string) => `Situation ${numero} émise.`,
      seePdf: "Voir le PDF",
    },
    settlement: {
      open: "J'ai reçu le règlement",
      title: "Enregistrer un règlement",
      kinds: {
        acompte: "Acompte à la signature",
        demarrage: "Paiement au démarrage",
        solde: "Solde à la réception",
        acompte_avenant: "Acompte de l'avenant",
      } as Record<string, string>,
      amountPlanned: "Montant prévu par l'échéancier",
      method: "Moyen de règlement",
      methods: {
        virement: "Virement",
        cheque: "Chèque",
        especes: "Espèces",
        carte_hors_menao: "Carte hors MENAO",
      } as Record<string, string>,
      receivedOn: "Reçu le",
      reference: "Référence (facultatif)",
      referencePlaceholder: "N° de chèque, libellé du virement…",
      cashAdvice:
        "Au-delà de 1 000 €, un paiement en espèces peut être interdit : vérifiez avant de l'accepter.",
      notice:
        "La facture est émise comme après un paiement par carte, et le chantier passe à l'étape suivante. MENAO ne touche aucun argent : vous notez ce que vous avez reçu.",
      cancel: "Annuler",
      submit: "Enregistrer et facturer",
      saving: "Enregistrement…",
      done: (numero: string | null) =>
        numero ? `Règlement enregistré, facture ${numero} émise.` : "Règlement enregistré.",
      seeInvoices: "Voir les factures",
      close: "Fermer",
      dateErrors: {
        invalide: "Indiquez la date de réception.",
        futur: "La date ne peut pas être dans le futur.",
        trop_ancien: "Un règlement se note dans l'année.",
      } as Record<string, string>,
      recorded: "noté par vous",
      nextBalance: (name: string) => `Encaissez le solde de ${name}`,
      nextBalanceText:
        "Les travaux sont réceptionnés. Dès que le solde est reçu, notez-le : la facture de solde part et le chantier est clôturé.",
    },
    // Réception notée par l'entreprise, chantiers du carnet (lot 111 C1).
    reception: {
      open: "Noter la réception",
      openLift: "Noter la levée des réserves",
      title: "Réception des travaux",
      liftTitle: "Levée des réserves",
      text: (name: string) =>
        `${name} a constaté les travaux avec vous (procès-verbal papier ou signé ailleurs). Notez la date et, s'il y en a, les réserves.`,
      liftText:
        "Les réserves sont levées : le chantier passe à « réceptionné », le solde peut être noté.",
      date: "Date de la réception",
      liftDate: "Date de la levée",
      reserves: "Réserves (facultatif)",
      reservesPlaceholder: "Ce qui reste à reprendre, s'il y a lieu",
      submit: "Enregistrer",
      done: "Réception enregistrée.",
      next: (name: string) => `Notez la réception des travaux avec ${name}`,
      nextText:
        "Votre client n'a pas de compte MENAO : une fois les travaux constatés ensemble, notez la réception ici.",
    },
    clients: {
      title: "Clients",
      newQuote: "Nouveau devis",
      chip: "Mon client",
      chipMenao: "Client MENAO",
      kinds: { particulier: "Particulier", pro: "Professionnel" } as Record<string, string>,
      search: "Rechercher un client",
      empty: "Aucun client pour l'instant. Ajoutez le premier en dix secondes.",
      noMatch: "Aucun client ne correspond.",
      newParticulier: "Nouveau particulier",
      newPro: "Nouvelle entreprise",
      proLocked: "Premium et Ultimate",
      proLockedText:
        "Les clients professionnels (SIREN, TVA, adresse de facturation) sont compris dans les formules Premium et Ultimate.",
      archived: "Rangés",
      showArchived: (n: number) => `Voir les clients rangés (${n})`,
      hideArchived: "Masquer les clients rangés",
      archive: "Ranger ce client",
      unarchive: "Ressortir ce client",
      edit: "Modifier la fiche",
      summary: (chantiers: number) =>
        chantiers === 0
          ? "Aucun chantier"
          : chantiers === 1
            ? "1 chantier"
            : `${chantiers} chantiers`,
      signed: "Signé",
      signedTotal: "Devis signés",
      nothingSigned: "Aucun pour l'instant",
      chantiersLabel: "Chantiers",
      lastActivity: (date: string) => `Dernière activité le ${date}`,
      menaoHint: "Venu par votre fiche MENAO",
      openChantier: "Ouvrir son chantier",
      // Tiroir « Nouveau devis » : deux portes, le client, le chantier.
      drawer: {
        title: "Nouveau devis",
        back: "Fermer",
        forWho: "Pour qui ?",
        mine: "Un de mes clients",
        mineHint: "Carnet ou nouveau client",
        menao: "Un chantier MENAO",
        menaoHint: "Depuis une demande acceptée",
        menaoGo: "Voir mes chantiers",
        chantierTitle: "Le chantier",
        titleLabel: "Titre du chantier",
        titlePlaceholder: "Rénovation du séjour",
        otherAddress: "Adresse du chantier différente de celle du client",
        create: "Créer le devis",
        creating: "Création…",
        backToClients: "Changer de client",
        templateHint:
          "Vos modèles et vos ouvrages vous attendent dans l'éditeur : partez d'un devis vierge ou d'un modèle.",
      },
      form: {
        newTitle: "Nouveau client",
        editTitle: "Modifier le client",
        kind: "Type de client",
        companySearch: "SIREN ou nom de l'entreprise",
        companyFound: "Trouvée au registre : nom, SIREN et adresse du siège remplis.",
        companySearching: "Recherche au registre…",
        // Mots de l'application.
        companyNone: "Aucune entreprise trouvée.",
        companyUnavailable: "Le registre ne répond pas pour le moment.",
        companyClosed: "Fermée",
        companyName: "Nom de l'entreprise",
        siren: "SIREN",
        // Lot 122 (F-317) : SIREN tapé à la main, vérifié au registre (la facture électronique
        // part vers l'entreprise de ce SIREN).
        sirenChecking: "Vérification au registre…",
        sirenFound: (name: string) => `Vérifié au registre : ${name}.`,
        sirenUnknown:
          "Ce SIREN est introuvable au registre. Vérifiez-le : vos factures électroniques partiraient vers une autre entreprise.",
        vat: "N° de TVA intracommunautaire",
        optional: "facultatif",
        firstName: "Prénom",
        lastName: "Nom",
        contactFirstName: "Prénom du contact",
        contactLastName: "Nom du contact",
        email: "E-mail",
        emailHint: "Pour lui envoyer le devis et le devis signé.",
        phone: "Téléphone",
        address: "Adresse",
        billingAddress: "Adresse de facturation",
        postcode: "Code postal",
        city: "Ville",
        notes: "Notes privées",
        notesHint: "Visibles par votre entreprise seulement.",
        save: "Enregistrer le client",
        saving: "Enregistrement…",
        cancel: "Annuler",
        saved: "Client enregistré.",
      },
      // Fiche d'un chantier « Mon client ».
      card: {
        title: "Mon client",
        call: "Appeler",
        mail: "Écrire",
        link: "Lien du devis",
        linkHint:
          "Personnel et sécurisé : votre client lit, signe ou refuse le devis sans créer de compte.",
        copy: "Copier le lien",
        copied: "Lien copié",
        share: "Partager",
        shareText: (title: string) => `Votre devis pour ${title}`,
        resend: "Renvoyer par e-mail",
        resent: "E-mail renvoyé.",
        noEmail: "Pas d'e-mail dans la fiche : partagez le lien par SMS ou WhatsApp.",
        notOpened: "Pas encore ouvert",
        opened: (count: number, date: string) =>
          `Ouvert ${count === 1 ? "1 fois" : `${count} fois`}, la dernière le ${date}`,
      },
      reminders: {
        title: "Relances des devis sans réponse",
        intro:
          "MENAO relance vos clients par e-mail quand un devis reste sans réponse, puis peu avant la fin de sa validité.",
        days: "Relance après",
        daysUnit: "jours sans réponse",
        daysHint: "0 pour ne pas relancer.",
        beforeEnd: "Relancer aussi 3 jours avant la fin de validité",
        message: "Votre mot, ajouté aux relances",
        messageHint: "Facultatif, 500 caractères au plus.",
        save: "Enregistrer",
        saved: "Relances enregistrées.",
      },
    },
    planLocked: {
      included: "Comprise dans les formules Premium et Ultimate.",
      cta: "Voir les formules",
      importTitle: "Reprenez votre catalogue dans MENAO",
      importText:
        "Déposez votre fichier Excel ou CSV : MENAO reconnaît les colonnes et ajoute vos ouvrages et vos fournitures à votre bibliothèque.",
      raiseTitle: "Augmentez vos prix en un geste",
      raiseText:
        "Une hausse appliquée d'un coup à vos ouvrages et à vos prix d'achat, avec l'aperçu avant et après, annulable pendant 24 heures.",
      pricesTitle: "Vos prix d'achat à jour d'après vos factures",
      pricesText:
        "MENAO relève les prix sur les factures déposées dans vos dépenses et vous propose de mettre à jour vos fournitures.",
    },
    /**
     * Appels de la secrétaire et fiche d'un appel (F-276, ADR 0472, maquette « Ma secrétaire » et
     * « Fiche d'un appel ») : chiffres de la semaine, liste à traiter ou complète, fiche.
     */
    secretaryCalls: {
      weekLabel: "Cette semaine",
      week: {
        calls: "Appels pris",
        callsHint: "cette semaine",
        appointments: "Rendez-vous posés",
        appointmentsHint: "dans votre agenda",
        prospecting: "Démarchages écartés",
        prospectingHint: "sans vous déranger",
        minutes: "Minutes du mois",
        minutesOf: (total: number) => `/ ${total}`,
      },
      filtersLabel: "Appels de la secrétaire",
      // V2 (F-280) : chiffres sur une ligne, appels groupés par jour, 20 par 20, détail à droite.
      strip: {
        calls: (n: number) => (n === 1 ? "appel pris" : "appels pris"),
        appointments: (n: number) => (n === 1 ? "rendez-vous posé" : "rendez-vous posés"),
        prospecting: (n: number) => (n === 1 ? "démarchage écarté" : "démarchages écartés"),
        minutes: (used: number, total: number) => `${used} / ${total} min`,
        minutesUsed: (used: number) => `${used} min ce mois-ci`,
      },
      done: "Traités",
      allShort: "Tous",
      doneEmpty: "Aucun appel traité pour l'instant.",
      groupToday: "Aujourd'hui",
      groupYesterday: "Hier",
      more: (n: number) => (n === 1 ? "Voir l'appel suivant" : `Voir les ${n} suivants`),
      shown: (n: number, total: number) =>
        n === total
          ? total === 1
            ? "1 appel"
            : `${total} appels`
          : `${n} appels affichés sur ${total}`,
      detailLabel: "Détail de l'appel",
      openSheet: "Voir la fiche complète",
      pickHint: "Choisissez un appel pour voir son détail.",
      dutiesShort: (il: string) => `Ce qu'${il} fait pour vous`,
      dutiesEdit: "Modifier",
      todo: "À traiter",
      todoCount: (n: number) => (n > 0 ? `À traiter · ${n}` : "À traiter"),
      all: "Tous les appels",
      todoEmpty:
        "Rien à traiter. Quand vous ne pouvez pas décrocher, votre secrétaire prend l'appel : ses messages et rendez-vous arrivent ici.",
      allEmpty: "Aucun appel pour l'instant.",
      tags: {
        urgent: "Urgent",
        rendez_vous: "Rendez-vous",
        message: "Message",
        demarchage: "Démarchage",
        sans_suite: "Sans suite",
      } as Record<string, string>,
      anonymous: "Appelant sans nom",
      hiddenNumber: "numéro masqué",
      trial: "appel d'essai",
      today: (time: string) => `aujourd'hui, ${time}`,
      yesterday: (time: string) => `hier, ${time}`,
      noSummary: "Pas de résumé pour cet appel.",
      callBack: "Rappeler",
      seeAppointment: "Voir le RDV",
      createRequest: "Créer la demande",
      createRequestHint:
        "Ouvre un SMS au client avec le lien de sa demande déjà décrite : il la vérifie et vous l'envoie.",
      requestSms: (company: string, url: string) =>
        `Bonjour, ici ${company}. Suite à votre appel, votre demande est prête : vérifiez-la et envoyez-la-moi ici. ${url}`,
      markDone: "Traité",
      markTodo: "À traiter",
      open: (name: string) => `Ouvrir l'appel de ${name}`,
      duties: {
        // Accordé à la voix choisie (F-273) : « elle » ou « il ». Selon les réglages (F-277,
        // ADR 0473) : une règle coupée passe en gris avec sa variante.
        title: (il: string) => `Ce qu'${il} fait pour vous`,
        off: "Coupé dans les réglages",
        rdv: (visit: string) => ({
          title: "Pose vos rendez-vous",
          text: `Dans les créneaux libres de votre agenda${visit ? `, ${visit} de visite` : ""}.`,
        }),
        rdvNoHours: (il: string) => ({
          title: "Pose vos rendez-vous",
          text: `Renseignez vos horaires : sans eux, ${il} prend un message.`,
        }),
        rdvOff: { title: "Pas de rendez-vous", text: "Les clients laissent un message." },
        urgence: (il: string) => ({
          title: "Vous passe les urgences",
          text: `Fuite, panne de chauffage : ${il} transfère l'appel sur votre portable.`,
        }),
        urgenceOff: (Il: string) => ({
          title: "Urgences par SMS",
          text: `${Il} vous prévient tout de suite, sans transférer l'appel.`,
        }),
        sms: { title: "Confirme par SMS", text: "L'appelant reçoit un récapitulatif à votre nom." },
        smsOff: { title: "Pas de SMS au client", text: "Le client n'est pas prévenu par SMS." },
        demarchage: (screened: number) => ({
          title: "Écarte le démarchage",
          text:
            screened > 0
              ? `Poliment, sans message ni minute décomptée. ${screened === 1 ? "1 écarté" : `${screened} écartés`} cette semaine.`
              : "Poliment, sans message ni minute décomptée.",
        }),
        demarchageOff: {
          title: "Démarchage non filtré",
          text: "Les vendeurs laissent un message comme les autres.",
        },
        horaires: (il: string) => ({
          title: "Hors horaires",
          text: `Le soir et le week-end, ${il} prend un message et l'annonce.`,
        }),
        horairesOff: (Il: string) => ({
          title: "Hors horaires",
          text: `${Il} prend un message, sans annoncer la fermeture.`,
        }),
        instructions: "Vos consignes",
        settings: "Tout régler",
      },
      sheet: {
        back: "Retour aux appels",
        title: (time: string) => `Appel de ${time}`,
        duration: (duration: string) => `appel de ${duration}`,
        verified: "Numéro vérifié",
        noNumber: "Numéro masqué : aucun numéro à rappeler.",
        sms: "Envoyer un SMS",
        understood: (name: string) => `Ce que ${name} a compris`,
        details: {
          metier: "Métier",
          adresse: "Adresse",
          souhait: "Souhaite",
          appointment: "Rendez-vous",
          message: "Message laissé",
          // F-277 (ADR 0473) : transfert d'urgence et SMS de la secrétaire.
          transfer: "Transfert vers vous",
          callerSms: "SMS au client",
        },
        relay: {
          transfer: {
            abouti: "Vous avez décroché",
            echec: "Pas de réponse",
            en_cours: "Pas confirmé",
          } as Record<string, string>,
          urgentSms: { envoye: "SMS d'urgence envoyé", echec: "SMS d'urgence non parti" } as Record<
            string,
            string
          >,
          callerSms: {
            envoye: "Confirmation envoyée",
            echec: "Non envoyé",
            en_cours: "En cours d'envoi",
          } as Record<string, string>,
        },
        next: "Et maintenant ?",
        createRequest: "Créer la demande avec ces infos",
        seeAppointment: "Voir le rendez-vous dans l'agenda",
        planAppointment: "Poser un rendez-vous",
        markDone: "Marquer comme traité",
        markTodo: "Remettre à traiter",
        conversation: "Lire la conversation",
        noConversation: "La conversation écrite n'est pas disponible pour cet appel.",
        roles: { secretaire: "Secrétaire", appelant: "Appelant" } as Record<string, string>,
      },
    },
    secretaryPage: {
      title: "Secrétaire",
      lead: (name: string) =>
        `${name} répond à vos clients quand vous êtes sur un chantier : rendez-vous dans votre agenda ou message transmis tout de suite.`,
      minutes: (n: number) => `${n} min restantes ce mois-ci`,
      // Accordé à la voix choisie (F-273) : « elle » ou « il ».
      noMinutes: (il: string) => `Plus de minutes ce mois-ci : ${il} ne prend plus d'appels.`,
      recharge: "Recharger",
      filters: "Vues de la secrétaire",
      todo: "À traiter",
      history: "Traités",
      settings: "Réglages",
      todoEmpty:
        "Rien à traiter. Quand vous ne pouvez pas décrocher, votre secrétaire prend l'appel : ses messages et rendez-vous arrivent ici.",
      historyEmpty: "Aucun appel traité pour l'instant.",
      seeAgenda: "Voir dans l'agenda",
      tryTitle: "L'essayer",
      // Refonte « Nette », lot 4 (ADR 0249) : chiffres clés et carte de la secrétaire.
      figuresLabel: "Chiffres de la secrétaire",
      toHandle: "À traiter",
      toHandleShort: "à traiter",
      toHandleHint: (urgent: number) =>
        urgent === 0 ? "aucun urgent" : urgent === 1 ? "dont 1 urgent" : `dont ${urgent} urgents`,
      monthAppointments: "Rendez-vous pris ce mois",
      monthAppointmentsShort: "rendez-vous ce mois",
      monthAppointmentsHint: "ajoutés à votre agenda",
      monthCalls: "Appels pris ce mois",
      monthCallsHint: "messages et rendez-vous",
      minutesShort: "min restantes",
      minutesLabel: "Minutes ce mois-ci",
      minutesOf: (remaining: number, total: number) => `${remaining} / ${total} min`,
      minutesLeftOf: (remaining: number, total: number) =>
        `${remaining} min restantes sur ${total}`,
      answering: "Répond quand vous ne décrochez pas",
      paused: "Ne prend plus d'appels ce mois-ci",
      booking: "Rendez-vous",
      bookingYes: (duration: string) => `Oui, visites ${deMot(duration)}`,
      bookingNo: "Non, messages seulement",
      hoursRow: "Horaires",
      hoursSet: "Renseignés dans l'agenda",
      hoursMissing: "À renseigner",
      instructionsRow: "Consignes",
      noInstructions: "Aucune",
      settingsLink: "Réglages",
      rdvTaken: (when: string) => `Rendez-vous pris : ${when}`,
      toCallBack: "Message à rappeler",
      // « Brancher ma ligne » (F-275, ADR 0471) : en-tête, pause, carte « Votre ligne », parcours.
      line: {
        headTitle: (name: string) => `${name} répond pour vous`,
        statusOn: (mode: "sans_reponse" | "toujours", tone: string) =>
          mode === "toujours"
            ? `En service sur votre ligne · prend tous vos appels · voix ${tone}`
            : `En service sur votre ligne · prend le relais quand vous ne décrochez pas · voix ${tone}`,
        statusWaiting: "Ligne branchée · en attente de vérification",
        statusOff: (il: string) =>
          `Pas encore sur votre ligne : branchez-la pour qu'${il} prenne vos appels.`,
        statusPaused: (il: string) =>
          `En pause : ${il} répond seulement une phrase courte, sans prendre de message. Pour que votre téléphone sonne normalement, débranchez votre ligne.`,
        pause: "Mettre en pause",
        resume: "Reprendre",
        tryCall: "L'appeler pour essayer",
        // V2 (F-280) : interrupteur, bouton Réglages, bandeau de la ligne.
        switchOn: "En service",
        switchOff: "En pause",
        switchLabel: (name: string) => `${name} en service`,
        settingsButton: "Réglages",
        backToCalls: "Retour aux appels",
        bannerWaitingTitle: "Ligne pas encore vérifiée.",
        bannerWaitingText: (il: string) =>
          `Faites l'appel de test pour être sûr qu'${il} décroche bien.`,
        bannerWaitingAction: "Vérifier ma ligne",
        bannerOffTitle: "Ligne pas encore branchée.",
        bannerOffText: (il: string) => `Branchez votre numéro pour qu'${il} prenne vos appels.`,
        cardTitle: "Votre ligne",
        verifiedOn: (date: string) => `Branchée et vérifiée le ${date}`,
        waiting: "En attente de vérification",
        notConnected: "Pas encore branchée",
        modeText: (mode: "sans_reponse" | "toujours", Il: string) =>
          mode === "toujours"
            ? `${Il} décroche tout le temps : votre téléphone ne sonne plus.`
            : `${Il} décroche quand vous ne répondez pas, êtes déjà en ligne ou injoignable.`,
        offText: (Il: string) =>
          `${Il} prendra les appels que vous ne décrochez pas, sur votre numéro habituel.`,
        connect: "Brancher ma ligne",
        change: "Changer de ligne ou de mode",
        verify: "Vérifier le branchement",
        disconnect: "Débrancher",
        // Parcours en 3 étapes (maquette « Brancher »).
        back: "Retour",
        step: (n: number) => `Étape ${n} sur 3`,
        stepsLabel: "Avancement",
        modeTitle: (name: string, il: string) => `Quand ${name} doit-${il} décrocher ?`,
        modeLead:
          "Vous gardez votre numéro. Vos clients appellent comme d'habitude, rien ne change pour eux.",
        modeLabel: "Quand décrocher",
        missTitle: "Quand je ne décroche pas",
        recommended: "Conseillé",
        missText: (name: string) =>
          `Votre téléphone sonne d'abord. Si vous ne répondez pas en 20 secondes, si vous êtes déjà en ligne ou sans réseau, ${name} prend l'appel.`,
        allTitle: "Tout le temps",
        allText: (name: string) =>
          `Votre téléphone ne sonne plus : ${name} filtre tout et vous passe seulement les urgences. Idéal sur un chantier bruyant.`,
        next: "Continuer",
        lineTitle: "Votre numéro",
        lineLead: "Le numéro que vos clients appellent : celui que vous allez renvoyer.",
        lineLabel: "Votre numéro de téléphone",
        lineHint: "Un portable de préférence : le code se tape depuis ce téléphone.",
        lineInvalid: "Indiquez un numéro de téléphone valide, par exemple 06 12 34 56 78.",
        codeTitle: "Un toucher, et c'est branché",
        codeLead:
          "Votre téléphone va ouvrir le clavier avec le bon code déjà tapé. Il ne vous reste qu'à appuyer sur le bouton vert.",
        codeDesktop: "Tapez ce code sur votre portable puis appuyez sur Appeler.",
        codeLabel: "Code préparé pour vous",
        codeOperators: "Fonctionne chez Orange, SFR, Bouygues et Free",
        activate: "Activer sur mon téléphone",
        helpTitle: "Ligne fixe ou standard ?",
        helpText:
          "Envoyez-nous le nom de votre opérateur : on vous rappelle et on le fait avec vous en 2 minutes.",
        helpLink: "Être aidé par un conseiller",
        checkTitle: "Vérifions que c'est branché",
        checkLead: (mode: "sans_reponse" | "toujours") =>
          mode === "toujours"
            ? "Une fois le code composé, on appelle votre ligne pour vérifier. Votre téléphone ne devrait pas sonner."
            : "Une fois le code composé, on appelle votre ligne pour vérifier. Si votre téléphone sonne, ne décrochez pas : laissez sonner.",
        checkNow: "Vérifier maintenant",
        checking: "Vérification en cours…",
        checkFailed:
          "Le renvoi n'a pas l'air actif : réessayez ou faites-vous aider par un conseiller.",
        checkUnavailable:
          "Vérification indisponible pour le moment. Votre ligne reste branchée : réessayez plus tard.",
        checkTooMany: "Trois vérifications en une heure : réessayez un peu plus tard.",
        checkNotConnected: "Branchez d'abord votre ligne.",
        later: "Vérifier plus tard",
        doneTitle: "C'est branché",
        doneText: (name: string) =>
          `On vient d'appeler votre ligne : ${name} a bien décroché à votre place. Vous recevrez chaque appel ici, résumé et prêt à traiter.`,
        doneLine: "Votre ligne",
        doneWhen: (name: string) => `${name} décroche`,
        doneModeShort: (mode: "sans_reponse" | "toujours") =>
          mode === "toujours" ? "tout le temps" : "si je ne réponds pas",
        doneOff: "Pour la débrancher",
        doneOffValue: "Un toucher, ici",
        customize: (name: string) => `Personnaliser ${name}`,
        restart: "Recommencer",
        // Débrancher : le code d'annulation d'abord, puis la ligne est oubliée.
        offTitle: "Débrancher ma ligne",
        offLead:
          "Composez ce code depuis votre téléphone : il sonnera de nouveau normalement, avec votre messagerie habituelle.",
        offCall: "Annuler sur mon téléphone",
        offConfirm: "C'est fait, débrancher",
        offCancel: "Garder ma ligne branchée",
        pausedHint: (il: string) =>
          `En pause, ${il} répond une phrase courte puis raccroche. Pour que votre téléphone sonne normalement, débranchez votre ligne.`,
      },
      // Lot 103 (F-247, ADR 0445) : messages en cartes, la secrétaire à droite.
      board: {
        generic: "votre secrétaire",
        tryName: (name: string) => `Essayer ${name}`,
        canDo: (name: string) => `Ce ${queMot(name)} sait faire`,
        edit: "Modifier",
        displayName: "Nom affiché",
        instructions: "Vos consignes",
        hearTitle: (name: string) => `Entendre ${name}`,
        // Accordés à la voix choisie (F-273) : « la » ou « le » ; « Claire, posée ».
        hearHint: (la: string) => `Appelez-${la} depuis le site, comme un client`,
        voice: "Voix",
        voiceValue: (name: string, tone: string) => `${name}, ${tone}`,
        tryShort: "Essayer",
        minutesLeft: "Minutes restantes",
        minutesValue: (n: number) => `${n}\u00a0min`,
        minutesOf: (total: number) => `sur ${total} ce mois-ci`,
        rdvTag: "Rendez-vous pris",
        callBackTag: "À rappeler",
        visitAdded: (duration: string) => `visite ${deMot(duration)} ajoutée à votre agenda`,
        messagesLabel: "Messages de la secrétaire",
      },
      notIncluded: {
        title: "Une secrétaire qui répond pour vous",
        text: "Elle décroche quand vous êtes sur un chantier, prend un rendez-vous dans votre agenda ou un message, et vous le transmet tout de suite. Incluse dans les formules Premium et Ultimate.",
        cta: "Voir les formules",
        askPatron: "Votre patron peut l'activer depuis sa formule.",
        // Refonte « Nette » (lot 46, ADR 0315).
        badge: "Premium et Ultimate",
        lead: "Elle décroche quand vous êtes sur un chantier, prend un rendez-vous dans votre agenda ou un message, et vous le transmet tout de suite.",
        points: [
          [
            "Elle décroche à votre place",
            "Au nom de votre entreprise, quand vous ne pouvez pas répondre.",
          ],
          ["Elle prend les rendez-vous", "Sur vos créneaux libres, directement dans votre agenda."],
          [
            "Elle vous transmet tout",
            "Le message arrive tout de suite, avec le numéro à rappeler.",
          ],
        ] as [string, string][],
        included: "Incluse dans les formules Premium et Ultimate.",
        example: {
          label: "Exemple d'appel",
          incoming: "Appel entrant · 10:42",
          busy: "Vous êtes sur un chantier",
          secretary: "Secrétaire",
          client: "Client",
          lines: [
            ["secretary", "Plomberie Martin, bonjour ! Que puis-je faire pour vous ?"],
            ["client", "Mon chauffe-eau fuit, est-ce que quelqu'un peut passer ?"],
            ["secretary", "Je peux vous proposer mardi à 10 h. Cela vous convient ?"],
          ] as [string, string][],
          booked: "Rendez-vous pris",
          bookedDetail: "mardi à 10 h · ajouté à votre agenda",
        },
      },
      moved: {
        title: "Votre secrétaire",
        text: "Ses messages, ses rendez-vous, l'essai et ses réglages ont maintenant leur rubrique dans le menu.",
        cta: "Ouvrir la rubrique Secrétaire",
      },
    },
    /** Équipe d'un chantier (ADR 0241) : le patron ou le chef choisit qui y travaille. */
    chantierTeam: {
      title: "Équipe sur ce chantier",
      intro:
        "Les ouvriers ne voient que les chantiers qui leur sont attribués : journal, photos, messages et rendez-vous, sans aucun montant.",
      save: "Enregistrer",
      saved: "Équipe du chantier enregistrée.",
      errors: {
        member: "Ce membre ne fait plus partie de votre équipe : rechargez la page.",
        generic: "L'équipe du chantier n'a pas pu être enregistrée. Réessayez.",
      },
    },
    team: {
      title: "Mon équipe",
      lead: "Invitez vos salariés : chacun a son propre accès à MENAO, sur le site et dans l'application.",
      seats: (used: number, seats: number) =>
        `${used} compte${used > 1 ? "s" : ""} sur ${seats}, vous compris`,
      // Refonte « Nette » (ADR 0253).
      seatsTitle: "Comptes utilisés",
      seatsValue: (used: number, seats: number) => `${used} sur ${seats}`,
      membersTitle: "Membres",
      workerNote:
        "Un ouvrier ne voit que les chantiers qui lui sont attribués : journal, photos, messages et rendez-vous, sans aucun montant.",
      notIncluded: {
        title: "Avec Premium et Ultimate",
        text: "Donnez un accès à vos chefs d'équipe et à vos ouvriers : 3 comptes en Premium, 10 en Ultimate, vous compris.",
        cta: "Voir les formules",
      },
      full: "Toutes les places de votre formule sont prises : retirez ou suspendez un membre pour en inviter un autre.",
      you: "Vous",
      patron: "Patron",
      roles: { chef: "Chef d'équipe", ouvrier: "Ouvrier" } as Record<"chef" | "ouvrier", string>,
      states: {
        actif: "Actif",
        en_attente: "Invitation envoyée",
        suspendu_places: "Suspendu : plus de place dans votre formule",
        suspendu_patron: "Suspendu",
      } as Record<"actif" | "en_attente" | "suspendu_places" | "suspendu_patron", string>,
      since: (date: string) => `Depuis le ${date}`,
      invite: {
        title: "Inviter un membre",
        hint: "Il reçoit un e-mail pour choisir son mot de passe, puis se connecte sur le site ou dans l'application.",
        firstName: "Prénom",
        lastName: "Nom",
        email: "Adresse e-mail",
        role: "Rôle",
        submit: "Envoyer l'invitation",
        sent: (email: string) => `Invitation envoyée à ${email}.`,
      },
      actions: {
        role: (name: string) => `Rôle ${deMot(name)}`,
        suspend: "Suspendre",
        reactivate: "Réactiver",
        remove: "Retirer",
        confirmRemove: (name: string) =>
          `Retirer ${name} de votre équipe ? Son accès est fermé tout de suite.`,
        removed: (name: string) => `${name} ne fait plus partie de votre équipe.`,
        cancel: "Annuler",
        // Invitation pas encore acceptée (F-267).
        resend: "Renvoyer l'invitation",
        resent: "Invitation renvoyée.",
      },
      // Chantiers d'un membre, depuis sa ligne (F-267).
      chantiers: {
        open: "Attribuer des chantiers",
        title: (name: string) => `Chantiers de ${name}`,
        loading: "Chargement des chantiers…",
        error: "Les chantiers n'ont pas pu être chargés. Réessayez dans quelques minutes.",
        empty: "Aucun chantier en cours à attribuer.",
        save: "Enregistrer",
        close: "Fermer",
        saved: "Chantiers enregistrés.",
      },
      errors: {
        not_pending: "Ce membre a déjà accepté son invitation.",
        no_seat:
          "Toutes les places de votre formule sont prises : retirez ou suspendez un membre d'abord.",
        email_taken:
          "Cette adresse a déjà un compte MENAO : invitez votre salarié avec une autre adresse.",
        rate_limited: "Trop d'invitations envoyées : réessayez dans une heure.",
        forbidden: "Seul le patron de l'entreprise gère son équipe.",
        not_found: "Ce membre ne fait plus partie de votre équipe.",
        invalid: "Vérifiez les informations saisies.",
        unavailable: "L'invitation n'a pas pu être envoyée. Réessayez dans quelques minutes.",
      } as Record<string, string>,
      suspended: {
        title: "Accès suspendu",
        heading: "Votre accès est suspendu",
        contact: "Une question ? L'équipe MENAO répond à",
        email: "contact@menao.fr",
        text: (company: string | null) =>
          `Votre accès à l'espace${company ? ` ${deMot(company)}` : " de votre entreprise"} est suspendu. Votre patron peut le réactiver depuis « Mon équipe ».`,
      },
    },
    // Aide et support de l'espace artisan, avec l'assistant (F-86, ADR 0236).
    helpCenter: {
      title: "Aide et support",
      subtitle: "Posez votre question : l'assistant connaît votre espace et votre compte.",
      assistantTitle: "Posez votre question",
      speaker: "MENAO",
      knows: "Connaît votre espace et votre compte",
      you: "Vous",
      // Lot A (ADR 0446) : les anciens « Guides pas à pas » menaient à des listes ; leurs sujets
      // deviennent des questions à l'assistant, qui répond étape par étape.
      quick: [
        "Qu'est-ce que je dois faire maintenant ?",
        "Comment envoyer mon premier devis ?",
        "Comment être payé en ligne ?",
        "Comment brancher mon agenda ?",
        "Comment régler ma secrétaire ?",
      ],
      quickLabel: "Questions fréquentes",
      suggestionsLabel: "Vous pourriez aussi demander",
      placeholder: "Votre question…",
      label: "Votre question à l'assistant",
      send: "Envoyer",
      typing: "L'assistant écrit…",
      unavailable:
        "L'assistant n'est pas disponible pour le moment. Réessayez dans un instant ou écrivez à l'équipe.",
      limit: "Pour aller plus loin, écrivez à l'équipe MENAO : elle vous répond par e-mail.",
      writeTeam: "Écrire à l'équipe",
      restart: "Nouvelle conversation",
      contactTitle: "Écrire à l'équipe MENAO",
      contactText: "Une question précise sur votre compte ? Nous vous répondons par e-mail.",
      email: "contact@menao.fr",
      contactForm: "Formulaire de contact",
      screens: {
        accueil: "Ouvrir l'accueil",
        demandes: "Ouvrir mes demandes",
        chantiers: "Ouvrir mes chantiers",
        agenda: "Ouvrir l'agenda",
        disponibilites: "Ouvrir mes disponibilités",
        messages: "Ouvrir mes messages",
        devis: "Ouvrir mes devis",
        factures: "Ouvrir mes factures",
        depenses: "Ouvrir mes dépenses",
        comptable: "Ouvrir « Mon comptable »",
        paiements: "Ouvrir les paiements",
        fiche: "Ouvrir ma fiche",
        documents: "Ouvrir mes documents",
        zone: "Ouvrir ma zone",
        metiers: "Ouvrir mes métiers",
        avis: "Ouvrir mes avis",
        grade: "Ouvrir mon niveau",
        profil: "Ouvrir Mon entreprise",
        formule: "Ouvrir ma formule",
      } as Record<string, string>,
    },
    accountant: {
      title: "Envoi au comptable",
      subtitle:
        "Chaque mois ou chaque trimestre, vos factures et vos dépenses de la période écoulée partent chez votre comptable : tableaux et pièces, par un lien de téléchargement valable 30 jours.",
      link: "Envoi au comptable",
      settingsTitle: "Réglages",
      enabled: "Envoyer automatiquement à mon comptable",
      email: "E-mail du comptable",
      period: "Rythme",
      periods: {
        mensuel: { label: "Chaque mois", detail: "Le 1er du mois, pour le mois précédent" },
        trimestriel: {
          label: "Chaque trimestre",
          detail: "Le 1er du trimestre, pour le trimestre précédent",
        },
      },
      parts: "À envoyer",
      invoices: "Mes factures (tableau et PDF)",
      expenses: "Mes dépenses (tableau et pièces)",
      save: "Enregistrer",
      saving: "Enregistrement…",
      saved: "Réglages enregistrés.",
      next: (date: string) => `Prochain envoi automatique : ${date}.`,
      off: "Envoi automatique désactivé : vous pouvez toujours envoyer à la main.",
      sendTitle: "Envoyer maintenant",
      sendLead: (period: string, email: string) =>
        `Envoie tout de suite l'export ${deMot(period)} à ${email}.`,
      saveFirst: "Enregistrez l'e-mail de votre comptable pour pouvoir lui envoyer un export.",
      send: (period: string) => `Envoyer ${period}`,
      sending: "Préparation et envoi…",
      sent: (period: string) => `Export ${deMot(period)} envoyé à votre comptable.`,
      // Second envoi de la même période (F-267).
      alreadySentNote: (date: string) => `Déjà envoyé le ${date}.`,
      resend: {
        title: (period: string, date: string, email: string) =>
          email
            ? `L'export ${deMot(period)} a déjà été envoyé le ${date} à ${email}.`
            : `L'export ${deMot(period)} a déjà été envoyé le ${date}.`,
        text: "Le renvoyer ? Votre comptable recevra une seconde fois les mêmes pièces.",
        confirm: "Renvoyer quand même",
        cancel: "Ne pas renvoyer",
      },
      sendErrors: {
        echec: "L'envoi n'a pas abouti. Réessayez dans un instant.",
        no_settings: "Enregistrez d'abord l'e-mail de votre comptable.",
        rate_limited: "Trop d'envois en peu de temps : réessayez dans une heure.",
        unavailable: "L'envoi est momentanément indisponible. Réessayez plus tard.",
      },
      historyTitle: "Derniers envois",
      historyEmpty: "Aucun envoi pour le moment.",
      // Chiffres de l'envoi au comptable (refonte « Nette », ADR 0253).
      figuresLabel: "Envoi au comptable en chiffres",
      figNext: "Prochain envoi",
      figNextShort: "prochain envoi",
      figNextOff: "désactivé",
      figNextHint: (period: string) => `automatique, pour ${period}`,
      figNextOffHint: "envoi automatique désactivé",
      figLast: "Dernier envoi",
      figLastShort: "dernier envoi",
      figLastNone: "aucun envoi pour le moment",
      figMissing: "Dépenses sans pièce",
      figMissingShort: "sans pièce",
      // Période de « Envoyer maintenant » (F-267) : le compteur concorde avec l'export.
      figMissingHint: (period: string) => `pour ${period} · ajoutez la facture ou le ticket`,
      kinds: { automatique: "Automatique", manuel: "À la main" },
      statuses: { envoye: "Envoyé", echec: "Échec" },
      historyLine: (date: string, recipient: string) => `${date} · ${recipient}`,
      counts: (invoices: number | null, expenses: number | null) =>
        [
          invoices === null ? null : `${invoices} facture${invoices > 1 ? "s" : ""}`,
          expenses === null ? null : `${expenses} dépense${expenses > 1 ? "s" : ""}`,
        ]
          .filter(Boolean)
          .join(" · "),
    },
    // Dépenses de l'artisan (F-62, ADR 0186) : achats et leurs pièces, rattachés aux chantiers.
    // Bibliothèque d'ouvrages et marge (F-141, ADR 0293).
    library: {
      title: "Bibliothèque",
      seeded: (n: number) =>
        n > 0
          ? `Votre bibliothèque est déjà remplie : ${n} ouvrage${n > 1 ? "s" : ""} repris de vos devis, au dernier prix. Ajoutez un coût quand vous voulez, pour voir votre marge.`
          : "Votre bibliothèque est prête : ajoutez vos ouvrages, ou ils viendront de vos prochains devis.",
      views: { ouvrages: "Ouvrages", fournitures: "Fournitures" },
      viewsLabel: "Contenu de la bibliothèque",
      search: "Rechercher",
      searchLabel: "Rechercher dans la bibliothèque",
      newWork: "Nouvel ouvrage",
      empty: "Aucun ouvrage pour l'instant. Ils arrivent avec vos devis, ou créez le premier.",
      noResult: "Aucun ouvrage ne correspond.",
      columns: {
        work: "Ouvrage",
        unit: "Unité",
        price: "Prix de vente HT",
        cost: "Coût",
        margin: "Marge",
        origin: "Origine",
      },
      origin: {
        compose: "Composé",
        devis: "Repris de vos devis",
        manuel: "Saisi",
        import: "Importé",
      } as Record<string, string>,
      costMissing: "Coût à ajouter",
      // Import du catalogue (F-148, ADR 0309-0310, maquette lot 42).
      importer: {
        button: "Importer",
        title: "Importer mon catalogue",
        steps: ["Fichier", "Colonnes", "Vérification"],
        stepsLabel: "Étapes de l'import",
        kindTitle: "Que contient votre fichier ?",
        kinds: {
          ouvrages: "Des ouvrages (prix de vente)",
          fournitures: "Des fournitures (prix d'achat)",
        } as Record<string, string>,
        drop: "Déposez votre fichier ici",
        dropHint: "Excel (.xlsx) ou CSV, 5 000 lignes au plus",
        choose: "Choisir un fichier",
        fileLabel: "Fichier du catalogue",
        dropNote:
          "Une ligne par article, une colonne par information. Pas besoin de modèle : gardez votre fichier tel qu'il est, nous reconnaissons les colonnes.",
        reading: "Lecture du fichier…",
        knownTitle: "Colonnes reconnues",
        knownLead:
          "Par leurs titres, même écrits autrement : « Libellé », « PU HT », « Px vente »…",
        known: [
          ["Désignation", "obligatoire"],
          ["Unité", "u, m², ml, h, forfait…"],
          ["Prix HT", "12,50 ou 12,50 €"],
          ["TVA", "facultative, 10 % par défaut"],
          ["Description", "facultative"],
          ["Référence, fournisseur", "fournitures"],
        ] as [string, string][],
        recognizedBanner: (n: number, total: number) =>
          `${n} colonne${n > 1 ? "s" : ""} reconnue${n > 1 ? "s" : ""} sur ${total}.`,
        recognizedNext: "Vérifiez-les, changez-en une si besoin, puis continuez.",
        fileSummary: (name: string, rows: number) =>
          `${name} · ${rows} ligne${rows > 1 ? "s" : ""}`,
        sheetInfo: (sheet: string | null, headerRow: number) =>
          [
            sheet ? `Feuille « ${sheet} »` : null,
            headerRow >= 0 ? `titres en ligne ${headerRow + 1}` : "sans ligne de titres",
          ]
            .filter(Boolean)
            .join(" · "),
        tooLong: "Seules les 5 000 premières lignes seront importées.",
        column: (letter: string, title: string) =>
          title ? `Colonne ${letter} · « ${title} »` : `Colonne ${letter}`,
        recognized: "Reconnue",
        unused: "Non utilisée",
        roleOf: (letter: string) => `Rôle de la colonne ${letter}`,
        roles: {
          designation: "Désignation",
          unit: "Unité",
          price_ouvrages: "Prix de vente HT",
          price_fournitures: "Prix d'achat HT",
          vat: "TVA",
          description: "Description",
          reference: "Référence",
          supplier: "Fournisseur",
          ignore: "Ignorer",
        } as Record<string, string>,
        previewCount: (shown: number, total: number) =>
          `Les ${shown} premières lignes sur ${total}`,
        needColumns: "Choisissez au moins la colonne Désignation et la colonne Prix.",
        changeFile: "Changer de fichier",
        next: "Continuer",
        back: "Colonnes",
        figures: {
          fresh: (kind: string) =>
            kind === "ouvrages" ? "nouveaux ouvrages à ajouter" : "nouvelles fournitures à ajouter",
          existing: "déjà dans votre bibliothèque",
          issues: "lignes à corriger",
        },
        existingTitle: (n: number, kind: string) =>
          `${kind === "ouvrages" ? (n > 1 ? "Les" : "L'") : n > 1 ? "Les" : "La"} ${n} ${
            kind === "ouvrages"
              ? `ouvrage${n > 1 ? "s" : ""} déjà présent${n > 1 ? "s" : ""}`
              : `fourniture${n > 1 ? "s" : ""} déjà présente${n > 1 ? "s" : ""}`
          }`,
        existingLead: "Même désignation et même unité qu'un article de votre bibliothèque.",
        update: "Mettre à jour leur prix",
        updateHint: (kind: string) =>
          kind === "ouvrages"
            ? "Le prix du fichier remplace l'ancien. Leur composition ne change pas."
            : "Le prix d'achat du fichier remplace l'ancien, daté d'aujourd'hui.",
        keep: "Les laisser tels quels",
        keepHint: "Seuls les nouveaux articles sont ajoutés.",
        issuesTitle: (n: number) =>
          `${n} ligne${n > 1 ? "s" : ""} ne ser${n > 1 ? "ont" : "a"} pas importée${n > 1 ? "s" : ""}`,
        issuesLead:
          "Corrigez-les dans votre fichier et importez-le de nouveau, ou ajoutez-les à la main ensuite.",
        issuesMore: (n: number) => `Et ${n} autre${n > 1 ? "s" : ""}.`,
        line: (n: number) => `Ligne ${n}`,
        reasons: {
          designation: () => "Désignation vide",
          too_long: () => "Désignation trop longue (200 caractères au plus)",
          price: (v: string) => `Prix illisible : « ${v} »`,
          missing_price: () => "Prix manquant",
          unit: (v: string) => `Unité inconnue : « ${v} »`,
          vat: (v: string) => `TVA inconnue : « ${v} »`,
        } as Record<string, (value: string) => string>,
        summaryTitle: "Ce qui sera importé",
        summaryMore: (n: number) => (n > 0 ? `Et ${n} autre${n > 1 ? "s" : ""}.` : ""),
        vatNote: "TVA du fichier, 10 % quand elle manque.",
        importButton: (n: number, kind: string) =>
          `Importer ${n} ${kind === "ouvrages" ? `ouvrage${n > 1 ? "s" : ""}` : `fourniture${n > 1 ? "s" : ""}`}`,
        updateButton: (n: number) => `Mettre à jour ${n} prix`,
        updateNote: (n: number) =>
          `${n > 1 ? `Les ${n} prix déjà présents seront mis à jour` : "Le prix déjà présent sera mis à jour"}.`,
        nothing: "Rien à importer : aucune ligne valide dans ce fichier.",
        done: (added: number, updated: number, kind: string) =>
          [
            added > 0
              ? `${added} ${kind === "fournitures" ? `fourniture${added > 1 ? "s" : ""} importée${added > 1 ? "s" : ""}` : `ouvrage${added > 1 ? "s" : ""} importé${added > 1 ? "s" : ""}`}`
              : null,
            updated > 0 ? `${updated} prix mis à jour` : null,
          ]
            .filter(Boolean)
            .join(", ") + ".",
        errors: {
          type: "Choisissez un fichier Excel (.xlsx) ou CSV. Un ancien fichier .xls : enregistrez-le en .xlsx.",
          size: "Fichier trop lourd : 5 Mo au plus.",
          upload: "Le fichier n'a pas pu être envoyé. Réessayez.",
          unreadable: "Fichier illisible : enregistrez-le en .xlsx ou en .csv, puis réessayez.",
          rate_limited: "Trop d'essais en une heure. Réessayez un peu plus tard.",
          forbidden: "Réservé au patron ou au chef d'équipe.",
          generic: "Le fichier n'a pas pu être lu. Réessayez dans un instant.",
        } as Record<string, string>,
      },
      // Prix d'achat repérés dans les factures (F-149, ADR 0311, maquette lot 43).
      invoices: {
        title: "Mes prix d'achat à jour",
        intro: [
          "MENAO compare les lignes de vos factures fournisseurs, déjà lues dans ",
          "Dépenses",
          ", à vos fournitures : par la référence, sinon par la désignation et l'unité.",
        ] as const,
        changedTitle: (n: number) => `${n} prix d'achat ${n > 1 ? "ont" : "a"} changé`,
        since: (date: string) => `Factures lues depuis le ${date}`,
        columns: {
          supply: "Fourniture",
          invoice: "Facture",
          current: "Prix actuel",
          next: "Nouveau prix",
          delta: "Écart",
        },
        matched: {
          reference: (ref: string) => `Reconnue : Réf. ${ref}`,
          designation: "Reconnue : même désignation",
        },
        source: (supplier: string | null, date: string) =>
          `${supplier ? `${supplier} · ` : ""}facture du ${date}`,
        noPrice: "à renseigner",
        select: (name: string) => `Mettre à jour le prix ${deMot(name)}`,
        jump: "Écart de plus de 30 % : décochée par défaut, à vérifier (conditionnement différent ?).",
        freshTitle: (n: number) =>
          `${n} article${n > 1 ? "s" : ""} pas encore dans vos fournitures`,
        freshLead: "Cochez ceux à ajouter, avec le prix de la facture.",
        add: (name: string) => `Ajouter ${name} à mes fournitures`,
        summaryTitle: "Ce qui va changer",
        summary: {
          updated: "Prix d'achat mis à jour",
          added: "Fournitures ajoutées",
          works: "Ouvrages recalculés",
        },
        button: (updated: number, added: number) =>
          updated > 0
            ? `Mettre à jour ${updated} prix${added > 0 ? `, ajouter ${added}` : ""}`
            : added > 0
              ? `Ajouter ${added} fourniture${added > 1 ? "s" : ""}`
              : "Laisser ces prix tels quels",
        note: "Les prix sont datés de la facture. Vos devis déjà envoyés ne changent pas.",
        empty:
          "Aucun prix d'achat n'a changé dans vos factures des 90 derniers jours. Les nouvelles factures lues dans Dépenses apparaîtront ici.",
        toExpenses: "Ouvrir Dépenses",
        banner: (changed: number, fresh: number) =>
          changed > 0
            ? `${changed} prix d'achat ${changed > 1 ? "ont" : "a"} changé dans vos factures.`
            : `${fresh} article${fresh > 1 ? "s" : ""} de vos factures ${fresh > 1 ? "ne sont" : "n'est"} pas encore dans vos fournitures.`,
        bannerLink: "Vérifier",
        done: (updated: number, added: number) =>
          [
            updated > 0 ? `${updated} prix d'achat mis à jour` : null,
            added > 0
              ? `${added} fourniture${added > 1 ? "s" : ""} ajoutée${added > 1 ? "s" : ""}`
              : null,
          ]
            .filter(Boolean)
            .join(", ") + (updated + added > 0 ? "." : "Factures passées en revue."),
        invalid: "La mise à jour n'a pas pu être faite. Rechargez la page et réessayez.",
        // Carte de la fiche d'une dépense (lot 44).
        expense: {
          title: (n: number) => `${n} prix d'achat ${n > 1 ? "ont" : "a"} changé`,
          text: (names: string[], total: number, trend: string) => {
            const shown = names.slice(0, 2);
            const more = total - shown.length;
            const list =
              more > 0
                ? `${shown.join(", ")} et ${more} autre${more > 1 ? "s" : ""}`
                : shown.join(" et ");
            if (total === 1) {
              return trend === "baisse"
                ? `Le prix ${deMot(list)} a baissé par rapport à vos fournitures.`
                : `Le prix ${deMot(list)} a augmenté par rapport à vos fournitures.`;
            }
            return trend === "hausse"
              ? `${list} sont plus chers que dans vos fournitures.`
              : trend === "baisse"
                ? `${list} sont moins chers que dans vos fournitures.`
                : `${list} n'ont plus le même prix que dans vos fournitures.`;
          },
          button: "Vérifier mes prix",
        },
      },
      // Augmenter ses prix en un geste (F-149, ADR 0312, maquette lot 43).
      raise: {
        button: "Augmenter mes prix",
        title: "Augmenter mes prix",
        rate: "Hausse",
        rateHint: "De 0,1 à 30 %.",
        presets: [200, 300, 500],
        scope: "Sur quoi ?",
        works: "Mes ouvrages à prix fixé",
        worksHint: (n: number) =>
          `${n} ouvrage${n > 1 ? "s" : ""} dont vous avez fixé le prix à la main.`,
        supplies: "Mes prix d'achat",
        suppliesHint: (n: number) =>
          `${n} fourniture${n > 1 ? "s" : ""}. Les ouvrages composés suivent.`,
        rounding: "Arrondi",
        roundings: {
          centime: "Au centime",
          dix: "Aux 10 centimes",
          euro: "À l'euro",
        } as Record<string, string>,
        note: "Les ouvrages composés suivent déjà vos réglages : pour eux, augmentez plutôt le prix de l'heure ou le coefficient.",
        preview: "Aperçu",
        previewCount: (shown: number, total: number) => `${shown} sur ${total}`,
        columns: {
          work: "Ouvrage",
          supply: "Fourniture",
          item: "Article",
          before: "Avant",
          after: "Après",
        },
        perUnit: (price: string, unit: string) => (unit ? `${price} / ${unit}` : price),
        nothing: "Aucun prix ne change avec ces réglages.",
        summary: (rate: string, works: number, supplies: number) =>
          `${rate} sur ${[
            works > 0 ? `${works} ouvrage${works > 1 ? "s" : ""}` : null,
            supplies > 0 ? `${supplies} prix d'achat` : null,
          ]
            .filter(Boolean)
            .join(" et ")}`,
        summaryEmpty: "Choisissez une hausse",
        summaryText:
          "Vos devis déjà envoyés ne changent pas. Les brouillons gardent leurs prix : la bibliothèque propose les nouveaux.",
        apply: "Appliquer la hausse",
        undoNote: "Annulable pendant 24 h, depuis la bibliothèque.",
        invalid: "Indiquez une hausse de 0,1 à 30 %, sur les ouvrages ou les prix d'achat.",
        failed: "La hausse n'a pas pu être appliquée. Réessayez dans un instant.",
        done: (rate: string, works: number, supplies: number) =>
          `Hausse ${deMot(rate.replace("+ ", ""))} appliquée : ${[
            works > 0 ? `${works} ouvrage${works > 1 ? "s" : ""}` : null,
            supplies > 0 ? `${supplies} prix d'achat` : null,
          ]
            .filter(Boolean)
            .join(" et ")}.`,
        undoUntil: (time: string) => `Annulable jusqu'à ${time}.`,
        undo: "Annuler la hausse",
        undone: (n: number) => `Hausse annulée : ${n} prix rétabli${n > 1 ? "s" : ""}.`,
        undoFailed: "Cette hausse ne peut plus être annulée.",
      },
      // Bibliothèque MENAO par défaut (F-147, ADR 0306-0307) : premier passage, liste, ouvrage.
      menao: {
        chip: "MENAO",
        startTitle: "Comment voulez-vous remplir votre bibliothèque ?",
        startLead: "Vous pourrez combiner les trois plus tard.",
        choiceLabel: "Point de départ de la bibliothèque",
        menaoTitle: "Démarrer avec la bibliothèque MENAO",
        menaoText:
          "Des ouvrages prêts à chiffrer pour vos métiers : désignation, unité, TVA, temps de pose et fournitures.",
        tradesLabel: "Vos métiers, repris de votre fiche",
        tradesHint: (n: number) =>
          `${n} ouvrage${n > 1 ? "s" : ""} copié${n > 1 ? "s" : ""} dans votre bibliothèque, modifiables. Temps de pose et quantités sont des repères MENAO.`,
        importTitle: "Importer mon catalogue",
        importText:
          "Un fichier Excel ou CSV : désignation, unité, prix. Nous reconnaissons les colonnes.",
        devisTitle: "Partir de mes devis",
        devisText: (n: number) =>
          n > 0
            ? `Vos ${n} ouvrage${n > 1 ? "s" : ""} déjà repris de vos devis, et ceux que vous ajouterez à la main.`
            : "Les ouvrages de vos prochains devis, et ceux que vous ajouterez à la main.",
        settingsTitle: "Pour chiffrer vos ouvrages",
        settingsLead:
          "Deux réglages suffisent : chaque prix de la bibliothèque en découle. Personne d'autre ne les voit.",
        settingsNote:
          "Prix d'achat × coefficient = prix de vente des fournitures. Le coût de l'heure, pour la marge, peut attendre.",
        create: "Créer ma bibliothèque",
        exampleTitle: "Exemple : cloison BA13, au m²",
        examplePose: (price: string) => `Pose : 0,35 h × ${price}`,
        exampleSupplies: (coef: string) => `Fournitures : vos prix d'achat × ${coef}`,
        exampleSuppliesValue: "selon vos prix",
        noTrade: "Choisissez au moins un métier.",
        invalid: "Vérifiez le prix de l'heure et le coefficient (0,5 à 10).",
        hourRequired: "Indiquez votre prix de vente de l'heure.",
        error: "La bibliothèque n'a pas pu être créée. Réessayez.",
        added: (n: number, trades: number) =>
          `${n} ouvrage${n > 1 ? "s" : ""} MENAO ajouté${n > 1 ? "s" : ""}${trades > 0 ? ` pour vos ${trades} métier${trades > 1 ? "s" : ""}` : ""}.`,
        addedNext:
          "Ajustez les temps de pose et mettez vos prix d'achat : la fourchette devient votre prix.",
        filtersLabel: "Filtrer par métier",
        all: (n: number) => `Tous (${n})`,
        mine: (n: number) => `Les miens (${n})`,
        pose: "Pose",
        indicative: "Votre prix indicatif HT",
        sourceFooter: (date: string) =>
          `Fourchettes : vos réglages + prix publics des fournitures au ${date}`,
        whereTitle: "D'où viennent ces prix ?",
        wherePose: "Pose",
        wherePoseText: " : repère MENAO de temps par unité × votre prix de l'heure.",
        whereSupplies: "Fournitures",
        whereSuppliesText:
          " : votre prix d'achat × votre coefficient. Tant qu'il manque, la fourchette des prix publics constatés en ligne, quand elle est disponible.",
        whereOwn:
          "Un artisan achète souvent moins cher : remplacez une fourniture par votre prix d'achat, et la fourchette laisse place à votre prix.",
        whereNote: "Ce sont des repères, pas des prix conseillés : vous fixez vos prix.",
      },
      count: (shown: number, total: number, withCost: number) =>
        `${shown} ouvrage${shown > 1 ? "s" : ""} sur ${total} · coût renseigné pour ${withCost}`,
      settings: {
        title: "Mes réglages de chiffrage",
        lead: "Une fois pour toutes. Le prix de vente de chaque ouvrage en découle.",
        hourCost: "Coût d'une heure",
        hourCostHint: "Salaire chargé, ou la rémunération que vous visez.",
        hourPrice: "Prix de vente de l'heure",
        coef: "Coefficient fournitures",
        coefHint: "Prix d'achat × coefficient = prix de vente (1,30 par exemple).",
        alert: "Seuil d'alerte de marge (%)",
        alertHint: "Facultatif. Sans seuil, pas d'alerte.",
        note: "La marge s'affiche en taux de marque : la part du prix de vente qui vous reste.",
        save: "Enregistrer",
        saved: "Réglages enregistrés.",
        invalid: "Vérifiez les montants, le coefficient (0,5 à 10) et le seuil (0 à 90 %).",
      },
      supplies: {
        title: "Mes fournitures",
        lead: "Vos prix d'achat HT, remises comprises. Ils restent privés.",
        designation: "Désignation",
        reference: "Référence",
        supplier: "Fournisseur",
        unit: "Unité",
        price: "Prix d'achat HT",
        priceOn: "Date du prix",
        waste: "Perte (%)",
        add: "Ajouter une fourniture",
        save: "Enregistrer",
        saved: "Fourniture enregistrée.",
        remove: (name: string) => `Supprimer ${name}`,
        removed: "Fourniture supprimée.",
        inUse:
          "Cette fourniture est utilisée dans un ouvrage : retirez-la d'abord de sa composition.",
        old: "Prix à vérifier",
        // Fourniture copiée de la bibliothèque MENAO (F-147) : prix d'achat pas encore saisi.
        missing: "À renseigner",
        empty: "Aucune fourniture pour l'instant.",
        invalid: "Indiquez la désignation et un prix d'achat valide.",
      },
      work: {
        back: "Bibliothèque",
        newTitle: "Nouvel ouvrage",
        clientTitle: "Ce que voit le client",
        clientBadge: "Sur le devis",
        designation: "Désignation",
        description: "Description",
        descriptionNote: "(facultative)",
        unit: "Unité",
        vat: "TVA par défaut",
        lineType: "Type de ligne",
        display: "Sur le devis",
        displayLine: "Une ligne",
        displayLineHint: "La composition reste privée",
        displayDetail: "Détaillé",
        displayDetailHint: "Fournitures et main d'œuvre séparées",
        displayNote:
          "Dépannage, réparation, entretien : un décompte détaillé peut être exigé. Point à faire confirmer.",
        compoTitle: "Composition",
        private: "Visible par vous seul",
        element: "Élément",
        quantity: "Quantité",
        unitCost: "Prix d'achat",
        costColumn: "Coût",
        cost: "Coût",
        kinds: { fourniture: "Fourniture", heures: "Main d'œuvre", frais: "Autre frais" } as Record<
          string,
          string
        >,
        addSupply: "Une fourniture",
        addHours: "Des heures",
        addOther: "Un autre frais",
        chooseSupply: "Choisir une fourniture",
        noSupplies: "Ajoutez d'abord vos fournitures dans l'onglet Fournitures.",
        otherLabel: "Libellé du frais",
        hourCost: "Votre coût horaire",
        // Ouvrage MENAO (F-147) : repère de pose, prix publics, prix d'achat en ligne, prix retenu.
        poseTitle: "Temps de pose",
        poseHint: "Repère MENAO : ajustez-le à votre rythme",
        myPurchase: "Mon prix d'achat",
        publicPrices: (low: string, high: string) => `Prix publics ${low} – ${high}`,
        publicSource: (source: string | null, date: string | null) =>
          [source, date].filter(Boolean).join(" · "),
        publicNote: "Prix publics TTC des enseignes, convertis en HT.",
        indicativeTitle: "Votre prix indicatif",
        suppliesRange: (coef: string) => `Fournitures × ${coef}`,
        pickTitle: "Prix retenu sur vos devis",
        picks: { bas: "Bas", milieu: "Milieu", haut: "Haut", main: "À la main" } as Record<
          string,
          string
        >,
        pickValue: (pick: string, price: string, unit: string) => `${pick} : ${price} HT / ${unit}`,
        rangeNote: "Mettez vos prix d'achat : la fourchette se resserre jusqu'à votre prix exact.",
        removeComponent: (name: string) => `Retirer ${name}`,
        removeColumn: "Retirer",
        fieldOf: (label: string, name: string) => `${label} : ${name}`,
        pricingTitle: "Prix et marge",
        costLine: "Coût (déboursé sec)",
        suppliesLine: (cost: string, coef: string) => `Fournitures ${cost} × ${coef}`,
        hoursLine: (hours: string, price: string) => `Main d'œuvre ${hours} h × ${price}`,
        otherLine: (cost: string, coef: string) => `Autres frais ${cost} × ${coef}`,
        salePrice: "Prix de vente HT",
        margin: (amount: string) => `Marge ${amount}`,
        rate: (rate: string) => `${rate} du prix`,
        loss: "Vendu à perte",
        manual: "Fixer le prix à la main",
        manualLabel: "Prix fixé à la main (HT)",
        computed: "Revenir au prix calculé",
        unknownCost: "Coût inconnu : ajoutez la composition pour voir votre marge.",
        missingSettings:
          "Réglez le coût et le prix de vente de l'heure dans « Mes réglages de chiffrage » pour chiffrer la main d'œuvre.",
        rateNote: (onCost: string) =>
          `Taux de marque : la part du prix de vente qui vous reste. Sur le coût, ce serait ${onCost} : même somme, autre calcul.`,
        save: "Enregistrer",
        saved: "Ouvrage enregistré.",
        delete: "Supprimer l'ouvrage",
        deleteConfirm: "L'ouvrage sort de la bibliothèque. Vos devis ne changent pas.",
        deleteYes: "Oui, supprimer",
        invalid: "Vérifiez la désignation, les quantités et les montants.",
        error: "L'ouvrage n'a pas pu être enregistré. Réessayez.",
      },
    },
    expenses: {
      title: "Dépenses",
      subtitle:
        "Vos achats et leurs factures, rattachés à vos chantiers. MENAO ne paie rien : vous suivez ce qu'il reste à payer.",
      add: "Ajouter une dépense",
      export: "Exporter (CSV)",
      empty:
        "Aucune dépense pour le moment. Photographiez une facture ou un ticket : MENAO lit les montants pour vous.",
      noResults: "Aucune dépense ne correspond.",
      filtersLabel: "Filtrer les dépenses",
      filters: { toutes: "Toutes", a_payer: "À payer", en_retard: "En retard", paye: "Payées" },
      searchLabel: "Rechercher une dépense",
      searchPlaceholder: "Titre, fournisseur ou numéro",
      searchSubmit: "Rechercher",
      summaryLabel: "Reste à payer",
      toPay: (amount: string) => `À payer : ${amount}`,
      overdue: (amount: string) => `dont ${amount} en retard`,
      nothingToPay: "Tout est payé.",
      statuses: { a_payer: "À payer", en_retard: "En retard", paye: "Payée" },
      // « avoir » : avoir d'un fournisseur reçu par facture électronique (lot 119), jamais choisi.
      kinds: { facture: "Facture", ticket: "Ticket", avoir: "Avoir" },
      categories: {
        materiaux: "Matériaux",
        outillage: "Outillage",
        location: "Location",
        sous_traitance: "Sous-traitance",
        carburant: "Carburant et déplacements",
        abonnements: "Logiciel et abonnements",
        autre: "Autre",
      },
      toClassify: "À classer",
      ht: (amount: string) => `${amount} HT`,
      open: (title: string) => `Ouvrir la dépense ${title}`,
      // « À vérifier » (lot 115 C, F-302, ADR 0495, maquette P115Boite) : dépôt groupé et pièces en
      // attente de validation. Textes de la maquette, plus ceux qu'impose le fonctionnement
      // (avancement, échecs, pièce non lue, mise à l'écart).
      inbox: {
        dropTitle: "Déposez vos factures ici",
        dropText: "Jusqu'à 20 d'un coup, PDF ou photos. MENAO les lit une par une.",
        choose: "Choisir des fichiers",
        // Adresse de transfert par e-mail (F-304, ADR 0497, maquette P115Boite).
        emailTitle: "Ou transférez-les par e-mail",
        emailCopy: "Copier",
        emailCopied: "Copié",
        progress: (done: number, total: number) => `Lecture ${done} sur ${total}…`,
        tooMany: (max: number) => `Seuls les ${max} premiers fichiers ont été déposés.`,
        failed: (n: number) =>
          n > 1
            ? `${n} fichiers n'ont pas pu être déposés. Réessayez.`
            : "1 fichier n'a pas pu être déposé. Réessayez.",
        rateLimited: "Trop de dépôts en une heure. Réessayez un peu plus tard.",
        title: "À vérifier",
        validateAll: (n: number) => `Tout valider (${n})`,
        open: "Ouvrir",
        validate: "Valider",
        dismiss: "Écarter",
        dismissConfirm: "Écarter cette pièce ? Elle sera supprimée.",
        unread: "Pièce non lue",
        incomplete: "À compléter",
        duplicateRecorded: (day: string) => `Déjà saisie le ${day} ?`,
        duplicatePending: "En double dans cette liste ?",
        actionFailed: "L'action n'a pas abouti. Réessayez.",
        sources: {
          depot_groupe: "Dépôt groupé",
          email: "Reçue par e-mail",
          ticket: (firstName: string) => `Envoyée par ${firstName}`,
          ticketAnonymous: "Envoyée par votre équipe",
          facture_electronique: "Facture électronique",
        },
      },
      // Facture électronique reçue par la plateforme agréée (lot 119, F-312, ADR 0503, maquette
      // P119Reception) : montants verrouillés, refus avec motif, fichier d'origine.
      received: {
        badge: "Facture électronique",
        locked: "Les montants viennent du fournisseur, ils ne se modifient pas.",
        original: "Fichier d'origine",
        refuse: "Refuser la facture",
        refuseHelp:
          "Le fournisseur sera prévenu par la plateforme. La facture reste gardée, marquée refusée.",
        reasonsLabel: "Motif du refus",
        reasons: {
          prix: "Prix incorrect",
          deja_payee: "Déjà payée",
          pas_pour_nous: "Pas pour nous",
          doublon: "En double",
          autre: "Autre raison",
        },
        note: "Note (facultative)",
      },
      // Réception par la plateforme agréée (décision D13) : « Bientôt » tant que l'interrupteur est
      // fermé, puis l'état du raccordement (lot 120, ADR 0504), qui se règle dans Mon entreprise.
      einvoice: {
        button: "Factures électroniques",
        soon: "Bientôt",
        text: "Réception automatique des factures électroniques de vos fournisseurs : bientôt disponible.",
        linked: "Factures électroniques : reliée",
        toConnect: "Factures électroniques : dans Mon entreprise",
      },
      form: {
        newTitle: "Nouvelle dépense",
        editTitle: "Modifier la dépense",
        back: "Dépenses",
        document: {
          title: "Pièce",
          lead: "Photographiez la facture ou le ticket, ou choisissez un fichier : MENAO lit les montants pour vous.",
          camera: "Prendre en photo",
          file: "Choisir un fichier",
          hint: "PDF, JPEG ou PNG, 10 Mo au plus.",
          chosen: (name: string) => `Pièce choisie : ${name}`,
          current: "Une pièce est enregistrée. Choisissez-en une autre pour la remplacer.",
          remove: "Retirer la pièce choisie",
          tooLarge: "Fichier trop lourd : 10 Mo au plus.",
          uploadFailed: "La pièce n'a pas pu être envoyée. Réessayez.",
          // Refonte « Nette » (lot 45, ADR 0314).
          dropTitle: "Déposez la facture ou le ticket",
          dropText:
            "MENAO lit le fournisseur, les montants et les lignes pour vous. Il ne reste qu'à vérifier.",
          dropHint: "PDF, JPEG ou PNG, 10 Mo au plus",
          noDocument: "Sans pièce : remplissez simplement la dépense à droite.",
          noDocumentBelow: "Sans pièce : remplissez simplement la dépense ci-dessous.",
          change: "Changer de fichier",
          open: "Ouvrir la pièce",
          previewAlt: "Aperçu de la pièce",
        },
        /** Chantier proposé d'après la pièce lue (lot 115 B, F-301, ADR 0494). */
        proposal: {
          title: "Chantier proposé",
          written: (
            kind: string,
            hint: { reference?: string; clientName?: string; deliveryAddress?: string },
          ) =>
            `Écrit sur ${kind === "ticket" ? "le ticket" : "la facture"} : « ${[
              hint.reference && `Réf. chantier ${hint.reference}`,
              hint.clientName && `client ${hint.clientName}`,
              hint.deliveryAddress &&
                `livraison ${/^\d/.test(hint.deliveryAddress) ? "au" : "à"} ${hint.deliveryAddress}`,
            ]
              .filter(Boolean)
              .join(", ")} »`,
          confirm: "C'est bien ça",
          change: "Changer",
        },
        reading: {
          progress: "Lecture de la pièce…",
          done: "Champs remplis d'après la pièce : vérifiez-les avant d'enregistrer.",
          doneTitle: "Facture lue par l'IA.",
          doneText: "Fournisseur, montants et lignes remplis : vérifiez-les.",
          failed: "La pièce n'a pas pu être lue : remplissez les champs.",
          warnings: {
            illisible: "La pièce est difficile à lire : rien n'a été rempli.",
            autre_document:
              "Ce document ne ressemble ni à une facture ni à un ticket : rien n'a été rempli.",
            totaux_incoherents:
              "Les totaux lus ne tombent pas juste (HT + TVA ≠ TTC) : vérifiez les montants.",
            montants_incomplets: "Les montants n'ont pas pu être lus en entier : complétez-les.",
          },
        },
        fields: {
          title: "Titre",
          titleHint:
            "Quelques mots sur l'achat, par exemple « Tableau électrique et disjoncteurs ».",
          supplier: "Fournisseur",
          reference: "Numéro de la pièce",
          kind: "Type de pièce",
          category: "Catégorie",
          categoryNone: "Choisir une catégorie",
          issuedOn: "Date de la pièce",
          dueOn: "Échéance de paiement",
          dueOnHint: "Facultatif : passé cette date, la dépense est « en retard ».",
          totalHt: "Montant HT",
          totalTva: "Montant de la TVA",
          totalTtc: "Total TTC",
          totalTtcComputed: "Total TTC, calculé",
          chantier: "Chantier",
          chantierHint: "Pour suivre ce que coûte chaque chantier.",
          chantierNone: "À classer (aucun chantier)",
          paid: "Déjà payée",
          paidHint: "Sinon, elle reste dans « À payer ».",
          addNote: "Ajouter une note",
          paidOn: "Date du paiement",
          notes: "Note",
          notesHint: "Facultatif, visible de vous seul.",
        },
        lines: {
          title: "Lignes lues sur la pièce",
          remove: (designation: string) => `Retirer la ligne ${designation}`,
          count: (n: number) => `${n} ligne${n > 1 ? "s" : ""}`,
          note: "Elles servent à repérer les prix d'achat qui changent dans votre bibliothèque.",
        },
        cards: { expense: "La dépense", amounts: "Montants" },
        save: "Enregistrer la dépense",
        saveEdit: "Enregistrer les modifications",
        saving: "Enregistrement…",
        cancel: "Annuler",
      },
      detail: {
        back: "Dépenses",
        edit: "Modifier",
        markPaid: "Marquer comme payée",
        markUnpaid: "Marquer comme non payée",
        paidOn: (date: string) => `Payée le ${date}`,
        dueOn: (date: string) => `Échéance le ${date}`,
        overdueSince: (date: string) => `En retard depuis le ${date}`,
        delete: "Supprimer la dépense",
        deleteConfirm: "Supprimer cette dépense et sa pièce ? C'est définitif.",
        deleteSubmit: "Supprimer définitivement",
        document: "Pièce",
        noDocument: "Aucune pièce : ajoutez-la depuis « Modifier ».",
        openDocument: "Ouvrir la pièce",
        documentAlt: (title: string) => `Pièce de la dépense ${title}`,
        documentFailed:
          "La dépense est enregistrée, mais la pièce n'a pas pu être rangée : ajoutez-la de nouveau depuis « Modifier ».",
        info: "Informations",
        rows: {
          supplier: "Fournisseur",
          reference: "Numéro",
          chantier: "Chantier",
          issuedOn: "Date",
          dueOn: "Échéance",
          kind: "Type",
          category: "Catégorie",
          notes: "Note",
        },
        totals: { ht: "Total HT", tva: "TVA", ttc: "Total TTC" },
        lines: "Lignes lues sur la pièce",
        lineQuantity: (quantity: string, unit: string | null) =>
          unit ? `${quantity} ${unit}` : quantity,
      },
      csv: {
        filename: "depenses-menao.csv",
        headers: [
          "Date",
          "Fournisseur",
          "Numéro",
          "Titre",
          "Type",
          "Catégorie",
          "Chantier",
          "Total HT",
          "TVA",
          "Total TTC",
          "Échéance",
          "Payée le",
        ],
      },
    },
    // « Recommander un partenaire » (ADR 0174) : réseau de parrainage, le client décide.
    // Limites des formules (F-139, ADR 0290) : prévenir sans bloquer.
    // Bilan de l'essai (F-233, ADR 0431) : chiffres de l'entreprise, 15 derniers jours de l'essai.
    trialSummary: {
      title: (days: number) =>
        days > 1
          ? `Votre essai se termine dans ${days} jours. Pendant votre essai :`
          : "Votre essai se termine demain. Pendant votre essai :",
      calls: (n: number) => (n > 1 ? `Manon a pris ${n} appels.` : "Manon a pris 1 appel."),
      quotes: (n: number) =>
        n > 1 ? `${n} devis préparés avec elle.` : "1 devis préparé avec elle.",
      reminders: (n: number) => (n > 1 ? `${n} impayés relancés.` : "1 impayé relancé."),
      cta: (plan: string) => `Voir ma formule ${plan}`,
    },
    planLimits: {
      plans: { base: "Base", premium: "Premium", entreprise: "Ultimate" } as Record<string, string>,
      proche: (received: number, limit: number, plan: string, next: string) =>
        `${received} demandes reçues sur ${limit} ce mois-ci avec la formule ${plan}. Passez à ${next} pour en recevoir davantage.`,
      atteinte: (limit: number, plan: string, next: string) =>
        `Vous avez reçu les ${limit} demandes du mois prévues par la formule ${plan}. Passez à ${next} pour en recevoir davantage.`,
      depassee: (received: number, limit: number, plan: string, next: string) =>
        `${received} demandes reçues ce mois-ci, au-delà des ${limit} prévues par la formule ${plan}. Passez à ${next} pour en recevoir davantage.`,
      // Lot 117 (ADR 0501) : demandes signalées et retenues, hors du décompte.
      uncounted: (n: number) =>
        n > 1 ? `${n} demandes signalées ne comptent pas.` : "1 demande signalée ne compte pas.",
      cta: "Voir les formules",
    },
    // Appels d'offres et DPGF (F-136, ADR 0287) : formule Ultimate.
    tenders: {
      tabsLabel: "Sections des demandes",
      tabRequests: "Demandes",
      tabTenders: "Appels d'offres",
      title: "Appels d'offres",
      subtitle: "Les demandes des particuliers, et les appels d'offres des architectes.",
      // Refonte « Nette » (lot 51, maquette DpgfTableau) : risque d'un forfait sous-estimé.
      riskTitle: (n: number) =>
        n > 1
          ? `${n} postes sous-estimés au DPGF de l'architecte.`
          : "1 poste sous-estimé au DPGF de l'architecte.",
      riskText: "Au forfait, ces travaux seraient à votre charge si vous gardiez ses quantités.",
      riskAmount: (amount: string) => `+${amount} HT`,
      // Écran d'attente pendant la lecture par l'IA : étapes au fil du temps, dernière en cours.
      waiting: {
        duration: "Environ une minute",
        quick: "Quelques secondes",
        long: "Un peu plus long que d'habitude, la lecture continue",
        done: "(terminé)",
        factTitle: "Le saviez-vous ?",
        rooms: [
          { name: "Séjour", area: "28,4 m²" },
          { name: "Chambre", area: "12,1 m²" },
          { name: "Cuisine", area: "9,8 m²" },
          { name: "SdB", area: "4,6 m²" },
          { name: "Chambre 2", area: "11,3 m²" },
        ],
        table: { designation: "Désignation", quantity: "Qté", unit: "U" },
        plan: {
          title: "Lecture de vos plans",
          steps: [
            "Envoi des plans",
            "Lecture de l'échelle et des cotes",
            "Repérage des pièces",
            "Calcul des surfaces",
            "Comptage des portes et fenêtres",
          ],
          facts: [
            "Chaque pièce et chaque surface restent modifiables : vous gardez la main sur le relevé.",
            "Une cote illisible ? La pièce est marquée « à vérifier » plutôt qu'inventée.",
            "Les quantités du DPGF suivent des règles affichées : vous voyez d'où vient chaque chiffre.",
            "L'Excel et le PDF s'ouvrent quand vous cochez « J'ai vérifié les quantités ».",
          ],
        },
        dpgf: {
          title: "Lecture du DPGF",
          steps: [
            "Envoi du document",
            "Lecture des pages",
            "Repérage des lots",
            "Relevé des postes et des quantités",
            "Préparation du tableau",
          ],
          facts: [
            "Chaque ligne lue reste modifiable avant le chiffrage.",
            "Une ligne illisible est signalée plutôt qu'inventée.",
            "Vous retrouvez les lots et les postes de l'architecte, prêts à chiffrer.",
          ],
        },
      },
      locked: {
        title: "Inclus dans la formule Ultimate",
        body: "Déposez le DPGF de l'architecte : MENAO le lit, propose vos prix habituels pour chaque poste, et le remplit au format de l'architecte, avec un PDF prêt à joindre à votre offre.",
        cta: "Voir les formules",
      },
      newTitle: "Nouvel appel d'offres",
      newLead: "Déposez le DPGF vierge de l'architecte, ou seulement ses plans.",
      // DPGF créé depuis les plans (F-140, ADR 0291).
      modes: {
        legend: "Ce que l'architecte vous a envoyé",
        dpgf: "J'ai le DPGF de l'architecte",
        dpgfHint: "Son tableau en Excel ou en PDF : MENAO le lit et reprend vos prix.",
        plans: "J'ai seulement les plans",
        plansHint:
          "MENAO relève les pièces et les mesures sur les plans, puis prépare le DPGF de vos lots.",
        new: "Nouveau",
      },
      // « Comment ça marche » à côté du dépôt (maquettes des lots 34 et 35).
      how: {
        title: "Comment ça marche",
        dpgf: [
          "MENAO lit le DPGF de l'architecte : lots, postes, unités et quantités.",
          "Il propose pour chaque poste votre prix habituel, repris de votre bibliothèque ou de vos devis.",
          "Vous vérifiez les quantités et ajustez vos prix.",
          "Vous rendez le DPGF dans le fichier de l'architecte, avec un PDF, et vous passez en devis.",
        ],
        plans: [
          "MENAO relève ce qui est écrit sur les plans : pièces, surfaces, hauteur sous plafond, portes, fenêtres, appareils ; sur un plan de terrain, les surfaces, linéaires et altitudes.",
          "Vous corrigez le relevé et choisissez les revêtements de chaque pièce.",
          "MENAO calcule les quantités de vos lots et montre chaque calcul.",
          "Vous vérifiez, puis vous chiffrez avec vos prix comme un DPGF reçu.",
        ],
        plansNote:
          "MENAO ne devine jamais une mesure : ce qui n'est pas écrit sur le plan reste « à compléter ». C'est un forfait : vous restez responsable de vos quantités.",
      },
      // Zone de dépôt des fichiers (maquette du lot 35).
      drop: {
        choose: "Choisir le fichier",
        choosePlans: "Choisir les plans",
        addPlan: "Ajouter un plan",
        dpgfHint: "Excel (.xlsx) ou PDF, 15 Mo au plus, ou glissez-le ici",
        plansHint: "PDF, JPG ou PNG, 15 Mo par fichier, ou glissez-les ici",
        xlsx: "Excel : MENAO le remplit tel quel",
        pdfDpgf: "PDF : lu par l'IA, à vérifier ligne à ligne",
        pdfPlan: "PDF : exporté du logiciel de l'architecte, les mesures y sont écrites",
        photo: "Photo d'un plan papier : lecture moins sûre, chaque mesure sera à vérifier",
        remove: (name: string) => `Retirer ${name}`,
      },
      plan: {
        files: "Plans de l'architecte",
        filesHint:
          "PDF exporté du logiciel de l'architecte de préférence : les mesures y sont écrites. Une photo d'un plan papier est lue aussi, avec des mesures à vérifier. 10 fichiers au plus, 15 Mo chacun.",
        trades: "Lots à préparer",
        tradesHint: "Vos métiers sont cochés. Un lot par métier dans le DPGF.",
        otherTrades: "Un autre métier",
        submit: "Lire les plans",
        reading: "Lecture des plans…",
        duration: "Environ une minute de lecture.",
        errors: {
          files: "Choisissez au moins un plan, en PDF, JPG ou PNG.",
          tooMany: "Déposez 10 plans au plus.",
          tooLarge: "Un plan dépasse 15 Mo.",
          trades: "Choisissez au moins un métier.",
        },
        readOk: (rooms: number) =>
          `Plans lus : ${rooms} pièce${rooms > 1 ? "s" : ""} relevée${rooms > 1 ? "s" : ""}. Vérifiez chaque mesure avant de continuer.`,
        status: {
          not_plan:
            "Ces fichiers ne ressemblent pas à des plans. Déposez les plans de l'architecte ou du géomètre : niveaux, coupes, plan de masse, plan de terrain.",
          unreadable:
            "Ces plans n'ont pas pu être lus (fichier abîmé, ou photo trop floue). Déposez le PDF de l'architecte de préférence.",
          too_large:
            "Les plans dépassent 20 Mo ensemble. Déposez seulement les plans de niveaux et les coupes.",
          too_long:
            "Ces plans comptent trop de pièces pour être lus en une fois. Déposez-les niveau par niveau.",
          no_sheet: "Aucun plan à lire.",
          unavailable:
            "La lecture des plans est momentanément indisponible. Réessayez dans quelques minutes.",
          rate_limited: "Trop de lectures en peu de temps. Réessayez dans une heure.",
          // Lectures de plans du mois (F-233, ADR 0431).
          quota:
            "Vous avez utilisé les lectures de plans comprises ce mois-ci. Elles reviennent le 1er du mois ; d'ici là, vous pouvez toujours importer un DPGF Excel ou PDF.",
          forbidden: "Les appels d'offres sont inclus dans la formule Ultimate.",
          error: "Les plans n'ont pas pu être lus. Réessayez.",
        } as Record<string, string>,
        warnings: {
          sans_surfaces:
            "Aucune surface n'est écrite sur ces plans : indiquez la surface et le périmètre de chaque pièce.",
          tronque: "Plus de 200 pièces : seules les 200 premières sont reprises.",
          photo: "Des mesures viennent d'une photo de plan : vérifiez-les en priorité.",
        } as Record<string, string>,
        retry: "Relire les plans",
        summaryTitle: "MENAO a lu vos plans",
        summary: {
          scale: (scale: string) => `Échelle ${scale} lue dans le cartouche`,
          read: (n: number) =>
            `${n} surface${n > 1 ? "s" : ""} écrite${n > 1 ? "s" : ""} sur le plan, reprise${n > 1 ? "s" : ""} telle${n > 1 ? "s" : ""} quelle${n > 1 ? "s" : ""}`,
          computed: (n: number) =>
            `${n} surface${n > 1 ? "s" : ""} absente${n > 1 ? "s" : ""} du plan, calculée${n > 1 ? "s" : ""} avec les cotes`,
          toCheck: (n: number) =>
            `${n} pièce${n > 1 ? "s" : ""} à vérifier (photo ou lecture incertaine)`,
          missing: (n: number) => `${n} pièce${n > 1 ? "s" : ""} avec une mesure à compléter`,
        },
        filesTitle: "Plans déposés",
        tradesTitle: "Lots à préparer",
        roomsTitle: (n: number) => `${n} pièce${n > 1 ? "s" : ""} relevée${n > 1 ? "s" : ""}`,
        roomsLabel: "Pièces relevées",
        columns: {
          name: "Pièce",
          level: "Niveau",
          area: "Surface (m²)",
          perimeter: "Périmètre (ml)",
          height: "Hauteur (m)",
          wet: "Pièce humide",
          habitable: "Habitable",
          source: "Origine",
        },
        fieldOf: (label: string, room: string) => `${label} : ${room}`,
        source: {
          plan: (page: number | null) => (page ? `Lu p. ${page}` : "Lu sur le plan"),
          cotes: "Calculé (cotes)",
          photo: "Photo : à vérifier",
          saisi: "Saisi",
          estime: "Estimé",
          trace: "Tracé à la main",
          uncertain: "À vérifier",
          missing: "À compléter",
        },
        openPage: (page: number) => `Ouvrir la page ${page}`,
        addRoom: "Ajouter une pièce",
        removeRoom: (name: string) => `Retirer ${name || "la pièce"}`,
        countsTitle: "Aussi relevé sur les plans",
        countsHint: "Comptés avec les symboles du plan. Corrigez si besoin.",
        counts: {
          portes: "Portes intérieures",
          fenetres: "Fenêtres et baies",
          wc: "WC",
          lavabos: "Lavabos, vasques",
          douches: "Douches",
          baignoires: "Baignoires",
          eviers: "Éviers",
          escaliers: "Escaliers",
        } as Record<string, string>,
        save: "Enregistrer le relevé",
        saved: "Relevé enregistré.",
        // Relevé d'un plan de terrain : ouvrages mesurés (F-158, maquette du lot 52).
        works: {
          readOk: (works: number, rooms: number) =>
            `Plans lus : ${works} ouvrage${works > 1 ? "s" : ""} relevé${works > 1 ? "s" : ""}${
              rooms > 0 ? ` et ${rooms} pièce${rooms > 1 ? "s" : ""}` : ""
            }. Vérifiez chaque quantité avant de continuer.`,
          title: (n: number) => `${n} ouvrage${n > 1 ? "s" : ""} relevé${n > 1 ? "s" : ""}`,
          label: "Ouvrages relevés",
          add: "Ajouter un ouvrage",
          edit: (name: string) => `Modifier ${name || "l'ouvrage"}`,
          done: (name: string) => `Terminer ${name || "l'ouvrage"}`,
          remove: (name: string) => `Retirer ${name || "l'ouvrage"}`,
          columns: {
            name: "Ouvrage",
            kind: "Mesure",
            quantity: "Quantité",
            unit: "U.",
            source: "Origine",
            trade: "Lot",
          },
          kinds: {
            surface: "Surface",
            lineaire: "Linéaire",
            volume: "Volume",
            nombre: "Nombre",
          } as Record<string, string>,
          units: { surface: "m²", lineaire: "ml", volume: "m³", nombre: "u" } as Record<
            string,
            string
          >,
          noTrade: "Aucun lot",
          source: {
            plan: "Plan",
            calcul: "Calculé",
            compte: "Compté",
            saisi: "Saisi",
            check: "À vérifier",
            missing: "À compléter",
          },
          detail: {
            page: (page: number) => `p. ${page}`,
            counted: (page: number | null) => (page ? `symboles, p. ${page}` : "symboles"),
            photo: (page: number | null) => (page ? `photo, p. ${page}` : "photo"),
            missing: "non écrit sur le plan",
          },
          note: "Une quantité n'est calculée qu'avec des valeurs lues sur les plans (surface et hauteur d'un volume, cotes d'une façade, surface au sol et pente d'un versant) ; le calcul est affiché. Un ouvrage sans lot sert de repère et ne va dans aucun lot.",
          lotsTitle: "Lots préparés",
          lotCount: (n: number) => `${n} ouvrage${n > 1 ? "s" : ""}`,
          lotsNote:
            "Chaque ouvrage va dans le lot du métier concerné. Vous pouvez le changer de lot.",
          okText:
            "Corrigez une valeur d'un clic : elle passe en « Saisi ». Un ouvrage sans quantité reste à compléter dans le DPGF.",
          toDpgf: "Préparer le DPGF",
          redoDpgf: "Recréer le DPGF",
          preparing: "Préparation du DPGF…",
          save: "Enregistrer les ouvrages",
          saved: "Ouvrages enregistrés.",
          invalid:
            "Vérifiez les ouvrages : un nom pour chacun, une quantité positive (un nombre entier pour les unités).",
          viewerHint: "Cliquez un ouvrage du tableau pour afficher la page où il a été lu.",
          pageType: (type: string) => `Type de page reconnu : ${type}`,
          pageTypes: {
            niveau: "plan de niveau",
            coupe: "coupe",
            facade: "façade",
            toiture: "plan de toiture",
            masse: "plan de masse",
            coupe_terrain: "coupe du terrain",
            reseaux: "réseaux",
            autre: "autre page",
          } as Record<string, string>,
          // Existant et projet (ADR 0340).
          roles: {
            summary: (list: string) => `Plans lus : ${list}`,
            existing: (label: string) => `${label} (existant)`,
            kept: "Le plan de l'existant sert aux déposes ; surfaces, tracés et comptes viennent des plans du projet",
          },
          // Symboles comptés sur les plans (F-159 lot 7, maquette du lot 55).
          symbols: {
            label: "Symboles comptés sur le plan",
            pageName: (file: string, page: number, pdf: boolean) =>
              pdf
                ? `${file.replace(/\.[a-z0-9]+$/i, "")} · page ${page}`
                : file.replace(/\.[a-z0-9]+$/i, ""),
            familiesLabel: "Types de symboles",
            families: {
              point_lumineux: "Points lumineux",
              spot: "Spots encastrés",
              prise: "Prises de courant",
              prise_specialisee: "Prises spécialisées",
              interrupteur: "Interrupteurs",
              autre: "Tableau, RJ45/TV, détecteur",
            } as Record<string, string>,
            add: (family: string) => `Ajouter : ${family.toLowerCase()}`,
            remove: "Retirer un symbole",
            changeType: "Type du symbole",
            hint: "Touchez un symbole du plan pour le changer de type",
            hintAdd: "Cliquez sur le plan à l'endroit du symbole",
            hintRemove: "Touchez le symbole à retirer",
            planAlt: (name: string) => `Plan ${name}`,
            overlayLabel: "Symboles comptés sur le plan",
            noImage: "Image du plan indisponible.",
            note: "Le type choisi est numéroté sur le plan ; les autres restent en points pâles. Chaque symbole est rattaché à la pièce dont il est dans le contour.",
            countedTitle: "MENAO a compté sur le plan",
            countedNote:
              "MENAO a lu chaque symbole du plan. Vérifiez les comptes : vous restez responsable de vos quantités.",
            doubtTitle: (n: number) => `${n} symbole${n > 1 ? "s" : ""} à vérifier`,
            doubtText:
              "Deux lectures du plan ne comptent pas pareil un groupe de symboles serrés, entouré en orange. Corrigez-le si besoin.",
            doubtDone: "C'est vérifié",
            legendTitle: "Convention du plan reconnue",
            legendNote:
              "Le plan n'a pas toujours de légende : MENAO la déduit de la répétition des formes.",
            byRoomTitle: "Par pièce",
            byRoomOrigin: "Origine : compté sur le plan",
            room: "Pièce",
            noRoom: "Pièce non repérée",
            total: "Total",
            short: {
              point_lumineux: "Points",
              spot: "Spots",
              prise: "Prises",
              prise_specialisee: "Prises spé.",
              interrupteur: "Interrupteurs",
            } as Record<string, string>,
            names: {
              point_lumineux: "Point lumineux",
              spot: "Spot",
              applique: "Applique",
              prise: "Prise",
              prise_specialisee: "Prise spécialisée",
              interrupteur: "Interrupteur",
              detecteur: "Détecteur",
              commande_volet: "Commande de volet",
              prise_rj45_tv: "Prise RJ45 / TV",
              tableau: "Tableau électrique",
            } as Record<string, string>,
            okTitle: "Les comptes vous conviennent ?",
            okText:
              "Ils remplissent les postes de l'électricien dans le DPGF : points lumineux, spots, prises et interrupteurs.",
            recreate: "Recréez le DPGF pour reprendre les comptes corrigés.",
            save: "Enregistrer les symboles",
            saving: "Enregistrement…",
            saved: "Symboles enregistrés.",
            unsaved: "Enregistrement dans un instant…",
            autosave: "Vos corrections s'enregistrent automatiquement.",
            invalid: "Les symboles n'ont pas pu être enregistrés.",
            summary: (list: string, doubt: boolean) =>
              `Compté sur le plan : ${list}${doubt ? " (un groupe à vérifier)" : ""}`,
            kinds: {
              point_lumineux: (n: number) => `${n} point${n > 1 ? "s" : ""} lumineux`,
              spot: (n: number) => `${n} spot${n > 1 ? "s" : ""}`,
              applique: (n: number) => `${n} applique${n > 1 ? "s" : ""}`,
              prise: (n: number) => `${n} prise${n > 1 ? "s" : ""}`,
              prise_specialisee: (n: number) =>
                `${n} prise${n > 1 ? "s" : ""} spécialisée${n > 1 ? "s" : ""}`,
              interrupteur: (n: number) => `${n} interrupteur${n > 1 ? "s" : ""}`,
              detecteur: (n: number) => `${n} détecteur${n > 1 ? "s" : ""}`,
              commande_volet: (n: number) => `${n} commande${n > 1 ? "s" : ""} de volet`,
              prise_rj45_tv: (n: number) => `${n} prise${n > 1 ? "s" : ""} RJ45 / TV`,
              tableau: (n: number) =>
                `${n} tableau${n > 1 ? "x" : ""} électrique${n > 1 ? "s" : ""}`,
            } as Record<string, (n: number) => string>,
          },
          // Ouvrages écrits sur les plans (F-159 lot 6, maquette du lot 54).
          notes: {
            demolition: "Démolition, dépose",
            noLot: "Hors lot",
            tabs: "Lots des ouvrages écrits",
            title: (lot: string, n: number) =>
              `Lot ${lot} · ${n} ouvrage${n > 1 ? "s" : ""} écrit${n > 1 ? "s" : ""} sur vos plans`,
            measure: "Mesurer sur le plan",
            columns: {
              name: "Ce que le plan écrit",
              room: "Pièce",
              source: "D'où vient la quantité",
              plan: "Plan",
              state: "État",
            },
            source: {
              room: "Surface de la pièce",
              written: "Écrit sur le plan",
              toMeasure: "À mesurer",
              unit: "À l'unité",
            },
            detail: {
              estimated: "pièce estimée, à vérifier",
              wall: "longueur à tracer × hauteur",
              length: "longueur à tracer",
              facade: "surface de façade à mesurer",
              area: "surface à mesurer sur le plan",
            },
            note: "La désignation recopie la note de l'architecte. La quantité vient de la surface de la pièce quand l'ouvrage la couvre ; une cloison ou un doublage se mesure d'un tracé sur le plan.",
            okTitle: "Ces ouvrages vous conviennent ?",
            okText:
              "Corrigez une désignation ou une quantité d'un clic, changez un ouvrage de lot, retirez ce que vous ne faites pas.",
            lotsTitle: "Lots proposés d'après vos plans",
            lotsNote:
              "Décochez un lot que vous ne faites pas. Un lot sans rien sur les plans n'est pas créé.",
            lotEmpty: "rien d'écrit sur vos plans",
            electricity: "Électricité",
            symbolCount: (n: number) => `${n} symbole${n > 1 ? "s" : ""}`,
            lotTitle: (lot: string, n: number) => `${lot} · ${n} ouvrage${n > 1 ? "s" : ""}`,
            toCheck: (n: number) => `${n} à vérifier`,
            measureShort: "Mesurer",
            measureWork: (name: string) => `Mesurer ${name || "l'ouvrage"} sur le plan`,
            myLots: "Lots de mon offre",
            myLotsNote: "Proposés d'après vos plans. Décochez ce que vous ne faites pas.",
            symbolsCounted: (n: number) =>
              `${n} symbole${n > 1 ? "s" : ""} compté${n > 1 ? "s" : ""}`,
            lotOf: (lot: string) => `Lot ${lot}`,
            lotsError: "Les lots n'ont pas pu être enregistrés. Gardez au moins un lot.",
            joineryTitle: (n: number) => `Menuiseries · ${n} repère${n > 1 ? "s" : ""}`,
            joineryAll: (n: number) => `Voir les ${n} menuiseries`,
            summary: {
              written: (works: number, lots: number) =>
                `${works} ouvrage${works > 1 ? "s" : ""} écrit${works > 1 ? "s" : ""}, rangé${works > 1 ? "s" : ""} dans ${lots} lot${lots > 1 ? "s" : ""}`,
              joinery: (n: number) =>
                `${n} menuiserie${n > 1 ? "s" : ""} avec ${n > 1 ? "leur repère et leurs dimensions" : "son repère et ses dimensions"}`,
              fromRooms: (n: number) =>
                `${n} quantité${n > 1 ? "s" : ""} tirée${n > 1 ? "s" : ""} des pièces mesurées`,
              toMeasure: (n: number) =>
                `${n} ouvrage${n > 1 ? "s" : ""} à mesurer d'un tracé (cloisons, doublages)`,
            },
          },
          summary: {
            pages: (n: number, types: string) => `${n} page${n > 1 ? "s" : ""} : ${types}`,
            written: (n: number) =>
              `${n} quantité${n > 1 ? "s" : ""} écrite${n > 1 ? "s" : ""} sur le plan, reprise${n > 1 ? "s" : ""} telle${n > 1 ? "s" : ""} quelle${n > 1 ? "s" : ""}`,
            levels: (levels: string) => `Altitudes lues : ${levels}`,
            computed: (n: number) =>
              `${n} quantité${n > 1 ? "s" : ""} calculée${n > 1 ? "s" : ""} avec des valeurs lues sur les plans`,
            counted: (n: number) =>
              `${n} nombre${n > 1 ? "s" : ""} compté${n > 1 ? "s" : ""} sur les symboles du plan`,
            toCheck: (n: number) =>
              `${n} ouvrage${n > 1 ? "s" : ""} à vérifier (photo ou lecture incertaine)`,
            missing: (n: number) =>
              `${n} quantité${n > 1 ? "s" : ""} non écrite${n > 1 ? "s" : ""} sur le plan : à compléter`,
          },
        },
        // Mesure à l'échelle (F-159, lot 2, maquette du lot 53).
        measure: {
          summaryEstimated: (n: number) =>
            `${n} pièce${n > 1 ? "s" : ""} estimée${n > 1 ? "s" : ""} à l'échelle : ${n > 1 ? "leur" : "son"} contour est tracé sur le plan`,
          summaryScale: (anchors: number, spread: string) =>
            anchors > 1
              ? `Échelle calée sur ${anchors} cotes lues : elles concordent à ${spread} % près`
              : "Échelle calée sur une cote lue",
          controlTitle: "Contrôle de l'estimation",
          controlLead: (n: number) =>
            `${n > 1 ? `Les ${n} pièces mesurées` : "La pièce mesurée"} avec ${n > 1 ? "leurs" : "ses"} cotes ${n > 1 ? "ont" : "a"} aussi été tracée${n > 1 ? "s" : ""} à l'échelle. Écart entre les deux mesures :`,
          controlRow: (measured: string, traced: string) => `${measured} → ${traced} m²`,
          controlMean: "Écart moyen sur ce plan",
          controlNote:
            "Une quantité estimée a la même marge. Elle reste à vérifier : c'est un forfait, vous restez responsable de vos quantités.",
          legendMeasured: "Mesurée avec ses cotes",
          legendEstimated: "Estimée : contour tracé par MENAO",
          legendAnchor: "Cote qui cale l'échelle",
          overlayLabel: "Contours des pièces sur le plan",
          note: "« Estimé » : mesuré à l'échelle sur le contour tracé, jamais présenté comme une cote de l'architecte.",
          // Métré à la main (F-159, lot 3, maquette du lot 53, planche 2).
          open: "Mesurer sur le plan",
          back: "Retour au relevé",
          boardLabel: "Plan à mesurer",
          tools: {
            echelle: "Caler l'échelle",
            surface: "Surface",
            longueur: "Longueur",
            comptage: "Compter",
            contour: "Corriger un contour",
          } as Record<string, string>,
          toolsLabel: "Outils de mesure",
          scaleSet: (cm: string) => `Échelle calée : ${cm} cm`,
          scaleFromTrace: "Échelle calée sur les cotes lues",
          scaleMissing: "Échelle à caler",
          undo: "Annuler le dernier point",
          cancel: "Abandonner le tracé",
          finish: "Terminer le tracé",
          zoomIn: "Agrandir le plan",
          zoomOut: "Réduire le plan",
          hints: {
            echelle:
              "Cliquez les deux bouts d'une cote écrite sur le plan, puis saisissez sa valeur.",
            surface:
              "Cliquez chaque angle de la pièce, puis revenez sur le premier point pour fermer.",
            longueur: "Cliquez le début, chaque changement de direction, puis terminez le tracé.",
            comptage: "Cliquez chaque élément à compter, puis terminez.",
            contour: "Cliquez une pièce tracée, déplacez ses points, puis terminez.",
          } as Record<string, string>,
          needScale: "Calez d'abord l'échelle pour mesurer une surface ou une longueur.",
          noImage:
            "Le métré sur le plan fonctionne sur les photos de plans et sur les pages des PDF déposés depuis le 15 novembre 2026. Pour un appel d'offres plus ancien, redéposez les plans.",
          calibrateTitle: "Caler l'échelle",
          calibrateText:
            "Saisissez la valeur de la cote que vous venez de désigner, en centimètres.",
          calibrateValue: "Valeur de la cote (cm)",
          calibrateApply: "Caler",
          calibrateInvalid: "Saisissez une valeur en centimètres, sur une cote assez longue.",
          pendingTitle: "Nommer la mesure",
          name: "Nom",
          room: "Pièce",
          newRoom: "Nouvelle pièce",
          trade: "Lot",
          noTrade: "Aucun lot",
          add: "Ajouter",
          listTitle: "Mesures prises",
          listEmpty: "Aucune mesure pour l'instant. Choisissez un outil et tracez sur le plan.",
          listNote:
            "Une surface devient une pièce, une longueur ou un comptage devient un ouvrage dans le lot choisi.",
          kinds: { surface: "Surface", longueur: "Longueur", comptage: "Comptage" } as Record<
            string,
            string
          >,
          remove: (name: string) => `Retirer ${name || "la mesure"}`,
          doneTitle: "Terminé ?",
          doneText:
            "Les mesures tracées à la main sont marquées « Tracé à la main » dans le relevé et le DPGF.",
          submit: "Ajouter au relevé",
          submitting: "Enregistrement…",
          saved: (n: number) =>
            `${n} mesure${n > 1 ? "s" : ""} ajoutée${n > 1 ? "s" : ""} au relevé.`,
          invalid: "Ces mesures n'ont pas pu être enregistrées. Retracez-les.",
          defaults: { surface: "Pièce", longueur: "Longueur", comptage: "Éléments" } as Record<
            string,
            string
          >,
          live: {
            surface: (m2: string, ml: string) => `${m2} m² · périmètre ${ml} ml`,
            longueur: (ml: string) => `${ml} ml`,
            comptage: (n: number) => `${n} u`,
          },
        },
        // Écran du relevé (maquette du lot 35, écran 2).
        viewerLabel: "Plans déposés",
        viewerTitle: (name: string) => `Plan : ${name}`,
        viewerPage: (page: number) => `Page ${page}`,
        viewerMissing: "Ce plan n'a pas pu être affiché.",
        viewerOpenPdf: "Ouvrir le PDF",
        viewerHint: "Cliquez une pièce du tableau pour afficher la page où elle a été lue.",
        roomsNote:
          "Surfaces en m², périmètres en ml, hauteur sous plafond en m. Une valeur corrigée passe en « Saisi ».",
        okTitle: "Le relevé vous convient ?",
        okText:
          "Corrigez une valeur d'un clic : elle passe en « Saisi ». Ensuite, choisissez les revêtements de chaque pièce.",
        toFinishes: "Choisir les revêtements",
        // Étapes de l'appel d'offres créé depuis les plans (maquette du lot 35).
        steps: {
          label: "Étapes de l'appel d'offres",
          plans: "Plans",
          releve: "Mes pièces",
          ouvrages: "Ce qu'il y a à faire",
          revetements: "Revêtements",
          dpgf: "Mon prix",
        },
        // Parcours guidé (maquette du lot 56).
        guide: {
          states: {
            ok: "Lu sur le plan",
            mine: "Votre valeur",
            est: "Estimé par MENAO",
            todo: "À compléter",
          },
          points: (n: number) => `${n} point${n > 1 ? "s" : ""} à vérifier`,
          allChecked: "Tout est vérifié",
          // Plus de point à vérifier, mais des mesures ou des postes à compléter (F-269, point 126).
          toComplete: (n: number) => `${n} à compléter`,
          figures: {
            label: "Ce que MENAO a lu",
            rooms: (n: number) => `${n} pièce${n > 1 ? "s" : ""}`,
            area: (m2: string) => `${m2} m² mesurés`,
            works: (n: number) => `${n} ouvrage${n > 1 ? "s" : ""}`,
            worksText: "lus sur vos plans",
            symbols: (n: number) => `${n} symbole${n > 1 ? "s" : ""}`,
            symbolsText: "électriques comptés",
            points: (n: number) => `${n} point${n > 1 ? "s" : ""}`,
            pointsText: "à vérifier avant le prix",
            pointsDone: "tout est vérifié",
            toComplete: (n: number) => `${n} à compléter`,
            toCompleteText: "mesures ou postes sans quantité",
          },
          roomsTitle: "Mes pièces",
          roomsHint: "Touchez une pièce pour la voir sur le plan.",
          height: (h: string) => `hauteur ${h} m`,
          editRoom: (name: string) => `Corriger ${name}`,
          doneRoom: "Terminé",
          touchHint: "Touchez une pièce pour la corriger",
          countsEmpty: "Rien compté pour l'instant",
          countShort: {
            portes: (n: number) => `${n} porte${n > 1 ? "s" : ""}`,
            fenetres: (n: number) => `${n} fenêtre${n > 1 ? "s" : ""}`,
            wc: (n: number) => `${n} WC`,
            lavabos: (n: number) => `${n} lavabo${n > 1 ? "s" : ""}`,
            douches: (n: number) => `${n} douche${n > 1 ? "s" : ""}`,
            baignoires: (n: number) => `${n} baignoire${n > 1 ? "s" : ""}`,
            eviers: (n: number) => `${n} évier${n > 1 ? "s" : ""}`,
            escaliers: (n: number) => `${n} escalier${n > 1 ? "s" : ""}`,
          } as Record<string, (n: number) => string>,
          details: "Détails de la lecture",
          roomsEstimated: (n: number) =>
            `${n} pièce${n > 1 ? "s" : ""} estimée${n > 1 ? "s" : ""} par MENAO : vérifiez-les maintenant ou plus tard, ${n > 1 ? "elles restent" : "elle reste"} à vérifier.`,
          roomsMissing: (n: number) =>
            `${n} pièce${n > 1 ? "s" : ""} sans surface : touchez-la pour la compléter, ou mesurez-la sur le plan.`,
          worksToCheck: (n: number) =>
            `${n} ouvrage${n > 1 ? "s" : ""} à compléter : mesurez-les sur le plan maintenant ou plus tard.`,
          toWorks: "Continuer : ce qu'il y a à faire",
          toFinishes: "Continuer : revêtements",
          backRooms: "Mes pièces",
          verifyNow: "Vérifier maintenant",
        },
        // Points à vérifier, un par un (lot 56, ADR 0343).
        verify: {
          title: "À vérifier",
          progress: (done: number, total: number) =>
            `${done} fait${done > 1 ? "s" : ""} sur ${total}`,
          progressLabel: "Points vérifiés",
          empty:
            "Rien à vérifier : tout ce qui sert au prix est lu sur vos plans ou saisi par vous.",
          more: (n: number) => `Voir les ${n} autres points`,
          start: "Vérifier point par point",
          review: "Revoir les points",
          done: "fait",
          room: {
            estimated: "Surface estimée par MENAO : à vérifier",
            missing: "Surface à mesurer",
          },
          work: {
            length: "Longueur à tracer sur le plan",
            wall: "Longueur à tracer sur le plan",
            facade: "Surface de façade à mesurer",
            area: "Surface à mesurer sur le plan",
            none: "Quantité à saisir",
          } as Record<string, string>,
          symbol: (n: number) => `${n} compté${n > 1 ? "s" : ""}, un groupe douteux`,
          // Écran « point par point » (maquette GuideVerifier).
          close: "Fermer la vérification",
          position: (n: number, total: number) => `Point ${n} sur ${total}`,
          saving: "Enregistrement…",
          saved: "Enregistré automatiquement",
          eyebrowRoom: "Mes pièces",
          eyebrowSymbol: "Électricité",
          roomTitle: (name: string) => `Surface de la pièce : ${name}`,
          roomLead: {
            estimated:
              "MENAO a estimé cette pièce à partir du tracé du plan. Vérifiez la surface et la hauteur, corrigez-les si besoin.",
            missing:
              "Le plan ne donne pas la surface de cette pièce. Saisissez-la, ou mesurez-la sur le plan.",
          },
          workLead: {
            length:
              "Le plan écrit cet ouvrage, pas sa longueur. Tracez-le sur le plan : cliquez ses deux bouts, ou chaque angle.",
            wall: "Le plan écrit cet ouvrage, pas sa longueur. Tracez-le sur le plan : MENAO calcule la surface avec la hauteur de la pièce.",
            facade:
              "Le plan écrit cet ouvrage, pas sa surface. Saisissez la surface de façade concernée.",
            area: "Le plan écrit cet ouvrage, pas sa surface. Saisissez-la, ou mesurez-la sur le plan.",
            none: "Le plan écrit cet ouvrage, pas sa quantité. Saisissez-la.",
          } as Record<string, string>,
          symbolTitle: (label: string) => `${label} : un groupe à recompter`,
          symbolLead: (n: number) =>
            `MENAO en compte ${n}. Les symboles en orange forment un groupe que la lecture n'a pas su trancher : regardez-les sur le plan.`,
          symbolFix: "Corriger dans Électricité",
          area: "Surface (m²)",
          height: "Hauteur (m)",
          length: "Longueur tracée (ml)",
          roomHeight: (room: string) => `Hauteur de la pièce (m) : ${room}`,
          roomHeightAny: "Hauteur (m)",
          surface: "Surface",
          quantity: (unit: string) => `Quantité (${unit})`,
          roomPlanHint: "La pièce est surlignée en orange sur le plan.",
          symbolPlanHint:
            "En orange, le groupe à recompter ; en bleu, les autres symboles du même type.",
          planHint: "L'ouvrage se trouve sur ce plan.",
          traceHint: "Cliquez les deux bouts de l'ouvrage sur le plan (ou chaque angle).",
          noScale: "Échelle inconnue sur ce plan : saisissez la longueur.",
          clear: "Effacer le tracé",
          validate: "Valider et suivant",
          confirm: "C'est bon, suivant",
          previous: "Précédent",
          later: "Je le ferai plus tard",
          next: "Ensuite",
          finishedTitle: "Tout est vérifié",
          finishedText:
            "Les quantités vérifiées servent au prix. Vous pourrez les revoir à tout moment.",
          // Points vérifiés, mais des mesures restent à compléter (F-269, point 126).
          finishedPartialTitle: "Points vérifiés",
          finishedPartialText: (n: number) =>
            `Il reste ${n} mesure${n > 1 ? "s" : ""} ou poste${n > 1 ? "s" : ""} à compléter avant le prix : pièces sans périmètre ou sans hauteur, postes du DPGF sans quantité.`,
          finishedBack: "Revenir à mon appel d'offres",
          noPlan: "Pas d'image de plan pour ce point.",
          invalid: "Vérifiez la valeur saisie.",
          error: "Le point n'a pas pu être enregistré. Réessayez.",
        },
        // « Demander à MENAO », le chat sur les plans (F-160, maquette du lot 59, ADR 0347).
        chat: {
          title: "Demander à MENAO",
          open: "Demander à MENAO",
          back: (name: string) => `← ${name}`,
          close: "Fermer",
          quota: (used: number, limit: number) =>
            `Question ${Math.min(used + 1, limit)} sur ${limit} ce mois`,
          quotaFull: (limit: number) => `${limit} questions sur ${limit} ce mois`,
          conversation: "Conversation avec MENAO",
          placeholder: "Posez votre question sur le plan…",
          send: "Envoyer",
          pending: "MENAO lit le relevé et calcule…",
          you: "Vous",
          intro:
            "Posez votre question sur ces plans : un métré, des fournitures, un prix. MENAO part du relevé, fait les calculs et vous montre chaque étape.",
          suggestions: [
            "Combien de plaques de BA13 pour les cloisons ?",
            "Peinture des murs et des plafonds, ouvertures déduites, pièce par pièce",
            "Linéaire de plinthes par pièce",
            "Combien de prises et de points lumineux par pièce ?",
          ],
          steps: (n: number) => `${n} étape${n > 1 ? "s" : ""} de calcul`,
          precision: "Une précision avant de calculer",
          precisionNote: "MENAO ne devine aucune mesure : votre choix est noté dans le métré.",
          disclaimer:
            "Chaque chiffre vient du plan ou d'un calcul de MENAO. Vérifiez-les avant de chiffrer.",
          planHint: "Les pièces du métré sélectionné sont surlignées sur le plan.",
          metre: "Métré",
          metreEmpty: "Le métré de la réponse sélectionnée s'affiche ici.",
          ready: "Prêt à vérifier",
          waiting: "En attente de votre réponse",
          supplies: "Fournitures",
          total: "Total",
          ht: "HT",
          excel: "Excel",
          howTitle: "Comment MENAO a calculé",
          columns: {
            label: "Ligne",
            room: "Pièce",
            quantity: "Quantité",
            unitPrice: "Prix unitaire",
            amount: "Montant",
          },
          csvName: (title: string) => `metre-${title}.csv`,
          // « Ajouter au DPGF » depuis une réponse du chat (F-269, points 124 et P2-60).
          toDpgf: {
            open: "Ajouter au DPGF",
            title: "Ajouter au DPGF",
            lead: "Les lignes cochées deviennent des ouvrages de « Ce qu'il y a à faire », avec le calcul de MENAO. Le DPGF est recalculé aussitôt, avec vos prix habituels ; les prix que vous avez saisis restent.",
            leadNoDpgf:
              "Les lignes cochées deviennent des ouvrages de « Ce qu'il y a à faire », avec le calcul de MENAO. Elles passeront dans le DPGF à sa création, avec vos prix habituels.",
            lot: "Lot du DPGF",
            linesLabel: "Lignes à ajouter",
            notMeasure: "Unité non reprise dans le DPGF",
            confirm: (n: number) => `Ajouter ${n} ouvrage${n > 1 ? "s" : ""} au DPGF`,
            adding: "Ajout en cours…",
            cancel: "Annuler",
            done: "Ajouté au DPGF",
            noLot:
              "Choisissez d'abord les lots de l'appel d'offres (étape « Ce qu'il y a à faire »).",
            detail: "Calculé dans « Demander à MENAO »",
            none: "Aucune ligne de ce métré ne peut aller au DPGF (unité non reconnue ou quantité à compléter).",
            already: "Ce métré est déjà dans le relevé.",
            error: "Le métré n'a pas pu être ajouté. Réessayez.",
            added: (n: number) =>
              `${n} ouvrage${n > 1 ? "s" : ""} du chat ajouté${n > 1 ? "s" : ""} à « Ce qu'il y a à faire » : ${n > 1 ? "ils passeront" : "il passera"} dans le DPGF à sa création.`,
          },
          errors: {
            quota: (limit: number) =>
              `Les ${limit} questions du mois sont utilisées. Le compteur repart le 1er du mois prochain.`,
            busy: "Beaucoup de questions en même temps : réessayez dans quelques minutes.",
            timeout:
              "La réponse a pris trop de temps. Posez une question plus précise ou réessayez.",
            unavailable: "Le chat est momentanément indisponible. Réessayez plus tard.",
            forbidden: "Le chat est inclus dans la formule Ultimate.",
            error: "MENAO n'a pas pu répondre. Réessayez.",
          } as Record<string, string | ((limit: number) => string)>,
        },
        withoutDpgf: "sans DPGF",
        planBadge: "Formule Ultimate",
        invalid:
          "Vérifiez les mesures : un nom pour chaque pièce, des nombres positifs (hauteur entre 1,5 et 10 m).",
        responsibility:
          "MENAO ne devine aucune mesure : ce qui n'est pas écrit sur le plan reste à compléter. C'est un forfait : vous restez responsable de vos quantités.",
        // Revêtements et création du DPGF (ADR 0292).
        finishes: {
          title: "Revêtements par pièce",
          lead: "Proposés selon le type de pièce : corrigez-les, puis MENAO calcule les quantités de vos lots.",
          label: "Revêtements par pièce",
          floor: "Sol",
          walls: "Murs",
          ceiling: "Plafond",
          tileHeight: "Faïence (m)",
          // Revêtements lus sur le plan (F-159 lot 6, PR B, maquette du lot 54).
          read: {
            counts: (read: number, toChoose: number, proposed: number) =>
              [
                `${read} pièce${read > 1 ? "s" : ""} lue${read > 1 ? "s" : ""} sur le plan`,
                toChoose ? `${toChoose} à compléter` : "",
                proposed ? `${proposed} proposée${proposed > 1 ? "s" : ""}` : "",
              ]
                .filter(Boolean)
                .join(" · "),
            onPlan: "Lu sur le plan",
            floorToChoose: "Sol à choisir",
            proposed: "Proposé par MENAO",
            nothing: "Rien d'écrit pour cette pièce",
            quote: (note: string) => `« ${note} »`,
            legendTitle: "D'où viennent ces choix",
            legend: [
              [
                "Lu sur le plan",
                "Le choix reprend la note de l'architecte, citée sous la pastille.",
              ],
              [
                "Proposé par MENAO",
                "Rien n'est écrit pour cette pièce : MENAO propose un choix, à confirmer.",
              ],
              [
                "Existant conservé",
                "Sol à nettoyer, parquet à poncer : pas de revêtement neuf, un poste de remise en état.",
              ],
            ] as [string, string][],
          },
          floorOptions: {
            carrelage: "Carrelage",
            parquet: "Parquet",
            sol_souple: "Sol souple",
            existant_nettoyer: "Sol existant à nettoyer",
            parquet_poncer: "Parquet à poncer",
            aucun: "Aucun",
          } as Record<string, string>,
          wallOptions: {
            peinture: "Peinture",
            faience: "Faïence + peinture",
            aucun: "Aucun",
          } as Record<string, string>,
          ceilingOptions: {
            peinture: "Peinture",
            plaque: "Plaque + peinture",
            aucun: "Aucun",
          } as Record<string, string>,
          rulesTitle: "Ce que MENAO calcule",
          rules: [
            "Surfaces : somme des surfaces du relevé, pièce par pièce.",
            "Plinthes : périmètre moins une porte de 0,83 m par pièce.",
            "Faïence : périmètre × hauteur de faïence, moins la porte.",
            "Murs peints : périmètre × hauteur, moins faïence, portes et fenêtres (1,5 m² chacune).",
            "Appareils, portes et fenêtres : comptés sur le plan. Électricité : minimum de la norme NF C 15-100 par pièce, à vérifier.",
            "Ce qui ne se mesure pas sur le relevé (toiture, cloisons, réseaux…) reste à compléter.",
          ],
          rulesByTrade: [
            [
              "Carrelage",
              "Sol des pièces carrelées, ragréage, plinthes (périmètre moins les portes), faïence (périmètre × hauteur moins les portes).",
            ],
            ["Peinture", "Plafonds, murs (périmètre × hauteur moins ouvertures et faïence)."],
            ["Plâtrerie", "Plafonds en plaque ; cloisons et doublages à compléter."],
            ["Plomberie", "Appareils comptés sur le plan, un poste par type."],
            [
              "Électricité",
              "Points lumineux et prises au minimum de la norme NF C 15-100, par pièce, à vérifier.",
            ],
          ] as const,
          rulesNote:
            "Conventions : une porte de 0,83 m par pièce, 1,5 m² par fenêtre, faïence de 2,10 m (1,20 m aux WC).",
          othersTitle: "Autres métiers",
          othersText:
            "Maçonnerie, menuiseries, couverture… : MENAO prépare les postes qu'il peut mesurer sur le plan. Les autres restent « à compléter ».",
          create: "Créer le DPGF",
          recreate: "Recréer le DPGF",
          recreateWarning:
            "Le DPGF actuel est remplacé : vos quantités corrigées et vos prix saisis sont perdus.",
          creating: "Calcul du DPGF…",
          invalid: "Vérifiez les revêtements (hauteur de faïence entre 0,1 et 4 m).",
        },
        created: (lots: number, posts: number, missing: number) =>
          `DPGF créé : ${lots} lot${lots > 1 ? "s" : ""}, ${posts} poste${posts > 1 ? "s" : ""}${missing ? `, dont ${missing} à compléter` : ""}. Vérifiez chaque quantité.`,
        toVerify: (missing: number, photo: number, partial = 0) =>
          [
            "Quantités lues et calculées sur les plans : à vérifier.",
            missing ? `${missing} poste${missing > 1 ? "s" : ""} à compléter.` : null,
            partial
              ? `${partial} ${partial > 1 ? "totaux partiels" : "total partiel"} : une pièce reste à mesurer.`
              : null,
            photo
              ? `${photo} quantité${photo > 1 ? "s" : ""} tirée${photo > 1 ? "s" : ""} d'une photo.`
              : null,
          ]
            .filter(Boolean)
            .join(" "),
        quantitySource: {
          plan: "Plan",
          calcul: "Calculé",
          photo: "Photo : à vérifier",
          manque: "À compléter",
          saisi: "Saisi",
          estime: "Estimé",
          trace: "Tracé à la main",
          partiel: "Partiel",
          compte: "Compté sur le plan",
          compte_verif: "Compté · à vérifier",
        } as Record<string, string>,
        detail: "Calcul",
        origin: "Origine",
        // Écran du DPGF créé (maquette du lot 35, écran 4).
        lotsLabel: "Lots du DPGF",
        lotPosts: (n: number) => `${n} poste${n > 1 ? "s" : ""}`,
        lotMissing: (n: number) => `${n} à compléter`,
        lotComplete: "Complet",
        tableHint: "Cliquez une ligne pour voir son calcul",
        quantity: "Quantité",
        lotTotal: (code: string) => `Total du ${code ? code.toLocaleLowerCase("fr-FR") : "lot"} HT`,
        detailLabel: "Détail du calcul",
        detailEyebrow: (code: string) => `Poste ${code} · détail du calcul`,
        noDetail: "Quantité saisie : pas de calcul.",
        checkMissing: (n: number, total: number) =>
          `${n} poste${n > 1 ? "s" : ""} à compléter sur ${total}`,
        checkPartial: (n: number) =>
          `${n} ${n > 1 ? "totaux partiels" : "total partiel"} : une pièce reste à mesurer`,
        checkPhoto: (n: number) =>
          `${n} quantité${n > 1 ? "s" : ""} tirée${n > 1 ? "s" : ""} d'une photo`,
        totalTtc: "Total TTC",
        figureMissing: "À compléter",
        figureMissingHint: "postes sans quantité",
        check: {
          title: "Avant d'exporter",
          label:
            "J'ai vérifié les quantités lues et calculées sur les plans. Je sais que j'en reste responsable au forfait.",
          locked: "Cochez « J'ai vérifié les quantités » pour télécharger l'Excel et le PDF.",
          stillOpen: "Le chiffrage et le passage en devis restent ouverts.",
          error: "La case n'a pas pu être enregistrée. Réessayez.",
        },
        releveTitle: "Relevé et revêtements",
        exportBlocked:
          "Vérifiez les quantités avant de télécharger : cochez « J'ai vérifié les quantités ».",
        excel: "Excel du DPGF",
        excelHint: "Un classeur avec vos lots, vos quantités, vos prix et les totaux.",
      },
      fields: {
        name: "Nom du projet",
        namePlaceholder: "Maison individuelle — Mougins",
        client: "Architecte ou maître d'œuvre",
        clientNote: "(facultatif)",
        due: "Date de remise des offres",
        dueNote: "(facultative)",
        dueShort: "Date de remise",
        file: "DPGF de l'architecte",
        fileHint:
          "Excel (.xlsx) de préférence : MENAO le remplit tel quel. Un PDF est lu par l'IA, à vérifier ligne à ligne. 15 Mo au plus.",
      },
      submit: "Lire le DPGF",
      reading: "Lecture du DPGF…",
      errors: {
        name: "Indiquez le nom du projet.",
        file: "Choisissez le DPGF de l'architecte, en Excel (.xlsx) ou en PDF.",
        tooLarge: "Le fichier dépasse 15 Mo.",
        upload: "Le fichier n'a pas pu être envoyé. Réessayez.",
        forbidden: "Les appels d'offres sont inclus dans la formule Ultimate.",
        generic: "Une erreur est survenue. Réessayez.",
      } as Record<string, string>,
      importOk: (posts: number, priced: number) =>
        `DPGF lu : ${posts} poste${posts > 1 ? "s" : ""}, dont ${priced} avec un prix repris de vos devis.`,
      importStatus: {
        no_header:
          "MENAO n'a pas trouvé le tableau du DPGF (colonnes « Désignation », « Unité », « Quantité », « Prix »). Vérifiez le fichier.",
        unreadable:
          "Ce fichier n'a pas pu être lu (Excel abîmé, ou PDF trop flou). Déposez une version plus nette, au format .xlsx de préférence.",
        no_sheet: "Ce fichier n'est ni un classeur Excel ni un PDF.",
        not_dpgf:
          "Ce PDF ne ressemble pas à un DPGF (tableau de lots et d'ouvrages à chiffrer). Vérifiez le document.",
        too_long:
          "Ce DPGF est trop long pour être lu en PDF. Demandez la version Excel à l'architecte et déposez-la.",
        unavailable:
          "La lecture du PDF est momentanément indisponible. Réessayez dans quelques minutes.",
        rate_limited: "Trop de lectures en peu de temps. Réessayez dans une heure.",
        forbidden: "Les appels d'offres sont inclus dans la formule Ultimate.",
        error: "Le DPGF n'a pas pu être lu. Réessayez.",
      } as Record<string, string>,
      warnings: {
        sans_colonne_prix:
          "Le DPGF n'a pas de colonne de prix : le fichier rendu reprendra vos quantités, et vos prix seront dans le PDF.",
        sans_quantites:
          "Le DPGF ne donne pas de quantités : indiquez les vôtres pour chaque poste.",
        tronque: "Le DPGF dépasse 1 000 lignes : seules les 1 000 premières sont reprises.",
        pdf: "DPGF lu dans un PDF par l'IA : vérifiez chaque poste, son unité et sa quantité, avant de chiffrer.",
      } as Record<string, string>,
      listLabel: "Vos appels d'offres",
      empty: "Aucun appel d'offres pour l'instant.",
      // Lot 103 (F-247, ADR 0445) : dossiers en cartes, chiffres et filtres de la liste.
      board: {
        figuresLabel: "Vos appels d'offres en chiffres",
        toSubmit: "à rendre",
        nextDue: "avant la prochaine remise",
        noNextDue: "aucune remise prévue",
        won: (won: number, submitted: number) => `${won} sur ${submitted}`,
        wonLabel: "dossiers rendus retenus",
        filtersLabel: "Filtrer les appels d'offres",
        all: "Tous",
        filters: {
          en_cours: "En cours",
          envoye: "Envoyés",
          retenu: "Retenus",
          perdu: "Non retenus",
        } as Record<string, string>,
        days: (n: number) => `${n} j`,
        daysLabel: (n: number) =>
          n <= 0 ? "Remise aujourd'hui" : n === 1 ? "Remise demain" : `Remise dans ${n} jours`,
        late: "Date de remise passée",
        source: { xlsx: "DPGF Excel", pdf: "DPGF PDF", plan: "Depuis les plans" } as Record<
          string,
          string
        >,
        progress: (priced: number, posts: number) =>
          `${priced} poste${priced > 1 ? "s" : ""} chiffré${priced > 1 ? "s" : ""} sur ${posts}`,
        noPosts: "DPGF pas encore lu",
        totalHt: "Total HT",
        dueShort: (date: string) => `Remise le ${date}`,
        sent: "En attente de l'architecte",
        toQuote: "Passer en devis",
        lost: "Dossier clos",
        none: "Aucun dossier dans ce filtre.",
        // En-tête de la fiche : « remise le 16 décembre, dans 9 jours ».
        dueLeft: (n: number) =>
          n < 0 ? "date passée" : n === 0 ? "aujourd'hui" : n === 1 ? "demain" : `dans ${n} jours`,
        handIn: "Rendre le DPGF",
        // Fiche d'un appel d'offres : bandeau, lots, filtres et barre du bas.
        sheet: {
          progress: "Avancement",
          progressValue: (priced: number, posts: number) => `${priced} / ${posts}`,
          progressHint: "postes chiffrés",
          lotsLabel: "Lots",
          allLots: "Tous les lots",
          lotPriced: (priced: number, posts: number) => `${priced} sur ${posts} chiffrés`,
          lotPosts: (n: number) => `${n} poste${n > 1 ? "s" : ""}`,
          filtersLabel: "Filtrer les postes",
          all: "Tous",
          toPrice: "À chiffrer",
          gaps: "Écarts",
          none: "Aucun poste dans ce filtre.",
          subtotal: "Sous-total HT",
          totalHt: (value: string) => `${value} HT`,
          missing: (toPrice: number, gaps: number) =>
            [
              toPrice > 0
                ? `${toPrice} poste${toPrice > 1 ? "s" : ""} à chiffrer`
                : "tout est chiffré",
              gaps > 0 ? `${gaps} écart${gaps > 1 ? "s" : ""}` : null,
            ]
              .filter(Boolean)
              .join(" · "),
        },
      },
      newChoose: "Choisissez ce que l'architecte vous a envoyé : le formulaire s'ouvre ici.",
      columns: { project: "Projet", status: "Suivi", due: "Remise", total: "Total HT" },
      dueOn: (date: string) => `remise le ${date}`,
      status: {
        en_cours: "En cours",
        envoye: "Envoyé",
        retenu: "Retenu",
        perdu: "Non retenu",
      } as Record<string, string>,
      back: "Appels d'offres",
      figuresLabel: "Le DPGF en chiffres",
      figures: {
        posts: "Postes",
        priced: (n: number) => `${n} chiffré${n > 1 ? "s" : ""}`,
        toPrice: "À chiffrer",
        toPriceHint: (n: number) => (n === 0 ? "tout est chiffré" : "prix ou quantité manquant"),
        totalHt: "Total HT",
        totalTtc: (value: string) => `${value} TTC`,
        gaps: "Écarts avec le DPGF",
        gapsHint: (amount: string | null) =>
          amount ? `${amount} HT de travaux en plus` : "aucune quantité changée",
      },
      table: {
        label: "Postes du DPGF",
        code: "N°",
        designation: "Désignation",
        unit: "U.",
        architectQuantity: "Qté DPGF",
        quantity: "Votre qté",
        unitPrice: "Prix unitaire HT",
        total: "Total HT",
        quantityOf: (designation: string) => `Votre quantité : ${designation}`,
        priceOf: (designation: string) => `Prix unitaire HT : ${designation}`,
      },
      source: {
        devis: "Vos devis",
        bibliotheque: "Bibliothèque",
        manuel: "Saisi",
        none: "À chiffrer",
        reference: (designation: string) => `Repris de votre ligne « ${designation} »`,
      },
      vat: "TVA de l'offre",
      vatOptions: { 2000: "20 %", 1000: "10 %", 550: "5,5 %", 0: "Non applicable" } as Record<
        number,
        string
      >,
      save: "Enregistrer",
      saved: "Enregistré.",
      unsaved: "Modifications non enregistrées",
      exportTitle: "Rendre le DPGF",
      exportExcel: "Excel au format de l'architecte",
      exportExcelMenao: "Excel du DPGF chiffré",
      exportExcelMenaoHint:
        "Un classeur avec les postes du PDF, les quantités du DPGF et les vôtres, vos prix et les totaux.",
      exportExcelHint:
        "Son fichier, avec vos quantités et vos prix ; ses formules et sa mise en page sont gardées. Une feuille « Écarts MENAO » liste les quantités changées.",
      exportPdf: "PDF à joindre à l'offre",
      exportPdfHint: "Avec votre logo, vos mentions et le rappel des quantités du DPGF.",
      download: "Télécharger",
      saveFirst: "Enregistrez vos modifications avant de télécharger.",
      followTitle: "Suivi",
      followSave: "Mettre à jour",
      deleteTitle: "Supprimer l'appel d'offres",
      deleteConfirm: "Le DPGF et vos prix seront supprimés. Vos devis ne changent pas.",
      deleteYes: "Oui, supprimer",
      responsibility:
        "C'est un forfait : vous restez responsable de vos quantités. MENAO propose vos prix habituels, vérifiez-les avant d'envoyer.",
      // Passage en devis MENAO (F-138, ADR 0289) : le client passe par la fiche de l'artisan.
      toQuote: {
        title: "Passer en devis MENAO",
        steps: [
          "Envoyez à votre client (maître d'ouvrage) le lien de votre fiche MENAO : il décrit ses travaux, la demande n'arrive qu'à vous.",
          "Acceptez sa demande et fixez le rendez-vous, comme pour toute demande.",
          "Dans l'éditeur du devis, « Reprendre un DPGF » ajoute ces postes chiffrés : signature en ligne, acompte et chantier suivent.",
        ],
        link: "Lien de votre fiche",
        copy: "Copier",
        copied: "Copié",
        email: "Envoyer par e-mail",
        subject: (project: string) => `Votre devis — ${project}`,
        body: (project: string, url: string, company: string) =>
          `Bonjour,\n\nPour recevoir mon devis « ${project} » et le signer en ligne, décrivez vos travaux depuis ma fiche MENAO (votre demande n'arrivera qu'à moi) :\n${url}\n\nBien cordialement,\n${company}`,
        noPage:
          "Votre fiche publique n'est pas encore en ligne : complétez votre profil (Ma vitrine) pour obtenir son lien.",
      },
    },
    partners: {
      title: "Recommander un partenaire",
      lead: "Vos partenaires MENAO (votre parrain et vos filleuls) qui interviennent chez ce client. Il choisit de les contacter : ils ne voient rien de sa demande avant, et chacun établit son propre devis.",
      instead: "À votre place",
      otherTrades: "Pour un autre métier du chantier",
      recommend: "Recommander",
      recommendLabel: (name: string) => `Recommander ${name}`,
      recommended: "Recommandé",
      sent: (client: string) => `Recommandation envoyée à ${client}.`,
      client: "votre client",
      afterRefusal:
        "Après votre refus, vous pourrez recommander un de vos partenaires à votre place.",
    },
    /** Fiches demande et chantier, refonte « Nette » (ADR 0246). */
    sheet: {
      answerWithin: "Répondez sous",
      hoursLeft: (h: number) => (h < 1 ? "< 1 h" : `${h} h`),
      expiryNote: "Au-delà de 72 h, la demande expire.",
      received: (day: string) => `reçue le ${day}`,
      waiting: (name: string | null) => `${name ?? "Le client"} attend votre réponse`,
      waitingHint: "Fixez une visite : le client reçoit le créneau et vous voyez ses coordonnées.",
      briefBadge: "Résumé MENAO",
      clientSays: "Ce que dit le client",
      messageForYou: "Son message pour vous",
      details: "Détails du chantier",
      detail: {
        lieu: "Logement",
        rooms: "Pièce",
        works: "Travaux",
        budget: "Budget",
        start: "Début souhaité",
      },
      /** Logement renseigné par le client (« Mon logement », F-237), sans l'adresse. */
      home: {
        title: "Son logement",
        type: "Type",
        surface: "Surface",
        year: "Construit en",
        heating: "Chauffage",
        status: "Le client est",
      },
      particulier: "Particulier",
      expertiseTitle: "Il faut un autre métier ?",
      expertiseText: "Indiquez-le : l'équipe MENAO proposera un artisan adapté au client.",
      nextStep: "Prochaine étape",
      next: {
        quote: "Le rendez-vous est passé ? Préparez le devis.",
        quoteText: (name: string) => `${name} le reçoit par e-mail et peut le signer en ligne.`,
        // Client du carnet (F-285, ADR 0480) : pas de rendez-vous MENAO.
        clientQuote: "Préparez le devis.",
        clientQuoteText: (name: string) =>
          `${name} le reçoit par un lien personnel : il le lit, le signe ou demande une modification, sans créer de compte.`,
        quoteRevision: (name: string) => `${name} demande une modification du devis.`,
        quoteRevisionText: "Corrigez le devis puis renvoyez-le.",
        quoteWaiting: (name: string) => `Devis envoyé : ${name} doit le signer.`,
        quoteWaitingText: "Vous serez prévenu dès sa réponse.",
        depositWaiting: (name: string) => `Devis signé : ${name} doit payer l'acompte.`,
        // Signature sur place (lot 111 D) : rien à demander pendant 7 jours (L221-10).
        depositOnsiteWait: (name: string) =>
          `Devis signé chez ${name} : l'acompte attend la fin du délai de 7 jours.`,
        depositWaitingText: "La date de démarrage se fixe une fois l'acompte reçu.",
        start: "Confirmez la date de démarrage des travaux.",
        startText: "Le client est prévenu de la date choisie.",
        finish: "Travaux finis ? Déclarez le chantier terminé.",
        finishText: (name: string) => `Nous invitons ${name} à réceptionner les travaux.`,
        finishTextBalance: (name: string, amount: string) =>
          `Nous invitons ${name} à réceptionner, puis à payer le solde ${deMot(amount)}.`,
        reception: (name: string) => `En attente de la réception par ${name}.`,
        reserves: "Réserves à lever : signalez-les une fois reprises.",
        reservesText: (name: string) => `Nous invitons ${name} à vérifier les reprises.`,
      },
      money: "Argent du chantier",
      signedQuote: "Devis signé",
      sentQuote: "Devis envoyé",
      deposit: "Acompte",
      depositPaid: "Acompte reçu",
      depositPaidOn: (day: string) => `le ${day}`,
      depositPending: "en attente du paiement",
      balance: "Solde",
      balancePaid: "Solde reçu",
      balanceHint: "à la réception des travaux",
      startPayment: "Au démarrage",
      startPaid: "Démarrage reçu",
      startHint: "dû le jour où les travaux commencent",
      // Avenants et situations (F-297, maquette P112F2Acompte) : total et paiements du chantier.
      amendmentsSigned: "Avenants signés",
      chantierTotal: "Total du chantier",
      payments: {
        title: "Paiements du chantier",
        collected: (amount: string) => `${amount} encaissés`,
        acompte: "Acompte du devis",
        demarrage: "Démarrage",
        situation: (n: number | null) => (n ? `Situation n°\u00a0${n}` : "Situation"),
        acompte_avenant: (n: number | null) =>
          n ? `Acompte avenant n°\u00a0${n}` : "Acompte avenant",
        solde: "Solde",
        retenue: "Retenue de garantie",
        // Retenue de garantie pas encore due (lot 114).
        releaseOn: (day: string) => `Libérable le ${day}`,
        blocked: "Réserve en cours",
        paidOn: (day: string, feminine: boolean) => `${feminine ? "Payée" : "Payé"} le ${day}`,
        paid: (feminine: boolean) => (feminine ? "Payée" : "Payé"),
        askedOn: (day: string, feminine: boolean) =>
          `${feminine ? "Demandée" : "Demandé"} le ${day}`,
        askedToday: (feminine: boolean) => `${feminine ? "Demandée" : "Demandé"} aujourd'hui`,
        asked: (feminine: boolean) => (feminine ? "Demandée" : "Demandé"),
        atStart: "Au démarrage",
        atReception: "À la réception",
        included: (numbers: readonly number[]) =>
          numbers.length === 1
            ? `avenant n°\u00a0${numbers[0]} compris`
            : `avenants n°\u00a0${numbers.slice(0, -1).join(", ")} et ${numbers.at(-1)} compris`,
        spoken: (label: string, amount: string, detail: string) => `${label}, ${amount}, ${detail}`,
      },
      seeQuote: "Voir le devis",
      planning: "Planning",
      appointment: "Rendez-vous",
      start: "Démarrage",
      clientCard: "Client",
      messages: "Messages",
      quoteHeading: (title: string) => `Devis · ${title}`,
      visitOn: (day: string) => `visite du ${day}`,
      steps: { lignes: "Lignes", apercu: "Aperçu", envoi: "Envoi" },
      figures: {
        quotesLabel: "Chiffres des devis",
        pending: "En attente de signature",
        pendingHint: (n: number) => (n <= 1 ? `${n} devis envoyé` : `${n} devis envoyés`),
        toSend: "À envoyer",
        toSendHint: "brouillons à terminer",
        signRate: "Taux de signature",
        signRateHint: "sur les 6 derniers mois",
        invoicesLabel: "Chiffres des factures",
        invoicedMonth: "Facturé ce mois",
        invoicedMonthHint: (n: number) => (n <= 1 ? `${n} facture` : `${n} factures`),
        invoicedYear: "Facturé cette année",
        invoicedHint: "Une facture est créée à chaque paiement reçu.",
        expensesLabel: "Chiffres des dépenses",
        spentMonth: "Dépenses du mois",
        spentMonthHint: (n: number, vat: string) =>
          `${n <= 1 ? `${n} dépense` : `${n} dépenses`} · ${vat} de TVA`,
        toPay: "Reste à payer",
        toPayHint: (overdue: string | null) =>
          overdue ? `dont ${overdue} en retard` : "rien en retard",
      },
      quick: {
        dictation: "Dites vos lignes, MENAO les écrit",
        articles: "Mes articles",
        articlesHint: "Reprendre un article déjà chiffré",
        nextSteps: "Échéancier, dates des travaux et durée de validité à l'étape « Envoi ».",
      },
      tabSuivi: "Suivi",
      tabArgent: "Argent",
      tabDossier: "Dossier",
      /** Onglet « Argent » du chantier : rentabilité et dépenses (lot 115 B, F-301, ADR 0494). */
      profit: {
        title: "Rentabilité du chantier",
        onlyYou: "Vous seul la voyez",
        signedHt: "Devis signé HT",
        expensesHt: (n: number) => `Dépenses HT · ${n} pièce${n > 1 ? "s" : ""}`,
        margin: "Marge réelle",
        marginShare: (percent: number) => `${percent} % du devis`,
        loss: "à perte",
        planned: "Achats prévus au devis",
        actual: "Achats réels à ce jour",
        over: (amount: string) => `${amount} de plus que prévu`,
        under: (amount: string) => `${amount} de moins que prévu`,
        expensesTitle: "Dépenses du chantier",
        addExpense: "Ajouter une dépense",
        noExpenses: "Aucune dépense rattachée à ce chantier.",
        openExpense: (title: string) => `Ouvrir la dépense ${title}`,
      },
      journalVisible: (name: string) => `${name} voit ce fil`,
      journalEmpty: "Aucune photo ni aucun message pour l'instant.",
      today: "Aujourd'hui",
      yesterday: "Hier",
    },
    // Listes « Demandes » et « Chantiers » (refonte « Nette », lot 3, ADR 0248).
    worklists: {
      requestsLabel: "Chiffres des demandes",
      open: "À traiter",
      openShort: "à traiter",
      openHint: (left: string | null) =>
        left ? `la plus urgente : ${left} restantes` : "aucune demande en attente",
      urgentShort: "plus urgente",
      month: "Reçues ce mois",
      monthHint: (n: number) => (n <= 1 ? `dont ${n} acceptée` : `dont ${n} acceptées`),
      responseShort: "temps de réponse",
      openGroup: "À traiter",
      doneGroup: "Déjà traitées",
      leftShort: "pour répondre",
      chantiersLabel: "Chiffres des chantiers",
      appointments: "Rendez-vous à venir",
      appointmentsShort: "rendez-vous",
      noAppointment: "aucun pour le moment",
      nextAppointment: (day: string, time: string) => `le prochain ${day} à ${time}`,
      waiting: "En attente du client",
      waitingShort: "attente client",
      waitingHint: (quotes: number, deposits: number) =>
        `${quotes} devis à signer, ${deposits} acompte${deposits > 1 ? "s" : ""}`,
      works: "En travaux",
      worksShort: "en travaux",
      worksHint: (planned: number, ongoing: number) =>
        `${planned} planifié${planned > 1 ? "s" : ""}, ${ongoing} en cours`,
      closed: "Chantiers terminés",
      closedHint: "clôturés, solde payé",
      filtersLabel: "Filtrer les chantiers",
      phases: {
        tous: "Tous",
        avant_devis: "Avant devis",
        devis_paiement: "Devis et paiement",
        travaux: "Travaux",
        termines: "Terminés",
      },
      search: "Rechercher un client, une ville…",
      searchLabel: "Rechercher un chantier",
      noMatch: "Aucun chantier ne correspond.",
      finishedGroup: "Terminés",
      columns: {
        chantier: "Chantier",
        next: "Prochaine étape",
        progress: "Avancement",
        status: "État",
      },
      steps: ["Signature", "Paiement", "Planification", "Travaux", "Réception"],
      stepOf: (label: string, n: number, total: number) => `${label} · ${n}/${total}`,
      stepsDone: "Terminé",
      progressLabel: "Avancement : ",
      quoteToSend: "Devis à envoyer",
      next: {
        demande_envoyee: "Rendez-vous à fixer",
        rdv_planifie: "Rendez-vous à fixer",
        devis_envoye: "Signature du client attendue",
        devis_en_revision: "Devis à modifier",
        devis_refuse: "Devis refusé",
        devis_signe: "Acompte attendu",
        acompte_paye: "Date de démarrage à fixer",
        planifie: "Date de démarrage à fixer",
        en_cours: "Fin des travaux à déclarer",
        travaux_termines: "Réception par le client",
        reserves_a_lever: "Réserves à lever",
        receptionne: "Solde attendu",
        cloture: "Chantier terminé",
        en_litige: "Litige en cours",
        annule: "Chantier annulé",
      },
    },
    expertise: {
      open: "Il faut un autre métier ?",
      title: "Il faut un autre métier ?",
      intro:
        "Indiquez le corps de métier nécessaire : l'équipe MENAO proposera un artisan adapté au client.",
      trade: "Corps de métier nécessaire",
      choose: "Choisissez un métier",
      message: "Précisions",
      messageNote: "(facultatif)",
      submit: "Envoyer à l'équipe MENAO",
      sent: "Merci ! L'équipe MENAO a bien reçu votre signalement.",
    },
    /** « Je pense que ce n'est pas un vrai particulier » (ADR 0157), sur chaque demande. */
    // Signalement d'une demande (lot 117, ADR 0501) : remplace « faux particulier » (ADR 0157).
    requestReport: {
      open: "Signaler cette demande",
      title: "Signaler cette demande",
      intro:
        "L'équipe MENAO vérifie sous 48 heures. Si le signalement est retenu, la demande ne compte ni dans votre plafond du mois, ni dans votre objectif.",
      reason: "Motif",
      reasons: {
        injoignable: "Client injoignable",
        faux_particulier: "Faux particulier",
        doublon: "Demande en double",
        pas_serieuse: "Demande pas sérieuse",
      },
      reasonRequired: "Choisissez un motif.",
      unreachable: "Client injoignable : ",
      attemptsLeft: (n: number) =>
        `encore ${n} essai${n > 1 ? "s" : ""} depuis MENAO (message ou appel)`,
      hoursLeft: (n: number) => `possible dans ${n} h`,
      clientReplied: "le client a répondu",
      afterAccept: "possible après avoir accepté la demande",
      detail: "Précisez",
      detailNote: "(facultatif)",
      submit: "Envoyer le signalement",
      sent: "Merci : l'équipe MENAO vérifie cette demande sous 48 heures.",
      status: {
        en_verification: "Signalement en vérification",
        confirme: "Ne compte pas",
        refuse: "Signalement non retenu",
      },
      auto: "retenu d'office",
    },
    phoneVerified: "Numéro vérifié",
    /**
     * Pages Espace Pro par métier (ADR 0134) : acquisition des artisans sur Google et dans les
     * assistants IA (« chantiers de plombier dans les Alpes-Maritimes »). Aucun chiffre inventé.
     */
    tradeLanding: {
      metaTitle: (trade: string) =>
        `Artisan ${trade.toLowerCase()} dans les Alpes-Maritimes : trouvez des chantiers`,
      metaDescription: (trade: string) =>
        `Artisan ${trade.toLowerCase()} dans les Alpes-Maritimes ? Recevez les demandes des particuliers de votre zone, sans commission : devis, signature, paiement et suivi de chantier dans une seule app.`,
      breadcrumb: "Espace Pro",
      audience: (trade: string) => `Artisans ${tradePlural(trade)} des Alpes-Maritimes`,
      title: (trade: string) => `Artisan ${trade.toLowerCase()} : des chantiers près de chez vous`,
      subtitle: (trade: string) =>
        `MENAO vous transmet les demandes des particuliers qui cherchent un ${trade.toLowerCase()} vérifié dans votre zone. Vous gardez 100\u00a0% de vos chantiers : aucune commission, et chaque paiement arrive directement sur votre compte.`,
      signUp: "Créer mon compte pro",
      more: "Découvrir l'Espace Pro",
      worksTitle: (trade: string) =>
        `Les travaux que demandent les clients d'un ${trade.toLowerCase()}`,
      worksSubtitle:
        "Les prestations que les particuliers peuvent décrire sur MENAO pour ce métier.",
      citiesTitle: "Les communes où MENAO démarre",
      citiesSubtitle:
        "Vous choisissez votre zone d'intervention : un rayon autour de votre adresse, une liste de communes, des départements, des régions ou toute la France.",
      clientPage: (trade: string) => `Voir la page ${trade.toLowerCase()} côté particuliers`,
      faqTitle: (trade: string) => `Questions fréquentes des artisans ${tradePlural(trade)}`,
      faq: (trade: string) => [
        {
          q: `Combien coûte MENAO pour un artisan ${trade.toLowerCase()} ?`,
          a: "Le même prix pour tous les métiers : un abonnement mensuel fixe, engagé pour un an après 2 mois d'essai gratuits, et aucune commission ni marge sur vos chantiers. Les formules sont détaillées sur la page Espace Pro.",
        },
        {
          q: "Que faut-il pour m'inscrire ?",
          a: "Votre numéro SIRET (MENAO vérifie votre entreprise au registre ; un Kbis n'est demandé que si cette vérification échoue), vos attestations d'assurance décennale (si votre activité y est soumise) et de responsabilité civile professionnelle, votre attestation de vigilance URSSAF (ou MSA au régime agricole) et une pièce d'identité. L'équipe MENAO vérifie votre entreprise et vos documents avant de vous rendre visible.",
        },
        {
          q: "Combien d'artisans reçoivent la même demande ?",
          a: "Trois au plus. Vous avez 24\u00a0h pour l'accepter ou la refuser, et 72\u00a0h pour envoyer votre devis ; l'adresse exacte et les coordonnées du client vous sont transmises dès que vous acceptez.",
        },
        {
          q: "Comment suis-je payé ?",
          a: "Vos clients règlent l'acompte puis le solde en ligne, par carte bancaire, sur votre compte Stripe à votre nom. MENAO ne détient jamais l'argent de vos chantiers.",
        },
      ],
      ctaTitle: "Prêt à recevoir vos premières demandes de chantier ?",
      ctaText:
        "Créez votre profil en quelques minutes : l'équipe MENAO vérifie votre entreprise, puis les demandes de votre zone arrivent dans votre espace.",
      proTeaser: (trade: string) =>
        `Vous êtes ${trade.toLowerCase()} ? Recevez les demandes des particuliers de votre zone`,
      byTradeTitle: "MENAO pour votre métier",
      byTradeSubtitle: "Les travaux demandés et les réponses aux questions de chaque métier.",
    },
    landing: {
      // Encart « Espace Pro » de l'accueil.
      teaser:
        "MENAO met en relation les artisans du bâtiment vérifiés avec des particuliers. Devis, signature, paiement et suivi de chantier dans un seul outil. Abonnement mensuel, zéro commission.",
      metaTitle: "Espace Pro : des chantiers près de chez vous, zéro commission",
      metaDescription:
        "Recevez les demandes qualifiées des particuliers de votre zone. Devis dictés, signature, acompte et facture dans une seule app. Abonnement fixe, aucune commission, 2 mois offerts.",
      hero: {
        titleLead: "Remplissez votre agenda.",
        titleAccent: "Gardez 100\u00a0% de vos chantiers.",
        subtitle:
          "Les demandes des particuliers de votre zone, déjà qualifiées. Devis, signature, paiements et factures dans une seule app, et chaque paiement arrive directement sur votre compte. Aucune commission, jamais.",
        // Phrase du bandeau (F-348) : l'essentiel, le reste est raconté juste après.
        short:
          "Les demandes des particuliers de votre zone, déjà qualifiées. Aucune commission, jamais.",
        signUp: "Créer mon compte pro",
        plans: "Voir les formules",
        // Lot 19 (ADR 0265) : ouvre le formulaire de rappel de l'assistant (ADR 0218).
        callback: "Être rappelé",
        proofs: [
          "0\u00a0% de commission",
          "Paiements versés sur votre compte",
          "2 mois d'essai gratuits",
        ],
      },
      // Journée en 3D du haut de page (F-348, ADR 0525) : cartes qui surgissent devant le téléphone,
      // valeurs d'exemple cohérentes avec ses écrans, et heure affichée le soir.
      journey: {
        clock: "21:34",
        cards: [
          {
            icon: "request" as const,
            title: "Nouvelle demande",
            strong: "Pompe à chaleur air-air",
            soft: "Beausoleil · photos jointes",
          },
          {
            icon: "signed" as const,
            title: "Devis signé en ligne",
            strong: "7\u00a0304,00\u00a0€ TTC",
            soft: "Pompe à chaleur air-air",
          },
          {
            icon: "paid" as const,
            title: "Acompte reçu",
            strong: "+ 2\u00a0191,20\u00a0€",
            soft: "Versés sur votre compte",
          },
        ],
      },
      // Lot 19 (ADR 0265). TODO(legal) : faire relire la bande de preuves et les assistants.
      proofStrip: {
        label: "Les engagements de MENAO envers les artisans",
        items: [
          { value: "0\u00a0%", label: "de commission sur vos chantiers" },
          { value: "3", label: "artisans au plus par demande" },
          { value: "100\u00a0%", label: "des paiements versés sur votre compte" },
          { value: "2 mois", label: "d'essai offerts" },
        ],
      },
      agents: {
        title: "Pendant que vous êtes sur le chantier, MENAO travaille pour vous.",
        items: [
          {
            title: "Manon répond au téléphone",
            text: "Votre secrétaire prend les appels quand vous êtes sur le chantier, note la demande et fixe le rendez-vous dans votre agenda.",
          },
          {
            title: "Le devis se prépare tout seul",
            text: "Brouillon prêt dès que vous acceptez la demande, à partir des photos et de votre catalogue. Vous relisez, vous envoyez.",
          },
          {
            title: "Vos tickets sont lus",
            text: "Photographiez un ticket : la dépense est classée et envoyée à votre comptable.",
          },
          {
            title: "Vos clients sont relancés",
            text: "Devis à signer, paiement en attente, rendez-vous du lendemain : rappels automatiques.",
          },
        ],
        more: "Voir ce qui est inclus dans chaque formule",
        callTitle: "Manon · appel entrant",
        callMeta: "06 •• •• •• 41 · il y a 12 min",
        callStatus: "RDV pris",
        callText:
          "Mme Bernard, Antibes : fuite sous l'évier depuis hier. Rendez-vous fixé jeudi à 9h dans votre agenda. Photos demandées par SMS.",
        draftTitle: "Brouillon de devis prêt",
        draftText: "Salle de bain · Antibes : 6 lignes à relire depuis votre catalogue.",
        draftTime: "il y a 1 h",
        // Exemples des deux autres assistants (F-348), valeurs d'exemple.
        receiptTitle: "Ticket lu",
        receiptRows: [
          { label: "Fournitures · Salle de bain", value: "84,60\u00a0€" },
          { label: "Dont TVA", value: "14,10\u00a0€" },
        ],
        receiptStatus: "Envoyé à votre comptable",
        reminders: [
          { title: "Devis à signer", text: "Mme Bernard relancée ce matin" },
          { title: "Paiement en attente", text: "M. Costa relancé hier" },
          { title: "Rendez-vous de demain", text: "Rappel envoyé pour 9h" },
        ],
      },
      plansCompare: "Comparer les formules en détail",
      // Pages par fonction (lot 21, ADR 0267) : faits repris de la FAQ des artisans et des
      // réglages de l'espace pro. TODO(legal) : faire relire les promesses avant l'ouverture.
      featurePages: {
        breadcrumb: "Espace Pro",
        gainsTitle: "Moins de soirées sur les papiers.",
        includedHead: "Dans chaque formule",
        othersTitle: "Les autres outils de MENAO",
        discover: "Découvrir",
        trial: "2 mois d'essai offerts",
        noCommission: "Sans commission",
        toolsTitle: "Les outils MENAO pour votre métier",
        guideTitle: "Facture électronique : ce qui change pour les artisans du bâtiment",
        pages: {
          "logiciel-devis": {
            eyebrow: "Logiciel de devis artisan",
            metaTitle: "Logiciel de devis pour artisan du bâtiment : dictez, MENAO rédige",
            metaDescription:
              "Dictez vos devis sur le chantier : MENAO les met en forme avec la TVA, les totaux et les mentions obligatoires, et votre client les signe en ligne. Sans commission, 2 mois d'essai.",
            title: "Vos devis dictés, prêts en quelques minutes.",
            lead: "Vous dictez les fournitures, les quantités et les prix : MENAO met en forme le devis avec la TVA, les totaux et les mentions obligatoires. Votre client le signe en ligne.",
            availability: "Inclus dès la formule Base",
            stepsTitle: "Du chantier au devis signé.",
            steps: [
              {
                title: "Dictez ou ajoutez vos lignes",
                text: "Matériel, main-d'œuvre ou autre, avec quantité, unité et prix HT : à la main ou à voix haute, jusqu'à 2 minutes par dictée. La recherche retrouve les articles déjà utilisés.",
              },
              {
                title: "MENAO met en forme",
                text: "TVA, totaux, mentions obligatoires, votre logo et votre assurance décennale. Vous vérifiez l'aperçu PDF avant l'envoi. MENAO n'invente aucun prix.",
              },
              {
                title: "Votre client signe en ligne",
                text: "Avec un code à usage unique. Il peut demander une modification ou refuser en disant pourquoi. Le devis est valable 30 jours.",
              },
            ],
            gains: [
              {
                title: "Aucun prix inventé",
                text: "Seuls les prix que vous dictez sont repris : vous gardez la main sur chaque ligne.",
              },
              {
                title: "Vos articles retrouvés",
                text: "La recherche reprend les prestations de vos devis précédents et de votre catalogue.",
              },
              {
                title: "L'acompte à la signature",
                text: "Vous choisissez le pourcentage payé à la signature, 30 % par défaut, le reste à la réception.",
              },
              {
                title: "Les relances automatiques",
                text: "MENAO relance votre client quand un devis attend sa signature ou quand l'acompte n'est pas réglé.",
              },
            ],
            includedTitle: "Inclus dès la formule Base.",
            faqTitle: "Vos questions sur les devis.",
          },
          "secretaire-telephonique": {
            eyebrow: "Secrétaire téléphonique",
            metaTitle: "Secrétaire téléphonique pour artisan : Manon répond à vos clients",
            metaDescription:
              "Quand vous êtes sur le chantier, Manon répond à vos clients avec votre nom, vos horaires et votre agenda : rendez-vous pris dans vos créneaux, ou message transmis tout de suite.",
            title: "Manon répond à vos clients quand vous êtes sur le chantier.",
            lead: "Votre secrétaire dédiée, avec votre nom, vos horaires et votre agenda : rendez-vous pris dans vos créneaux, ou message transmis tout de suite.",
            availability: "Avec Premium et Ultimate",
            stepsTitle: "Votre secrétaire, réglée en quelques minutes.",
            steps: [
              {
                title: "Réglez votre secrétaire",
                text: "Votre nom, vos horaires renseignés dans l'agenda, vos consignes, et si elle peut prendre des rendez-vous de visite.",
              },
              {
                title: "Elle répond quand vous ne décrochez pas",
                text: "Elle note la demande du client, puis fixe le rendez-vous dans vos créneaux libres ou vous transmet le message.",
              },
              {
                title: "Vous retrouvez tout",
                text: "Messages et rendez-vous arrivent dans « Secrétaire » et dans votre agenda, à traiter quand vous le voulez.",
              },
            ],
            gains: [
              {
                title: "Plus d'appel perdu",
                text: "Le client qui appelle pendant que vous êtes sur un toit ou sous un évier obtient une réponse.",
              },
              {
                title: "Des rendez-vous dans vos créneaux",
                text: "Manon ne réserve que vos créneaux libres, selon les horaires de votre agenda.",
              },
              {
                title: "Des minutes incluses",
                text: "200 minutes par mois avec Premium, 500 avec Ultimate, et des recharges si vous en voulez plus.",
              },
              {
                title: "Vos clients rappelés",
                text: "Rappels de rendez-vous par SMS avec Premium, par appel et SMS avec Ultimate.",
              },
            ],
            includedTitle: "Avec Premium et Ultimate.",
            faqTitle: "Vos questions sur la secrétaire.",
          },
          "acompte-en-ligne": {
            eyebrow: "Acompte en ligne",
            metaTitle: "Acompte en ligne pour artisan : payé directement sur votre compte",
            metaDescription:
              "Votre client paie l'acompte en ligne après avoir signé le devis, puis le solde après la réception. Chaque paiement arrive sur votre compte Stripe, sans commission.",
            title: "Acompte et solde payés en ligne, directement sur votre compte.",
            lead: "Votre client règle l'acompte après avoir signé, puis le solde après la réception. Chaque paiement arrive sur votre compte Stripe : MENAO ne touche jamais à votre argent.",
            availability: "Inclus dès la formule Base",
            stepsTitle: "Du devis signé au solde encaissé.",
            steps: [
              {
                title: "Choisissez l'acompte",
                text: "À l'envoi du devis, vous fixez le pourcentage payé à la signature, 30 % par défaut, ou votre propre échéancier.",
              },
              {
                title: "Votre client paie en ligne",
                text: "Il règle l'acompte par carte après avoir signé, puis le solde après la réception, une fois les réserves levées.",
              },
              {
                title: "L'argent arrive sur votre compte",
                text: "Chaque paiement arrive sur votre compte Stripe, puis il est viré sur votre compte bancaire selon le calendrier de vos virements.",
              },
            ],
            gains: [
              {
                title: "Directement chez vous",
                text: "MENAO ne prélève ni commission ni marge, et ne détient jamais votre argent.",
              },
              {
                title: "Moins de relances",
                text: "MENAO relance votre client quand l'acompte n'est pas réglé.",
              },
              {
                title: "Les gros chantiers en tranches",
                text: "Un échéancier en plusieurs tranches, avec un paiement au démarrage, pour les situations de travaux.",
              },
              {
                title: "Les factures suivent",
                text: "Une facture d'acompte puis une facture de solde sont émises à votre nom à chaque paiement.",
              },
            ],
            includedTitle: "Inclus dès la formule Base.",
            faqTitle: "Vos questions sur les paiements.",
          },
          facturation: {
            eyebrow: "Facturation et dépenses",
            metaTitle: "Facturation pour artisan : factures automatiques et dépenses lues",
            metaDescription:
              "Factures d'acompte et de solde émises à chaque paiement, tickets de dépenses lus automatiquement, envoi à votre comptable chaque mois ou chaque trimestre.",
            title: "Vos factures se font toutes seules.",
            lead: "Une facture d'acompte puis une facture de solde à chaque paiement, numérotées sans interruption. Vos tickets sont lus, et votre comptable reçoit tout chaque mois.",
            availability: "Inclus dès la formule Base",
            stepsTitle: "Votre comptabilité, sans y penser.",
            steps: [
              {
                title: "Les factures se font à chaque paiement",
                text: "Facture d'acompte puis facture de solde, à votre nom, numérotées sans interruption, dans « Argent ».",
              },
              {
                title: "Vos tickets sont lus",
                text: "Photographiez une facture ou un ticket : MENAO lit les montants, vous vérifiez avant d'enregistrer.",
              },
              {
                title: "Votre comptable reçoit tout",
                text: "Chaque mois ou chaque trimestre, factures et dépenses de la période, tableaux et pièces, par un lien de téléchargement.",
              },
            ],
            gains: [
              {
                title: "Plus de facture oubliée",
                text: "Chaque paiement reçu donne sa facture, sans rien saisir.",
              },
              {
                title: "Un export prêt",
                text: "Vos factures s'exportent en CSV pour votre comptable.",
              },
              {
                title: "Vos dépenses par chantier",
                text: "Chaque dépense peut être rattachée à un chantier, et vous suivez ce qu'il reste à payer.",
              },
              {
                title: "Votre marge réelle",
                text: "Avec Premium et Ultimate, les dépenses comparées au montant facturé, chantier par chantier.",
              },
            ],
            includedTitle: "Inclus dès la formule Base.",
            faqTitle: "Vos questions sur les factures.",
          },
        },
      },
      // Page d'atterrissage des campagnes, sans menu (lot 20, ADR 0266).
      campaign: {
        metaTitle: "Rejoindre MENAO : des chantiers près de chez vous, zéro commission",
        metaDescription:
          "Artisan du bâtiment dans les Alpes-Maritimes : recevez les demandes qualifiées de votre zone, sans commission. 2 mois d'essai gratuits.",
        badge: "Pro",
        step: "Étape 1 sur 4 · 2 minutes",
        question: "Quel est votre métier ?",
        tradesLabel: "Vos métiers",
        continue: (n: number) =>
          n === 0 ? "Choisissez un métier" : `Continuer · ${n} métier${n > 1 ? "s" : ""}`,
        more: (n: number) => `+ ${n} métiers`,
        noPay: "Rien à payer avant la vérification",
        already: "Déjà inscrit ?",
        signIn: "Connexion",
        subtitle:
          "Les demandes des particuliers de votre zone, déjà qualifiées. Devis, signature, paiements et factures dans une seule app. Aucune commission, jamais.",
        benefits: [
          {
            title: "Des demandes qualifiées",
            text: "Besoin, photos, commune et délais : vous choisissez vos chantiers en connaissance de cause. Trois artisans au plus par demande.",
          },
          {
            title: "Vous dictez, MENAO rédige le devis",
            text: "Chaque prestation devient une ligne chiffrée, avec TVA et mentions obligatoires. Votre client signe en ligne.",
          },
          {
            title: "Payé directement sur votre compte",
            text: "Acompte et solde par carte, versés sur votre compte Stripe. MENAO ne touche jamais à votre argent.",
          },
          {
            title: "Manon répond au téléphone",
            text: "Votre secrétaire prend les appels quand vous êtes sur le chantier et fixe le rendez-vous dans votre agenda.",
          },
        ],
        priceFrom: "Dès",
        priceUnit: (plan: string) => `HT / mois · formule ${plan}`,
        priceOthers: (premium: string, entreprise: string) =>
          `Premium ${premium} et Ultimate ${entreprise} HT / mois, avec Manon au téléphone. Engagement d'un an, payé au mois ou à l'année avec 1 mois offert.`,
      },
      // Fragments d'interface des cartes de l'outil (valeurs d'exemple, ADR 0265).
      featureVisuals: {
        signedBy: "Signé par Camille R.",
        codeOk: "Code de vérification validé",
        deposit: "+ 1 456,29 €",
        depositNote: "Acompte versé sur votre compte · Stripe",
        agenda: [
          { time: "9h00", label: "Visite · Antibes" },
          { time: "14h30", label: "Chantier · Nice" },
        ],
        pv: "PV signé · sans réserve",
        invoices: [
          { title: "Facture d'acompte", ref: "FA-2026-031" },
          { title: "Facture de solde", ref: "FA-2026-032" },
        ],
        review: "« Travail propre, délais tenus. »",
        // Écrans d'exemple des pages de fonctions (F-03), aux mots de l'appli.
        settings: ["Votre nom", "Vos horaires", "Vos consignes", "Rendez-vous de visite"],
        share: "30\u00a0%",
        shareRows: [
          { label: "Total du chantier", value: "4\u00a0854,30\u00a0€" },
          { label: "Acompte à la signature", value: "1\u00a0456,29\u00a0€" },
        ],
        files: ["Factures", "Dépenses", "Pièces"],
      },
      // Questions sur les objections, reprises de la FAQ des artisans (ADR 0265).
      objections: [
        "MENAO prend-il une commission sur mes chantiers ?",
        "Combien d'artisans reçoivent la même demande ?",
        "Dois-je payer avant d'être vérifié, et quand commence l'essai de 2 mois ?",
        "Puis-je arrêter mon abonnement ?",
        "Une formule plus chère améliore-t-elle mon classement ?",
        "Combien de temps faut-il pour s'inscrire ?",
      ],
      plansPage: {
        metaTitle: "Formules et prix pour les artisans",
        metaDescription:
          "Base, Premium ou Ultimate : un abonnement fixe, aucune commission, 2 mois d'essai gratuits. Comparez les formules, les assistants IA et calculez votre rentabilité.",
        breadcrumb: "Formules",
        faqTitle: "Vos questions avant de vous lancer.",
        agentsWritten: "Assistants écrits : devis dicté, tickets lus, aide",
        agentsVoice: (minutes: string) => `Manon, secrétaire au téléphone · ${minutes} min / mois`,
        agentsLines: (lines: number, minutes: string) =>
          `Manon sur ${lines} lignes · ${minutes} min / mois`,
      },
      calculator: {
        eyebrow: "Rentabilité",
        title: "Combien de chantiers pour rentabiliser votre formule ?",
        text: "Indiquez le montant moyen de vos chantiers et votre marge : le calcul est fait sous vos yeux, sans promesse de volume.",
        plan: "Formule",
        job: "Montant moyen d'un chantier",
        margin: "Votre marge sur un chantier",
        marginPerJob: "Marge par chantier",
        paidBy: (plan: string) => `${plan} remboursé par`,
        every: (months: number) =>
          months === 1 ? "1 chantier par mois" : `1 chantier tous les ${months} mois`,
        perMonth: (jobs: number) => `${jobs} chantiers par mois`,
        note: "Calcul indicatif : prix mensuel de la formule comparé à la marge d'un chantier moyen. MENAO ne garantit aucun nombre de demandes.",
      },
      video: {
        title: "MENAO en 60 secondes",
        subtitle:
          "De la demande de votre client à la réception du chantier : voyez comment MENAO vous accompagne à chaque étape.",
        label: "Vidéo de démonstration de MENAO, avec voix off et sous-titres",
        play: "Lire la vidéo",
        captions: "Français",
        fallback: "Votre navigateur ne peut pas lire cette vidéo.",
      },
      pains: {
        title: "Votre temps vaut mieux que la prospection.",
        subtitle:
          "Trois choses pèsent sur les artisans du bâtiment. MENAO les règle pour un abonnement fixe.",
        solutionLabel: "Avec MENAO",
        items: [
          {
            title: "Chercher des clients",
            text: "Appels, relances, devis sans réponse : une heure de prospection, c'est une heure de chantier en moins.",
            solution: "Les demandes de votre zone viennent à vous, déjà qualifiées.",
          },
          {
            title: "Payer pour travailler",
            text: "Commissions et contacts achetés sans garantie : vos marges fondent avant le premier coup de pinceau.",
            solution: "Un abonnement fixe. Pas de commission, pas de contact à l'unité.",
          },
          {
            title: "Courir après l'administratif",
            text: "Devis, signatures, acomptes, factures, relances de paiement : la paperasse déborde sur vos soirées.",
            solution: "Devis, signature, paiements et factures au même endroit.",
          },
        ],
      },
      steps: {
        title: "De l'inscription au premier chantier.",
        subtitle:
          "L'équipe MENAO vérifie votre entreprise une fois, puis les demandes de votre zone arrivent dans votre espace.",
        items: [
          {
            title: "Créez votre profil pro",
            text: "SIRET, assurances, métiers, zone et réalisations. Nous vérifions votre entreprise avant de vous rendre visible.",
          },
          {
            title: "Recevez des demandes qualifiées",
            text: "Besoin, photos, commune et délais précisés avec l'IA. Trois artisans au plus par demande, et 24\u00a0h pour accepter.",
          },
          {
            title: "Envoyez votre devis en quelques minutes",
            text: "Fixez le rendez-vous, dictez votre devis : MENAO le met en forme avec les mentions obligatoires, votre client le signe en ligne.",
          },
          {
            title: "Encaissez, suivez, facturez",
            text: "Paiements directs sur votre compte, suivi en photos, réception signée et factures automatiques.",
          },
        ],
      },
      features: {
        title: "Tout votre chantier dans une seule app.",
        subtitle: "Du premier contact à la facture de solde, sans jongler entre cinq outils.",
        voice: {
          title: "Vous dictez, MENAO rédige le devis.",
          text: "Décrivez les travaux à voix haute, sur le chantier ou dans le camion : chaque prestation devient une ligne chiffrée, avec TVA, totaux et mentions obligatoires. Vous relisez, vous envoyez.",
          promise: "MENAO n'invente aucun prix : seuls ceux que vous dictez sont repris.",
          transcript:
            "« Mitigeur d'évier, fourniture et pose, 89 euros. Une heure de main-d'œuvre à 55 euros. »",
          lines: [
            { label: "Mitigeur d'évier, fourniture et pose", qty: "1 u", amount: "89,00 €" },
            { label: "Main-d'œuvre", qty: "1 h", amount: "55,00 €" },
          ],
          totalLabel: "Total HT",
          total: "144,00 €",
        },
        request: {
          title: "Vous savez tout avant d'accepter.",
          text: "Le besoin analysé par l'IA, les photos, la commune et les délais souhaités : vous choisissez vos chantiers en connaissance de cause.",
          checks: ["Besoin analysé", "Photos du chantier", "Commune", "Délais souhaités"],
        },
        items: [
          {
            title: "Signature électronique",
            text: "Votre client signe le devis en ligne, sans imprimer ni scanner.",
          },
          {
            title: "Paiements directs",
            text: "Acompte et solde versés sur votre compte Stripe. MENAO ne touche jamais à votre argent.",
          },
          {
            title: "Suivi, messages et agenda",
            text: "Photos, échanges et rendez-vous au même endroit : votre client suit l'avancement sans vous appeler.",
          },
          {
            title: "Réception et PV",
            text: "Procès-verbal signé en ligne, réserves suivies jusqu'à leur levée.",
          },
          {
            title: "Factures automatiques",
            text: "Factures d'acompte et de solde à votre nom, export prêt pour votre comptable.",
          },
          {
            title: "Avis vérifiés",
            text: "Seuls vos clients peuvent vous noter, après la réception : votre score MENAO reflète votre vrai travail.",
          },
        ],
      },
      commission: {
        title: "Le montant de vos chantiers vous revient. En entier.",
        text: "Sur MENAO, vous payez un abonnement fixe, et rien d'autre. Vos clients vous paient directement, sur votre compte : MENAO ne prélève ni commission, ni marge, et ne détient jamais votre argent.",
        bullets: [
          "Aucun pourcentage prélevé sur vos devis",
          "Aucun contact à acheter à l'unité",
          "Un prix connu d'avance, chaque mois",
        ],
        calculator: {
          title: "Ce que vous coûterait une commission",
          revenue: "Chantiers obtenus par une plateforme, par mois",
          rate: "Taux de commission",
          commission: "Commission prélevée",
          menao: "Abonnement MENAO Base",
          perMonth: "par mois",
          saving: (monthly: string, yearly: string) =>
            `Vous gardez ${monthly} de plus chaque mois, soit ${yearly} par an.`,
          noSaving:
            "À ce niveau d'activité, une commission coûte moins cher : MENAO est pensé pour les artisans qui veulent développer leur activité.",
          note: "Simulation indicative, montants hors taxes. Les frais de paiement de Stripe restent à votre charge, comme pour tout encaissement par carte.",
        },
      },
      fairness: {
        title: "Votre réputation se construit sur vos chantiers.",
        subtitle:
          "Pas sur un budget publicitaire : les particuliers découvrent votre fiche vérifiée, vos spécialités et vos disponibilités, classées selon des critères publics.",
        items: [
          {
            title: "Trois artisans au plus par demande",
            text: "Vous n'êtes jamais un nom parmi dix : chaque particulier reçoit au plus trois propositions.",
          },
          {
            title: "Un classement transparent",
            text: "Disponibilité, Score MENAO (vérifications, expérience, avis des clients, réactivité), puis distance : nos critères sont publics, et une mise en avant est toujours signalée comme telle.",
          },
          {
            title: "Des pros vérifiés",
            text: "Entreprise active et vérifiée au registre, décennale, RC Pro et identité contrôlés par l'équipe MENAO avant toute mise en ligne.",
          },
        ],
        criteria: "Lire nos critères de classement",
      },
      plansEyebrow: "Formules",
      plansTitle: "Un abonnement fixe, aucune commission.",
      plansSubtitle:
        "Commencez par 2 mois d'essai gratuits. Ensuite, un abonnement d'un an, payé chaque mois ou d'avance.",
      perMonth: "HT / mois",
      trial: "Essai gratuit de 2 mois",
      soon: "Bientôt disponible",
      // Formule mise en avant (ADR 0200), paramètre `plans.recommandee`. Pas « Recommandé » ni
      // « La plus choisie » avant le lancement (retour de l'utilisateur du 20/11/2026).
      recommended: "Meilleur rapport qualité-prix",
      start: "Essayer gratuitement",
      // Offre de lancement (F-233, ADR 0431) : tarif de la première année payante, face au prix barré,
      // qui s'applique dès la deuxième (contrat, articles 7.2 et 7.3, ADR 0520).
      // TODO(legal) : annonce de réduction de prix à faire valider avant l'ouverture des paiements.
      offer: {
        title: "Offre de lancement",
        text: "Tarif de votre première année payante. Le prix barré s'applique à partir de la deuxième.",
        insteadOf: (amount: string) => `au lieu ${deMot(amount)}`,
        saving: (percent: number, amount: string) =>
          `−${percent} % · ${amount} d'économie par mois`,
        savingShort: (percent: number) => `−${percent} %`,
        note: "Engagement d'un an à partir du premier paiement. Le prix barré s'applique à partir de la deuxième année ; Base garde le même prix.",
      },
      // Formules tranchées (F-233) : ce que chaque formule ajoute à la précédente.
      essentials: "L'essentiel",
      allOf: (plan: string) => `Tout ${plan}, plus`,
      notIncluded: "Non compris :",
      tryPlan: (plan: string) => `Essayer ${plan}`,
      thenPrice: (amount: string) => `2 mois gratuits, puis ${amount} HT / mois`,
      thenPriceYearly: (amount: string) => `2 mois gratuits, puis ${amount} HT / an`,
      scope: {
        trades: (n: number | null) =>
          n === null ? "Métiers illimités" : n > 1 ? `${n} métiers` : "1 métier",
        accounts: (n: number) => (n > 1 ? `${n} comptes` : "1 compte"),
      },
      // Paiement au mois ou à l'année (ADR 0200).
      billing: {
        label: "Mode de paiement",
        monthly: "Au mois",
        yearly: "À l'année",
        yearlyBadge: (free: number) => `${free} mois offert${free > 1 ? "s" : ""}`,
        monthlyHint: "12 prélèvements mensuels",
        yearlyHint: (annual: string, free: number) =>
          `Soit ${annual} HT facturés par an, ${free} mois offert${free > 1 ? "s" : ""}`,
        yearlyEngagement: (months: number) => `Payé d'avance pour ${months} mois`,
      },
      // Demandes de chantier par mois, en tête de chaque formule (plafond, jamais une promesse).
      requests: {
        limited: (n: number) => `Jusqu'à ${n} demandes de chantier par mois`,
        unlimited: "Demandes de chantier illimitées",
        note: "Le nombre de demandes est un plafond mensuel, pas une garantie.",
      },
      // Engagement d'un an (F-184, ADR 0383, décisions du 20 novembre 2026).
      engagement: {
        title: "Comment marche votre abonnement",
        steps: [
          {
            title: "Vous vous inscrivez",
            text: "Vous choisissez votre formule et enregistrez votre IBAN ou votre carte. Rien n'est prélevé.",
          },
          {
            title: "2 mois d'essai gratuits",
            text: "L'essai démarre le jour où votre fiche est en ligne. Vous pouvez renoncer sans frais, en ligne.",
          },
          {
            title: "Un an d'abonnement",
            text: "Il commence à votre premier paiement, à la fin de l'essai. Votre prix ne bouge pas pendant 12 mois.",
          },
          {
            title: "Chaque année",
            text: "Un e-mail vous prévient avant l'échéance. Vous arrêtez en ligne ou par recommandé, jusqu'à 3 mois avant.",
          },
        ],
        stop: {
          title: "Arrêter, simplement",
          text: "Depuis votre espace en ligne, ou par lettre recommandée, jusqu'à 3 mois avant l'échéance. Un e-mail vous le rappelle 4 mois avant.",
        },
        year: {
          title: "Pendant l'année",
          text: "L'abonnement va jusqu'à son échéance : pas d'arrêt en cours d'année. En échange, votre prix ne bouge pas pendant 12 mois.",
        },
        trial: {
          title: "Essayez 2 mois, sans risque",
          text: "L'essai démarre quand votre fiche est en ligne. Vous pouvez arrêter sans frais à tout moment pendant l'essai.",
        },
      },
      compare: {
        title: "Comparez les fonctionnalités",
        caption: "Fonctionnalités incluses dans chaque formule",
        feature: "Fonctionnalité",
        included: "Inclus",
        notIncluded: "Non inclus",
        more: (n: number) => `Voir les ${n} fonctionnalités`,
        less: "Réduire le comparatif",
        // Comparatif repensé (F-175, ADR 0368, maquette lot 70).
        eyebrow: "Comparatif des formules",
        heading: "Premium travaille pendant que vous êtes sur le chantier.",
        lead: "Toutes les formules reçoivent des demandes vérifiées et encaissent sans commission. Premium ajoute une secrétaire au téléphone, des devis prêts d'avance et le suivi de votre argent.",
        recommendedBadge: "Meilleur rapport qualité-prix",
        adds: (plan: string, base: string, n: number) =>
          `${plan} : tout ${base}, plus ${n} fonctions.`,
        addsLead: "Les six qui changent vos journées :",
        tryPlan: (plan: string, months: number) => `Essayer ${plan} ${months} mois gratuits`,
        tryShort: (plan: string) => `Essayer ${plan}`,
        choose: (plan: string) => `Choisir ${plan}`,
        yearly: (price: string) => `ou ${price} à l'année`,
        swipe: "Faites glisser pour voir les six principales.",
        highlights: {
          secretary: {
            title: "Manon décroche pour vous",
            text: (minutes: string) =>
              `Elle répond, note la demande et fixe le rendez-vous. ${minutes} minutes par mois.`,
          },
          requests: {
            title: (n: number) => `Jusqu'à ${n} demandes par mois`,
            text: (base: string, n: number) =>
              `Au lieu ${deMot(n)} avec ${base}, et dans tous vos métiers.`,
          },
          quote: {
            title: "Le devis est prêt avant vous",
            text: "Un brouillon préparé dès que vous acceptez, avec les photos et votre catalogue.",
          },
          money: {
            title: "Plus aucun paiement oublié",
            text: "Ce qui vous est dû, les relances, l'échéancier des gros chantiers.",
          },
          margin: {
            title: "Votre marge, chantier par chantier",
            text: "Dépenses comparées au facturé, prix d'achat tenus à jour.",
          },
          team: {
            title: "Toute l'équipe dedans",
            text: (accounts: number) =>
              `${accounts} comptes, planning partagé et un appel de démarrage.`,
          },
        },
        detailTitle: "Le détail, formule par formule",
        summary: (diff: number, common: number) =>
          `${diff} fonctions changent d'une formule à l'autre. Les ${common} autres sont incluses partout.`,
        commonTitle: "Incluses dans toutes les formules",
        commonLead: (n: number) => `${n} fonctions, de la demande au paiement, sans commission.`,
        commonShowAll: (n: number) => `Voir les ${n}`,
        notInPlan: (plan: string) => `Pas dans ${plan}`,
        inPlan: (plan: string, value: string) => `${plan} : ${value}`,
        withPlan: (plan: string) => `Avec ${plan}`,
        planTabs: "Formule affichée",
        moreGroups: (n: number) => `Voir les ${n} autres rubriques`,
        footer:
          "2 mois d'essai gratuits, puis un abonnement d'un an. Aucune commission sur vos chantiers.",
      },
      plansNote:
        "Prix hors taxes. Frais de paiement de Stripe à votre charge sur les sommes encaissées. Toute mise en avant dans les résultats est signalée par la mention « Mis en avant ».",
      faqTitle: "Tout ce que vous voulez savoir.",
      faq: [
        {
          q: "Combien coûte MENAO ?",
          a: "Trois formules, après 2 mois d'essai gratuits : Base à 150 €, Premium à 350 € et Ultimate à 950 € HT par mois, avec un engagement d'un an. Dès la 2e année payante : 150 €, 500 € et 1 500 €. Payée d'avance, la première année revient à 1 650 €, 3 850 € ou 10 450 € HT, avec 1 mois offert.",
        },
        {
          q: "MENAO prend-il une commission sur mes chantiers ?",
          a: "Non. MENAO ne prend ni commission ni marge sur vos chantiers, et ne détient jamais votre argent : vos clients vous paient directement, sur votre compte Stripe.",
        },
        {
          q: "Comment suis-je payé ?",
          a: "Pendant l'inscription, vous ouvrez un compte Stripe à votre nom. Vos clients y règlent l'acompte puis le solde en ligne, par carte bancaire, et les fonds sont versés sur votre compte bancaire. Les frais de Stripe s'appliquent comme pour tout paiement par carte.",
        },
        {
          q: "Combien d'artisans reçoivent la même demande ?",
          a: "Trois au plus. Vous avez 24\u00a0h pour l'accepter ou la refuser, et 72\u00a0h pour envoyer votre devis. Sans réponse au bout de 72\u00a0h, la demande expire et le particulier peut choisir un autre artisan. L'adresse exacte et les coordonnées du client vous sont transmises dès que vous acceptez.",
        },
        {
          q: "Que faut-il pour m'inscrire ?",
          a: "Votre numéro SIRET (MENAO vérifie votre entreprise au registre ; un Kbis n'est demandé que si cette vérification échoue), vos attestations d'assurance décennale et de responsabilité civile professionnelle, votre attestation de vigilance URSSAF (ou MSA au régime agricole), une pièce d'identité, puis vos métiers, votre zone d'intervention et une courte présentation.",
        },
        {
          q: "Qui vérifie mon dossier ?",
          a: "L'équipe MENAO contrôle votre entreprise auprès de l'INSEE, puis vos documents un par un. Vous suivez l'état de votre dossier depuis votre espace pro.",
        },
        {
          q: "Dans quelle zone suis-je visible ?",
          a: "MENAO ouvre d'abord dans les Alpes-Maritimes. Vous choisissez votre zone : un rayon autour de votre adresse, une liste de communes, des départements, des régions ou toute la France.",
        },
        {
          q: "Puis-je arrêter mon abonnement ?",
          a: "Oui. Pendant les 2 mois d'essai gratuit, vous renoncez sans frais, en ligne. Ensuite, l'abonnement court un an à partir du premier paiement : vous l'arrêtez pour l'échéance depuis votre espace pro ou par lettre recommandée, au plus tard 3 mois avant. Un e-mail vous le rappelle.",
        },
      ],
      finalTitle: "Votre prochain chantier vous attend.",
      finalText:
        "Créez votre profil en quelques minutes : l'équipe MENAO s'occupe de la vérification.",
      finalReassurance: ["2 mois offerts", "Prix fixe", "Sans commission"],
    },
    /** Assistant des pages Pro (F-69, ADR 0218). */
    assistant: {
      // Secrétaire vocale « Manon » (ADR 0225) : appel web, visible quand elle est configurée.
      voice: {
        start: "Parler à Manon",
        hint: "Assistante vocale · IA",
        connecting: "Connexion…",
        live: "En ligne avec Manon",
        speaking: "Manon parle…",
        mute: "Couper mon micro",
        unmute: "Rétablir mon micro",
        hangUp: "Raccrocher",
        ended: "Appel terminé.",
        failed:
          "L'appel n'a pas pu démarrer. Vérifiez que le micro est autorisé pour ce site, puis réessayez.",
      },
      open: "Une question ?",
      openLabel: "Une question ? Demandez à MENAO",
      title: "MENAO",
      subtitle: "IA · répond en quelques secondes",
      close: "Fermer l'assistant",
      greeting:
        "Bonjour ! Je réponds à vos questions sur MENAO : prix, inscription, demandes de chantier, paiements. Que voulez-vous savoir ?",
      // Questions à réponse immédiate : la réponse est celle de la FAQ de la page (index).
      quick: [
        { label: "Combien ça coûte ?", faq: 0 },
        { label: "Quels documents pour m'inscrire ?", faq: 4 },
        { label: "Comment je reçois des demandes ?", faq: 3 },
        { label: "Vous prenez une commission ?", faq: 1 },
      ],
      placeholder: "Posez votre question…",
      send: "Envoyer",
      inputLabel: "Votre question",
      thinking: "L'assistant écrit…",
      suggestionsLabel: "Vous pourriez aussi demander :",
      you: "Vous",
      unavailable:
        "L'assistant est momentanément indisponible. Demandez à être rappelé ou écrivez-nous : nous répondons vite.",
      limit:
        "Pour aller plus loin, le plus simple est d'en parler avec l'équipe : demandez à être rappelé.",
      signUp: "Créer mon compte pro",
      callback: "Être rappelé",
      write: "Écrire à l'équipe",
      callbackForm: {
        title: "Être rappelé par l'équipe MENAO",
        intro: "Laissez vos coordonnées : un membre de l'équipe vous rappelle dès que possible.",
        firstName: "Prénom",
        phone: "Téléphone",
        email: "E-mail",
        trade: "Métier",
        city: "Commune",
        optional: "(facultatif)",
        // TODO(legal) : formulation du consentement et information RGPD à faire valider.
        consent:
          "J'accepte d'être rappelé par l'équipe MENAO au sujet de mon inscription. Mes coordonnées servent uniquement à ce rappel.",
        privacy: "Vos données",
        submit: "Demander à être rappelé",
        sent: "C'est noté ! L'équipe MENAO vous rappelle dès que possible.",
        back: "Revenir à la conversation",
      },
      // Texte de référence de l'assistant (/assistant-pro.txt) : titres des parties.
      knowledge: {
        title: "MENAO : informations publiées pour les artisans",
        intro:
          "Textes publiés sur les pages Pro de menao.fr, seule source des réponses de l'assistant.",
        presentation: "Présentation",
        steps: "Comment ça marche",
        features: "Outils inclus",
        commission: "Zéro commission",
        fairness: "Un réseau juste",
        plans: "Formules et prix",
        planPrice: (name: string, monthly: string, yearly: string) =>
          `${name} : ${monthly} HT par mois payé au mois, ou ${yearly} HT par mois payé à l'année ; engagement d'un an.`,
        planSoon: "Formule bientôt disponible.",
        compare: "Comparatif des fonctionnalités par formule",
        included: "inclus",
        notIncluded: "non inclus",
        faq: "Questions fréquentes",
      },
    },
    /** FAQ des artisans (/pro/faq, F-69, ADR 0218) : aussi lue par l'assistant des pages Pro. */
    faqPage: {
      title: "Questions fréquentes des artisans",
      metaDescription:
        "Toutes les réponses pour les artisans du bâtiment : inscription et vérification, abonnement sans commission, demandes de chantier, devis dictés, paiements directs, avis et classement.",
      eyebrow: "Espace Pro · Aide",
      heroTitle: "Vos questions,",
      heroAccent: "nos réponses.",
      intro:
        "Tout ce qu'il faut savoir pour travailler avec MENAO : de l'inscription au paiement du solde, sans commission sur vos chantiers.",
      categoriesLabel: "Thèmes",
      essentials: "L'essentiel",
      seeAll: "Voir toutes les questions des artisans",
      contactTitle: "Vous ne trouvez pas votre réponse ?",
      contactText:
        "Posez votre question à l'assistant MENAO en bas de la page, ou demandez à être rappelé par l'équipe.",
      groups: [
        {
          id: "inscription-et-verification",
          title: "Inscription et vérification",
          items: [
            {
              q: "Combien de temps faut-il pour s'inscrire ?",
              a: "Créer votre profil prend environ 2 minutes : vos métiers, votre entreprise et votre zone. Le dossier de vérification demande ensuite environ 5 minutes, pièce d'identité prise en photo depuis votre téléphone. Tout est enregistré au fur et à mesure : vous pouvez vous arrêter et reprendre plus tard.",
            },
            {
              q: "Quels métiers peuvent s'inscrire sur MENAO ?",
              a: "Aujourd'hui, quatorze métiers du bâtiment : électricien, plombier / chauffagiste, climaticien, maçon, peintre, plaquiste / staffeur, carreleur, menuisier / fermetures, couvreur / charpentier, étancheur, façadier, serrurier, terrassier et jardinier / paysagiste. Vous en choisissez un ou plusieurs à l'inscription, puis vous précisez vos spécialités.",
            },
            {
              q: "Comment fonctionne la vérification au registre qui remplace le Kbis ?",
              a: "MENAO vérifie automatiquement dans l'annuaire public des entreprises que votre entreprise est active et que vous figurez parmi ses dirigeants : vous n'avez alors rien à déposer. Si l'entreprise est introuvable ou fermée, si ses dirigeants ne sont pas publiés ou si votre nom n'y figure pas, déposez un Kbis ou un extrait RNE de moins de 3 mois.",
            },
            {
              q: "Ma décennale ne couvre pas tous mes métiers, ou mon activité n'y est pas soumise : que faire ?",
              a: "En déposant votre attestation, décochez les métiers qu'elle ne couvre pas : ils passent en vérification manuelle par l'équipe MENAO. Pour les rares métiers sans travaux sur le bâti, vous pouvez déclarer vos métiers non soumis à la décennale avant l'envoi du dossier ; l'équipe MENAO vérifie cette déclaration, et la RC Pro reste demandée.",
            },
            {
              q: "Qui a accès à mes documents ?",
              a: "Vos documents restent privés : seule l'équipe MENAO les consulte pour vérifier votre entreprise. À l'envoi, ils sont lus automatiquement pour pré-remplir les informations utiles (dates, assureur, numéro de contrat), que vous vérifiez avant de valider.",
            },
            {
              q: "Que se passe-t-il si l'équipe demande un complément ou refuse mon dossier ?",
              a: "Le message de l'équipe MENAO, ou le motif du refus, s'affiche dans votre espace pro. Vous corrigez les éléments concernés, puis vous renvoyez votre dossier. Pendant la vérification, vos documents ne peuvent pas être modifiés.",
            },
            {
              q: "Qu'est-ce que la charte qualité MENAO ?",
              a: "C'est l'engagement que vous lisez et signez en ligne pendant votre inscription : réactivité (devis dans les 72 h, planning à jour chaque semaine), relation client, qualité du travail, transparence et avis. Elle prévoit notamment de toujours passer par MENAO avec un client trouvé sur MENAO, pendant comme après le chantier. En cas de manquement, la procédure est progressive (rappel, avertissement, suspension des demandes, puis radiation), et une faute grave, comme le contournement de la plateforme, entraîne une radiation immédiate.",
            },
          ],
        },
        {
          id: "abonnement-essai-et",
          title: "Abonnement, essai et formules",
          items: [
            {
              q: "Dois-je payer avant d'être vérifié, et quand commence l'essai de 2 mois ?",
              a: "Vous pouvez choisir votre formule et enregistrer votre IBAN ou votre carte dès l'inscription, sans attendre la vérification : rien n'est prélevé. L'essai de 2 mois démarre le jour où votre fiche est mise en ligne, et vous pouvez y renoncer sans frais à tout moment pendant l'essai. Si votre dossier n'est pas validé, MENAO annule votre abonnement avant tout prélèvement.",
            },
            {
              q: "Quelle différence entre les formules Base, Premium et Ultimate ?",
              a: "Toutes donnent accès aux demandes de votre zone, sans commission, et aux outils de devis, de signature, de paiement, de suivi de chantier et de factures. Le détail de ce que chaque formule inclut figure dans le comparatif des formules de la page Espace Pro.",
            },
            {
              q: "Comment fonctionne l'engagement d'un an ?",
              a: "L'abonnement dure un an à partir du premier paiement, à la fin des 2 mois d'essai, puis il se renouvelle chaque année. Vous l'arrêtez depuis « Ma formule », dans votre espace pro, ou par lettre recommandée, au plus tard 3 mois avant l'échéance ; un e-mail vous le rappelle 4 mois avant. Il n'y a pas d'arrêt en cours d'année, et votre prix ne change pas pendant 12 mois.",
            },
            {
              q: "Comment fonctionne le paiement à l'année ?",
              a: "Vous payez votre première année d'avance et 1 mois vous est offert. Sinon, vous payez chaque mois, pendant les 12 mois de votre abonnement.",
            },
            {
              q: "Puis-je changer de formule en cours de route ?",
              a: "Oui, depuis « Moyen de paiement et factures », dans « Ma formule ». Passer à une formule supérieure prend effet tout de suite ; passer à une formule inférieure, ou de l'année au mois, prend effet à la fin de la période en cours.",
            },
            {
              q: "Que se passe-t-il si un prélèvement de l'abonnement échoue ?",
              a: "Stripe réessaie le paiement et MENAO vous prévient par e-mail : mettez à jour votre moyen de paiement depuis « Moyen de paiement et factures », dans « Ma formule ». Si l'impayé dure plus de 15 jours, votre profil n'apparaît plus dans les recherches, jusqu'à ce que l'abonnement soit régularisé.",
            },
            {
              q: "Comment fonctionne le parrainage d'un confrère ?",
              a: "Partagez votre lien, votre QR code ou votre code de parrainage depuis « Ma vitrine › Partager ». Vous gagnez un mois offert dès le premier paiement de votre confrère, jusqu'à 12 mois par an, et il reçoit un cadeau de bienvenue (t-shirt ou casquette MENAO) à la validation de son dossier.",
            },
          ],
        },
        {
          id: "recevoir-des-demandes",
          title: "Recevoir des demandes",
          items: [
            {
              q: "Que contient une demande de chantier ?",
              a: "Le besoin résumé par l'IA de MENAO, la description et les photos du client, les travaux, la commune, la date de début souhaitée et, s'il l'a indiqué, son budget approximatif. Si le chantier prévoit d'autres métiers, la demande les cite : chaque artisan établit son propre devis. Avant d'accepter, vous voyez le prénom et la ville du client, pas ses coordonnées.",
            },
            {
              q: "Comment accepter une demande ?",
              a: "En fixant un rendez-vous depuis la demande : MENAO vous propose des créneaux libres d'après vos horaires et votre agenda. Le client voit alors la date dans son espace, et ses coordonnées ainsi que l'adresse exacte du chantier s'affichent pour vous.",
            },
            {
              q: "Comment refuser une demande ?",
              a: "Avec le bouton « Refuser » de la demande et un motif : planning complet, hors de votre domaine d'expertise, hors de votre zone ou autre. La charte qualité vous demande de répondre à chaque demande sous 24 h et de refuser vite celles que vous ne pouvez pas prendre, pour que le client puisse choisir un autre artisan.",
            },
            {
              q: "Comment suis-je prévenu d'une nouvelle demande ?",
              a: "Par e-mail, par notification et dans votre espace, rubrique « À faire maintenant », avec le temps qu'il vous reste pour répondre. Sans réponse de votre part, MENAO vous relance au bout de 24 h puis de 48 h ; passé 72 h, la demande expire.",
            },
            {
              q: "Puis-je ne recevoir que les chantiers au-dessus d'un certain budget ?",
              a: "Oui : dans « Métiers et certifications », réglez un budget minimum, à partir de 1 000, 5 000, 15 000 ou 50 000 €. Vous ne recevez plus les demandes dont le budget annoncé est inférieur ; celles sans budget vous restent proposées.",
            },
            {
              q: "Pourquoi ai-je reçu une demande un peu hors de ma zone ?",
              a: "Quand un client n'a plus d'artisan disponible plus près, MENAO peut lui proposer des artisans dont la zone s'arrête à 20 km au plus de son chantier. La demande l'indique, et vous pouvez la décliner sans pénalité avec le motif « Hors zone » ; votre zone, elle, ne change pas.",
            },
            {
              q: "Qu'est-ce qu'une demande directe ?",
              a: "Quand un client passe par votre fiche publique (lien ou QR code de votre carte de visite) ou vous redemande un devis, sa demande vous est envoyée à vous seul, si vous remplissez les conditions habituelles. Aucun autre artisan ne lui est présenté pour ce métier tant que vous n'avez pas répondu ; si vous refusez ou ne répondez pas sous 72 h, il peut en choisir d'autres.",
            },
          ],
        },
        {
          id: "devis-et-signature",
          title: "Devis et signature",
          items: [
            {
              q: "Comment préparer mon devis ?",
              a: "Ajoutez vos lignes (matériel, main-d'œuvre ou autre) avec quantité, unité et prix HT, à la main ou par la dictée intelligente ; la recherche retrouve aussi les articles déjà utilisés dans vos devis. MENAO calcule la TVA et les totaux, puis vous montre l'aperçu PDF avant l'envoi.",
            },
            {
              q: "Comment fonctionne la dictée du devis ?",
              a: "Vous citez à voix haute les fournitures, les quantités et les prix, jusqu'à 2 minutes par dictée. MENAO transforme chaque prestation en ligne chiffrée, que vous vérifiez avant d'envoyer. MENAO n'invente aucun prix : seuls ceux que vous dictez sont repris.",
            },
            {
              q: "Quelles informations figurent sur le devis ?",
              a: "MENAO met en forme le devis avec les mentions obligatoires, votre logo si vous en avez ajouté un, et votre assurance décennale, qui doit être complète et à jour pour y figurer. Chaque devis envoyé porte aussi la mention « Confidentiel », établi pour votre client et à son usage personnel.",
            },
            {
              q: "Quel taux de TVA appliquer, et si je suis en franchise ?",
              a: "Vous choisissez le taux de chaque ligne ; les taux réduits de 5,5 % et 10 % concernent les travaux dans un logement achevé depuis plus de 2 ans, sous conditions. Si votre entreprise ne facture pas la TVA, indiquez-le dans vos informations d'entreprise : vos devis portent alors la mention « TVA non applicable, art. 293 B du CGI ».",
            },
            {
              q: "Comment fixer l'acompte demandé au client ?",
              a: "Dans Argent, le bouton « Réglages » puis « Échéancier » règle votre échéancier par défaut : acompte à la signature (0 % pour un devis sans acompte), paiement facultatif au démarrage des travaux, et solde calculé à la réception. À l'envoi de chaque devis, vous gardez cet échéancier ou vous le personnalisez. MENAO propose 30 % d'acompte par défaut. Au-delà de 30 %, MENAO conseille au client de ne pas verser plus de 30 % avant le début des travaux, sans rien bloquer.",
            },
            {
              q: "Comment mon client signe-t-il le devis, et combien de temps est-il valable ?",
              a: "Votre client reçoit le devis dans son espace et le signe en ligne chez DocuSeal, notre prestataire de signature électronique, avec un code à usage unique. Il peut aussi demander une modification, et vous envoyez alors une nouvelle version, ou refuser le devis en indiquant pourquoi. Le devis est valable 30 jours à compter de son envoi.",
            },
            {
              q: "Puis-je annuler un chantier ?",
              a: "Oui, depuis la page du rendez-vous, en indiquant pourquoi : client injoignable, absent au rendez-vous, demande pas sérieuse ou autre raison. Ce motif reste entre vous et l'équipe MENAO ; le client est informé de l'annulation, avec votre message si vous en laissez un, et peut contacter un autre artisan. L'annulation est définitive.",
            },
          ],
        },
        {
          id: "paiements-et-factures",
          title: "Paiements et factures",
          items: [
            {
              q: "Quand et comment ouvrir mon compte de paiement Stripe ?",
              a: "Dès l'envoi de votre dossier à l'équipe MENAO, sans attendre sa validation. Il faut votre date de naissance, votre adresse personnelle, l'IBAN du compte professionnel qui recevra vos paiements et, si vous le souhaitez, votre site web ou votre page Facebook ou Instagram. Ces informations partent directement chez Stripe sans être enregistrées par MENAO, puis Stripe vous demande de créer votre accès et de vérifier vos informations.",
            },
            {
              q: "Stripe me demande des informations ou refuse mon compte : que faire ?",
              a: "Votre espace pro liste ce que Stripe attend encore, avec la date limite éventuelle : complétez-le avec « Compléter mes informations sur Stripe ». Si Stripe refuse l'ouverture du compte, contactez l'équipe MENAO pour trouver une solution.",
            },
            {
              q: "Quand l'acompte et le solde sont-ils payés ?",
              a: "Votre client règle l'acompte en ligne après avoir signé le devis, le paiement au démarrage (s'il est prévu) le jour où les travaux commencent, puis le solde après la réception des travaux, une fois les éventuelles réserves levées. Chaque paiement arrive sur votre compte Stripe, puis il est viré sur votre compte bancaire selon le calendrier de vos virements Stripe.",
            },
            {
              q: "Où suivre mon argent, les frais Stripe et les remboursements ?",
              a: "La rubrique « Votre argent » affiche le disponible, les paiements en cours, le prochain virement, les frais Stripe du mois et ce que vous avez encaissé via MENAO. Ces chiffres sont lus chez Stripe : virements, remboursements et coordonnées bancaires se gèrent dans votre propre tableau de bord Stripe.",
            },
            {
              q: "Les factures sont-elles faites automatiquement ?",
              a: "Oui. Une facture d'acompte puis une facture de solde sont émises en votre nom à chaque paiement reçu, numérotées sans interruption. Vous les retrouvez dans « Argent », onglet « Factures », avec un export CSV pour votre comptable.",
            },
            {
              q: "MENAO relance-t-il mes clients ?",
              a: "Oui : MENAO relance automatiquement votre client quand un devis attend sa signature, quand l'acompte n'est pas réglé, et pour l'inviter à donner son avis après le chantier.",
            },
          ],
        },
        {
          id: "suivi-de-chantier",
          title: "Suivi de chantier et réception",
          items: [
            {
              q: "Que faire une fois l'acompte payé ?",
              a: "Confirmez la date de démarrage des travaux : votre client en est informé et la date apparaît dans votre agenda. Vous pouvez la modifier ensuite si besoin.",
            },
            {
              q: "Comment tenir mon client informé pendant les travaux ?",
              a: "Une fois le chantier en cours, ajoutez des photos (10 à la fois, 10 Mo au plus chacune) et des messages dans le suivi du chantier : votre client les voit dans son espace. Vous échangez aussi avec lui par la messagerie du chantier.",
            },
            {
              q: "Comment se passe la fin des travaux ?",
              a: "Ajoutez des photos du chantier terminé, puis déclarez-le terminé : votre client est invité à réceptionner les travaux en signant le procès-verbal en ligne, avec ou sans réserves. Sans réserves, le solde lui est demandé juste après.",
            },
            {
              q: "Mon client a émis des réserves : que faire ?",
              a: "Intervenez pour les lever, ajoutez des photos des reprises dans le suivi, puis signalez la levée des réserves. Votre client vérifie, confirme la levée, et le solde lui est alors demandé.",
            },
            {
              q: "Que se passe-t-il en cas de problème sur un chantier ?",
              a: "Vous comme votre client pouvez signaler un problème depuis la page du chantier (retard, malfaçon, comportement, paiement…), photos à l'appui. Pendant un chantier en cours, ses étapes (paiements, démarrage, réception) sont suspendues jusqu'à la décision de l'équipe MENAO, qui fait reprendre le chantier ou l'annule.",
            },
          ],
        },
        {
          id: "avis-score-menao",
          title: "Avis, Score MENAO et classement",
          items: [
            {
              q: "Qui peut me laisser un avis ?",
              a: "Seuls vos clients ayant réalisé un chantier avec vous via MENAO, une fois les travaux réceptionnés, à raison d'un avis par chantier, marqué « Avis vérifié ». Votre client y note la qualité, le respect des délais, la communication, la propreté et le rapport qualité-prix.",
            },
            {
              q: "Puis-je répondre à un avis, ou faire retirer un avis négatif ?",
              a: "Vous pouvez répondre publiquement à chaque avis, une seule fois : votre réponse s'affiche sous l'avis, sur votre fiche. Un avis contraire aux règles peut être signalé à l'équipe MENAO ; il n'est masqué que s'il enfreint la loi ou les conditions d'utilisation, jamais au seul motif qu'il est négatif.",
            },
            {
              q: "Comment est calculé mon Score MENAO ?",
              a: "Sur 100 points : badge « Assuré et vérifié » (20), expérience (10), diplôme et qualification (10), fiche complète (10), réactivité (10) et avis des clients (40). Il s'affiche sur votre fiche et compte dans votre place quand un client cherche un artisan ; votre espace pro le détaille critère par critère.",
            },
            {
              q: "Je débute sans avis : comment suis-je classé ?",
              a: "Sans avis MENAO, le critère des avis part de la note de votre fiche Google vérifiée par l'équipe MENAO, ou de 3 sur 5, et la réactivité part d'une valeur neutre, remplacée ensuite par vos résultats réels. Une place est aussi réservée aux nouveaux artisans (validés depuis moins de 90 jours ou avec moins de 3 chantiers menés à terme) : quand aucun ne figure parmi les 5 premiers, l'un d'eux est présenté en 3e position.",
            },
            {
              q: "Comment gagner des points rapidement ?",
              a: "Faites valider votre décennale, votre RC Pro et votre attestation URSSAF pour obtenir le badge « Assuré et vérifié », indiquez votre diplôme du métier et ajoutez vos qualifications : le RGE est vérifié automatiquement avec votre SIRET, les autres (Qualibat, Qualifelec…) par l'équipe MENAO. Complétez aussi votre fiche : photo, au moins 3 photos de réalisations, une présentation de 300 caractères ou plus et vos spécialités.",
            },
            {
              q: "Une formule plus chère améliore-t-elle mon classement ?",
              a: "Non. Le classement ne dépend ni de votre formule d'abonnement ni d'un paiement. Si une mise en avant payante existait un jour, elle serait signalée par la mention « Mis en avant ».",
            },
            {
              q: "Puis-je noter mes clients ?",
              a: "Oui, après la clôture du chantier : accueil et accès au chantier, clarté du besoin et délai des paiements, avec un commentaire. Votre note n'est jamais montrée au client ni publiée ; selon le réglage en vigueur, seule l'équipe MENAO la consulte, ou les artisans qui reçoivent une demande de ce client voient la moyenne des notes, jamais votre commentaire.",
            },
          ],
        },
        {
          id: "zone-d-intervention",
          title: "Zone d'intervention et disponibilités",
          items: [
            {
              q: "Puis-je modifier ma zone d'intervention après l'inscription ?",
              a: "Oui, depuis « Ma fiche », rubrique « Zone d'intervention ». Vous pouvez choisir un rayon de 10 à 100 km autour de votre adresse, une liste de communes, des départements, des régions ou toute la France.",
            },
            {
              q: "Choisir une région ou toute la France me pénalise-t-il ?",
              a: "Sur une région ou toute la France, vous passez après les artisans de proximité, c'est-à-dire ceux dont la zone est un rayon, une liste de communes ou des départements. Dans chaque groupe, l'ordre suit ensuite les mêmes critères de classement.",
            },
            {
              q: "Comment arrêter de recevoir des demandes pendant un moment ?",
              a: "Dans « Mes disponibilités », mettez-vous en pause, ou déclarez vos congés et absences : vous n'apparaissez plus dans les recherches, et vos chantiers en cours comme vos rendez-vous ne changent pas. Après des congés, vous réapparaissez de vous-même le lendemain.",
            },
            {
              q: "Mon carnet est plein : puis-je rester visible ?",
              a: "Oui : indiquez à partir de quelle date vous pouvez commencer un nouveau chantier. Vous restez dans les recherches avec la mention « Disponible à partir du » et cette date ; les artisans disponibles tout de suite passent avant vous dans le classement.",
            },
            {
              q: "Puis-je retrouver mon agenda MENAO dans mon agenda habituel ?",
              a: "Oui : créez votre lien d'abonnement dans « Mes disponibilités » et ajoutez-le à Google Agenda, Apple Calendrier ou Outlook. Visites, démarrages, créneaux bloqués et absences s'y mettent à jour automatiquement, en général toutes les quelques heures. Le lien est personnel et ne contient ni adresse ni nom de client.",
            },
          ],
        },
        {
          id: "outils-de-gestion",
          title: "Outils de gestion et visibilité",
          items: [
            {
              q: "Comment suivre mes dépenses de chantier ?",
              a: "Dans « Argent », onglet « Dépenses », photographiez une facture ou un ticket : MENAO lit les montants pour vous, et vous les vérifiez avant d'enregistrer. Chaque dépense peut être rattachée à un chantier, et vous suivez ce qu'il reste à payer ; MENAO ne paie rien à votre place.",
            },
            {
              q: "Puis-je envoyer mes factures et mes dépenses à mon comptable ?",
              a: "Oui : enregistrez l'e-mail de votre comptable et choisissez un envoi automatique chaque mois ou chaque trimestre, ou envoyez à la main. Il reçoit vos factures et vos dépenses de la période, tableaux et pièces, par un lien de téléchargement valable 30 jours.",
            },
            {
              q: "Ma fiche MENAO est-elle visible sur internet ?",
              a: "Oui : dès que vous êtes visible des particuliers, votre fiche a sa propre adresse, à mettre sur vos devis, vos réseaux ou votre site, avec un badge à coller sur votre site. Vous choisissez si Google peut la proposer, et elle ne montre jamais votre téléphone, votre e-mail ni votre adresse.",
            },
            {
              q: "À quoi servent les cartes de visite MENAO ?",
              a: "Vous imprimez une planche de 10 cartes depuis « Ma vitrine › Partager » ; leur QR code mène à votre fiche, avec vos réalisations et vos avis vérifiés. Un client, même rencontré hors de MENAO, qui lance sa demande depuis votre fiche vous l'envoie à vous seul.",
            },
            {
              q: "Puis-je découvrir mon espace avant de recevoir des demandes ?",
              a: "Oui : des données d'exemple fictives (demandes, rendez-vous, devis, chantier en cours) vous montrent comment tout fonctionne, sans rien envoyer. Elles disparaissent dès votre première demande, et vous pouvez les masquer avant.",
            },
          ],
        },
        {
          id: "compte-documents-et",
          title: "Compte, documents et données",
          items: [
            {
              q: "Pourquoi mon profil n'est-il pas visible des particuliers ?",
              a: "Trois conditions sont nécessaires : votre dossier validé par l'équipe MENAO, un abonnement actif et un compte de paiement actif. Votre espace pro vous indique ce qui manque ; vous n'apparaissez pas non plus quand vous êtes en pause ou en congés.",
            },
            {
              q: "Que se passe-t-il quand une assurance ou mon attestation URSSAF ou MSA arrive à échéance ?",
              a: "MENAO vous prévient 30, 15 puis 7 jours avant l'expiration : déposez le document à jour dans « Documents ». Si un document obligatoire expire sans renouvellement validé, votre compte est suspendu, puis réactivé dès la validation du nouveau document.",
            },
            {
              q: "Comment récupérer mes données ou supprimer mon compte ?",
              a: "Dans « Mon compte », vous téléchargez une copie de vos données (compte, demandes, chantiers, devis, paiements, messages, avis) dans un fichier JSON. Vous pouvez aussi demander la suppression de votre compte : l'équipe MENAO traite la demande sous un mois, et certains documents, comme les factures, doivent être conservés pendant une durée fixée par la loi.",
            },
            {
              q: "Comment joindre l'équipe MENAO ?",
              a: "Depuis « Aide et support », en bas du menu de votre espace ou dans l'application, ou par le formulaire de contact du site : l'équipe MENAO répond sous 7 jours. Sur les pages Pro, vous pouvez aussi demander à être rappelé.",
            },
          ],
        },
      ],
    },
    /** Inscription artisan en un seul parcours (ADR 0110). */
    signUp: {
      title: "Créer mon profil professionnel",
      back: "Retour",
      progressLabel: "Créer mon profil",
      progress: (step: number, total: number) => `Étape ${step} sur ${total}`,
      // Refonte « Nette » (ADR 0254) : avancement à droite des étapes.
      asideSteps: {
        metiers: "Vos métiers",
        entreprise: "Votre entreprise",
        zone: "Votre zone",
        compte: "Votre compte",
      },
      continue: "Continuer",
      intro: {
        eyebrow: "Espace pro",
        title: "Recevez des demandes de chantier près de chez vous",
        lead: "Aucune commission sur vos chantiers. Rien à payer avant que votre entreprise soit vérifiée.",
        phases: [
          {
            title: "Créez votre profil",
            text: "2 minutes : vos métiers, votre entreprise, votre zone",
          },
          {
            title: "Faites vérifier votre entreprise",
            text: "Vos documents, en photo depuis votre téléphone",
          },
          {
            title: "Recevez vos premières demandes",
            text: "Dès que votre entreprise est vérifiée",
          },
        ],
        trust:
          "Les clients ne voient que des artisans vérifiés : assurés, déclarés et à jour de leurs documents.",
        start: "Commencer",
        resume: "Reprendre mon inscription",
        haveAccount: "Déjà inscrit ?",
        signIn: "Me connecter",
        isParticulier: "Vous êtes un particulier ?",
        particulierLink: "Créer un compte particulier",
      },
      trades: {
        title: "Quels sont vos métiers ?",
        lead: "Choisissez-en un ou plusieurs. Vous préciserez vos spécialités plus tard.",
        search: "Rechercher un métier",
        none: (query: string) => `Aucun métier ne correspond à « ${query} ».`,
        continue: (count: number) => `Continuer · ${count} métier${count > 1 ? "s" : ""}`,
        // Limite de la formule de Base (ADR 0290).
        limit: (max: number) =>
          `Jusqu'à ${max} métiers avec la formule Base. D'autres avec Premium, une fois inscrit.`,
      },
      company: {
        title: "Trouvons votre entreprise",
        lead: "Tapez son nom ou son SIRET : nous remplissons le reste grâce à l'Annuaire des entreprises de l'État.",
        search: "Nom de l'entreprise ou SIRET",
        searchHint: "3 caractères minimum.",
        searching: "Recherche en cours…",
        slow: "L'annuaire de l'État est lent en ce moment, la recherche continue…",
        retry: "Réessayer",
        results: "Entreprises trouvées",
        noResult:
          "Aucune entreprise trouvée. Vérifiez l'orthographe, ou tapez votre numéro SIRET (14 chiffres).",
        unavailable:
          "La recherche de l'État ne répond pas pour le moment. Réessayez, ou saisissez votre SIRET.",
        closed: "Fermée",
        notListed: "Mon entreprise n'apparaît pas",
        manualLabel: "Numéro SIRET",
        manualHint:
          "14 chiffres, sur votre Kbis ou votre avis de situation INSEE. Nous le vérifions auprès de l'INSEE.",
        manualSubmit: "Utiliser ce SIRET",
        backToSearch: "Revenir à la recherche",
        manualName: "Entreprise à vérifier auprès de l'INSEE",
        active: "Active",
        createdIn: (year: string) => `Créée en ${year}`,
        siret: "SIRET",
        seat: "Siège",
        activity: "Activité",
        manager: "Dirigeant",
        change: "Changer d'entreprise",
        wrongCompany: "Ce n'est pas la bonne entreprise ?",
        closedWarning:
          "Cette entreprise est fermée selon l'INSEE : MENAO n'accepte que les entreprises en activité.",
        isManager: (name: string) => `Êtes-vous ${name} ?`,
        isManagerGeneric: "Êtes-vous le dirigeant de l'entreprise ?",
        yesMe: "Oui, c'est moi",
        yes: "Oui",
        no: "Non",
        notManagerNote:
          "Pas de souci : vous continuez l'inscription, et le dirigeant signera l'engagement à la fin.",
        vatQuestion: "Votre entreprise facture-t-elle la TVA ?",
        vatHint:
          "Répondez « Non » si vous êtes en franchise de TVA (micro-entreprise, par exemple).",
        // Entreprise déjà inscrite (ADR 0175).
        taken: {
          title: "Cette entreprise a déjà un compte MENAO",
          text: "Si c'est la vôtre, connectez-vous avec l'adresse e-mail utilisée lors de l'inscription. Sinon, écrivez-nous : nous vérifierons avec vous.",
          signIn: "Me connecter",
          contact: "Nous écrire",
          error:
            "Cette entreprise a déjà un compte MENAO : connectez-vous avec l'adresse e-mail utilisée lors de l'inscription, ou écrivez-nous.",
        },
      },
      zone: {
        title: "Où intervenez-vous ?",
        lead: "Vous recevrez les demandes des clients situés dans cette zone.",
        from: (place: string) => `Depuis ${place}`,
        fromHint: "L'adresse de votre siège",
        change: "Modifier",
        address: "Adresse de départ",
        addressHint: "Votre atelier, ou l'adresse d'où vous partez.",
        noBase: "Indiquez l'adresse d'où vous partez.",
        radius: "Jusqu'à quelle distance ?",
        km: (km: number) => `${km} km`,
        summary: (km: number, place: string) => `Jusqu'à ${km} km autour ${deLieu(place)}.`,
        communesLater:
          "Vous préférez une liste de communes ? Vous pourrez la choisir depuis votre espace.",
        mode: "Comment définir votre zone ?",
        modeRayon: "Un rayon",
        modeDepartements: "Des départements",
        modeRegions: "Des régions",
        modeFrance: "Toute la France",
        departementSearch: "Ajouter un département",
        departementSearchHint: "Tapez un nom ou un numéro, par exemple 06.",
        regionSearch: "Ajouter une région",
        regionSearchHint: "Tapez le nom d'une région puis choisissez-la dans la liste.",
        territories: "Territoires choisis",
        remove: (nom: string) => `Retirer ${nom}`,
        noTerritory: "Choisissez au moins un territoire.",
        franceNote: "Vous recevrez les demandes de toute la France.",
        wideNote:
          "Sur une région ou toute la France, vous passez après les artisans proches du chantier.",
      },
      account: {
        title: "Créez votre compte",
        lead: "C'est la dernière étape pour créer votre profil.",
        email: "E-mail professionnel",
        phone: "Téléphone portable",
        phoneHint: "Pour que MENAO et vos clients puissent vous joindre.",
        acceptCgvBefore: "J'accepte les ",
        cgv: "conditions générales de vente artisans",
        submit: "Créer mon compte",
        oauthTitle: "Finalisez votre compte",
        oauthLead: (provider: string, email: string | null) =>
          `Vous êtes connecté avec ${provider}${email ? ` (${email})` : ""}. Complétez vos informations pour créer votre profil.`,
        // Code d'un parrain, d'un partenaire ou d'un conseiller MENAO (commercial, ADR 0205).
        referralToggle: "J'ai un code (parrain ou conseiller MENAO)",
        referralLabel: "Code de parrainage ou de votre conseiller (facultatif)",
        referralHint:
          "Le code de votre conseiller MENAO, ou celui d'un artisan MENAO qui vous a recommandé : avec ce dernier, un cadeau de bienvenue vous attend à la validation de votre dossier.",
        referralApplied: (code: string) => `Code appliqué : ${code}`,
        oauthSubmit: "Créer mon profil",
        notYou: "Ce n'est pas vous ? Se déconnecter",
      },
      code: {
        title: "Vérifiez votre e-mail",
        lead: (email: string) => `Entrez le code à 6 chiffres envoyé à ${email}.`,
        label: "Code reçu par e-mail",
        submit: "Valider",
        resend: "Renvoyer le code",
        resent: "Nous venons de vous envoyer un nouveau code.",
        changeEmail: "Modifier l'adresse",
        invalid: "Ce code est incorrect ou a expiré. Vérifiez-le, ou demandez un nouveau code.",
        linkToo: "Vous pouvez aussi cliquer sur le lien reçu dans l'e-mail.",
        spam: SPAM_HINT,
      },
      finalize: {
        title: "Finaliser mon profil professionnel",
        notAvailable:
          "Ce compte est déjà un compte client MENAO. Pour votre activité, créez un compte pro avec une autre adresse e-mail.",
        signOut: "Me déconnecter",
      },
      welcome: {
        title: "Votre profil est créé",
        lead: "Voici l'aperçu de votre fiche. Les clients la verront dès que votre entreprise sera vérifiée.",
        toVerify: "Vérification à faire",
        zone: (place: string, km: number) => `${km} km autour ${deLieu(place)}`,
        nextTitle: "Dernière étape : faites vérifier votre entreprise",
        duration: "Environ 5 minutes, avec votre pièce d'identité",
        cta: "Commencer",
        blocks: {
          charterTitle: "La charte qualité MENAO",
          charterText: "À lire et à signer en ligne",
          documentsTitle: (n: number) =>
            n === 1 ? "Votre pièce d'identité" : "Votre pièce d'identité et votre Kbis",
          documentsText: "Carte d'identité ou passeport, en photo",
          kbisDone: "Kbis : déjà vérifié au registre, rien à déposer",
          profilTitle: "Votre fiche",
          profilText: "La présentation est déjà écrite : vous la relisez.",
          minutes: (n: number) => `≈ ${n} min`,
        },
        skipHint:
          "Ensuite, à votre rythme : votre formule, vos trois attestations (décennale, RC Pro, URSSAF ou MSA) et vos paiements.",
        later: "Pas le temps maintenant ? Nous vous enverrons un rappel par e-mail.",
        sirene: {
          not_found:
            "Nous n'avons pas trouvé votre SIRET auprès de l'INSEE : vérifiez-le à l'étape « Entreprise ».",
          inactive:
            "D'après l'INSEE, votre entreprise n'est pas en activité : vérifiez votre SIRET à l'étape « Entreprise ».",
          siret_missing:
            "Ce SIRET est déjà utilisé sur MENAO : indiquez le vôtre à l'étape « Entreprise ».",
          unavailable:
            "La vérification de votre SIRET auprès de l'INSEE n'a pas pu se faire : relancez-la à l'étape « Entreprise ».",
        },
      },
    },
    /** Inscription de démonstration (F-339, ADR 0522) : montrer les 10 étapes sans vrais papiers. */
    signupDemo: {
      banner: "Inscription de démonstration",
      menu: "Options de la démonstration",
      restart: "Recommencer au début",
      restartShort: "Recommencer",
      steps: "Aller à une étape",
      quit: "Quitter la démonstration",
      quitShort: "Quitter",
      fill: "Remplir avec l'exemple",
      nothingSaved: "Démonstration : rien n'est enregistré ici.",
      failed: "L'étape ne s'est pas remplie. Réessayez.",
      help: "Dans la démonstration, la demande n'est pas envoyée.",
      specimen: "SPÉCIMEN",
      added: "Ajouté",
      dated: (date: string) => `Daté du ${date}`,
      kbis: "Extrait Kbis",
      front: "Recto",
      back: "Verso",
      insurer: "Assurance Exemple",
      presentation:
        "Plombier à Nice depuis 2016, je m'occupe des recherches de fuite, des salles de bains et des chauffe-eau. Devis clair, chantier propre et délais tenus.",
      code: {
        title: "Votre code de signature",
        lead: "Dans la vraie inscription, il arrive par e-mail.",
        label: (code: string) => `Code d'exemple : ${code}`,
        sign: "Signer mon contrat",
      },
      bank: {
        debitTitle: "Votre IBAN",
        cardTitle: "Votre carte",
        title: "Vos coordonnées bancaires",
        iban: "IBAN",
        holder: "Nom du titulaire du compte",
        address: "Adresse",
        cardNumber: "Numéro de carte",
        cardExpiry: "Date d'expiration",
        free: "0 € prélevé pendant les 2 mois gratuits",
        submit: "Valider",
      },
      stripe: {
        title: "Le formulaire Stripe",
        example: "Exemple",
        phone: "Téléphone",
        person: "Dirigeant",
        company: "Entreprise",
        bank: "Compte bancaire",
        next: "Suite : envoi du dossier",
      },
      end: {
        title: "Votre dossier est validé",
        lead: "Dans la vraie inscription, l'équipe MENAO vérifie d'abord vos documents.",
        items: ["Entreprise vérifiée", "Attestations validées", "Contrat signé", "Paiements prêts"],
        space: "Voir son espace",
      },
      staffOpen: "Montrer l'inscription",
    },
    /** « Besoin d'aide ? » : un appel ou une visio, sur chaque écran de l'inscription (ADR 0521). */
    signupHelp: {
      button: "Besoin d'aide ?",
      planned: "Appel prévu",
      retry: "Choisir une heure",
      call: "Appel",
      visio: "Visio",
      short: (what: string, day: string, time: string) =>
        day === "aujourd'hui" ? `${what} à ${time}` : `${what} ${day}`,
      title: "Besoin d'aide ?",
      lead: "Une personne de l'équipe fait cette étape avec vous.",
      leadGeneral: "Une personne de l'équipe fait votre inscription avec vous.",
      leadClosed: (day: string) => `L'équipe a fini sa journée. Elle vous appelle ${day}.`,
      leadMissed: "Nous avons essayé de vous appeler. Choisissez une autre heure.",
      close: "Fermer",
      channel: "Comment ?",
      channels: { telephone: "Par téléphone", visio: "En visio" },
      when: "Quand ?",
      asap: "Dès que possible",
      asapToday: (until: string) => `Aujourd'hui, avant ${until}`,
      nextTomorrow: { morning: "Demain matin", afternoon: "Demain après-midi" },
      nextFrom: (day: string, from: string) => `${day}, à partir de ${from}`,
      pickTime: "Choisir une heure",
      day: "Quel jour ?",
      time: "À quelle heure ?",
      phone: "À quel numéro ?",
      phoneLabel: "Votre numéro",
      phoneChange: "Modifier",
      visioHint: "Vous recevez le lien par e-mail. Il s'ouvre dans votre navigateur.",
      noVisioSlot: "Aucune visio n'est libre ces prochains jours. Choisissez le téléphone.",
      submit: "Appelez-moi",
      submitDay: (day: string) => `Appelez-moi ${day}`,
      submitVisio: "Réserver ma visio",
      cancelRequest: "Annuler ma demande",
      missingTime: "Choisissez une heure.",
      done: {
        call: "C'est noté, on vous appelle",
        visio: "C'est noté, votre visio est réservée",
        before: (until: string) => `Aujourd'hui avant ${until}`,
        from: (day: string, from: string) => `${day} à partir de ${from}`,
        at: (day: string, time: string) => `${day} à ${time}`,
        phone: (phone: string) => `, au ${phone}`,
        soon: "Dès que possible",
        rest: "Vous pouvez continuer en attendant : tout est enregistré.",
        visioRest: "Le lien est dans votre boîte mail et sur cette page.",
        continue: "Continuer mon inscription",
        change: "Changer l'heure ou annuler",
      },
      live: {
        title: (time: string) => `Votre visio, à ${time}`,
        soon: (minutes: number) =>
          `Dans ${minutes} minute${minutes > 1 ? "s" : ""}, avec l'équipe MENAO`,
        now: "Maintenant, avec l'équipe MENAO",
        join: "Rejoindre la visio",
      },
      unavailable: "L'aide ne répond pas pour le moment.",
      write: "Nous écrire",
      failed: "Votre demande n'est pas partie. Réessayez.",
      guest: {
        lead: "Une personne de l'équipe vous appelle et fait votre inscription avec vous.",
        sent: "Vous pouvez continuer votre inscription en attendant.",
      },
    },
    onboarding: {
      title: "Mon inscription",
      /** « Faire vérifier mon entreprise » : la page du dossier (ADR 0111). */
      // Demande de la zone (ADR 0182) : des nombres, jamais une recherche ni un particulier.
      zoneDemand: {
        title: "Des particuliers cherchent déjà",
        body: (n: number, days: number) =>
          `${n} recherche${n > 1 ? "s" : ""} dans vos métiers et votre zone ces ${days} derniers jours.`,
        next: "Terminez votre dossier pour recevoir les prochaines demandes.",
        trade: (label: string, n: number) => `${label} : ${n}`,
      },
      dossier: {
        nextLabel: "Prochaine étape",
        nextHint: "Tout est enregistré : vous pouvez vous arrêter et reprendre quand vous voulez.",
        // Rappel explicite de la validation par l'équipe (retour terrain du 24/11/2026).
        validation:
          "Votre fiche n'est visible des clients qu'après la validation de votre dossier par l'équipe MENAO. Vous recevez un e-mail dès qu'il est validé.",
        nextButton: "Continuer",
        minutes: (n: number) => `≈ ${n} min`,
        title: "Faire vérifier mon entreprise",
        lead: "Ajoutez chaque élément, dans l'ordre que vous voulez. Tout est enregistré au fur et à mesure : vous pouvez vous arrêter et reprendre plus tard.",
        back: "Mon dossier",
        progress: (done: number, total: number) => `${done} sur ${total}`,
        progressLabel: "Éléments terminés",
        left: (n: number) =>
          n === 1 ? "Encore 1 élément avant l'envoi." : `Encore ${n} éléments avant l'envoi.`,
        ready: "Tout est prêt : envoyez votre dossier à l'équipe MENAO.",
        profileTitle: "Votre entreprise, vos métiers, votre zone",
        edit: "Modifier",
        charterTitle: "Charte qualité MENAO",
        charterHint: (rules: number) =>
          `${rules} règles à cocher et votre engagement à certifier, puis une signature`,
        profilTitle: "Votre présentation et votre image",
        profilHint: "Ce que les clients verront sur votre fiche",
        documentHints: {
          kbis: "De moins de 3 mois",
          decennale: "En cours de validité",
          rc_pro: "En cours de validité",
          identite: "Carte d'identité ou passeport",
          urssaf: "De moins de 6 mois",
        },
        // Kbis remplacé par la vérification au registre (ADR 0217).
        registryHint: "Vérifié automatiquement au registre des entreprises",
        registryFailedHint: "Vérification automatique impossible : déposez-le",
        registryPendingHint:
          "MENAO vérifie votre entreprise au registre : rien à faire pour l'instant",
        // Ce qui est facultatif, rendu visible (ADR 0354).
        extras: {
          title: "Pour vous démarquer",
          lead: "Facultatif. Rien de tout cela ne retarde votre dossier.",
          optional: "Facultatif",
          added: "Ajouté",
          add: "Ajouter",
          logoTitle: "Votre image",
          logoHint: "Votre logo ou une photo, sur votre fiche et vos devis",
          skillsTitle: "Spécialités, diplôme, expérience",
          skillsHint: "Vos spécialités et vos années de métier comptent dans votre Score MENAO",
          certsTitle: "Certifications",
          certsHint:
            "Qualibat, Qualifelec, QualiPAC… vérifiées par l'équipe, affichées sur votre fiche",
          certsCount: (n: number) =>
            `${n} certification${n > 1 ? "s" : ""} ajoutée${n > 1 ? "s" : ""}`,
          budgetTitle: "Budget minimum des chantiers",
          budgetHint:
            "Tous les budgets pour l'instant : choisissez un minimum si vous le souhaitez",
          budgetSet: "Budget minimum choisi",
        },
        /** Compte d'essai (lot 82, ADR 0392). */
        essai: {
          badge: "ESSAI",
          title: "Compte d'essai",
          text: "Données fictives, jamais visible des clients. Le dossier est validé automatiquement à l'envoi.",
          until: "Jusqu'à l'étape",
          fillAll: "Tout remplir",
          fill: "Remplir",
          fillLabel: (step: string) => `Remplir avec des données d'essai : ${step}`,
          fillStep: "Remplir avec des données d'essai",
          attestationsFilled:
            "Les trois attestations ont été remplies avec des documents d'exemple.",
          attestationsTodo: "Remplissez les trois attestations avec des documents d'exemple.",
          clear: "Vider et déposer de vrais documents",
          example: "EXEMPLE",
          validated: {
            title: "Dossier d'essai validé",
            text: "Compte d'essai : votre dossier est validé tout de suite, sans passer par l'équipe. Vous pouvez parcourir votre espace artisan comme un artisan validé.",
            fictiveTitle: "Ce qui reste fictif",
            fictive: [
              "Votre fiche n'est pas montrée aux clients.",
              "Les paiements passent par Stripe en mode test.",
              "Le compte se supprime depuis le back-office.",
            ],
            cta: "Découvrir mon espace",
          },
        },
        /** Bloc « Pour vous démarquer » de « Mon inscription » (lot 81, ADR 0391). */
        standOut: {
          title: "Pour vous démarquer",
          lead: "Facultatif : rien de tout cela ne retarde votre dossier. Mais c'est ce qui fait choisir votre fiche plutôt qu'une autre.",
          count: (done: number, total: number) => `${done} sur ${total}`,
          score: "Votre Score MENAO",
          toWinBefore: "jusqu'à",
          toWinAfter: "à gagner ici",
          allWon: "Tous les points de ce bloc sont gagnés",
          scoreHint:
            "Le Score MENAO est affiché sur votre fiche et compte dans le classement des artisans proposés aux clients.",
          points: (n: number) => `+${n} point${n > 1 ? "s" : ""}`,
          upTo: (n: number) => `jusqu'à +${n} point${n > 1 ? "s" : ""}`,
          gained: (n: number) => `+${n} point${n > 1 ? "s" : ""} gagné${n > 1 ? "s" : ""}`,
          modify: "Modifier",
          items: {
            image: {
              title: "Votre image",
              text: "Votre logo ou une photo : sur votre fiche, vos devis et vos cartes de visite.",
              action: "Ajouter",
              done: "Ajoutée",
            },
            savoir_faire: {
              title: "Diplôme, expérience, spécialités",
              text: "CAP, BP… vos années de métier, et ce que vous faites le mieux.",
              action: "Compléter",
              done: "Complété",
            },
            certifications: {
              title: "Certifications",
              text: "Qualibat, Qualifelec, QualiPAC… vérifiées par l'équipe. Le RGE est détecté tout seul avec votre SIRET.",
              action: "Ajouter",
              done: "Ajoutée",
            },
            realisations: {
              title: "Photos de vos chantiers",
              text: "3 photos de réalisations, prises avec votre téléphone.",
              action: "Ajouter",
              done: "Ajouté",
            },
          },
          photosDone: (n: number) => `Ajouté · ${n} photo${n > 1 ? "s" : ""}`,
          certsDone: (n: number) => (n === 0 ? "RGE détecté" : `${n} ajoutée${n > 1 ? "s" : ""}`),
          budgetTitle: "Taille de chantiers",
          budgetAll: "Réglage facultatif · toutes les tailles pour l'instant",
          budgetSet: (label: string) => `Réglage facultatif · ${label.toLowerCase()}`,
          preview: "Ce que verront les clients",
          previewHint: "Les pointillés se remplissent à mesure que vous complétez.",
          previewImage: "Votre image",
          previewPhoto: (n: number) => `Réalisation ${n}`,
          slots: {
            diploma: "+ diplôme",
            certification: "+ certification",
            specialites: "+ spécialités",
            photo: "+ photo",
          },
          specialites: (n: number) => `${n} spécialité${n > 1 ? "s" : ""}`,
        },
        states: {
          missing: "À ajouter",
          en_attente: "Déposé",
          valide: "Vérifié",
          refuse: "Refusé",
          a_refaire: "À refaire",
          todo: "À faire",
          done: "Fait",
          signed: "Signée",
          exempt: "Non soumis",
          chosen: "Choisie",
        },
        exemptHint: "Vous avez déclaré vos métiers non soumis : l'équipe MENAO le vérifie.",
        privacy: "Vos documents restent privés : seule l'équipe MENAO les consulte.",
        // Refonte « Nette » (ADR 0254) : éléments par groupe.
        groups: {
          company: "Votre entreprise",
          documents: "Vos documents",
          profile: "Votre fiche",
        },
        afterTitle: "Pour recevoir des demandes",
        // Ouvert sans attendre l'envoi du dossier (ADR 0353).
        parallelTitle: "À faire en attendant",
        parallelLead: "Rien ne vous bloque : ces deux étapes sont ouvertes tout de suite.",
        openNow: "Ouvert maintenant",
        paiementsTitle: "Recevoir les paiements de vos clients",
        paiementsHint: "Compte Stripe à votre nom : MENAO ne prend aucune commission",
        paiementsHintNow: "Vous pouvez le faire dès maintenant : Stripe vérifie pendant ce temps",
        formuleTitle: "Choisir votre formule",
        formuleHint: "Vous pouvez le faire dès maintenant",
        formuleHintChoice: "Dès maintenant, rien n'est prélevé pendant l'essai",
        formuleHintChosen: (nom: string) => `${nom} · il reste à enregistrer votre IBAN`,
      },
      steps: {
        entreprise: "Entreprise",
        metiers: "Métiers",
        zone: "Zone d'intervention",
        charte: "Charte qualité",
        documents: "Documents",
        profil: "Ma fiche",
        paiements: "Paiements",
        formule: "Formule",
      },
      // Titre et chapeau des étapes refaites (lot 47, ADR 0316 ; paiements : lot 9).
      stepPages: {
        entreprise: {
          title: "Votre entreprise",
          lead: "Vérifiée auprès de l'INSEE avec votre SIRET : vos clients savent à qui ils ont affaire.",
        },
        metiers: {
          title: "Vos métiers et certifications",
          lead: "Ils décident des demandes que vous recevez et s'affichent sur votre fiche.",
        },
        zone: {
          title: "Votre zone d'intervention",
          lead: "Vous recevrez les demandes des clients situés dans cette zone.",
        },
        paiements: {
          title: "Recevoir les paiements de vos clients",
          lead: "Un compte Stripe à votre nom. Vous pouvez le préparer dès maintenant, sans attendre l'envoi de votre dossier.",
        },
      } as Record<string, { title: string; lead: string }>,
      saveAndContinue: "Enregistrer et continuer",
      // Artisan validé (F-332, ADR 0515) : le même formulaire, depuis « Mon entreprise ».
      save: "Enregistrer",
      saved: "Enregistré.",
      /** Parcours guidé du dossier (ADR 0373) : une étape par écran, la suite en bas. */
      guide: {
        progressLabel: "Avancement du dossier",
        step: (index: number, total: number, name: string) =>
          `Étape ${index} sur ${total} · ${name}`,
        left: (minutes: number) => `encore ${minutes} min`,
        dossier: "Mon inscription",
        back: "Retour",
        skip: "Passer pour l'instant",
        skipNote: "Vous le déposerez plus tard, MENAO vous le rappelle par e-mail.",
        continue: "Continuer",
        later: "Plus tard",
        depositAndContinue: "Déposer et continuer",
        saveAndContinue: "Enregistrer et continuer",
        next: (name: string) => `Suite : ${name}`,
        nextNames: {
          entreprise: "votre entreprise",
          metiers: "vos métiers",
          zone: "votre zone",
          charte: "la charte",
          kbis: "votre Kbis",
          identite: "votre pièce d'identité",
          profil: "votre fiche",
          formule: "votre formule",
          attestations: "vos attestations",
          paiements: "vos paiements",
        },
        nextEnd: "Suite : votre inscription",
        names: {
          entreprise: "Entreprise",
          metiers: "Métiers",
          zone: "Zone",
          charte: "Charte",
          kbis: "Kbis",
          identite: "Pièce d'identité",
          profil: "Votre fiche",
          formule: "Formule",
          attestations: "Attestations",
          paiements: "Paiements",
        },
        checkRead: "Vérifiez ce que nous avons lu",
        checkReadHint: "Une valeur est fausse ? Corrigez-la. Sinon, continuez.",
        notAtHand: "Je ne l'ai pas sous la main",
        notAtHandHint: "MENAO prépare le message pour votre assureur",
        /** « Mon inscription » : un seul parcours jusqu'à la mise en ligne (lot 73, ADR 0376). */
        path: {
          title: "Votre inscription",
          counter: (done: number, total: number) =>
            `${done} étape${done > 1 ? "s" : ""} faite${done > 1 ? "s" : ""} sur ${total}`,
          left: (minutes: number) => `encore ${minutes} min environ`,
          current: (minutes: number) => `Prochaine étape · ≈ ${minutes} min`,
          modify: "Modifier",
          reread: "Relire",
          company: "Votre entreprise",
          kbisRegistry: "Kbis vérifié au registre",
          steps: {
            entreprise: {
              title: "Votre entreprise",
              todo: "À vérifier auprès de l'INSEE avec votre SIRET",
              done: "Vérifiée auprès de l'INSEE",
            },
            metiers: {
              title: "Vos métiers",
              todo: "Ceux des demandes que vous voulez recevoir",
              done: "Choisis",
            },
            zone: {
              title: "Votre zone d'intervention",
              todo: "Là où vous vous déplacez",
              done: "Choisie",
            },
            charte: {
              title: "Charte qualité MENAO",
              todo: "À lire et à signer en ligne",
              done: "Signée",
            },
            kbis: {
              title: "Kbis ou extrait INSEE/RNE",
              todo: "De moins de 3 mois",
              done: "Déposé",
            },
            identite: {
              title: "Pièce d'identité du dirigeant",
              todo: "Carte d'identité ou passeport, en photo",
              done: "Déposée",
            },
            profil: {
              title: "Votre fiche",
              todo: "La présentation est déjà écrite : relisez-la",
              done: "Présentation enregistrée",
            },
            formule: {
              title: "Votre formule et votre paiement",
              todo: "Rien n'est prélevé pendant l'essai",
              done: "Formule choisie",
            },
            attestations: {
              title: "Vos attestations",
              todo: "Décennale, RC Pro, URSSAF ou MSA : déposez celles que vous avez",
              done: "Déposées",
            },
            paiements: {
              title: "Recevoir vos paiements",
              todo: "Votre compte Stripe, à votre nom",
              done: "Compte transmis à Stripe",
            },
          },
          count: (done: number, total: number) => `${done} sur ${total}`,
          sent: "Dossier transmis à l'équipe MENAO : la vérification a commencé.",
          online: "Votre fiche en ligne",
          onlineHint: "Dès que tout est validé par l'équipe MENAO.",
          barLeft: (n: number) =>
            n === 1
              ? "Encore 1 étape avant la mise en ligne"
              : `Encore ${n} étapes avant la mise en ligne`,
          barDone: "Tout est fait de votre côté : l'équipe MENAO vérifie votre dossier.",
          continueWith: (name: string) => `Continuer : ${name}`,
          resendTitle: "Votre dossier est prêt à repartir",
          resend: "Renvoyer mon dossier",
        },
        /** Les trois attestations sur un seul écran (lot 73) : on dépose ce qu'on a. */
        attestations: {
          title: (total: number) => `Vos ${total} attestations`,
          lead: "Déposez celles que vous avez sous la main. Les autres, vous les ajouterez plus tard : votre fiche sera en ligne dès qu'elles seront toutes validées.",
          insurer: "Il vous en manque ? MENAO prépare le message pour votre assureur",
          barNote: (left: number) =>
            left === 0
              ? "Vos attestations sont déposées."
              : left === 1
                ? "Vous déposerez la dernière plus tard, MENAO vous le rappelle par e-mail."
                : `Vous déposerez les ${left} autres plus tard, MENAO vous le rappelle par e-mail.`,
        },
      },
      /** Charte qualité (ADR 0104) : commandes autour du texte de la charte, en tutoiement comme elle. */
      charter: {
        progressCount: (n: number, total: number) => `${n} règle(s) validée(s) sur ${total}`,
        validated: "Validé",
        scoreLabel: "Critères du score MENAO",
        name: "Nom et prénom",
        namePlaceholder: "Ex. Jean Martin",
        company: "Entreprise",
        companyPlaceholder: "Ex. Martin Électricité",
        siret: "N° SIRET",
        siretPlaceholder: "14 chiffres",
        signature: "Signature",
        clear: "Effacer",
        padLabel: "Zone de signature : signe avec le doigt ou la souris",
        padHint: "Signe ici avec le doigt ou la souris",
        missingPrefix: "Pour signer : ",
        missing: {
          rules: (n: number) => `coche les ${n} règle(s) restante(s)`,
          name: "indique ton nom",
          company: "indique ton entreprise",
          siret: "saisis un SIRET à 14 chiffres",
          signature: "signe dans le cadre",
          engagement: "certifie ton engagement d’artisan",
          agree: "coche l’acceptation de la charte",
        },
        submit: "Signer et rejoindre MENAO",
        recap: {
          company: "Entreprise",
          siret: "SIRET",
          signedAt: "Signée le",
          rules: "Règles acceptées",
          rulesValue: (total: number, first: string, last: string) =>
            `${total} / ${total} (${first} à ${last})`,
          level: "Niveau de départ",
          engagement: "Engagement de l'artisan",
          engagementValue: (version: string) => `Certifié (version ${version})`,
        },
        signedOn: (date: string, time: string) => `${date} à ${time}`,
        next: "Continuer : mes documents",
        /** Lecture par parties (ADR 0373) : une partie par écran, le bouton du bas fait avancer. */
        partsLabel: "Avancement de la charte",
        part: (index: number, total: number, name: string) =>
          `Partie ${index} sur ${total} · ${name}`,
        partTag: "Charte qualité",
        howToParts:
          "Lis chaque partie, puis accepte ses règles avec le bouton du bas. Tu signes à la fin.",
        readMore: "Lire la suite",
        acceptRules: (n: number) => `J’accepte ces ${n} règles`,
        nextPart: (name: string) => `Suite : ${name}`,
        continueReading: "Continuer",
        previousPart: "Partie précédente",
        promisesShort: "Promesses",
        engagementShort: "Engagement",
        signatureShort: "Signature",
        signer: "Signataire",
        edit: "Modifier",
        reread: "Relire la charte",
        back: "Retour",
      },
      submit: {
        button: "Envoyer mon dossier en vérification",
        error: "Votre dossier est incomplet. Vérifiez chaque étape puis réessayez.",
      },
      status: {
        brouillon: null,
        en_verification:
          "Votre dossier est en cours de vérification par l'équipe MENAO. Vous serez prévenu par e-mail.",
        valide: "Votre dossier est validé.",
        complement: (message: string) => `L'équipe MENAO demande un complément : ${message}`,
        refuse: (motif: string | null) =>
          `Votre dossier a été refusé${motif ? ` : ${motif}` : ""}. Corrigez les éléments concernés puis renvoyez-le.`,
        suspendu: "Votre compte est suspendu. Contactez l'équipe MENAO.",
        radie: (motif: string | null) =>
          `Votre compte a été radié du réseau MENAO${motif ? ` : ${motif}` : ""}. Votre profil n'apparaît plus. Vous gardez l'accès à vos chantiers en cours et à vos factures ; pour toute question, contactez l'équipe MENAO.`,
        suspenduDocuments:
          "Votre compte est suspendu : un document obligatoire a expiré (assurance ou attestation URSSAF ou MSA). Déposez l'attestation à jour dans « Documents » ; le compte sera réactivé dès sa validation.",
      },
      company: {
        siretLabel: "Numéro SIRET",
        // Recherche par nom sur la page du dossier (F-341, ADR 0524).
        change: "Changer d'entreprise",
        keep: "Garder cette entreprise",
        checking: "Vérification de l'entreprise…",
        siretLocked: "Le SIRET ne peut plus être modifié après l'envoi en vérification.",
        verify: "Vérifier mon SIRET auprès de l'INSEE",
        reverify: "Vérifier à nouveau",
        notVerified: "Votre SIRET n'a pas encore été vérifié.",
        verifiedOn: (date: string) => `Vérifié auprès de l'INSEE le ${date}.`,
        status: {
          ok: "Entreprise trouvée et active.",
          inactive: "Cette entreprise est fermée selon l'INSEE. Vérifiez votre numéro SIRET.",
          not_found: "Aucun établissement ne correspond à ce SIRET. Vérifiez votre saisie.",
          siret_missing: "Saisissez d'abord un numéro SIRET valide.",
          rate_limited: "Trop de vérifications en peu de temps. Réessayez dans une heure.",
          unavailable: "Le service de l'INSEE ne répond pas. Réessayez dans quelques minutes.",
          forbidden: "Cette vérification est réservée aux comptes professionnels.",
        },
        raisonSociale: "Raison sociale",
        partialDiffusion:
          "Vos informations ne sont pas diffusées publiquement par l'INSEE : saisissez votre raison sociale telle qu'elle figure sur votre Kbis.",
        formeJuridique: "Forme juridique",
        ape: "Code APE",
        apeWarning:
          "Ce code d'activité ne relève pas du bâtiment : l'équipe MENAO vérifiera votre activité lors de la validation.",
        address: "Adresse",
        nomCommercial: "Nom commercial (optionnel)",
        nomCommercialHint:
          "Le nom sous lequel vos clients vous connaissent, s'il diffère de la raison sociale.",
        tva: "Êtes-vous assujetti à la TVA ?",
        tvaYes: "Oui",
        tvaNo: "Non (franchise en base, art. 293 B du CGI)",
        tvaNumber: "Numéro de TVA intracommunautaire",
        verifyFirst: "Vérifiez d'abord votre SIRET pour continuer.",
        verifyTitle: "Vérification de l'entreprise",
        detailsTitle: "Votre entreprise",
        lockTitle: "Après l'envoi en vérification",
        logo: {
          title: "Logo sur vos documents (facultatif)",
          intro:
            "Il apparaît en haut de vos devis, factures, procès-verbaux de réception, DPGF et cartes de visite. Les documents déjà envoyés gardent le logo qu'ils avaient.",
          // Rappel dans l'éditeur de devis tant qu'il n'y a pas de logo (ADR 0300).
          promptTitle: "Ajoutez le logo de votre entreprise",
          promptText:
            "Il apparaîtra en haut de ce devis, de vos factures, de vos DPGF et sur vos cartes de visite.",
          file: "Fichier du logo",
          hint: "PNG, JPEG ou WebP, 10 Mo maximum. Un PNG à fond transparent rend le mieux.",
          send: "Envoyer mon logo",
          change: "Remplacer mon logo",
          remove: "Retirer le logo",
          current: "Votre logo actuel",
        },
      },
      trades: {
        legend: "Vos métiers",
        hint: "Cochez vos métiers puis, si vous le souhaitez, vos spécialités.",
        // Limite de la formule (ADR 0290).
        limit: (max: number) =>
          `Votre formule permet ${max} métier${max > 1 ? "s" : ""}. D'autres avec la formule Premium.`,
        limitLink: "Voir les formules",
        specialties: "Spécialités",
        experience: "Années d'expérience",
        diploma: "Votre diplôme du métier (le plus élevé)",
        diplomaNone: "Aucun diplôme du métier",
        diplomaHint: "Facultatif : il compte dans votre Score MENAO et s'affiche sur votre fiche.",
        // Taille de chantiers (F-334, ADR 0517) : remplace le budget minimum (ADR 0164).
        jobRange: {
          title: "Taille de chantiers",
          hint: "Les demandes en dehors de cette fourchette ne vous sont pas proposées.",
          from: "De",
          to: "à",
          unlimited: "sans limite",
          min: "Montant minimum des chantiers",
          max: "Montant maximum des chantiers",
          infinity: "∞",
          thousands: (n: number) => `${n}\u00a0k`,
          /** Fourchette en une ligne : « De 1 000 € à sans limite ». */
          label: (min: string, max: string) => `De ${min} à ${max}`,
          // Phrase d'effet : [début, partie en gras, fin].
          small: {
            depannages: [
              "Vous ne recevrez plus les ",
              "petits dépannages",
              " (robinet, serrure, prise…).",
            ],
            petits: [
              "Vous ne recevrez plus les ",
              "dépannages ni les petits travaux",
              " (une pièce à repeindre, une prise à ajouter…).",
            ],
            renovations: ["Vous ne recevrez que des ", "rénovations et gros chantiers", "."],
            gros: ["Vous ne recevrez que des ", "gros chantiers", " (extension, construction…)."],
          } as const,
          big: {
            petits: (max: string) =>
              `Pas de chantiers au-delà de ${max} : dépannages et petits travaux seulement.`,
            renovations: (max: string) =>
              `Pas de chantiers au-delà de ${max} : rénovations complètes et gros œuvre écartés.`,
            gros: (max: string) =>
              `Pas de chantiers au-delà de ${max} : seuls les très gros chantiers (construction, extension) sont écartés.`,
          },
          share: (tenths: number) =>
            tenths === 0
              ? "Moins d'une demande sur 10 de votre zone."
              : `Environ ${tenths} demande${tenths > 1 ? "s" : ""} sur 10 de votre zone.`,
          invalid: "Choisissez un minimum inférieur au maximum.",
        },
        // Métier principal et intitulés au féminin (F-270, ADR 0466).
        mainTrade: "Métier principal",
        mainTradeHint: "Affiché en tête de votre fiche et sur votre carte de visite.",
        feminine: "Afficher mes métiers au féminin",
        feminineHint: (example: string) =>
          `Sur votre fiche, votre carte de visite et les résultats de recherche («\u00a0${example}\u00a0»).`,
        certifications: "Certifications et qualifications",
        certificationsHint:
          "Qualibat, Qualifelec, QualiPAC… L'équipe MENAO les vérifie avant de les afficher sur votre fiche.",
        rgeTitle: "RGE : vérifié automatiquement avec votre SIRET",
        rgeFound: "Domaines RGE trouvés dans l'annuaire officiel, affichés sur votre fiche :",
        rgeNone:
          "Aucune qualification RGE en cours pour votre SIRET dans l'annuaire officiel. Si vous venez de l'obtenir, elle apparaîtra dès sa publication.",
        rgeCheckedOn: (date: string) => `Annuaire consulté le ${date}.`,
        rgeRefresh: "Actualiser",
        rgeStatus: {
          ok: "Annuaire RGE consulté : votre fiche est à jour.",
          rate_limited: "Trop de demandes : réessayez dans une heure.",
          siret_missing: "Renseignez d'abord votre SIRET à l'étape Entreprise.",
          unavailable: "L'annuaire RGE ne répond pas pour l'instant. Réessayez plus tard.",
        },
        certType: "Type",
        certNumber: "Numéro",
        certEnd: "Date de fin de validité",
        certAdd: "Ajouter la certification",
        certDelete: "Supprimer",
        certValidUntil: (date: string) => `valable jusqu'au ${date}`,
        noCertification: "Aucune certification ajoutée.",
        rge: "RGE",
        certVerified: "Vérifiée",
        certPending: "En vérification",
        experienceDiploma: "Expérience et diplôme",
      },
      connect: {
        intro:
          "Vos clients vous paient directement sur votre compte, via Stripe (prestataire de paiement agréé). MENAO ne touche jamais l'argent de vos chantiers et ne prélève aucune commission.",
        fees: "Les frais de paiement Stripe sont déduits de chaque encaissement ; vous gérez vos paiements, remboursements et virements depuis votre propre tableau de bord Stripe.",
        notValidated:
          "La configuration des paiements n'est pas disponible pour ce dossier. Une question ? Écrivez à l'équipe MENAO depuis l'aide.",
        // Ouvert dès le début du dossier (ADR 0353) : ce qui attend encore la validation.
        beforeValidation:
          "Vous ne recevrez des demandes et des paiements qu'une fois votre entreprise validée par MENAO. Préparer le compte maintenant vous fait gagner plusieurs jours : Stripe vérifie de son côté pendant ce temps.",
        // Refonte « Nette » (ADR 0254) : à côté de la configuration.
        how: {
          title: "Comment vous êtes payé",
          steps: [
            "Vos clients paient par carte : l'acompte à la signature du devis, le solde après la réception.",
            "L'argent arrive sur votre compte Stripe, puis sur votre compte bancaire.",
            "Aucune commission MENAO sur vos chantiers : seul votre abonnement est payant.",
          ],
        },
        start: "Configurer mes paiements avec Stripe",
        // Stripe expliqué aux artisans (F-185, ADR 0384, maquette du lot 80). Faits relus sur les
        // pages de Stripe le 20/11/2026 : agrément de la Banque centrale d'Irlande, fonds
        // disponibles environ 3 jours ouvrés après un paiement, premier virement sous 7 à 14 jours.
        explainer: {
          cardTitle: "Stripe, c'est quoi ?",
          cardText:
            "Le service qui encaisse les paiements de vos clients, comme le terminal de carte d'un magasin. L'argent arrive chez vous ; MENAO n'y touche jamais.",
          open: "Comprendre en 1 minute",
          link: "Stripe, c'est quoi ?",
          infoLabel: "En savoir plus",
          title: "Stripe en 1 minute",
          lead: "Les réponses aux questions que se posent tous les artisans.",
          items: [
            {
              id: "qui",
              icon: "bank",
              q: "Qui est Stripe ?",
              a: "Une entreprise de paiement en ligne, agréée et contrôlée en Europe par la Banque centrale d'Irlande. Des millions d'entreprises dans le monde encaissent leurs clients avec elle.",
            },
            {
              id: "usage",
              icon: "card",
              q: "À quoi ça vous sert ?",
              a: "Vos clients paient l'acompte et le solde par carte, en ligne. Stripe reçoit l'argent et le vire sur votre compte bancaire, comme le terminal de carte d'un magasin.",
            },
            {
              id: "argent",
              icon: "shield",
              q: "MENAO touche-t-il à votre argent ?",
              a: "Jamais. Il va de votre client à votre compte Stripe, puis à votre banque. MENAO ne prend aucune commission sur vos chantiers.",
            },
            {
              id: "identite",
              icon: "id",
              q: "Pourquoi votre pièce d'identité ?",
              a: "La loi oblige tout service de paiement à vérifier qui reçoit l'argent, contre la fraude. Votre banque fait la même chose à l'ouverture d'un compte.",
            },
            {
              id: "sms",
              icon: "phone",
              q: "Pourquoi un code par SMS ?",
              a: "Il protège votre compte, comme votre banque en ligne : personne d'autre que vous ne peut changer le compte où arrive votre argent.",
            },
            {
              id: "frais",
              icon: "euro",
              q: "Combien ça coûte ?",
              a: "Des frais de Stripe sur chaque paiement reçu, déduits automatiquement, au tarif public de Stripe. Pas d'abonnement Stripe, rien à payer si vous n'encaissez rien.",
            },
            {
              id: "delai",
              icon: "clock",
              q: "Quand l'argent arrive-t-il ?",
              a: "Stripe le vire automatiquement sur votre compte bancaire, environ 3 jours ouvrés après chaque paiement (le tout premier virement prend 7 à 14 jours). Vous suivez tout dans votre espace Stripe.",
            },
          ],
          pricing: "Voir les tarifs de Stripe",
          done: "J'ai compris, je continue",
          close: "Fermer",
        },
        // Compléments saisis dans MENAO, transmis directement à Stripe (ADR 0215).
        // Avant Stripe (F-181, ADR 0378, maquette du lot 75) : ce que MENAO transmet pour
        // l'artisan, et ce que Stripe va lui demander.
        ahead: {
          sentTitle: "Transmis pour vous",
          company: { title: "Votre entreprise", hint: "Nom, SIREN et adresse du siège" },
          identity: { title: "Votre identité", hint: "Nom et prénom du dirigeant" },
          piece: {
            title: "Votre pièce d'identité",
            hint: "Celle que vous avez déposée dans votre dossier",
          },
          askedTitle: "Ce que Stripe va vous demander",
          asked: [
            {
              title: "Protéger votre compte par SMS",
              hint: "Un code reçu sur votre téléphone, puis un code de secours à noter. Comptez une minute.",
            },
            {
              title: "Confirmer vos informations",
              hint: "Elles sont déjà remplies : vérifiez et continuez.",
            },
            {
              title: "Accepter les conditions de Stripe",
              hint: "La dernière étape, en un toucher.",
            },
          ],
        },
        prepare: {
          title: "Préparez votre compte de paiement",
          intro:
            "Ces informations partent directement chez Stripe, sans être enregistrées par MENAO : vous n'aurez plus à les saisir.",
          birthDate: "Votre date de naissance",
          birthDateRead: "Lue sur votre pièce d'identité. Vérifiez-la, corrigez-la si besoin.",
          homeAddress: "Votre adresse personnelle",
          sameAddress: "Même adresse que l'entreprise",
          line1: "Adresse",
          postalCode: "Code postal",
          city: "Ville",
          iban: "IBAN du compte qui recevra vos paiements",
          ibanHint: "Le compte bancaire professionnel, au nom de l'entreprise.",
          soleOwner: "Je suis le seul associé de l'entreprise",
          soleOwnerHint:
            "Sinon, Stripe vous demandera les associés qui détiennent plus de 25 % du capital.",
          website: "Site web, page Facebook ou Instagram",
          optional: "(facultatif)",
          websiteHint:
            "Stripe la demande pour vérifier votre activité. Indiquez l'adresse complète de votre page, par exemple facebook.com/votre-entreprise.",
          submit: "Continuer",
          sending: "Envoi à Stripe…",
          skip: "Tout remplir chez Stripe",
        },
        // Formulaire Stripe affiché dans MENAO (ADR 0215).
        embedded: {
          title: "Votre compte de paiement Stripe",
          lead: "Stripe vous demande d'abord de vous connecter ou de créer votre accès Stripe (code reçu par SMS), puis de vérifier vos informations.",
          website:
            "Pas de site web ? Stripe accepte l'adresse complète de votre page Facebook ou Instagram.",
          loading: "Chargement du formulaire Stripe…",
          fallback: "Le formulaire ne s'affiche pas ?",
          openStripe: "Continuer sur le site de Stripe",
        },
        resume: "Reprendre la configuration Stripe",
        active:
          "Votre compte de paiement est actif : vous pouvez recevoir les paiements de vos clients.",
        payoutsPending:
          "Les virements vers votre compte bancaire seront activés dès que Stripe aura terminé ses vérifications.",
        dashboard: "Ouvrir mon tableau de bord Stripe",
        linkExpired: "Le lien Stripe a expiré : reprenez la configuration.",
        dueTitle: "Stripe attend encore quelques informations pour activer vos paiements :",
        duePayoutsTitle: "Pour activer les virements vers votre banque, Stripe attend encore :",
        deadline: (date: string) => `À fournir avant le ${date}.`,
        complete: "Compléter mes informations sur Stripe",
        verifying:
          "Stripe vérifie les informations transmises. Rien à faire de votre côté pour l'instant : revenez sur cette page un peu plus tard pour voir où en est votre compte.",
        verifyingItems: "En cours de vérification :",
        check: "Actualiser l'état de mon compte",
        refused:
          "Stripe a refusé l'ouverture de ce compte de paiement. Contactez l'équipe MENAO pour trouver une solution.",
        contact: "Contacter l'équipe MENAO",
        // Aperçu du compte Stripe, en lecture seule (ADR 0152).
        overview: {
          title: "Votre argent",
          available: "Disponible",
          availableHint: "Prêt à être viré sur votre compte bancaire",
          pending: "En cours",
          pendingHint: "Paiements reçus, bientôt disponibles",
          nextPayout: "Prochain virement",
          nextPayoutOn: (date: string) => `Arrive le ${date}`,
          noPayout: "Aucun virement prévu",
          fees: "Frais Stripe ce mois-ci",
          collectedMonth: "Encaissé via MENAO ce mois-ci",
          collectedYear: (amount: string) => `${amount} depuis le 1er janvier`,
          bank: (name: string | null, last4: string) =>
            `Virements vers ${name ?? "votre compte bancaire"} •••• ${last4}`,
          schedule: {
            daily: "Virement automatique chaque jour ouvré",
            weekly: (day: string) => `Virement automatique chaque semaine, le ${day}`,
            monthly: (day: number) =>
              `Virement automatique chaque mois, le ${day === 1 ? "1er" : day}`,
            manual: "Virements manuels, depuis votre tableau de bord Stripe",
          },
          delay: (days: number) =>
            `Un paiement devient disponible ${days} jour${days > 1 ? "s" : ""} après son encaissement.`,
          weekdays: {
            monday: "lundi",
            tuesday: "mardi",
            wednesday: "mercredi",
            thursday: "jeudi",
            friday: "vendredi",
            saturday: "samedi",
            sunday: "dimanche",
          } as Record<string, string>,
          recent: "Derniers virements",
          status: {
            pending: "Prévu",
            in_transit: "En route",
            paid: "Versé",
            failed: "Échoué",
            canceled: "Annulé",
          },
          readOnly:
            "Chiffres lus chez Stripe. Virements, remboursements et coordonnées bancaires se gèrent dans votre tableau de bord Stripe.",
          unavailable:
            "Les chiffres de Stripe sont momentanément indisponibles. Vous les retrouvez dans votre tableau de bord Stripe.",
        },
        groups: {
          banque: "Coordonnées bancaires (IBAN) pour recevoir vos paiements",
          identite: "Pièce d'identité du représentant légal",
          representant:
            "Informations sur le représentant légal (nom, date de naissance, coordonnées)",
          adresse: "Adresse de l'entreprise ou du représentant",
          entreprise: "Informations sur l'entreprise (raison sociale, SIREN, téléphone)",
          justificatif_entreprise:
            "Justificatif d'entreprise (par exemple un extrait Kbis ou un avis de situation INSEE)",
          personnes: "Dirigeants et bénéficiaires effectifs",
          activite: "Description de votre activité",
          conditions: "Acceptation des conditions d'utilisation de Stripe",
          autre: "Autres informations demandées par Stripe",
        },
        errors: {
          payments_closed: "Le paiement en ligne ouvrira au lancement de MENAO.",
          not_validated: "Envoyez d'abord votre dossier à l'équipe MENAO.",
          no_account: "Aucun compte de paiement pour le moment.",
          rate_limited: "Trop de tentatives. Réessayez dans quelques minutes.",
          unavailable: "Stripe est momentanément indisponible. Réessayez dans quelques minutes.",
          forbidden: "Cette action est réservée aux comptes professionnels.",
        },
      },
      requests: {
        title: "Demandes",
        empty:
          "Vous n'avez pas encore reçu de demande. Elles apparaîtront ici dès qu'un particulier vous contactera.",
        backToList: "Toutes mes demandes",
        subtitle: "Les particuliers qui vous ont choisi : répondez sous 72 heures.",
        startWish: (date: string) => `Début souhaité le ${date}`,
        startAsap: "Début dès que possible",
        startUnknown: "Date de début inconnue",
        received: (date: string) => `Reçue le ${date}`,
        urgent: "Urgent",
        timeLeft: (h: number, m: number) => `${h} h ${String(m).padStart(2, "0")} pour répondre`,
        status: {
          envoyee: "À traiter",
          acceptee: "Acceptée",
          refusee: "Refusée",
          expiree: "Expirée",
          annulee: "Annulée",
          a_verifier: "En vérification",
        },
        client: "Client",
        contactAfter:
          "Ses coordonnées et l'adresse exacte s'affichent dès que vous fixez le rendez-vous.",
        call: (name: string | null) => (name ? `Appeler ${name}` : "Appeler"),
        writeEmail: "Écrire un e-mail",
        callbackAsap: "À contacter dès que possible",
        callbackRange: (from: string, to: string) =>
          `À contacter de préférence entre ${from} et ${to}`,
        address: "Adresse",
        openMap: "Ouvrir la carte",
        // Zone élargie (ADR 0165).
        outsideZone:
          "Un peu hors de votre zone habituelle : le client n'avait plus d'artisan disponible plus près. Vous pouvez décliner sans pénalité (motif « Hors zone »).",
        description: "Description du chantier",
        // Demande reformulée par l'IA et budget approximatif (ADR 0163).
        brief: "La demande en bref",
        briefNote:
          "Résumé rédigé par l'IA de MENAO à partir de la demande du client : vérifiez les détails avec lui.",
        budget: (label: string) => `Budget : ${label}`,
        // Chantier à plusieurs métiers (ADR 0167).
        otherTrades: (labels: string) =>
          `Ce chantier prévoit aussi : ${labels}. Chaque artisan établit son propre devis.`,
        message: "Message personnalisé",
        seeMore: "Voir plus",
        seeLess: "Voir moins",
        works: "Travaux",
        rooms: "Pièces",
        surface: "Surface",
        lieu: "Lieu",
        date: "Date de début souhaitée",
        photos: "Photos",
        photoAlt: (i: number) => `Photo ${i} du chantier`,
        fixAppointment: "Fixer un rendez-vous",
        refuseShort: "Refuser",
        refuse: "Refuser la demande",
        refusalLegend: "Pour quelle raison souhaitez-vous refuser cette demande ?",
        refusalDetail: "Précisez la raison",
        confirmRefuse: "Refuser la demande",
        // Taille de chantiers (F-334) : motifs sans pénalité, rappel de la fourchette.
        refusalNoPenalty: "Sans pénalité. Votre réponse aide MENAO à mieux trier les demandes.",
        rangeStartsAt: (min: string) => `Votre fourchette commence à ${min}.`,
        rangeEndsAt: (max: string) => `Votre fourchette s'arrête à ${max}.`,
        rangeUnlimited: "Votre fourchette est sans limite.",
        rangeEdit: "La modifier",
        reasons: {
          trop_petit: "Trop petit pour moi",
          trop_gros: "Trop gros pour moi",
          planning_complet: "Planning complet",
          hors_expertise: "Hors de mon domaine d'expertise",
          hors_zone: "Hors de ma zone d'intervention",
          autre: "Autre",
        },
        refused: "Demande refusée.",
        // Taille estimée de la demande (F-334, ADR 0517), jamais montrée au particulier.
        size: {
          title: "Taille estimée par MENAO",
          classes: {
            depannage: "Dépannage",
            petits_travaux: "Petits travaux",
            renovation: "Rénovation",
            gros_chantier: "Gros chantier",
          } as Record<string, string>,
          headline: (sizeClass: string, range: string) => `${sizeClass} · ${range}`,
          range: (min: string, max: string) => `${min} à ${max}`,
          rangeFrom: (min: string) => `À partir de ${min}`,
          basedOn: (what: string) => `D'après : ${what}.`,
          basis: {
            budget: "le budget indiqué par le client",
            ia: "la description du client",
            type_travaux: "le type de travaux demandé",
          } as Record<string, string>,
          notQuote: "Ce n'est pas un devis.",
          inRange: "Dans votre fourchette",
          confidence: {
            haute: "Confiance : bonne",
            moyenne: "Confiance : moyenne",
            faible: "Confiance : faible",
          } as Record<string, string>,
          budget: (label: string) => `Budget indiqué : ${label}`,
          budgets: {
            moins_1000: "moins de 1\u00a0000\u00a0€",
            "1000_5000": "1\u00a0000 à 5\u00a0000\u00a0€",
            "5000_15000": "5\u00a0000 à 15\u00a0000\u00a0€",
            "15000_50000": "15\u00a0000 à 50\u00a0000\u00a0€",
            plus_50000: "plus de 50\u00a0000\u00a0€",
          },
          budgetFirst: "Le budget du client passe toujours avant l'estimation.",
          units: { m2: "m²", ml: "m", unite: "" } as Record<string, string>,
        },
      },
      availability: {
        title: "Mes disponibilités",
        intro:
          "Pause, congés, date de disponibilité, horaires de travail et synchronisation avec votre agenda se règlent au même endroit.",
        manage: "Mes disponibilités",
      },
      visibility: {
        visible:
          "Votre profil est visible des particuliers : vous pouvez recevoir des demandes de chantier.",
        hidden: "Votre profil n'est pas encore visible des particuliers. Il reste :",
        missing: {
          validation: "la validation de votre dossier par l'équipe MENAO",
          abonnement: "un abonnement actif (« Ma formule »)",
          paiements: "un compte de paiement actif (« Paiement en ligne »)",
        },
      },
      plans: {
        // Rappels aux clients par SMS (F-88, ADR 0239).
        clientReminders: {
          title: "Rappels à vos clients",
          intro:
            "En plus de l'e-mail, vos clients reçoivent un SMS à votre nom, sur le portable qu'ils ont donné dans leur demande.",
          items: {
            rdv: "La veille d'un rendez-vous",
            demarrage: "La veille du démarrage du chantier",
            acompte: "Acompte ou solde à régler",
            avis: "Demande d'avis à la fin du chantier",
          } as Record<string, string>,
          smsCount: (used: number, included: number) => `${used} / ${included} SMS ce mois-ci`,
          smsHint: "Au-delà, l'e-mail part toujours, mais plus aucun SMS jusqu'au 1er du mois.",
          save: "Enregistrer",
          saving: "Enregistrement…",
          saved: "Réglages enregistrés.",
        },
        // Secrétaire dédiée (F-83, ADR 0232).
        secretary: {
          title: "Votre secrétaire",
          intro:
            "Elle répond à vos clients au nom de votre entreprise quand vous êtes sur un chantier : rendez-vous dans votre agenda sur vos créneaux libres, ou message transmis tout de suite.",
          testTitle: "L'essayer",
          testText:
            "Appelez-la depuis cette page, comme le ferait un client. Les minutes de l'essai comptent dans votre formule.",
          testStart: "Appeler ma secrétaire",
          testHint: "Appel d'essai",
          live: "En ligne avec votre secrétaire",
          speaking: "Votre secrétaire parle…",
          errors: {
            non_inclus: "La secrétaire est incluse dans les formules Premium et Ultimate.",
            generic: "L'appel n'a pas pu être préparé. Réessayez dans un instant.",
          } as Record<string, string>,
          // Essai dans l'application (ADR 0362) : aucun achat évoqué (règle 10).
          appNotIncluded: "La secrétaire n'est pas comprise dans votre formule.",
          appMinutes: "Vous n'avez plus de minutes ce mois-ci.",
          outsideApp: "Cette page s'ouvre depuis l'application MENAO.",
          settingsTitle: "Ses réglages",
          displayName: "Nom annoncé au téléphone",
          displayNameHint: (fallback: string) => `Laissé vide : « ${fallback} ».`,
          // F-279 : nom écrit comme il se prononce, pour la voix seulement.
          spokenName: "Nom prononcé (facultatif)",
          spokenNameHint: "Écrivez le nom comme il se prononce, ex. Marketti",
          // Voix de la secrétaire (F-273, ADR 0469) ; phrases accordées à la voix choisie.
          voice: {
            legend: "Voix",
            kind: { f: "Voix de femme", m: "Voix d'homme" } as Record<string, string>,
            play: "Écouter",
            pause: "Pause",
            playLabel: (name: string) => `Écouter un extrait de ${name}`,
            pauseLabel: (name: string) => `Arrêter l'extrait de ${name}`,
            greetingTitle: "Premiers mots au téléphone",
            greeting: (company: string, assistant: string) =>
              `${company}, bonjour ! Ici ${assistant} de l'entreprise. Que puis-je faire pour vous ?`,
          },
          canBook: (il: string) => `${il} peut prendre des rendez-vous dans mon agenda`,
          visitMinutes: "Durée d'un rendez-vous",
          visitChoices: {
            30: "30 minutes",
            60: "1 heure",
            90: "1 h 30",
            120: "2 heures",
          } as Record<number, string>,
          instructions: "Consignes à donner aux clients",
          instructionsHint: "Par exemple : pas de dépannage le week-end, devis gratuit.",
          // Réglages du lot 4 (F-277, ADR 0473, maquette « Réglages » validée).
          voiceTitle: "Sa voix",
          listen: (name: string) => `Écouter ${name}`,
          stopListening: (name: string) => `Arrêter ${name}`,
          greetingTitle: "Sa première phrase",
          greetingLabel: "Ce que vos clients entendent en premier",
          greetingPreview: "Au téléphone",
          greetingReset: "Reprendre la phrase par défaut",
          greetingHint:
            "200 caractères au plus. Laissée telle quelle, elle suit le nom et la voix.",
          toggles: {
            rdv: {
              title: "Poser des rendez-vous",
              text: "Dans les créneaux libres de votre agenda.",
            },
            urgence: {
              title: "Me passer les urgences",
              text: "Fuite, panne, danger : transfert sur votre portable. Sinon, SMS immédiat.",
            },
            sms: {
              title: "SMS de confirmation au client",
              text: "Récapitulatif à votre nom après chaque appel.",
            },
            demarchage: {
              title: "Écarter le démarchage",
              text: "Vendeurs et sondages raccrochés poliment, sans minute décomptée.",
            },
            horaires: {
              title: "Annoncer quand c’est fermé",
              text: "Le soir, le week-end et pendant vos congés.",
            },
          } as Record<string, { title: string; text: string }>,
          urgentPhone: "Portable pour les urgences",
          urgentPhoneHint: (line: string | null) =>
            line
              ? `Laissé vide : votre ligne branchée (${line}).`
              : "Laissé vide : votre ligne branchée.",
          urgentPhoneInvalid: "Ce numéro de portable n'est pas valide.",
          knowTitle: (il: string) => `Ce qu’${il} doit savoir`,
          knowText: "Horaires, zone et métiers sont repris de votre fiche. Ajoutez vos consignes.",
          save: "Enregistrer",
          saved: "Réglages enregistrés.",
          noHours: (il: string) =>
            `Renseignez vos horaires dans l'agenda : sans eux, ${il} prend des messages mais pas de rendez-vous.`,
          messagesTitle: "Messages et rendez-vous",
          messagesEmpty: "Aucun message pour l'instant.",
          rdv: (when: string) => `Rendez-vous le ${when}`,
          message: "Message",
          urgent: "Urgent",
          call: "Appeler",
          markDone: "Marquer comme traité",
          markTodo: "Remettre à traiter",
          done: "Traité",
        },
        // Agents IA de la formule (F-82, ADR 0231).
        agents: {
          title: "Vos agents IA",
          intro: (plan: string) => `Ce que votre formule ${plan} comprend.`,
          noPlan: "Choisissez une formule pour voir les agents IA qu'elle comprend.",
          items: {
            dictation: "Devis dicté dans l'application",
            expenses: "Lecture des tickets de dépenses",
            secretary: "Secrétaire dédiée, avec votre nom, vos horaires et votre agenda",
            conversationalQuote: "Devis dicté en conversation avec Manon",
            accounting: "Agent comptable : rapprochement, relance des impayés, synthèse du mois",
            reminders: "Rappels automatiques de vos clients",
          },
          included: "Inclus",
          soon: "Inclus, bientôt disponible",
          upgrade: "Avec Premium et Ultimate",
          reminderModes: {
            sms: "Inclus par SMS et e-mail",
            appel: "Inclus par SMS et e-mail, appel bientôt disponible",
          } as Record<string, string>,
          minutesTitle: "Minutes de voix ce mois-ci",
          minutesUsed: (used: number, included: number) => `${used} / ${included} minutes`,
          minutesOf: (included: number) => `/ ${included} minutes`,
          minutesTopUp: (topUp: number) => `+ ${topUp} min de recharge`,
          minutesLeft: (left: number, topUp: number) =>
            topUp > 0
              ? `Il vous reste ${left} minute${left > 1 ? "s" : ""}, dont ${topUp} rechargée${topUp > 1 ? "s" : ""}.`
              : `Il vous reste ${left} minute${left > 1 ? "s" : ""}.`,
          minutesReset: (date: string) => `Les minutes incluses repartent à zéro le ${date}.`,
          minutesAlert: "Plus de 80 % des minutes incluses sont utilisées.",
          minutesEmpty:
            "Minutes épuisées : votre assistante se contente de noter le nom et le numéro de vos clients jusqu'au 1er du mois.",
          topUp: (minutes: number, euros: string) => `Recharger ${minutes} minutes · ${euros} HT`,
          topUpHint: (months: number) =>
            `Paiement unique sur le site, sans abonnement. Minutes valables ${months} mois.`,
          topUpDone: "Paiement reçu : vos minutes seront ajoutées dans quelques secondes.",
          topUpExpiry: (date: string) => `Prochaine échéance de minutes rechargées : ${date}.`,
          callsTitle: "Derniers appels",
          agentNames: {
            secretaire: "Secrétaire",
            devis: "Devis dicté",
            rappel: "Rappel",
          } as Record<string, string>,
          duration: (minutes: number, seconds: number) =>
            minutes ? `${minutes} min ${String(seconds).padStart(2, "0")}` : `${seconds} s`,
        },
        intro: "Choisissez votre formule, puis comment vous voulez régler.",
        notValidated:
          "Le choix de la formule n'est pas disponible pour ce dossier. Une question ? Écrivez à l'équipe MENAO depuis l'aide.",
        // « Ma formule » : les dates qui comptent (F-184, ADR 0383, maquette du lot 74).
        term: {
          awaitingStatus: "Essai gratuit : il démarre à la mise en ligne de votre fiche",
          trialStatus: (date: string) => `Essai gratuit jusqu'au ${date}`,
          engagementRow: "Engagement",
          awaitingEngagement: "12 mois à partir du premier paiement",
          firstPaymentRow: "Premier prélèvement",
          fromTo: (from: string, to: string) => `du ${from} au ${to}`,
          renounceRow: "Pour renoncer sans frais",
          before: (date: string) => `avant le ${date}`,
          until: (date: string) => `jusqu'au ${date}`,
          renewalRow: "Renouvellement",
          renewalOn: (date: string) => `le ${date}, pour un an`,
          stopRow: "Pour arrêter à l'échéance",
          stopBy: (date: string) => `au plus tard le ${date}`,
          stoppingRow: "Fin de l'abonnement",
          stoppingOn: (date: string) => `le ${date}, à votre demande`,
          stopLink: "Arrêter mon abonnement",
          stopped:
            "Votre demande d'arrêt est enregistrée. Un e-mail de confirmation vous a été envoyé.",
        },
        // Arrêter mon abonnement (maquette du lot 74, écrans 4 et 5).
        stop: {
          back: "Ma formule",
          title: "Arrêter mon abonnement",
          trialTitle: "Vous êtes en essai gratuit",
          trialText: (date: string) =>
            `Jusqu'au ${date}. Renoncer ne vous coûte rien et votre engagement d'un an ne commence pas.`,
          awaitingText:
            "Votre fiche n'est pas encore en ligne : votre essai n'a pas commencé. Renoncer ne vous coûte rien.",
          toPay: "À payer",
          zero: "0 €",
          profile: "Votre fiche",
          profileUntil: (date: string) => `en ligne jusqu'au ${date}`,
          profileNow: "retirée tout de suite",
          documents: "Vos devis et factures",
          documentsValue: "toujours accessibles",
          renounce: "Renoncer sans frais",
          keep: "Garder mon abonnement",
          yearIntro: (date: string) => `Votre année d'abonnement court jusqu'au ${date}.`,
          atRenewal: "Arrêter à l'échéance",
          atNextRenewal: "Arrêter à l'échéance suivante",
          noFee: "0 € de frais",
          atRenewalText: (end: string, deadline: string) =>
            `Votre abonnement continue jusqu'au ${end}, puis s'arrête. À demander au plus tard le ${deadline}.`,
          lateText: (end: string) =>
            `La date limite pour l'échéance de cette année est passée : votre abonnement est renouvelé une fois, jusqu'au ${end}, puis s'arrête.`,
          noExitTitle: (date: string) => `Pas d'arrêt avant le ${date}`,
          noExitText:
            "Votre engagement d'un an court jusqu'à cette date : les mensualités restent dues jusque-là, comme prévu à votre inscription.",
          periodEndText: (date: string) =>
            `Votre abonnement s'arrête à la fin de la période déjà payée, le ${date}.`,
          confirm: (date: string) => `Confirmer : arrêt le ${date}`,
          reasonsLegend: "Pourquoi partez-vous ? (facultatif)",
          reasons: {
            demandes: "Pas assez de demandes",
            prix: "Trop cher",
            activite: "J'arrête mon activité",
            autre: "Autre",
          },
          alreadyRequested: (date: string) =>
            `Votre demande d'arrêt est enregistrée : votre abonnement prend fin le ${date}.`,
        },
        // Formule et carte, avec l'engagement d'un an (F-184, ADR 0383).
        checkout: {
          planLegend: "Votre formule",
          periodLegend: "Mode de paiement",
          monthly: "Payer chaque mois",
          yearly: (free: number) => `D'avance, ${free} mois offert${free > 1 ? "s" : ""}`,
          priceMonth: (euros: string) => `${euros} € / mois`,
          priceYear: (euros: string) => `${euros} € / an`,
          ht: "hors taxes",
          calendarTitle: "Votre calendrier",
          featured: "Meilleur rapport qualité-prix",
          requestsLimited: (n: number) => `Jusqu'à ${n} demandes de chantier par mois`,
          requestsUnlimited: "Demandes de chantier illimitées",
          requestsNote: "Le nombre de demandes est un plafond mensuel, pas une garantie.",
          trial: "Gratuit",
          trialValue: "2 mois, dès la mise en ligne de votre fiche",
          trialFrom: (date: string) => `2 mois, à partir du ${date}`,
          first: "Premier paiement",
          firstValue: (ttc: string) => `à la fin des 2 mois · ${ttc}\u00a0€\u00a0TTC`,
          firstFrom: (date: string, ttc: string) => `${date} au plus tôt · ${ttc}\u00a0€\u00a0TTC`,
          then: "Engagement",
          thenMonthly: (euros: string, months: number) =>
            `${euros} € HT par mois pendant ${months} mois`,
          thenYearly: (euros: string) => `${euros} € HT pour l'année, payés d'avance`,
          // Moyen de paiement (F-336, ADR 0519) : le prélèvement d'abord.
          methodLegend: "Comment voulez-vous régler ?",
          debit: "Prélèvement bancaire",
          debitBadge: "Recommandé",
          debitText: "Avec votre IBAN. Rien à mettre à jour quand une carte expire.",
          debitLimit:
            "Pas disponible au-dessus de 10 000 € en une fois. Choisissez la carte, ou payez chaque mois.",
          card: "Carte bancaire",
          codeToggle: "J'ai un code",
          codeLabel: "Votre code",
          detailsTitle: "Vos coordonnées bancaires",
          detailsLead: "Elles sont enregistrées par Stripe, pas par MENAO.",
          changePlan: "Changer de formule ou de moyen de paiement",
          loading: "Chargement du formulaire sécurisé…",
          loadError:
            "Le formulaire de Stripe ne s'affiche pas. Rechargez la page, ou réessayez dans quelques minutes.",
          refused: "Dossier refusé : MENAO annule votre abonnement, sans frais.",
          secondYear: (euros: string) => `puis ${euros} € / mois dès la 2e année`,
          secondYearSame: "même prix la 2e année",
          submitContract: "Continuer vers mon contrat",
          submitDebit: "Continuer vers mon IBAN",
          submitCard: "Continuer vers ma carte",
          secure: "Paiement sécurisé par Stripe",
        },
        // Contrat à lire et à signer (F-337, ADR 0520, maquette du lot 125).
        contract: {
          title: "Votre contrat",
          lead: "Lisez-le, vérifiez l'essentiel, puis signez.",
          essentials: "L'essentiel de votre contrat",
          read: "Lire le contrat",
          document: "Contrat et annexes",
          download: "Télécharger",
          filename: "contrat-menao.pdf",
          acceptBefore: "J'ai lu et j'accepte le ",
          acceptContract: (annexes: number) => `contrat et ses ${annexes} annexes`,
          acceptMiddle: ", ainsi que les ",
          acceptTerms: "conditions d'utilisation",
          acceptAfter: ".",
          sign: "Signer mon contrat",
          signing: "Ouverture de la signature…",
          signHint: "Vous recevez un code par e-mail pour signer.",
          signedTitle: "C'est signé.",
          signedDebit:
            "Dernière étape : votre IBAN. Rien n'est prélevé pendant vos 2 mois gratuits.",
          signedCard:
            "Dernière étape : votre carte. Rien n'est débité pendant vos 2 mois gratuits.",
          downloadSigned: "Télécharger mon contrat signé",
          waitingTitle: "Votre signature arrive",
          waitingText:
            "Nous attendons la confirmation de la signature. Cela prend quelques secondes.",
          backToContract: "Je n'ai pas encore signé",
          manageLink: (date: string) => `Mon contrat, signé le ${date}`,
        },
        // « 2 mois gratuits » (F-336, ADR 0519, maquette du lot 125).
        free: {
          title: "2 mois gratuits. 0 € prélevé.",
          from: "Ils commencent à la mise en ligne de votre fiche.",
          fromOpening: (date: string) =>
            `Ils commencent au lancement de MENAO, le ${date}, ou à la mise en ligne de votre fiche si elle vient après.`,
          points: [
            ["Rien n'est prélevé", "pendant 2 mois"],
            ["Aucun engagement", "pendant ces 2 mois"],
            ["Arrêt en ligne", "à tout moment, sans frais"],
          ] as [string, string][],
          then: "Si vous continuez, votre engagement de 12 mois commence à la fin des 2 mois. On vous prévient par e-mail 7 jours avant.",
          steps: ["Formule et paiement", "Contrat", "Coordonnées bancaires"],
          savedTitle: "C'est enregistré.",
          savedText:
            "Rien n'est prélevé pendant vos 2 mois gratuits, et vous pouvez arrêter en ligne à tout moment. Votre formule s'affiche ici dans quelques secondes.",
          savedDone:
            "C'est enregistré. Rien n'est prélevé pendant vos 2 mois gratuits, et vous pouvez arrêter en ligne à tout moment.",
        },
        // Avant la validation (ADR 0353) : la formule se choisit sans rien payer.
        choice: {
          intro: "Choisissez votre formule maintenant, pendant que votre dossier avance.",
        },
        perMonth: "HT / mois",
        recommended: "Recommandé",
        yearlyTrial: (date: string) =>
          `Paiement à l'année : engagement de 12 mois à partir du ${date}.`,
        yearlyActive: (date: string) =>
          `Paiement à l'année : engagement jusqu'au ${date}, puis renouvellement pour un an, sauf arrêt demandé avant cette date.`,
        soon: "Bientôt disponible",
        current: "Votre abonnement",
        // Refonte « Nette » (lot 46, ADR 0315).
        statusShort: {
          trialing: "Essai gratuit",
          active: "Actif",
          canceled: "Résilié",
          past_due: "Paiement en échec",
          unpaid: "Impayé",
          other: "À régulariser",
        } as Record<string, string>,
        statusRow: "Statut",
        paymentRow: "Paiement",
        paymentMonthly: (euros: string) => `Mensuel · ${euros} € HT`,
        paymentYearly: (euros: string) => `À l'année · ${euros} € HT`,
        manage: "Moyen de paiement et factures",
        manageHint: "Carte ou IBAN, et vos factures, dans l'espace sécurisé de Stripe.",
        // Factures de MENAO en facture électronique (lot 123, lot F, ADR 0507).
        menaoInvoices: {
          title: "Vos factures MENAO",
          creditNote: "Avoir",
          states: {
            sans_plateforme: "PDF seulement",
            encaissee: "Payée",
            refusee: "Refusée",
            rejetee: "En correction",
            en_correction: "En correction",
            a_envoyer: "En préparation",
          } as Record<string, string>,
          sent: "Reçue sur votre plateforme",
          hint: "Chaque facture part aussi en facture électronique sur la plateforme de votre entreprise, et se range toute seule dans vos dépenses.",
        },
        status: {
          trialing: (date: string) => `Période d'essai jusqu'au ${date}`,
          active: (date: string) => `Actif — prochain prélèvement le ${date}`,
          past_due:
            "Paiement en échec : Stripe va réessayer. Mettez à jour votre moyen de paiement.",
          unpaid:
            "Abonnement impayé : votre compte n'est plus visible. Mettez à jour votre moyen de paiement.",
          canceled: "Abonnement résilié.",
          incomplete: "Abonnement incomplet : finalisez le paiement.",
          incomplete_expired: "Abonnement expiré avant finalisation.",
          paused: "Abonnement en pause.",
        },
        cancelAtPeriodEnd: (date: string) => `Résiliation programmée le ${date}.`,
        vatNote: "Prix hors taxes ; TVA de 20 % appliquée sur la facture.",
        errors: {
          not_validated:
            "Votre dossier ne permet pas de souscrire pour le moment. Écrivez à l'équipe MENAO depuis l'aide.",
          plan_unavailable: "Cette formule n'est pas encore disponible.",
          already_subscribed: "Vous avez déjà un abonnement : gérez-le depuis le portail.",
          no_customer: "Aucun abonnement à gérer pour le moment.",
          sepa_limit:
            "Le prélèvement est limité à 10 000 € en une fois. Choisissez la carte, ou payez chaque mois.",
          code_invalid: "Ce code n'est pas valable. Vérifiez-le, ou laissez le champ vide.",
          session_expired: "Ce formulaire n'est plus valable. Reprenez le choix de votre formule.",
          engagement_required: "Cochez la case d'engagement pour continuer.",
          already_requested: "Votre demande d'arrêt est déjà enregistrée.",
          payments_closed: "Le paiement en ligne ouvrira au lancement de MENAO.",
          no_subscription: "Aucun abonnement à arrêter.",
          contract_required: "Acceptez le contrat et ses annexes pour continuer.",
          company_missing: "Renseignez d'abord le nom et l'adresse de votre entreprise.",
          contract_missing:
            "Votre contrat n'est pas encore signé. Reprenez le choix de votre formule.",
          contract_outdated:
            "Les conditions ont changé depuis la préparation de votre contrat. Reprenez le choix de votre formule.",
          rate_limited: "Trop de tentatives. Réessayez dans quelques minutes.",
          unavailable:
            "Le service de paiement est momentanément indisponible. Réessayez dans quelques minutes.",
          forbidden: "Cette action est réservée aux comptes professionnels.",
          non_inclus:
            "Les recharges de minutes sont incluses dans les formules Premium et Ultimate.",
        },
      },
      upload: {
        file: "Fichier",
        fileHintDocument: "PDF, JPEG ou PNG, 10 Mo maximum.",
        fileHintPhoto: "JPEG ou PNG.",
        sending: "Envoi en cours…",
        fileRequired: "Choisissez un fichier.",
        chooseOther: "Choisir un autre fichier",
        previewAlt: "Aperçu de l'image choisie",
        fileTooLarge: "Ce fichier dépasse 10 Mo.",
        uploadFailed: "L'envoi du fichier a échoué. Réessayez.",
        status: {
          ok: "Fichier enregistré.",
          invalid: "Envoi invalide. Réessayez.",
          invalid_type:
            "Ce type de fichier n'est pas accepté (le contenu ne correspond pas à un PDF, JPEG ou PNG).",
          too_large: "Ce fichier dépasse 10 Mo.",
          not_found: "Le fichier n'a pas été reçu. Réessayez.",
          locked:
            "Vos documents ne peuvent pas être modifiés pendant la vérification de votre dossier.",
          limit: "Vous avez atteint le nombre maximum de photos (12).",
          forbidden: "Cette action est réservée aux comptes professionnels.",
          rate_limited: "Trop d'envois en peu de temps. Réessayez plus tard.",
          unavailable:
            "Le service est momentanément indisponible. Réessayez dans quelques minutes.",
        },
      },
      // Aide de l'inscription (lot 60, ADR 0347) ; le contenu des étapes vient de @menao/core.
      help: {
        where: "Où trouver ce document ?",
        askInsurer: "Demander mon attestation à mon assureur",
        later:
          "Vous pouvez le déposer plus tard : MENAO vous rappelle par e-mail les pièces qui manquent.",
        laterTitle: "Vous ne l'avez pas sous la main ?",
        laterButton: "Je le déposerai plus tard",
        insurer: {
          title: "Votre assureur vous l'envoie",
          intro:
            "MENAO a préparé le message avec votre entreprise et vos métiers. Ajoutez l'adresse de votre assureur, relisez, envoyez.",
          to: "À",
          toPlaceholder: "E-mail de votre assureur ou courtier",
          subject: "Objet",
          message: "Message",
          withRcPro: "Demander aussi la RC Pro",
          withRcProHint: "Souvent chez le même assureur.",
          privacy:
            "Le message part de votre messagerie, à votre nom : MENAO ne l'envoie pas à votre place.",
          send: "Envoyer avec ma messagerie",
          copy: "Copier le message",
          copied: "Message copié.",
          after:
            "Quand vous la recevez, revenez la déposer : MENAO vous rappelle les pièces qui manquent.",
          back: "Retour au document",
        },
        stripe: {
          title: "Gardez sous la main",
          intro: "Le formulaire Stripe prend environ 3 minutes.",
        },
        video: {
          label: (seconds: number) => `Vidéo · ${seconds} s`,
          hint: "Les vrais écrans, avec des sous-titres",
          close: "Fermer la vidéo",
        },
      },
      documents: {
        intro:
          "Déposez les justificatifs ci-dessous. Ils restent privés : seule l'équipe MENAO peut les consulter pour vérifier votre entreprise.",
        types: {
          kbis: "Kbis ou extrait INSEE/RNE de moins de 3 mois",
          decennale: "Attestation d'assurance décennale",
          rc_pro: "Attestation de responsabilité civile professionnelle",
          identite: "Pièce d'identité du dirigeant",
          urssaf: "Attestation de vigilance URSSAF ou MSA",
        },
        missing: "À déposer",
        statuses: {
          en_attente: "Déposé, en attente de vérification",
          valide: "Vérifié",
          refuse: "Refusé",
        },
        invalidNow: "Ce document n'est plus valable (date dépassée) : déposez-en un nouveau.",
        view: "Voir le document",
        // Entreprise vérifiée au registre, à la place du Kbis déposé (ADR 0217).
        registry: {
          verified: (date: string) =>
            `Entreprise vérifiée automatiquement au registre des entreprises le ${date} : rien à déposer.`,
          view: "Voir la fiche de vérification",
          // Relance automatique quand l'annuaire n'a pas répondu (ADR 0354).
          checking: "MENAO vérifie votre entreprise au registre…",
          checkingHint:
            "Le registre de l'État met parfois un peu de temps à répondre. Vous n'avez rien à faire : MENAO réessaie tout seul.",
          noAnswer:
            "Le registre de l'État ne répond pas pour l'instant. MENAO réessaiera à votre prochaine visite : dans la plupart des cas, vous n'aurez pas de Kbis à fournir. Vous pouvez aussi le déposer tout de suite ci-dessous.",
          pendingChip: "Vérification…",
          why: "Pourquoi on vous le demande :",
          reasons: {
            introuvable:
              "Votre entreprise n'a pas été trouvée dans l'annuaire public des entreprises : déposez votre Kbis ou un extrait RNE.",
            inactive:
              "L'annuaire public des entreprises indique une entreprise fermée : déposez un Kbis ou un extrait RNE récent.",
            masque:
              "Les dirigeants de votre entreprise ne sont pas publiés dans l'annuaire public : déposez votre Kbis ou un extrait RNE.",
            dirigeant_absent:
              "Votre nom n'apparaît pas parmi les dirigeants publiés de l'entreprise : déposez votre Kbis ou un extrait RNE.",
          } as Record<string, string>,
          recheck: "Revérifier au registre",
        },
        replace: "Remplacer le document",
        send: "Déposer le document",
        dateEmission: "Date d'émission",
        dateFin: "Date de fin de validité",
        dateFinIdentite: "Date d'expiration (optionnel)",
        // Pièce d'identité selon son type, recto et verso (F-181, ADR 0378, maquette du lot 75).
        identity: {
          question: "Quelle pièce présentez-vous ?",
          pieces: {
            carte_identite: "Carte d'identité",
            passeport: "Passeport",
            titre_sejour: "Titre de séjour",
          },
          sides: {
            recto: {
              title: "Recto",
              hint: "Le côté avec votre photo",
              deposited: "Recto déposé",
              readOn: "Lu sur le recto",
            },
            verso: {
              title: "Verso",
              hint: "L'autre côté de la carte",
              deposited: "Verso déposé",
              readOn: "Lu sur le verso",
            },
            page: {
              title: "Page d'identité",
              hint: "La double page avec votre photo",
              deposited: "Page d'identité déposée",
              readOn: "Lu sur la page",
            },
          },
          photo: "Photo",
          file: "Fichier",
          photoLabel: (side: string) => `${side} : prendre en photo`,
          fileLabel: (side: string) => `${side} : choisir un fichier`,
          change: "Changer",
          changeLabel: (side: string) => `Changer : ${side}`,
          readAll: "Lu automatiquement : vérifiez",
          birthDate: "Date de naissance",
          expiry: "Fin de validité",
          versoLeft: "Il reste le verso : la date de validité s'y trouve souvent.",
          photoHint: "Photo nette, à plat et bien éclairée. JPEG, PNG ou PDF, 10 Mo maximum.",
          privacy: "Votre pièce reste privée : seule l'équipe MENAO la consulte.",
          // TODO(legal) : information de l'artisan sur la transmission de sa pièce à Stripe, et
          // possibilité de la refuser, à faire valider par l'avocat.
          share: {
            title: "Vous n'aurez pas à la refaire",
            text: "MENAO transmettra cette pièce à Stripe pour ouvrir votre compte de paiement.",
            decline: "Ne pas la transmettre",
            declinedTitle: "Pièce non transmise à Stripe",
            declinedText: "Stripe vous la redemandera à l'étape des paiements.",
            accept: "La transmettre",
          },
          viewVerso: "Voir le verso",
        },
        coverageLegend: "Votre attestation couvre-t-elle ces métiers ?",
        coverageHint: "Un métier non couvert passe en vérification manuelle par l'équipe MENAO.",
        exemptTitle: "Métiers non soumis à la décennale ?",
        exemptText:
          "Pour les rares métiers sans travaux sur le bâti (nettoyage, petit dépannage sans travaux…), la décennale n'est pas obligatoire. L'équipe MENAO vérifie votre déclaration.",
        exemptDeclare: "Mes métiers ne sont pas soumis à la décennale",
        exemptDeclared:
          "Vous avez déclaré vos métiers non soumis à la décennale : l'équipe MENAO vérifiera votre déclaration avec votre dossier.",
        exemptCancel: "Annuler : je dépose mon attestation décennale",
        securityCode: "Code de sécurité",
        securityCodeHint:
          "Le code inscrit sur l'attestation : l'équipe MENAO le vérifie sur le site de l'URSSAF ou de la MSA.",
        urssafMissing:
          "Ajoutez votre attestation de vigilance URSSAF (ou MSA au régime agricole) dans « Documents » : elle est désormais demandée à tous les artisans MENAO.",
        assureur: "Assureur",
        numero: "Numéro de contrat",
        couverture: "Couverture géographique",
        couverturePlaceholder: "France métropolitaine",
        refusedBecause: (motif: string) => `Motif du refus : ${motif}`,
        // Refonte « Nette » (ADR 0254) : à côté du dépôt d'une pièce.
        checksTitle: "Ce que l'équipe vérifie",
        checks: {
          kbis: ["Le nom de l'entreprise et le SIRET", "La date : moins de 3 mois", "Le dirigeant"],
          decennale: [
            "Le nom de l'entreprise et le SIRET",
            "Les dates de validité",
            "Les métiers couverts",
            "La couverture géographique",
          ],
          rc_pro: [
            "Le nom de l'entreprise",
            "Les dates de validité",
            "L'assureur et le numéro de contrat",
          ],
          identite: ["Le nom du dirigeant", "La date d'expiration", "Une photo nette et lisible"],
          urssaf: [
            "Le SIRET",
            "La date : moins de 6 mois",
            "Le code de sécurité, sur le site de l'URSSAF ou de la MSA",
          ],
        },
        validUntil: (date: string) => `valable jusqu'au ${date}`,
        renew: "Déposer le document à jour",
        photo: "Prendre en photo",
        chooseFile: "Choisir un fichier",
        photoHint: "Une photo nette, à plat et bien éclairée, ou le PDF reçu de votre assureur.",
        photoHintOther: "Une photo nette, à plat et bien éclairée, ou le document en PDF.",
        kbisLead:
          "Dans la plupart des cas, MENAO vérifie votre entreprise tout seul : un document de moins à fournir.",
        chosen: (name: string) => `Fichier choisi : ${name}`,
        position: (n: number, total: number) => `Document ${n} sur ${total}`,
        dropHere: "Glissez votre document ici",
        dropOr: "ou",
        // Lecture automatique du document (ADR 0176).
        reading: {
          read: "Lu",
          fields: {
            dateEmission: "Date d'émission",
            dateFin: "Date de fin de validité",
            assureur: "Assureur",
            numero: "Numéro",
            couverture: "Couverture",
          } as Record<string, string>,
          reading: "MENAO lit votre document…",
          done: "Document lu automatiquement : vérifiez les informations ci-dessous avant de l'envoyer.",
          empty:
            "Nous n'avons pas trouvé ces informations sur le document : complétez les champs ci-dessous.",
          failed:
            "Le document n'a pas pu être lu automatiquement : complétez les champs ci-dessous.",
          otherDocument: (expected: string) =>
            `Ce document ne semble pas être le bon (attendu : ${expected}). Vérifiez le fichier avant de l'envoyer.`,
          warnings: {
            illisible:
              "Le document est difficile à lire : reprenez la photo à plat, bien éclairée et sans reflet. Un document illisible est refusé.",
            siren_different:
              "Le numéro SIREN inscrit sur ce document n'est pas celui de votre entreprise. Vérifiez que le document est bien à son nom.",
          },
        },
        backToDossier: "Retour à mon dossier",
        current: "Document en cours",
        renewal: "Renouvellement",
        expiry: {
          ok: null,
          bientot: (days: number) => `Expire dans ${days} jours`,
          urgent: (days: number) =>
            days === 0 ? "Expire aujourd'hui" : `Expire dans ${days} jour${days > 1 ? "s" : ""}`,
          expire: "Expiré",
        },
        expiringBanner: (docs: string) =>
          `Pensez à renouveler : ${docs}. Déposez les documents à jour dans « Documents ».`,
        issuedOn: (date: string) => `émis le ${date}`,
      },
      profile: {
        // Refonte « Nette » (ADR 0254) : aperçu de la fiche à côté du formulaire.
        previewTitle: "Ce que verront les clients",
        previewEmpty: "Votre présentation apparaîtra ici.",
        // Une seule image, logo ou photo, facultative (ADR 0355).
        image: {
          title: "Votre image",
          optional: "Facultatif",
          lead: "Une seule image suffit. Choisissez ce que vous voulez montrer.",
          choice: "Ce que vous voulez montrer",
          kinds: {
            logo: { label: "Mon logo", hint: "Le logo de mon entreprise" },
            photo: { label: "Une photo", hint: "Mon visage, mon équipe, mon camion" },
          },
          logoFile: "Fichier du logo",
          logoDrop: "Glissez votre logo ici",
          photoDrop: "Glissez votre photo ici",
          logoFormats: "PNG, JPEG ou WebP, 10 Mo maximum. Un PNG à fond transparent rend le mieux.",
          logoSend: "Envoyer mon logo",
          logoChange: "Changer mon logo",
          logoAlt: "Votre logo",
          logoWhere: [
            "Sur votre fiche publique, en entier, sans recadrage",
            "En haut de vos devis, factures et cartes de visite : rien d'autre à déposer",
          ],
          photoWhere: "Sur votre fiche publique, en rond",
          noneTitle: "Vous ne voulez rien montrer ?",
          none: "Ce n'est pas un problème : votre fiche affiche l'image de votre métier et vos initiales, et votre dossier part quand même.",
        },
        avatar: "Photo de profil",
        avatarHint: "Votre visage ou votre équipe. Elle apparaît sur votre fiche publique.",
        avatarAlt: "Photo de profil",
        avatarChange: "Changer la photo",
        avatarSend: "Envoyer la photo",
        presentation: "Présentation",
        presentationHint:
          "Votre parcours, votre savoir-faire, ce qui vous distingue (100 caractères minimum).",
        presentationCount: (n: number, min: number) =>
          n < min ? `${n} / ${min} caractères` : `${n} caractère${n > 1 ? "s" : ""}`,
        presentationDraft: "Proposer un texte",
        presentationPrefilled:
          "Nous avons écrit ce texte avec les informations de votre entreprise. Relisez-le, modifiez-le si besoin, puis enregistrez.",
        presentationSave: "Enregistrer la présentation",
        portfolio: "Photos de réalisations",
        portfolioHint:
          "Jusqu'à 12 photos de chantiers terminés (sans personne ni adresse visible). Vous pouvez en choisir plusieurs à la fois.",
        portfolioAlt: (n: number) => `Réalisation ${n}`,
        portfolioAdd: "Ajouter des photos",
        coverNote:
          "Sans photo de vous, l'image de votre métier s'affiche, marquée « Image d'illustration ».",
        portfolioIdeas: ["Un chantier terminé", "Un avant / après", "Un détail soigné"],
        portfolioSending: (done: number, total: number) =>
          `Envoi de la photo ${done} sur ${total}…`,
        portfolioDone: (n: number) => (n > 1 ? `${n} photos ajoutées.` : "Photo ajoutée."),
        portfolioTooMany: (n: number) =>
          `Seules les ${n} premières photos ont été envoyées : 12 au plus.`,
        portfolioDelete: "Supprimer",
        portfolioEmpty: "Aucune photo pour le moment.",
      },
      zone: {
        legend: "Comment définir votre zone ?",
        modeRayon: "Autour de mon adresse",
        modeCommunes: "Une liste de communes",
        modeDepartements: "Un ou plusieurs départements",
        modeRegions: "Une ou plusieurs régions",
        modeFrance: "Toute la France",
        addressTerritoryHint: "Elle sert à indiquer votre distance aux clients.",
        departementSearch: "Ajouter un département",
        departementSearchHint: "Tapez un nom ou un numéro, par exemple 06.",
        regionSearch: "Ajouter une région",
        regionSearchHint: "Tapez le nom d'une région puis choisissez-la dans la liste.",
        territories: "Territoires choisis",
        franceNote: "Vous recevrez les demandes de toute la France.",
        wideNote:
          "Sur une région ou toute la France, vous passez après les artisans proches du chantier.",
        address: "Adresse de départ",
        addressHint: "Commencez à taper puis choisissez une adresse dans la liste.",
        radius: "Rayon d'intervention",
        radiusOption: (km: number) => `${km} km`,
        communes: "Communes",
        communeSearch: "Ajouter une commune",
        communeSearchHint: "Tapez le nom d'une commune puis choisissez-la dans la liste.",
        remove: (nom: string) => `Retirer ${nom}`,
        noResults: "Aucun résultat.",
        searching: "Recherche…",
        modeHints: {
          rayon: "Jusqu'à la distance choisie",
          communes: "Une liste précise",
          departements: "Par exemple 06, 83",
          regions: "Pour les grands chantiers",
          france: "Partout",
        } as Record<string, string>,
        howTitle: "Comment ça marche",
        howText:
          "Vous recevez les demandes des clients situés dans votre zone. Plus elle est précise, plus les demandes vous correspondent.",
        tipTitle: "Bon à savoir",
        tipMore: "Vous pouvez changer de zone à tout moment.",
      },
    },
  },
  ranking: {
    title: "Critères de classement des artisans",
    intro:
      "MENAO présente au particulier les artisans vérifiés qui peuvent réaliser son projet. Voici comment ils sont sélectionnés et classés.",
    selectionTitle: "Quels artisans sont proposés ?",
    selection: [
      "Artisans dont MENAO a vérifié l'entreprise (SIRET actif), l'identité et les assurances (décennale et responsabilité civile professionnelle en cours de validité).",
      "Artisans abonnés à MENAO et en mesure de recevoir des paiements.",
      "Artisans qui exercent le métier recherché et dont la zone d'intervention couvre l'adresse du chantier.",
      "Artisans qui ne se sont pas déclarés en pause ou en congés.",
    ],
    orderTitle: "Dans quel ordre ?",
    order: [
      "D'abord les artisans de proximité : ceux dont la zone est un rayon, une liste de communes ou des départements passent avant ceux qui couvrent une région entière ou toute la France.",
      "Dans chacun de ces groupes, les artisans disponibles immédiatement, puis les autres.",
      // TODO(legal) : règle des artisans locaux (ADR 0425) à faire valider, comme le reste de la page.
      "À disponibilité égale, les artisans locaux : ceux qui sont installés à moins de 15 km du chantier, ou qui ont choisi sa commune dans leur zone, passent avant ceux qui viennent de plus loin. Cette priorité ne dépend ni de la formule d'abonnement ni d'un paiement.",
      "Ensuite, la répartition des demandes entre les artisans en période d'essai : ceux qui ont reçu, sur les 30 derniers jours, moins de demandes que l'objectif mensuel fixé par MENAO (4 demandes par défaut) passent devant, celui qui en a reçu le moins en premier. Cette priorité ne dépend ni de la formule d'abonnement ni d'un paiement.",
      "Ensuite, le Score MENAO, sur 100, affiché sur la fiche de chaque artisan : badge « Assuré et vérifié » (20 points) ; expérience dans le métier, déclarée ou selon l'âge de l'entreprise (10) ; diplôme du métier déclaré et qualification vérifiée, comme RGE ou Qualibat (10) ; fiche complète, avec photo, réalisations, présentation et spécialités (10) ; réactivité, c'est-à-dire temps de réponse moyen aux demandes et devis envoyés dans les 72 h (10) ; avis des clients (40). Pour les avis, la note Google vérifiée par l'équipe MENAO sert de base, ou 3 sur 5 sans fiche Google ; les avis MENAO comptent de plus en plus avec leur nombre (la moitié du poids à 5 avis, 80 % à 20 avis). Un artisan sans demande part d'une réactivité neutre, remplacée par ses résultats réels.",
      "Ensuite, la date de disponibilité, puis les artisans les plus proches du chantier.",
      "Recommandations entre artisans : un artisan contacté par le particulier peut lui recommander un de ses partenaires MENAO (son parrain ou un de ses filleuls), à sa place ou pour un autre métier du chantier. Ces partenaires sont présentés à part, avec le nom de l'artisan qui les recommande, en dehors de ce classement. Une recommandation n'est jamais rémunérée et le particulier reste libre de ne pas les contacter.",
      "À égalité, un ordre aléatoire propre à chaque projet, pour ne favoriser aucun artisan.",
      "Place réservée aux nouveaux artisans : un artisan validé depuis moins de 90 jours, ou qui a mené moins de 3 chantiers à terme, n'a pas encore d'historique. Quand aucun d'eux ne figure parmi les 5 premiers, l'un d'eux est présenté en 3e position, choisi parmi ceux qui remplissent les conditions ci-dessus : d'abord parmi les disponibles immédiatement, puis par un tirage propre à chaque projet. Cette place ne dépend d'aucun paiement.",
      "Exceptions, à la demande du particulier : quand il redemande un devis à un artisan avec qui il a déjà réalisé un chantier (mention « Déjà venu chez vous »), ou quand il lance sa recherche depuis la fiche publique d'un artisan (lien ou carte de visite de l'artisan), sa demande est envoyée à cet artisan seul, s'il remplit les conditions ci-dessus. Aucun autre artisan ne lui est présenté pour ce métier tant que cet artisan n'a pas répondu ; s'il refuse ou ne répond pas dans les 72 h, le particulier peut choisir d'autres artisans selon le classement ci-dessus. Le particulier reste libre de lancer une recherche classique depuis l'accueil. Cette exception ne vaut que pour sa demande et ne dépend d'aucun paiement.",
    ],
    paidTitle: "Mise en avant payante",
    paid: "Aucune. Le classement ne dépend ni de la formule d'abonnement ni d'un paiement de l'artisan. Si cela devait changer, les artisans concernés seraient signalés par la mention « Mis en avant ».",
    limit: "Nous présentons au plus 5 artisans par recherche.",
    reviewsTitle: "Avis",
    reviews:
      "Seuls les clients ayant réalisé un chantier avec l'artisan via MENAO peuvent laisser un avis (« Avis vérifié »), une fois le procès-verbal de réception signé, et un seul par chantier. Chaque avis indique sa date de publication et la date de réception du chantier ; ils sont affichés du plus récent au plus ancien. L'artisan peut répondre publiquement une fois. Tout compte peut signaler un avis : l'équipe MENAO peut alors le masquer s'il enfreint la loi ou nos conditions d'utilisation, jamais pour la seule raison qu'il est négatif.",
    updated:
      "Dernière mise à jour : 2 décembre 2026 (version provisoire, en cours de validation juridique).",
  },
  admin: {
    title: "Back-office MENAO",
    badge: "Back-office",
    // Fiches consultées par le support (ADR 0286).
    readOnly:
      "Lecture seule : votre accès Support permet de consulter cette fiche, pas de la modifier.",
    nav: {
      calls: "À appeler",
      overview: "Vue d'ensemble",
      launch: "Lancement",
      market: "Marché",
      leads: "Objectifs de demandes",
      tower: "Tour de contrôle",
      requests: "Demandes",
      chantiers: "Chantiers",
      people: "Comptes",
      artisans: "Dossiers artisans",
      // Rangement du back-office (ADR 0283).
      compliance: "Conformité",
      contributors: "Apporteurs",
      technical: "Suivi technique",
      tickets: "Boîte de réception",
      payments: "Paiements des chantiers",
      subscriptions: "Abonnements",
      settings: "Réglages",
      references: "Métiers et travaux",
      journal: "Journal d'audit",
      secretary: "Secrétaire",
      signOut: "Me déconnecter",
    },
    /** « À appeler » (F-338, ADR 0521) : la personne au bureau aide les artisans à s'inscrire. */
    calls: {
      title: "À appeler",
      lead: "Les artisans à aider dans leur inscription, les plus pressés d'abord.",
      unavailable: "La liste ne répond pas pour le moment. Rechargez la page.",
      figures: {
        label: "Appels et visios",
        calls: "Appels",
        callsHint: "à passer",
        visios: "Visios",
        visiosNone: "aucune prévue",
        stalled: "Bloqués",
        stalledHint: "sans avoir demandé",
        solved: "Réglés",
        solvedHint: "aujourd'hui",
      },
      asked: "Ils ont demandé de l'aide",
      askedEmpty: "Personne n'attend d'appel.",
      stalled: "Bloqués, sans avoir demandé",
      stalledEmpty: "Aucune inscription bloquée.",
      take: "Je m'en occupe",
      mine: "Vous",
      replace: "Reprendre",
      release: "Laisser à un collègue",
      handledBy: (name: string) => `${name} s'en occupe.`,
      noAccount: "pas encore inscrit",
      fromPro: "Depuis la page Pro",
      fromPhone: "Depuis la secrétaire",
      ready: "Inscription complète",
      step: (index: number, name: string) => `Étape ${index} · ${name}`,
      position: (index: number, total: number, name: string) =>
        `Étape ${index} sur ${total} · ${name}`,
      steps: {
        entreprise: "Entreprise",
        metiers: "Métiers",
        zone: "Zone",
        charte: "Charte",
        kbis: "Kbis",
        identite: "Pièce d'identité",
        profil: "Fiche",
        formule: "Formule",
        attestations: "Attestations",
        paiements: "Paiements",
      },
      line: {
        waiting: (ago: string) => `Appel attendu · ${ago}`,
        call: (when: string) => `Appel ${when}`,
        visio: (when: string) => `Visio ${when}`,
        at: (day: string, time: string) =>
          day === "aujourd'hui" ? `à ${time}` : `${day} à ${time}`,
        after: (time: string) => `après ${time}`,
        attempts: (n: number) => `${n} appel${n > 1 ? "s" : ""} sans réponse`,
        since: (days: number) => `Rien depuis ${days} jour${days > 1 ? "s" : ""}`,
        reminders: (n: number) => `${n} relance${n > 1 ? "s" : ""}`,
      },
      badge: {
        asked: (ago: string) => `Demande d'aide, ${ago}`,
        visio: (when: string) => `Visio ${when}`,
        stalled: (days: number) => `Rien depuis ${days} jour${days > 1 ? "s" : ""}`,
        team: "Pris par l'équipe",
      },
      sheet: {
        label: "Fiche de l'artisan",
        choose: "Choisissez un artisan dans la liste.",
        close: "Fermer",
        call: (phone: string) => `Appeler le ${phone}`,
        noPhone: "Pas de numéro de téléphone.",
        startVisio: "Lancer une visio",
        joinVisio: "Rejoindre la visio",
        where: "Où il en est",
        what: "Quoi lui dire",
        never: "Ne demandez jamais son mot de passe, un code reçu ni son IBAN.",
        send: "Lui envoyer",
        sendLink: "Le lien pour reprendre",
        sendVideo: "La vidéo",
        sent: "Envoyé par e-mail et dans son espace.",
        after: "Après l'appel",
        solved: "C'est réglé",
        noAnswer: "Pas de réponse",
        later: "Rappeler plus tard",
        note: "Ajouter une note",
        notes: "Notes",
        noteLabel: "Votre note",
        noteSave: "Enregistrer la note",
        noteRequired: "Écrivez la note.",
        when: "Quand ?",
        laterChoices: {
          une_heure: "Dans une heure",
          ce_soir: "En fin de journée",
          demain: "À l'ouverture",
        },
        otherTime: "Une autre heure",
        file: "Ouvrir son dossier",
        commercial: (name: string) => `Inscrit avec ${name}`,
        reason: "Sa demande",
        email: "E-mail",
      },
      /** Où il en est, en une phrase (helpStepState, @menao/core). */
      state: {
        faite: "Cette étape est faite.",
        a_faire: "Étape pas encore faite.",
        refuse: "Document refusé, à déposer de nouveau.",
        contrat_ouvert: "Contrat ouvert, pas encore signé.",
        contrat_a_signer: "Contrat envoyé, il reste sa signature.",
        contrat_signe: "Contrat signé, il reste ses coordonnées bancaires.",
        attestations: "Il manque des attestations.",
        stripe_commence: "Formulaire Stripe commencé, pas terminé.",
        pret: "Tout est fait de son côté.",
      },
      missing: (list: string) => `Il manque : ${list}.`,
      missingNames: { decennale: "décennale", rc_pro: "RC Pro", urssaf: "URSSAF" },
      /** Trois phrases par étape. */
      say: {
        entreprise: [
          "Son SIRET suffit : le nom et l'adresse se remplissent tout seuls.",
          "Il le trouve sur une facture, un devis ou son Kbis.",
          "L'entreprise n'est pas trouvée ? Il peut entrer son numéro SIRET à la main.",
        ],
        metiers: [
          "Il choisit les métiers qu'il fait vraiment, il reçoit les demandes de ces métiers.",
          "Ses attestations doivent couvrir les métiers choisis.",
          "Il pourra en changer plus tard.",
        ],
        zone: [
          "Sa zone part de son adresse. Il l'agrandit ou la réduit sur la carte.",
          "Il ne reçoit que les demandes de cette zone.",
          "Il pourra la changer quand il veut.",
        ],
        charte: [
          "La charte se lit partie par partie, puis il la signe à la fin.",
          "L'essentiel : répondre aux demandes et tenir ses rendez-vous.",
          "Une question sur un point ? Lisez-le avec lui.",
        ],
        kbis: [
          "Le Kbis doit avoir moins de 3 mois.",
          "Il est gratuit sur monidenum.fr. L'activation prend de quelques heures à 48 h.",
          "Une photo nette suffit, les quatre coins visibles.",
        ],
        identite: [
          "Carte d'identité ou passeport du dirigeant, en cours de validité.",
          "Une photo nette suffit, sans reflet, les quatre coins visibles.",
          "Seule l'équipe qui vérifie les dossiers la voit.",
        ],
        profil: [
          "Deux ou trois phrases suffisent : son métier, sa ville, ses années d'expérience.",
          "Une photo de lui ou d'un chantier donne confiance.",
          "Il pourra tout changer plus tard.",
        ],
        formule: [
          "Le code pour signer arrive par e-mail. Regardez aussi dans les indésirables.",
          "Rien n'est prélevé pendant les 2 mois gratuits.",
          "Après la signature, il reste son IBAN et ses attestations.",
        ],
        /** Étape formule, contrat déjà signé. */
        signed: [
          "Il reste son IBAN ou sa carte, à saisir lui-même sur la page.",
          "Rien n'est prélevé pendant les 2 mois gratuits.",
          "Ensuite, il ajoute ses attestations.",
        ],
        attestations: [
          "Son assureur les envoie par e-mail : MENAO prépare le message à sa place.",
          "L'attestation URSSAF ou MSA est gratuite, dans son espace en ligne.",
          "Il peut les photographier avec son téléphone.",
        ],
        paiements: [
          "Stripe verse l'argent de ses clients directement sur son compte.",
          "Il lui faut sa pièce d'identité et son IBAN. Il les saisit lui-même.",
          "Le formulaire est enregistré : il peut s'arrêter et reprendre.",
        ],
        pret: [
          "Son dossier est complet, l'équipe le vérifie.",
          "Il reçoit un e-mail dès que sa fiche est en ligne.",
          "Il peut déjà préparer sa fiche et ses photos.",
        ],
        /** Pas encore de compte : demande faite depuis les pages Pro. */
        visitor: [
          "L'inscription se fait en ligne, sur menao.fr/pro/inscription.",
          "Il lui faut son SIRET et sa pièce d'identité.",
          "Les 2 premiers mois sont gratuits, rien n'est prélevé.",
        ],
      },
      alerts: {
        enable: "Recevoir les alertes ici",
        on: "Alertes actives sur cet appareil",
        off: "Couper",
        denied: "Les notifications sont bloquées dans les réglages de votre navigateur.",
        failed: "Les alertes n'ont pas pu être activées. Réessayez.",
      },
      settings: {
        title: "Aide à l'inscription",
        lead: "La visio proposée aux artisans et le moment où une inscription est dite bloquée. Les horaires sont ceux de l'accueil.",
        meet: "Lien Google Meet de l'équipe",
        meetHint: "Sans lien, les artisans ne peuvent demander qu'un appel.",
        stalled: "Bloqué après combien de jours sans rien faire ?",
        save: "Enregistrer",
        saved: "Réglage enregistré.",
        meetInvalid: "Collez un lien qui commence par https://meet.google.com/",
        stalledInvalid: "Entre 1 et 30 jours.",
      },
    },
    // Pilotes de la secrétaire (F-278, ADR 0474) : compteurs seulement, aucune donnée d'appelant.
    secretary: {
      title: "Secrétaire",
      intro: "Les artisans qui ont une ligne de secrétaire : branchement et appels, en chiffres.",
      unavailable: "Le suivi de la secrétaire est momentanément indisponible.",
      empty: "Aucun artisan n'a encore de ligne de secrétaire.",
      summary: {
        pilots: "Artisans",
        pilotsHint: (n: number) => `${n} ligne${n > 1 ? "s" : ""} branchée${n > 1 ? "s" : ""}`,
        calls: "Appels sur 30 jours",
        callsHint: (n: number) => `dont ${n} ces 7 derniers jours`,
        transfers: "Transferts d'urgence aboutis",
        transfersHint: (n: number) => `${n} sans réponse sur 30 jours`,
        sms: "SMS envoyés ce mois-ci",
        smsHint: (n: number) => `${n} en échec`,
      },
      table: {
        company: "Entreprise",
        line: "Ligne",
        calls: "Appels (7 j / 30 j)",
        outcomes: "Issues sur 30 jours",
        transfers: "Transferts (30 j)",
        sms: "SMS du mois",
        spam: "Démarchages (30 j)",
        minutes: "Minutes du mois",
      },
      noName: "Sans nom",
      line: {
        connected: "Branchée",
        notConnected: "Non branchée",
        paused: "En pause",
        modes: { sans_reponse: "Renvoi sans réponse", toujours: "Renvoi permanent" },
        verified: (date: string) => `Vérifiée le ${date}`,
        notVerified: "Jamais vérifiée",
      },
      outcomes: {
        urgent: "urgence",
        rendez_vous: "rendez-vous",
        message: "message",
        demarchage: "démarchage",
        sans_suite: "sans suite",
      },
      none: "Aucun appel",
      ratio: (ok: number, failed: number) => `${ok} / ${failed}`,
      ratioHint: { transfers: "aboutis / sans réponse", sms: "envoyés / en échec" },
      minutes: (value: string) => `${value} min`,
    },
    // Rubriques à onglets (ADR 0283) : en-tête commun, onglets en pilule.
    tabs: {
      overview: { summary: "À traiter et chiffres", activity: "Toute l'activité" },
      compliance: {
        title: "Conformité",
        intro:
          "Les artisans déjà validés doivent le rester : documents renouvelés, échéances à venir et contrôle aléatoire du mois.",
        renewals: "Renouvellements",
        expiring: "Échéances",
        spotChecks: "Contrôles du mois",
        figuresLabel: "Conformité des artisans validés",
        renewalsLabel: "Renouvellements à vérifier",
        renewalsHint: "documents déposés par les artisans",
        expiringHint: (expired: number) =>
          expired === 0
            ? "dans les 30 jours"
            : `dans les 30 jours, dont ${expired} expiré${expired > 1 ? "s" : ""}`,
        spotChecksLabel: "Contrôles restants",
        spotChecksHint: (total: number) =>
          total === 0 ? "tirage du mois pas encore lancé" : `sur ${total} tirés au sort ce mois-ci`,
      },
      contributors: {
        title: "Apporteurs",
        intro:
          "Ceux qui font venir des artisans et des clients à MENAO : commerciaux de terrain, partenaires et artisans qui parrainent un confrère.",
        commercials: "Commerciaux",
        candidates: "Candidats",
        partners: "Partenaires",
        referrals: "Parrainages",
      },
      subscriptions: {
        subscriptions: "Abonnements",
        topUps: "Recharges de minutes",
        menaoInvoices: "Factures de MENAO",
      },
      technical: {
        title: "Suivi technique",
        ai: "IA",
        webhooks: "Notifications Stripe et DocuSeal",
        einvoices: "Factures électroniques",
      },
    },
    // Réglages et équipe MENAO (F-133, ADR 0284).
    settingsPage: {
      title: "Réglages",
      intro:
        "Les réglages de toute la plateforme et l'équipe MENAO. Chaque modification est inscrite au journal d'audit.",
      tabs: { settings: "Réglages", team: "Équipe MENAO" },
      onThisPage: "Sur cette page",
      sections: {
        plateforme: "Plateforme",
        demandes: "Demandes",
        accueil: "Accueil du support",
        partenaires: "Programme Partenaires",
        commerciaux: "Primes des commerciaux",
        lancement: "Lancement : réglages des chiffres",
        essai: "Codes d'essai",
      },
      menu: {
        plateforme: "Plateforme",
        demandes: "Demandes",
        accueil: "Accueil du support",
        partenaires: "Partenaires",
        commerciaux: "Commerciaux",
        lancement: "Lancement",
        essai: "Codes d'essai",
      },
      // Codes d'essai de l'inscription artisan (lot 82, ADR 0392).
      testCodes: {
        lead: "Pour tester l'inscription artisan sans vrais documents : le compte créé avec un code est un compte d'essai, rempli de données fictives, validé automatiquement à l'envoi, jamais visible des clients et hors chiffres de lancement. Paiements en mode test seulement.",
        code: "Nom du code",
        codeHint: "Lettres, chiffres et tirets. C'est ce qu'on tape dans « J'ai un code ».",
        days: "Valable (jours)",
        uses: "Utilisations",
        create: "Créer le code",
        created: "Code créé.",
        errors: {
          invalid:
            "Vérifiez le code (3 à 32 caractères), la durée (1 à 90 jours) et les utilisations (1 à 500).",
          taken: "Ce code est déjà utilisé.",
          generic: "Action impossible pour le moment. Réessayez.",
        },
        head: {
          code: "Code",
          by: "Créé par",
          used: "Utilisé",
          validity: "Validité",
          state: "État",
        },
        usedCount: (uses: number, max: number) => `${uses} sur ${max}`,
        until: (date: string) => `jusqu'au ${date}`,
        expiredOn: (date: string) => `expiré le ${date}`,
        states: { actif: "Actif", epuise: "Épuisé", expire: "Expiré", desactive: "Désactivé" },
        disable: "Désactiver",
        disableLabel: (code: string) => `Désactiver le code ${code}`,
        none: "Aucun code d'essai pour l'instant.",
        accountsTitle: "Comptes d'essai",
        accountsLead:
          "Les comptes créés avec un code. « Supprimer » efface le compte, sa fiche et ses documents d'exemple.",
        noAccounts: "Aucun compte d'essai.",
        badge: "ESSAI",
        accountStatus: {
          brouillon: "Inscription en cours",
          en_verification: "En vérification",
          valide: "Validé automatiquement",
          refuse: "Refusé",
          suspendu: "Suspendu",
          radie: "Radié",
        } as Record<string, string>,
        delete: "Supprimer",
        deleteLabel: (name: string) => `Supprimer le compte d'essai ${name}`,
        deleteConfirm:
          "Supprimer ce compte d'essai ? Le compte, sa fiche et ses documents d'exemple seront effacés.",
      },
      platformLead: "Décisions [À VALIDER] réglables par un admin.",
      changed: (date: string, who: string) => `Modifié le ${date} par ${who}`,
      changedNoName: (date: string) => `Modifié le ${date}`,
      never: "Jamais modifié",
      someone: "un membre de l'équipe",
      edit: "Modifier dans Réglages",
      saved: "Réglages enregistrés.",
      summaries: {
        leads: (n: number) => `${n} demande${n > 1 ? "s" : ""} par mois`,
        commercials: (validation: string, subscriptions: [string, string, string], days: number) =>
          `${validation} à la validation · ${subscriptions.join(" / ")} à l'abonnement · après ${days} jours`,
        partners: (request: string, subscriber: string, days: number) =>
          `${request} par demande qualifiée · ${subscriber} par abonné · après ${days} jours`,
        notSet: "montants non fixés",
        launch: (from: string, to: string) => `Recrutement du ${from} au ${to}`,
        launchDefault: "Les 12 dernières semaines (aucune période réglée)",
        ratings: (on: boolean) =>
          on ? "Notes des clients visibles : activé" : "Notes des clients visibles : désactivé",
        holidaysClosed: "fermé les jours fériés",
      },
      team: {
        figuresLabel: "Équipe MENAO",
        members: "Membres",
        membersHint: (admins: number, support: number, verification: number) =>
          `${admins} admin${admins > 1 ? "s" : ""}, ${support} support, ${verification} vérification`,
        mfa: "Double authentification",
        mfaValue: (on: number, total: number) => `${on} sur ${total}`,
        mfaHint: (missing: number) =>
          missing === 0
            ? "activée par tous"
            : `${missing} membre${missing > 1 ? "s ne l'ont" : " ne l'a"} pas encore activée`,
        pending: "Invitations en attente",
        pendingHint: (n: number) => (n === 0 ? "aucune" : "pas encore de première connexion"),
        listLabel: "Membres de l'équipe",
        columns: {
          member: "Membre",
          access: "Accès",
          mfa: "Double auth.",
          lastSeen: "Dernière connexion",
        },
        mfaOn: "Activée",
        mfaOff: "À activer",
        you: "Vous",
        neverSeen: (date: string) => `invité le ${date}`,
        actions: (name: string) => `Actions pour ${name}`,
        changeAccess: "Changer l'accès",
        makeRole: {
          admin: "Passer en Admin",
          support: "Passer en Support",
          verification: "Passer en Vérification",
        },
        remove: "Retirer l'accès",
        removeConfirm: (name: string) =>
          `Retirer l'accès ${deMot(name)} ? Sa connexion sera bloquée et ses sessions fermées. Son nom reste dans le journal et sur les tickets traités.`,
        removeYes: "Oui, retirer l'accès",
        roleChanged: "Accès modifié. Le changement s'applique à sa prochaine connexion.",
        removed: "Accès retiré.",
        rolesTitle: "Ce que voit chaque accès",
        roles: {
          admin:
            "Tout le back-office, dont la validation des dossiers, l'argent, le lancement et les réglages.",
          support:
            "La boîte de réception (tickets, modération, litiges), et la consultation des demandes, chantiers, comptes et fiches artisans, sans les modifier.",
          verification:
            "Les dossiers artisans et la conformité : documents, décisions, renouvellements et contrôles.",
        },
        empty: "Aucun membre.",
      },
    },
    // Objectif de demandes par artisan (F-131, ADR 0282).
    // Demandes du mois face à la limite de la formule (F-139, ADR 0290).
    planLimit: (plan: string, received: number, limit: number) =>
      `Formule ${plan} : ${received} / ${limit} demandes`,
    // Mode démonstration de l'administration (ADR 0423).
    demo: {
      toggle: "Démonstration",
      enter: "Montrer l'administration avec des données fictives",
      leave: "Quitter la démonstration",
      bannerTitle: "Mode démonstration.",
      banner: "Toutes les données affichées sont fictives. Rien n'est enregistré.",
      blocked: "Mode démonstration : cette action n'a pas été enregistrée.",
      noAi: "Mode démonstration : le test de vente appelle l'IA, il n'est pas lancé ici.",
    },
    // Fiche à côté de sa liste, sur un grand écran (ADR 0422).
    split: {
      label: (list: string) => `Liste : ${list}`,
      all: "Toute la liste",
      empty: "Aucune ligne dans cette liste.",
    },
    // Tour de contrôle des demandes (F-221, ADR 0420).
    tower: {
      title: "Tour de contrôle",
      // Onglet « Artisans » : demandes reçues par chaque artisan (ADR 0423).
      artisans: {
        distributionTitle: "Combien de demandes chaque artisan a-t-il reçues ?",
        distributionLead: (n: number) =>
          n === 0
            ? "Aucun artisan suivi ce mois-ci."
            : `Les ${n} artisan${n > 1 ? "s" : ""} suivi${n > 1 ? "s" : ""} ce mois-ci, rangés par nombre de demandes reçues.`,
        bucket: (n: number) =>
          n === 0
            ? "aucune demande"
            : n === 1
              ? "1 demande"
              : n === 4
                ? "4 et plus"
                : `${n} demandes`,
        share: (percent: number) => `${percent} % des artisans`,
        title: "Artisan par artisan",
        lead: "Le moins servi en premier. Demandes des particuliers via MENAO, hors demandes directes.",
        filtersLabel: "Situation des artisans",
        filters: {
          tous: "Tous",
          retard: "En retard",
          heure: "À l'heure",
          atteint: "Objectif atteint",
          injoignable: "Ne peuvent pas recevoir",
        },
        columns: {
          artisan: "Artisan",
          cell: "Métier et secteur",
          received: "Reçues ce mois-ci",
          recent: "Sur 30 jours",
          last: "Dernière demande",
          trial: "Essai",
          state: "Situation",
        },
        states: {
          retard: "En retard",
          heure: "À l'heure",
          atteint: "Objectif atteint",
          injoignable: "Ne peut pas recevoir",
          hors_suivi: "Hors suivi",
        },
        never: "aucune",
        trialUntil: (date: string) => `jusqu'au ${date}`,
        subscribed: "abonné",
        empty: "Aucun artisan dans cette situation.",
      },
      // Résumé sur la vue d'ensemble (ADR 0422).
      summary: {
        onTime: "Artisans à l'heure",
        cellsLate: "Cases en retard",
        advised: "Budget conseillé",
        todo: "À faire aujourd'hui",
        open: "Ouvrir la tour de contrôle",
      },
      intro:
        "Chaque artisan en essai doit recevoir son objectif de demandes. La tour montre, métier par métier et secteur par secteur, qui est en retard et quelle publicité relancer.",
      unavailable: "La tour de contrôle n'est pas disponible pour le moment.",
      monthsLabel: "Mois",
      current: "Ce mois-ci",
      closedNote: "Mois terminé : chiffres définitifs, sans budget conseillé.",
      priorityOn: "Priorité au moins servi : active",
      priorityOff: "Priorité au moins servi : coupée",
      euros: (cents: number) =>
        new Intl.NumberFormat("fr-FR", {
          style: "currency",
          currency: "EUR",
          minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
          maximumFractionDigits: 2,
        }).format(cents / 100),
      count: (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 }),
      /** Montant arrondi à l'euro (chiffres clés). */
      eurosRound: (cents: number) =>
        new Intl.NumberFormat("fr-FR", {
          style: "currency",
          currency: "EUR",
          maximumFractionDigits: 0,
        }).format(Math.round(cents / 100)),
      perDayShort: (amount: string) => `${amount}/j`,
      perDayUnit: "par jour",
      tabs: {
        label: "Vues de la tour de contrôle",
        cells: "Cases",
        artisans: "Artisans",
        campaigns: "Campagnes",
        settings: "Réglages",
        size: "Taille",
      },
      // Taille des demandes (F-334, ADR 0517) : estimation comparée aux devis réels.
      size: {
        title: "Taille des demandes",
        unavailable: "Les chiffres de taille ne sont pas disponibles pour le moment.",
        kpisLabel: "Taille des demandes en chiffres",
        rate: (percent: number) => `${percent}\u00a0%`,
        none: "—",
        inRange: "demandes dans la bonne taille (devis réels)",
        grave: (n: number) =>
          n > 1
            ? "erreurs graves (gros chantier vu comme bricole)"
            : "erreur grave (gros chantier vu comme bricole)",
        refused: (small: number, big: number) => `${small} · ${big}`,
        refusedHint: (days: number) => `refus « trop petit » · « trop gros » sur ${days} jours`,
        noMatch: "demandes sans artisan à leur taille",
        columns: {
          trade: "Métier",
          workType: "Type de travaux",
          size: "Taille",
          scale: "Barème",
          inRange: "Bonne taille",
          refused: "Refus taille",
        },
        scale: (low: string, high: string) => `${low} – ${high}`,
        empty: "Aucune demande estimée sur la période.",
        todo: "À traiter",
        todoCount: (n: number) => `${n} demande${n > 1 ? "s" : ""}`,
        todoText: (n: number) =>
          n > 1
            ? "n'ont trouvé aucun artisan à leur taille dans leur zone : "
            : "n'a trouvé aucun artisan à sa taille dans sa zone : ",
        todoItem: (commune: string, size: string) => `${commune} (${size})`,
        todoNone: "Toutes les demandes ont trouvé un artisan à leur taille.",
        unknownPlace: "Commune inconnue",
        unknownSize: "taille inconnue",
      },
      done: {
        campagne: "Campagne enregistrée.",
        depenses: "Dépenses enregistrées.",
        reglages: "Réglages enregistrés.",
        releve: "Dépenses relevées chez Meta.",
        rattachement:
          "Campagne enregistrée, sans son rattachement à Meta : vérifiez l'identifiant ci-dessous.",
      } as Record<string, string>,
      kpis: {
        label: "Chiffres du mois",
        onTime: "Artisans à l'heure",
        ratio: (a: string, b: string) => `${a} sur ${b}`,
        onTimeHint: (late: number, unreachable: number) =>
          `${late === 0 ? "Aucun en retard" : late === 1 ? "1 en retard" : `${late} en retard`}${
            unreachable > 0
              ? ` · ${unreachable} ${unreachable === 1 ? "ne peut pas recevoir" : "ne peuvent pas recevoir"}`
              : ""
          }`,
        received: "Demandes reçues",
        receivedHint: (due: string, closed: boolean) =>
          closed ? `objectif du mois : ${due}` : `attendues à ce jour · objectif du mois : ${due}`,
        budget: "Budget publicitaire",
        budgetHint: (cap: string, advised: string, current: string) =>
          `sur ${cap} de plafond · conseillé : ${advised} par jour, en cours : ${current}`,
        budgetHintClosed: (cap: string) => `dépensés sur ${cap} de plafond`,
        cost: "Coût d'une demande",
        none: "—",
        costHint: (reference: string, attributed: number) =>
          `référence : ${reference} · ${
            attributed === 0
              ? "aucune demande par la publicité"
              : attributed === 1
                ? "1 demande par la publicité"
                : `${attributed} demandes par la publicité`
          }`,
      },
      actions: {
        title: "À faire aujourd'hui",
        none: "Rien à faire : chaque case en retard a une campagne au bon budget.",
        open: "Ouvrir la case",
        more: (n: number) => (n === 1 ? "et 1 autre action" : `et ${n} autres actions`),
        behind: (n: string) => `${n} en retard`,
        couper: (name: string, cost: string) =>
          `Couper « ${name} » : ${cost} la demande, c'est trop cher.`,
        creer: (to: string) => `Créer une campagne à ${to} par jour.`,
        activer: (to: string) => `Relancer une campagne à ${to} par jour.`,
        monter: (from: string, to: string) => `Monter le budget ${deMot(from)} à ${to} par jour.`,
        baisser: (from: string, to: string) => `Baisser le budget ${deMot(from)} à ${to} par jour.`,
        saisir: (name: string) => `Saisir la dépense d'hier de « ${name} ».`,
        pause: "Mettre la publicité en pause : les artisans sont servis.",
      },
      statuses: {
        critique: "Critique",
        en_retard: "En retard",
        a_l_heure: "À l'heure",
        atteint: "Objectif atteint",
        vide: "Aucun artisan",
      },
      grid: {
        title: "Les cases : un métier dans un secteur",
        lead: "Demandes reçues sur demandes attendues à ce jour. Ouvrez une case pour voir ses artisans et ses campagnes.",
        legend: "Légende",
        tradeHeader: "Métier",
        otherSector: "Autres",
        ratio: (received: string, expected: string) => `${received} / ${expected}`,
        // Case sans artisan suivi : aucune demande attendue (F-267).
        noTarget: "—",
        noCampaign: "Sans campagne",
        cellLabel: (c: {
          trade: string;
          sector: string;
          status: string;
          received: string;
          expected: string;
          artisans: number;
        }) =>
          `${c.trade}, ${c.sector} : ${c.status}, ${c.received} reçues sur ${c.expected} attendues, ${
            c.artisans === 1 ? "1 artisan suivi" : `${c.artisans} artisans suivis`
          }`,
        emptyLabel: (trade: string, sector: string) => `${trade}, ${sector} : aucun artisan`,
      },
      cell: {
        label: "Case choisie",
        none: "Ouvrez une case de la grille pour voir ses artisans et ses campagnes.",
        stats: {
          tracked: "Artisans suivis",
          received: "Reçues / attendues",
          requests: "Demandes déposées",
          capacity: "Artisans nourris",
        },
        capacityHint:
          "Nombre d'artisans que les demandes déposées ce mois-ci dans la case peuvent servir, au rythme actuel.",
        // Flotte cible et présence par secteur (ADR 0425).
        fleet: (present: string, target: number) => `Flotte : ${present} sur ${target} visés.`,
        fleetHint:
          "Un artisan qui couvre plusieurs secteurs ou plusieurs métiers compte pour une part dans chacun.",
        sectors: (names: string[]) => `Présent sur : ${names.join(", ")}`,
        unreachable: (n: number) =>
          n === 1
            ? "1 artisan ne peut pas recevoir (pause, absence ou fiche invisible)."
            : `${n} artisans ne peuvent pas recevoir (pause, absence ou fiche invisible).`,
        budgetTitle: "Budget conseillé",
        budgetNone: "Rien à acheter : les artisans de la case sont servis.",
        budgetEmpty: "Aucun artisan suivi dans cette case : rien à acheter.",
        budgetClosed: "Mois terminé : aucun budget conseillé.",
        budgetCapped: (cap: string) =>
          `Le plafond ${deMot(cap)} par artisan et par mois est atteint : plus rien à dépenser ici.`,
        budgetText: (b: { remaining: string; toBuy: string; cost: string; days: number }) =>
          `Il manque ${b.remaining} demande${b.remaining === "1" ? "" : "s"} d'ici la fin du mois, soit ${b.toBuy} à acheter à ${b.cost} l'une, sur ${b.days} jour${b.days > 1 ? "s" : ""}.`,
        capped: (cap: string) => `Limité par le plafond ${deMot(cap)} par artisan et par mois.`,
        currentBudget: (amount: string) => `En cours : ${amount} par jour`,
        costObserved: (cost: string) => `Coût mesuré dans cette case : ${cost} la demande.`,
        costReference: (cost: string) => `Coût de référence : ${cost} la demande.`,
        campaignsTitle: "Campagnes",
        noCampaigns: "Aucune campagne pour cette case.",
        newCampaign: "Nouvelle campagne",
        artisansTitle: "Artisans, le moins servi en premier",
        noArtisans: "Aucun artisan dans cette case.",
        passing: (n: number) =>
          n === 1 ? "et 1 artisan de passage" : `et ${n} artisans de passage`,
        passingHint:
          "Ils couvrent ce secteur depuis un autre, pour moins du quart de leur présence. Ils comptent dans les chiffres de la case pour leur part.",
        progress: (received: number, target: number) => `${received} sur ${target}`,
        expected: (n: number) => `attendu à ce jour : ${n}`,
        trial: "En essai",
        trialEnd: (date: string) => `essai jusqu'au ${date}`,
        paused: "En pause",
        absent: "Absent",
        hidden: "Fiche invisible",
        untracked: "Hors suivi",
        direct: (n: number) => (n === 1 ? "+ 1 directe" : `+ ${n} directes`),
        last: (date: string) => `dernière demande le ${date}`,
        never: "aucune demande reçue",
        otherTrade: (n: number) =>
          n === 1 ? "dont 1 par un autre métier" : `dont ${n} par un autre métier`,
      },
      campaigns: {
        title: "Campagnes",
        lead: "Chaque campagne appartient à une case. Son lien porte un code : les demandes arrivées par ce lien lui sont attribuées, ce qui donne son coût réel par demande.",
        empty: "Aucune campagne pour le moment.",
        statuses: {
          brouillon: "Brouillon",
          active: "Active",
          en_pause: "En pause",
          terminee: "Terminée",
        },
        short: {
          budget: "Par jour",
          spend: "Dépensé",
          requests: "Demandes",
          cost: "Coût unitaire",
        },
        editLabel: (name: string) => `Modifier la campagne ${name}`,
        copy: "Copier le lien",
        copied: "Lien copié",
        platform: "Ouvrir chez la régie",
        projects: (n: number) =>
          n === 0
            ? "aucun projet arrivé par le lien"
            : n === 1
              ? "1 projet arrivé par le lien"
              : `${n} projets arrivés par le lien`,
        newTitle: "Nouvelle campagne",
        newLead:
          "Créez d'abord la campagne ici, puis collez son lien dans l'annonce chez Google ou Meta.",
        editTitle: (name: string) => `Modifier « ${name} »`,
        cancel: "Annuler",
        fields: {
          name: "Nom de la campagne",
          nameHint: "Par exemple : Plombier Antibes, recherche Google.",
          code: "Code du lien",
          codeHint:
            "3 à 32 caractères : minuscules, chiffres et tirets. Définitif une fois la campagne créée.",
          channel: "Canal",
          trade: "Métier",
          sector: "Secteur",
          budget: "Budget par jour, en euros",
          status: "Statut",
          link: "Adresse de la campagne chez la régie",
          linkHint: "Facultatif. Pour l'ouvrir d'un clic depuis la tour.",
          externalId: "Identifiant de la campagne chez Meta",
          externalIdHint:
            "Facultatif, campagnes Meta seulement. Laissez vide : la campagne est reliée toute seule dès que son nom chez Meta contient le code du lien.",
          notes: "Notes",
        },
        auto: "Relevée chez Meta",
        linked: "Reliée à Meta",
        save: "Enregistrer la campagne",
        saving: "Enregistrement…",
      },
      spend: {
        title: "Dépenses d'un jour",
        lead: "Montant dépensé par chaque campagne ce jour-là, en euros, relevé chez la régie. Un champ laissé vide n'est pas modifié.",
        day: "Jour",
        amount: (name: string) => `Dépense de « ${name} », en euros`,
        entered: (amount: string) => `déjà saisi : ${amount}`,
        save: "Enregistrer les dépenses",
        none: "Aucune campagne active ou en pause.",
        allAuto: "Rien à saisir : les dépenses de ces campagnes sont relevées chez Meta.",
      },
      sync: {
        title: "Relevé Meta",
        lead: "La dépense et les clics de chaque campagne Meta sont relevés toutes les trois heures, sur les sept derniers jours. Lecture seule : rien n'est modifié chez Meta.",
        statuses: {
          ok: "Branché",
          erreur: "En échec",
          non_configure: "Pas encore branché",
        },
        at: (iso: string) =>
          new Intl.DateTimeFormat("fr-FR", {
            day: "numeric",
            month: "long",
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "Europe/Paris",
          }).format(new Date(iso)),
        last: (when: string) => `Dernier relevé : ${when}.`,
        lastOk: (when: string) => `Dernier relevé réussi : ${when}.`,
        never: "Aucun relevé réussi pour le moment.",
        counts: (campaigns: number, days: number) =>
          `${campaigns === 0 ? "Aucune campagne reliée" : campaigns === 1 ? "1 campagne reliée" : `${campaigns} campagnes reliées`} · ${
            days === 0
              ? "aucune dépense sur 7 jours"
              : days === 1
                ? "1 jour de dépense enregistré"
                : `${days} jours de dépense enregistrés`
          }`,
        notConfigured:
          "Il manque le jeton de lecture ou le numéro du compte publicitaire dans les secrets de Supabase (META_ADS_TOKEN et META_AD_ACCOUNT_ID).",
        notStarted:
          "Le premier relevé part dès qu'une campagne Meta existe ici, ou tout de suite avec le bouton.",
        failures: {
          jeton:
            "Meta refuse le jeton de lecture : il est invalide ou a expiré. Créez-en un nouveau dans Meta Business et remplacez le secret META_ADS_TOKEN.",
          permission:
            "Le jeton n'a pas le droit de lire ce compte publicitaire. Donnez à l'utilisateur système l'accès au compte et la permission « ads_read ».",
          compte:
            "Compte publicitaire introuvable. Vérifiez le numéro dans le secret META_AD_ACCOUNT_ID.",
          limite: "Meta limite les lectures pour le moment. Le prochain relevé réessaiera.",
          devise: "Le compte publicitaire n'est pas en euros : rien n'a été enregistré.",
          indisponible: "Meta n'a pas répondu. Le prochain relevé réessaiera.",
        },
        code: (code: string) => `Code : ${code}`,
        unlinkedTitle: (n: number) =>
          n === 1
            ? "1 campagne de Meta sans campagne ici"
            : `${n} campagnes de Meta sans campagne ici`,
        unlinkedHint:
          "Pour la relier : écrivez le code du lien dans son nom chez Meta, ou collez son identifiant dans la campagne ci-contre.",
        unnamed: "Campagne sans nom",
        run: "Relever maintenant",
        running: "Relevé en cours…",
        errors: {
          rateLimited: "Trop de relevés demandés en une heure. Réessayez plus tard.",
          unavailable: "Le relevé n'a pas pu être lancé. Réessayez.",
        },
      },
      settings: {
        title: "Réglages de la tour",
        lead: "Ces réglages s'appliquent à toutes les cases.",
        priority: "Donner la priorité à l'artisan le moins servi",
        priorityHint:
          "Dans les résultats d'un particulier, un artisan en essai sous son objectif passe devant, celui qui a le moins reçu en premier. Cette règle est décrite sur la page « Critères de classement ».",
        // TODO(legal) : règle décrite sur la page « Critères de classement », à faire valider.
        local: "Artisans locaux d'abord : rayon, en kilomètres",
        localHint:
          "À disponibilité égale, un artisan installé à moins de cette distance du chantier, ou qui a choisi sa commune, passe avant ceux qui viennent de plus loin. 0 coupe la règle.",
        cap: "Plafond mensuel par artisan, en euros",
        capHint:
          "Le budget conseillé d'une case ne dépasse jamais ce plafond multiplié par ses artisans.",
        cost: "Coût de référence d'une demande, en euros",
        costHint:
          "Utilisé tant qu'une case n'a pas au moins 5 demandes arrivées par ses campagnes.",
        target: (n: number) =>
          `Objectif par défaut : ${n} demande${n > 1 ? "s" : ""} par mois et par artisan.`,
        targetLink: "Modifier l'objectif dans les réglages",
        save: "Enregistrer les réglages",
      },
      curve: {
        title: "Rythme du mois",
        lead: "Mises en relation reçues par les artisans, cumulées, face au rythme attendu. En bas, la dépense publicitaire de chaque jour.",
        received: "Reçues",
        expected: "Attendues",
        spend: "Dépense du jour",
        aria: "Courbe du mois : mises en relation reçues, cumulées, face au rythme attendu, et dépense publicitaire par jour.",
        empty: "Aucune demande ce mois-ci pour le moment.",
      },
      errors: {
        generic: "L'enregistrement a échoué. Réessayez.",
        name: "Indiquez le nom de la campagne (80 caractères au plus).",
        code: "Code invalide : 3 à 32 caractères, minuscules, chiffres et tirets.",
        channel: "Choisissez le canal.",
        trade: "Choisissez le métier.",
        sector: "Choisissez le secteur.",
        budget: "Indiquez un budget par jour entre 0 et 5 000 €.",
        status: "Choisissez le statut.",
        link: "L'adresse doit commencer par https://.",
        externalId: "Identifiant Meta invalide : des chiffres seulement.",
        externalChannel: "Le relevé automatique ne concerne que les campagnes du canal Meta.",
        notes: "Notes : 1 000 caractères au plus.",
        day: "Indiquez un jour passé ou aujourd'hui.",
        amount: "Montant invalide : un nombre en euros, par exemple 12,50.",
        noAmount: "Saisissez au moins une dépense.",
        cap: "Plafond : entre 1 et 1 000 €.",
        cost: "Coût de référence : entre 1 et 500 €.",
        radius: "Rayon : un nombre entier entre 0 et 100 km.",
      },
    },
    // Ouverture des demandes (lot 117, ADR 0501), dans les Réglages : section Demandes.
    requestsOpening: {
      title: "Ouverture des demandes",
      lead: "Avant cette date, aucune demande ne part, même en contournant l'écran. Le jour J, les personnes inscrites reçoivent un seul e-mail avec leur projet.",
      date: "Date d'ouverture",
      sms: "Code SMS avant le premier envoi d'un particulier",
      smsHint: "Une fois par numéro, portables français seulement.",
      save: "Enregistrer l'ouverture",
      saved: "Réglage enregistré.",
      invalid: "Indiquez une date.",
    },
    leads: {
      title: "Objectifs de demandes",
      intro:
        "Chaque artisan validé doit recevoir un minimum de demandes de devis par mois. Demandes des particuliers via MENAO, hors demandes directes (fiche, carte de visite, nouvelle demande d'un client).",
      monthsLabel: "Mois",
      month: (date: string) => {
        const label = new Intl.DateTimeFormat("fr-FR", {
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        }).format(new Date(`${date}T00:00:00Z`));
        return label.charAt(0).toUpperCase() + label.slice(1);
      },
      monthShort: (date: string) =>
        new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "UTC" })
          .format(new Date(`${date}T00:00:00Z`))
          .replace(".", ""),
      current: "Ce mois-ci",
      summary: {
        followed: "Artisans suivis",
        followedHint: (target: number) =>
          `Objectif par défaut : ${target} demande${target > 1 ? "s" : ""} par mois`,
        reached: "Objectif atteint",
        onTrack: "Dans les temps",
        late: "En retard",
        lateHint: "Sous le rythme attendu à date",
        missed: "Objectif manqué",
        zero: "Aucune demande",
        twoMonths: "2 mois de suite sous l'objectif",
        twoMonthsHint: "Signal d'alerte : l'artisan risque de partir à l'échéance",
        rate: "Taux d'atteinte",
        noSearch: "Sans recherche dans leur zone",
        noSearchHint: "Personne n'a cherché leur métier dans leur zone : il manque des clients",
        requests: "Demandes reçues",
        requestsHint: (direct: number) =>
          `${direct.toLocaleString("fr-FR")} demande${direct > 1 ? "s" : ""} directe${direct > 1 ? "s" : ""} en plus`,
      },
      filtersLabel: "Afficher",
      filters: {
        tous: "Tous",
        alertes: "En alerte",
        en_retard: "En retard",
        manque: "Manqué",
        dans_les_temps: "Dans les temps",
        atteint: "Atteint",
        hors_suivi: "Hors suivi",
      },
      searchLabel: "Rechercher un artisan",
      searchPlaceholder: "Nom de l'entreprise",
      columns: {
        artisan: "Artisan",
        progress: "Demandes / objectif",
        status: "Situation",
        cause: "Cause probable",
        history: "6 derniers mois",
      },
      statuses: {
        manque: "Manqué",
        en_retard: "En retard",
        dans_les_temps: "Dans les temps",
        atteint: "Atteint",
        hors_suivi: "Hors suivi",
      },
      alerts: {
        deux_mois: "2 mois sous l'objectif",
        en_retard: "En retard",
      },
      causes: {
        en_pause: "Profil en pause : il ne reçoit aucune demande.",
        absent: "Absent aujourd'hui (agenda) : il ne reçoit aucune demande.",
        invisible:
          "Profil invisible des particuliers (abonnement, documents ou paiements à régulariser).",
        aucune_recherche:
          "Aucune recherche de son métier dans sa zone ce mois-ci : il manque des clients, pas de la visibilité.",
        peu_choisi: (n: number) =>
          `${n.toLocaleString("fr-FR")} recherche${n > 1 ? "s" : ""} de son métier dans sa zone, mais peu de demandes : voir sa fiche, ses prix et son classement.`,
      },
      progress: (received: number, target: number) =>
        `${received.toLocaleString("fr-FR")} sur ${target.toLocaleString("fr-FR")}`,
      expected: (n: number) => `${n.toLocaleString("fr-FR")} attendue${n > 1 ? "s" : ""} à date`,
      missing: (n: number) => `encore ${n.toLocaleString("fr-FR")} demande${n > 1 ? "s" : ""}`,
      direct: (n: number) => `+ ${n.toLocaleString("fr-FR")} directe${n > 1 ? "s" : ""}`,
      searches: (n: number) =>
        `${n.toLocaleString("fr-FR")} recherche${n > 1 ? "s" : ""} dans sa zone`,
      ownTarget: "objectif propre",
      validatedOn: (date: string) => `validé le ${date}`,
      historyBar: (month: string, received: number, target: number | null) =>
        target === null
          ? `${month} : ${received} demande${received > 1 ? "s" : ""}, hors suivi`
          : `${month} : ${received} demande${received > 1 ? "s" : ""} sur ${target}`,
      empty: "Aucun artisan dans cette sélection.",
      results: (n: number) => `${n.toLocaleString("fr-FR")} artisan${n > 1 ? "s" : ""}`,
      unavailable: "Le suivi des objectifs est momentanément indisponible.",
      settings: {
        title: "Objectif par défaut",
        lead: "Nombre de demandes que chaque artisan validé doit recevoir par mois. Un artisan validé en cours de mois a un objectif au prorata des jours restants. Un objectif propre se règle sur la fiche de l'artisan.",
        label: "Demandes par mois",
        save: "Enregistrer",
        saved: "Objectif enregistré.",
      },
      // Fiche d'un artisan.
      detail: {
        title: "Objectif de demandes",
        thisMonth: "Ce mois-ci",
        ownLabel: "Objectif propre à cet artisan (demandes par mois)",
        ownHint: (target: number) =>
          `Vide : objectif par défaut (${target}). 0 : artisan hors suivi.`,
        save: "Enregistrer",
        seeAll: "Voir tous les artisans",
      },
      errors: {
        invalid: "Indiquez un nombre de demandes entre 0 et 100.",
        generic: "L'objectif n'a pas pu être enregistré. Réessayez.",
      },
    },
    // Carte du marché (ADR 0181).
    market: {
      title: "Marché",
      intro:
        "Les artisans de MENAO sur la carte, la demande des particuliers par commune et l'entonnoir des recherches, pour voir le réseau grandir et où recruter.",
      periodLabel: "Période de la demande",
      periods: { 30: "30 jours", 90: "90 jours", 365: "1 an" },
      figures: {
        valides: "Artisans validés",
        enCours: "Inscriptions en cours",
        recherches: (days: number) => `Recherches (${days} j)`,
        demandes: "Demandes envoyées",
        taux: "Recherches qui aboutissent",
        aRecruter: "Communes et métiers à recruter",
      },
      map: {
        label: "Carte des artisans et de la demande",
        layers: "Afficher",
        artisans: "Artisans",
        zones: "Zones d'intervention",
        demand: "Demande des particuliers",
        trade: "Métier",
        allTrades: "Tous les métiers",
        zoomIn: "Zoomer",
        zoomOut: "Dézoomer",
        recenter: "Recentrer sur tout le réseau",
        grow: "Voir grandir",
        pause: "Pause",
        timeline: "Date affichée sur la carte",
        today: "Aujourd'hui",
        at: (date: string) => `Au ${date}`,
        unnamed: "Artisan sans nom",
        stages: {
          valide: "Validé",
          en_cours: "Inscription en cours",
          suspendu: "Suspendu",
          refuse: "Refusé",
        },
        joined: (date: string) => `Inscrit le ${date}`,
        zoneRadius: (km: number) => `Rayon ${deMot(km)} km`,
        zoneList: (labels: string[]) =>
          labels.length > 3
            ? `${labels.slice(0, 3).join(", ")} +${labels.length - 3}`
            : labels.join(", "),
        zonesNotDrawn: (n: number) =>
          n > 1
            ? `${n} artisans validés ont une zone sans cercle (communes, départements, régions ou France) : survolez leur point pour la lire.`
            : "1 artisan validé a une zone sans cercle (communes, départements, régions ou France) : survolez son point pour la lire.",
        searches: (n: number) => `${n} recherche${n > 1 ? "s" : ""}`,
        results: (n: number) => `${n} jusqu'aux résultats`,
        requests: (n: number) => `${n} demande${n > 1 ? "s" : ""} envoyée${n > 1 ? "s" : ""}`,
        demandTip: (ville: string, searches: number, results: number, requests: number) =>
          `${ville} : ${searches} recherche${searches > 1 ? "s" : ""}, ${results} jusqu'aux résultats, ${requests} demande${requests > 1 ? "s" : ""} envoyée${requests > 1 ? "s" : ""}`,
        noPosition: (n: number) =>
          `${n} artisan${n > 1 ? "s" : ""} sans position (zone pas encore choisie).`,
        credit: "© IGN – Plan IGN",
      },
      funnel: {
        title: "Entonnoir par commune et par métier",
        intro:
          "Recherches lancées, menées jusqu'aux résultats, puis demandes envoyées. « À recruter » : des particuliers cherchent, mais aucun artisan validé du métier ne couvre la commune.",
        commune: "Commune",
        trade: "Métier",
        searches: "Recherches",
        results: "Résultats",
        requests: "Demandes",
        coverage: "Artisans qui couvrent",
        toRecruit: "À recruter",
        covered: (n: number, large: number) =>
          large === 0
            ? `${n}`
            : large === n
              ? `${n} (région ou France)`
              : `${n} (dont ${large} région ou France)`,
        unknownTrade: "Métier non déterminé",
        empty: "Aucune recherche sur la période.",
        unplaced: (n: number) => `${n} recherche${n > 1 ? "s" : ""} sans commune.`,
      },
    },
    // Toute l'activité, page par page et par catégorie (ADR 0146).
    activityLog: {
      title: "Toute l'activité",
      intro:
        "Tout ce qui se passe sur MENAO, du plus récent au plus ancien : recherches, demandes, chantiers, dossiers, support, avis et abonnements.",
      filtersLabel: "Filtrer l'activité",
      categories: {
        tout: "Tout",
        recherches: "Recherches",
        demandes: "Demandes",
        chantiers: "Chantiers",
        dossiers: "Artisans",
        support: "Support",
        avis: "Avis",
        abonnements: "Abonnements",
      } as Record<
        | "tout"
        | "recherches"
        | "demandes"
        | "chantiers"
        | "dossiers"
        | "support"
        | "avis"
        | "abonnements",
        string
      >,
      limit: "Les 5 000 derniers événements sont consultables.",
    },
    // Contrôle aléatoire des dossiers (ADR 0121).
    spotChecks: {
      title: "Contrôles aléatoires",
      intro: (rate: number) =>
        `Chaque mois, ${rate}\u00a0% des artisans validés sont tirés au sort pour une nouvelle vérification de leur dossier. En cas de doute sur une assurance, appelez l'assureur.`,
      month: (label: string) => `Contrôles ${deMot(label)}`,
      target: (done: number, total: number, target: number) =>
        `${done} fait${done > 1 ? "s" : ""} sur ${total} tiré${total > 1 ? "s" : ""} (objectif du mois : ${target})`,
      empty:
        "Aucun dossier tiré ce mois-ci pour l'instant. Le tirage a lieu automatiquement le 1er du mois.",
      draw: "Lancer le tirage du mois",
      drawn: (n: number) =>
        n === 0
          ? "L'objectif du mois est déjà atteint : aucun nouveau dossier tiré."
          : n > 1
            ? `${n} dossiers tirés au sort.`
            : "1 dossier tiré au sort.",
      checklist: [
        "Décennale (ou métiers non soumis), RC Pro et attestation URSSAF en vigueur et cohérentes",
        "Entreprise toujours active (SIRET) et dirigeant inchangé",
        "Assurance douteuse : appeler l'assureur pour confirmer le contrat",
      ],
      drawnOn: (date: string) => `Tiré le ${date}`,
      open: (name: string) => `Ouvrir le dossier ${deMot(name)}`,
      pending: "À faire",
      results: { conforme: "Conforme", non_conforme: "Non conforme" } as Record<string, string>,
      checkedBy: (date: string, name: string | null) =>
        name ? `Contrôlé le ${date} par ${name}` : `Contrôlé le ${date}`,
      insurerCalled: "Assureur appelé",
      note: "Note",
      noteHint: "Obligatoire si le dossier n'est pas conforme.",
      markConforme: "Conforme",
      markNonConforme: "Non conforme",
      saved: "Résultat enregistré.",
      error: "Résultat non enregistré : une note est obligatoire pour un contrôle non conforme.",
      previous: "Mois précédents",
      noPrevious: "Aucun contrôle les mois précédents.",
      artisanSection: "Contrôles aléatoires",
      artisanPending: "Ce dossier a été tiré au sort ce mois-ci : contrôle à faire.",
      artisanAction: "Faire le contrôle",
      artisanNone: "Jamais tiré au sort.",
    },
    overview: {
      title: "Vue d'ensemble",
      intro:
        "Tout MENAO en un coup d'œil : ce qui demande votre attention, l'activité du moment et les chiffres clés.",
      // Bandeau de chiffres (refonte « Nette », ADR 0252).
      band: {
        label: "MENAO en chiffres",
        visible: "Artisans visibles",
        visibleShort: "visibles",
        visibleHint: (n: number) => `${n} inscrit${n > 1 ? "s" : ""} sur 30 jours`,
        requests: "Demandes sur 7 jours",
        requestsShort: "demandes 7 j",
        requestsHint: (n: number) => `dont ${n} aujourd'hui`,
        urgent: "Urgent",
        urgentShort: "urgent",
        signed: "Devis signés sur 30 jours",
        signedHint: (amount: string) => `${amount} signés`,
        paying: "Abonnés payants",
        payingHint: (n: number) => `${n} en essai`,
      },
      live: "En direct",
      auto: "Actualisation automatique",
      updatedAt: (time: string) => `mis à jour à ${time}`,
      todo: {
        title: "À traiter maintenant",
        empty: "Rien à traiter : tout est à jour.",
        // File triée par urgence, filtres par pôle (ADR 0133).
        severities: { urgent: "Urgent", important: "Important", a_faire: "À faire" },
        poles: {
          all: "Tout",
          verification: "Artisans",
          support: "Support",
          activite: "Clients et chantiers",
          argent: "Argent",
          technique: "Système",
        },
        filters: "Filtrer par pôle",
        emptyPole: "Rien à traiter dans ce pôle.",
        before: (date: string) => `avant le ${date}`,
        dossiers: (n: number) => (n > 1 ? `${n} dossiers à vérifier` : "1 dossier à vérifier"),
        oldest: (ago: string) => `Le plus ancien a été envoyé ${ago}.`,
        open: (name: string) => `Ouvrir le dossier ${deMot(name)}`,
        dossiersAction: "Voir tous les dossiers",
        spotChecks: (n: number) =>
          n > 1 ? `${n} contrôles aléatoires à faire` : "1 contrôle aléatoire à faire",
        spotChecksHint: "Dossiers tirés au sort ce mois-ci : revérifier les documents en vigueur.",
        spotChecksAction: "Faire les contrôles",
        late: (n: number) => (n > 1 ? `${n} tickets en retard` : "1 ticket en retard"),
        lateHint: "Réponse promise sous 7 jours, délai dépassé.",
        lateAction: "Répondre",
        disputes: (n: number) => (n > 1 ? `${n} litiges ouverts` : "1 litige ouvert"),
        disputesHint: "Chantiers bloqués en attendant la décision de l'équipe.",
        disputesAction: "Traiter les litiges",
        renewals: (n: number) =>
          n > 1 ? `${n} documents renouvelés à vérifier` : "1 document renouvelé à vérifier",
        renewalsHint: "Nouvelles attestations déposées par des artisans validés.",
        insurances: (n: number) =>
          n > 1 ? `${n} assurances expirent sous 7 jours` : "1 assurance expire sous 7 jours",
        insurancesHint:
          "Artisans déjà relancés ; sans renouvellement, leur profil sera suspendu à l'échéance.",
        watchAction: "Voir les échéances",
        renewalsAction: "Vérifier les renouvellements",
        expiring: (n: number) =>
          n > 1
            ? `${n} demandes sans réponse expirent sous 12 h`
            : "1 demande sans réponse expire sous 12 h",
        expiringHint: "Un appel à l'artisan peut éviter qu'un client reste sans réponse.",
        expiringAction: "Voir ces demandes",
        expiresIn: (h: number, m: number) =>
          `expire dans ${h}\u00a0h\u00a0${String(m).padStart(2, "0")}`,
        failed: (n: number) =>
          n > 1 ? `${n} paiements échoués cette semaine` : "1 paiement échoué cette semaine",
        failedHint: "Le client doit relancer le paiement depuis son espace.",
        failedAction: "Voir les paiements échoués",
        unpaid: (n: number) => (n > 1 ? `${n} abonnements impayés` : "1 abonnement impayé"),
        unpaidHint:
          "Stripe relance l'artisan. Sans paiement à la fin des relances, son profil n'est plus visible.",
        unpaidAction: "Voir les impayés",
        // Nouveaux artisans jamais choisis (ADR 0160).
        support: (n: number) =>
          n > 1 ? `${n} nouveaux artisans à accompagner` : "1 nouvel artisan à accompagner",
        supportHint: (requests: number, days: number) =>
          `Au moins ${requests} demandes en ${days} jours sans être choisi : l'appeler pour l'aider (profil, photos, prix, délai d'envoi des devis).`,
        supportAction: "Voir les tickets",
        // Objectif de demandes (ADR 0282).
        leads: (n: number) =>
          n > 1 ? `${n} artisans en manque de demandes` : "1 artisan en manque de demandes",
        leadsHint:
          "En retard sur l'objectif du mois, ou deux mois de suite sous l'objectif : voir la cause probable et agir (zone, fiche, recrutement de clients).",
        leadsAction: "Voir les objectifs",
        // Rythme des conseillers (ADR 0381).
        pace: (n: number) =>
          n > 1 ? `${n} conseillers en retard à revoir` : "1 conseiller en retard à revoir",
        paceHint:
          "Deux semaines de suite sous la moitié de son objectif : proposer un échange et un accompagnement.",
        paceAction: "Voir le rythme",
        webhooks: (n: number) =>
          n > 1
            ? `${n} notifications Stripe ou DocuSeal en échec`
            : "1 notification Stripe ou DocuSeal en échec",
        webhooksHint: "Des paiements, abonnements ou signatures peuvent ne pas être à jour.",
        webhooksAction: "Voir les notifications",
        deletions: (n: number) =>
          n > 1 ? `${n} demandes de suppression de compte` : "1 demande de suppression de compte",
        deletionsHint: (date: string) => `Réponse sous un mois : la plus proche avant le ${date}.`,
        deletionsAction: "Traiter les demandes",
      },
      activity: {
        title: "Activité en direct",
        seeAll: "Voir toute l'activité",
        empty: "Aucune activité pour le moment.",
        recherche: "Nouvelle recherche",
        demande_envoyee: (artisan: string) => `Demande envoyée à ${artisan}`,
        demande_acceptee: (artisan: string) => `${artisan} a accepté une demande`,
        demande_refusee: (artisan: string) => `${artisan} a refusé une demande`,
        demande_expiree: (artisan: string) => `Demande expirée sans réponse ${deMot(artisan)}`,
        demande_annulee: (artisan: string) => `Demande à ${artisan} annulée par le client`,
        chantier: {
          rdv_fixe: "Rendez-vous fixé",
          devis_envoye: "Devis envoyé",
          revision_demandee: "Modification du devis demandée",
          renouvellement_devis: "Nouvelle version du devis",
          devis_refuse: "Devis refusé",
          devis_signe: "Devis signé",
          acompte_paye: "Acompte payé",
          date_confirmee: "Date de démarrage confirmée",
          demarrage: "Travaux démarrés",
          fin_declaree: "Fin des travaux déclarée",
          pv_sans_reserves: "Réception sans réserves",
          pv_avec_reserves: "Réception avec réserves",
          reserves_levees: "Réserves levées",
          solde_paye: "Solde payé",
          demarrage_paye: "Paiement du démarrage reçu",
          chantier_client: "Chantier créé pour un client de l'artisan",
          avenant_envoye: "Avenant envoyé",
          avenant_signe: "Avenant signé",
          avenant_refuse: "Avenant refusé",
          avenant_annule: "Avenant annulé",
          visite_annulee: "Visite annulée",
          litige_ouvert: "Litige ouvert",
          litige_resolu: "Litige clos, chantier repris",
          litige_annule: "Litige clos, chantier annulé",
          annulation: "Chantier annulé",
        },
        dossier_envoye: (company: string) => `Dossier envoyé par ${company}`,
        dossier_decision: {
          valide: (company: string) => `Dossier ${deMot(company)} validé`,
          refuse: (company: string) => `Dossier ${deMot(company)} refusé`,
          complement: (company: string) => `Complément demandé à ${company}`,
        },
        ticket: (type: string) => `Nouveau ticket : ${type}`,
        avis: (artisan: string, score: string) => `Avis publié pour ${artisan} : ${score}`,
        abonnement: (company: string) => `Abonnement souscrit par ${company}`,
        unknownArtisan: "un artisan",
      },
      figures: {
        title: "Chiffres clés",
        intro: "Sur les 30 derniers jours, sauf mention contraire.",
        requests: {
          title: "Demandes",
          today: "Envoyées aujourd'hui",
          week: "Envoyées en 7 jours",
          month: "Envoyées en 30 jours",
          pending: "En attente de réponse",
          responseRate: "Taux de réponse des artisans",
          acceptanceRate: "Taux d'acceptation",
          searches: "Recherches lancées",
          conversion: "Recherches suivies d'une demande",
          drafts: "Recherches non envoyées (7 jours)",
        },
        chantiers: {
          title: "Chantiers (en cours aujourd'hui)",
          stages: {
            demande: "Rendez-vous à faire",
            devis: "Devis en discussion",
            travaux: "Travaux",
            reception: "Réception",
            termine: "Terminés",
            litige: "En litige",
            abandonne: "Abandonnés",
          },
          quotesSent: "Devis envoyés",
          quotesSigned: "Devis signés",
          signedAmount: "Montant des devis signés",
        },
        artisans: {
          title: "Artisans",
          visible: "Visibles des particuliers",
          pending: "Dossiers à vérifier",
          suspended: "Suspendus",
          signups: "Inscriptions",
        },
        // Nouveaux artisans (ADR 0160) : indicateur clé de fidélisation.
        newArtisans: {
          title: "Nouveaux artisans",
          note: (firstDays: number, from: number, to: number) =>
            `Part des artisans validés il y a ${from} à ${to} jours dont un premier devis a été signé sous ${firstDays} jours.`,
          firstChantier: (days: number) => `Premier chantier sous ${days} jours`,
          firstChantierValue: (rate: string, n: number, total: number) =>
            `${rate} (${n} sur ${total})`,
          toSupport: "À accompagner",
          starterMonths: "Mois offerts de démarrage",
        },
        subscriptions: {
          title: "Abonnements des artisans",
          mrr: "Revenu mensuel récurrent (HT)",
          paying: "Abonnements payants",
          trials: "En période d'essai",
          unpaid: "Impayés",
          cancelled: "Résiliations",
          churn: "Taux de désabonnement",
          note: "Seul revenu de MENAO, au tarif des formules, hors remises.",
        },
        payments: {
          title: "Paiements des chantiers",
          paid: "Payé aux artisans",
          count: "Paiements réussis",
          failed: "Paiements échoués (7 jours)",
          note: "Versés directement sur les comptes Stripe des artisans : MENAO n'encaisse rien.",
        },
        support: {
          title: "Avis et support",
          reviews: "Avis publiés",
          average: "Note moyenne des avis",
          open: "Tickets ouverts",
          late: "Tickets en retard",
        },
      },
    },
    people: {
      title: "Comptes",
      intro: "Tous les comptes : particuliers, artisans et équipe MENAO.",
      searchLabel: "Rechercher une personne",
      searchPlaceholder: "Nom, e-mail ou téléphone",
      filtersLabel: "Filtrer par rôle",
      filters: {
        tous: "Tous",
        particuliers: "Particuliers",
        artisans: "Artisans",
        equipe: "Équipe MENAO",
      },
      // Invitation d'un membre de l'équipe : trois accès (F-67, ADR 0210, 0286).
      invite: {
        link: "Inviter un membre de l'équipe",
        title: "Inviter un membre de l'équipe",
        lead: "Il reçoit un e-mail pour choisir son mot de passe (lien valable une heure ; ensuite, « Mot de passe oublié » sur la page de connexion). À sa première visite du back-office, il active la double authentification.",
        fields: {
          firstName: "Prénom",
          lastName: "Nom",
          email: "Adresse e-mail",
          role: "Accès",
          roleHint:
            "Admin : tout le back-office. Support : la boîte de réception, et la consultation des demandes, chantiers, comptes et fiches artisans. Vérification : les dossiers artisans et la conformité.",
        },
        roles: { admin: "Admin", support: "Support", verification: "Vérification" } as Record<
          string,
          string
        >,
        submit: "Envoyer l'invitation",
        invited: (email: string) => `Invitation envoyée à ${email}.`,
        errors: {
          invalid: "Vérifiez le prénom, le nom, l'adresse e-mail et l'accès.",
          email_taken:
            "Un compte existe déjà avec cette adresse. Pour la sécurité, une invitation ne donne jamais l'accès admin à un compte existant : utilisez une autre adresse (par exemple son adresse @menao.fr).",
          forbidden: "Réservé aux administrateurs, avec la double authentification.",
          rate_limited: "Trop d'invitations en peu de temps. Réessayez dans une heure.",
          unavailable:
            "Le service est momentanément indisponible. Réessayez dans quelques minutes.",
        } as Record<string, string>,
      },
      columns: {
        name: "Nom",
        email: "E-mail",
        role: "Rôle",
        created: "Inscription",
        lastSignIn: "Dernière connexion",
      },
      unnamed: "Sans nom",
      never: "Jamais",
      open: (name: string) => `Ouvrir la fiche ${deMot(name)}`,
      back: "Toutes les personnes",
      account: "Compte",
      createdOn: "Inscription",
      lastSignIn: "Dernière connexion",
      emailConfirmed: "E-mail confirmé",
      marketing: "Communications MENAO",
      yes: "Oui",
      no: "Non",
      suspended: "Connexion bloquée",
      artisanFile: "Fiche artisan",
      openArtisanFile: "Ouvrir la fiche artisan",
      requests: "Demandes",
      noRequests: "Aucune demande.",
      chantiers: "Chantiers",
      noChantiers: "Aucun chantier.",
      reviews: "Avis rédigés",
      noReviews: "Aucun avis.",
      reviewOf: (artisan: string, score: string) => `${artisan} : ${score}`,
    },
    accountActions: {
      title: "Actions sur le compte",
      staff: "Les comptes de l'équipe MENAO ne se gèrent pas ici.",
      reset: "Réinitialiser le mot de passe",
      resetHint:
        "La personne reçoit le même e-mail que « Mot de passe oublié » et choisit elle-même son nouveau mot de passe.",
      resetSent: (email: string) => `Lien envoyé à ${email}.`,
      noEmail: "Ce compte n'a pas d'adresse e-mail.",
      export: "Exporter ses données (RGPD)",
      exportHint:
        "Fichier JSON des données du compte, sans les messages privés entre client et artisan. L'export est journalisé.",
      // « Bloquer la connexion » (ADR 0285).
      effect: "il ne peut plus se connecter ; ses sessions sont fermées. Il reçoit le motif.",
      keeps: "sa fiche et ses données restent ; ses clients voient toujours leurs chantiers.",
      reasonLabel: "Motif du blocage (transmis à la personne)",
      reasonHint:
        "La personne ne peut plus se connecter et ses sessions sont fermées (au plus une heure pour une page déjà ouverte). Ses données ne changent pas.",
      artisanHint:
        "Pour un artisan, cela bloque aussi son espace pro et ses chantiers. Pour seulement le retirer des recherches : « Retirer des recherches », onglet Compte de sa fiche artisan.",
      reasonRequired: "Indiquez le motif du blocage.",
      suspend: "Bloquer la connexion",
      suspended: "Connexion bloquée : la personne ne peut plus se connecter.",
      reactivate: "Débloquer la connexion",
      reactivated: "Connexion débloquée.",
    },
    deletion: {
      title: "Demande de suppression du compte",
      received: (date: string) => `Reçue le ${date}.`,
      due: (date: string) => `Réponse attendue avant le ${date} (RGPD, un mois).`,
      steps: [
        "Exporter ses données si la personne les demande.",
        "Bloquer la connexion.",
        "Répondre à la personne depuis la demande (réponse type « Suppression effectuée »).",
        "Effacer le compte ci-dessous, une minute plus tard : la demande est close d'elle-même.",
      ],
      legal:
        "Devis, factures, PV et échanges des chantiers restent chez l'artisan au titre de ses obligations ; les avis publiés restent, sans le nom. Durées de conservation à faire valider par l'avocat.",
      open: "Ouvrir la demande",
      // Effacement depuis le back-office (F-261, ADR 0457).
      erase: {
        title: "Effacer le compte",
        effect: (chantiers: number) =>
          chantiers === 0
            ? "Aucun chantier : ses demandes, ses logements, ses notifications et sa photo sont supprimés ; son nom, son e-mail et son téléphone sont effacés."
            : `${chantiers} chantier${chantiers > 1 ? "s restent" : " reste"} chez l'artisan (devis, factures, PV, échanges) ; le reste est supprimé, son nom, son e-mail et son téléphone sont effacés.`,
        proOnly:
          "L'effacement depuis le back-office concerne les comptes particuliers. Un compte pro se traite avec l'équipe technique.",
        confirm: "Je confirme l'effacement : il est définitif.",
        confirmRequired: "Cochez la case pour confirmer.",
        submit: "Effacer le compte",
        done: "Compte effacé : la demande est close.",
        unavailable: "L'effacement n'a pas abouti. Réessayez dans quelques instants.",
      },
      erasedBadge: "Compte effacé",
      erasedOn: (date: string) =>
        `Compte effacé le ${date}, à la demande de la personne. Les dates de la demande sont conservées comme preuve.`,
    },
    search: {
      title: "Recherche",
      intro: "Une personne, un artisan, un chantier, un devis ou une facture.",
      label: "Rechercher dans le back-office",
      refine: "Affiner la recherche",
      placeholder: "Nom, e-mail, SIRET, n° de devis ou de facture…",
      short: "Lancer la recherche",
      prompt: "Saisissez un nom, un e-mail, un SIRET, un numéro de devis ou de facture.",
      empty: (query: string) => `Aucun résultat pour « ${query} ».`,
      groups: {
        personne: "Personnes",
        artisan: "Artisans",
        chantier: "Chantiers",
        devis: "Devis",
        facture: "Factures",
      } as Record<string, string>,
      artisanStatus: {
        brouillon: "Inscription en cours",
        en_verification: "Dossier en vérification",
        valide: "Validé",
        refuse: "Refusé",
        suspendu: "Suspendu",
        radie: "Radié",
      } as Record<string, string>,
    },
    activity: {
      title: "Activité",
      requests: "Demandes reçues",
      pending: "En attente de réponse",
      accepted: "Acceptées",
      refused: "Refusées",
      expired: "Expirées sans réponse",
      responseRate: "Taux de réponse",
      chantiers: "Chantiers en cours",
      finished: "Chantiers terminés",
      reviews: "Avis publiés",
      average: "Note moyenne",
      seeChantiers: "Voir ses chantiers",
      account: "Voir son compte",
    },
    suspension: {
      // « Retirer des recherches » (ADR 0285) : statut « Suspendu » de l'artisan.
      title: "Retirer des recherches",
      effect:
        "il n'apparaît plus dans les recherches ni sur sa fiche publique, et ne reçoit plus de demandes. Il reçoit le motif par e-mail (statut « Suspendu »).",
      keeps: "il se connecte, termine ses chantiers en cours et garde ses factures.",
      active: "Validé et actif.",
      notApplicable: "La suspension ne concerne que les artisans validés.",
      reasonLabel: "Motif (transmis à l'artisan)",
      reasonRequired: "Indiquez le motif.",
      reasonHint:
        "L'artisan reçoit ce motif par e-mail et peut écrire à l'équipe pour en parler. Ses chantiers en cours ne changent pas.",
      suspend: "Retirer des recherches",
      suspended:
        "Artisan retiré des recherches : il n'apparaît plus et ne reçoit plus de demandes.",
      reactivate: "Le remettre dans les recherches",
      reactivated: "Artisan de nouveau dans les recherches.",
      automatic:
        "Suspension automatique pour assurance expirée : elle sera levée dès qu'un nouveau document sera validé.",
    },
    /** Radiation : exclusion définitive (ADR 0114). */
    radiation: {
      title: "Radiation",
      intro:
        "Exclusion définitive du réseau MENAO (fraude, manquement grave à la charte). Le profil n'apparaît plus jamais ; l'artisan garde l'accès à ses chantiers en cours et à ses factures.",
      reasonLabel: "Motif de la radiation (transmis à l'artisan)",
      reasonRequired: "Indiquez le motif de la radiation.",
      confirm: "Je confirme : la radiation est définitive et ne pourra pas être annulée.",
      confirmRequired: "Cochez la confirmation : la radiation est définitive.",
      submit: "Radier définitivement",
      done: "Artisan radié.",
      radiated: (date: string, reason: string | null) =>
        `Radié le ${date}${reason ? ` : ${reason}` : ""}.`,
    },
    followUp: {
      // Lien croisé vers le compte du client (ADR 0285).
      seeAccount: "Voir son compte",
      search: "Rechercher",
      clear: "Effacer la recherche",
      results: (n: number) =>
        n === 0
          ? "Aucun résultat"
          : n === 1
            ? "1 résultat"
            : `${n.toLocaleString("fr-FR")} résultats`,
      empty: "Aucun résultat pour ces critères.",
      // Tableaux affichés par lots (ADR 0146).
      showMore: (next: number, remaining: number) =>
        `Afficher ${next} de plus (${remaining.toLocaleString("fr-FR")} restant${remaining > 1 ? "s" : ""})`,
      pagination: {
        label: "Pagination",
        previous: "Précédents",
        next: "Suivants",
        page: (n: number, total: number) => `Page ${n} sur ${total}`,
        // Pages sans total (activité, ADR 0146).
        pageOnly: (n: number) => `Page ${n}`,
        newer: "Plus récentes",
        older: "Plus anciennes",
      },
      none: "—",
      name: "Nom",
      email: "E-mail",
      phone: "Téléphone",
      visitor: "Visiteur sans compte",
      tickets: "Tickets",
      noTickets: "Aucun ticket.",
      openTickets: "Ouvrir la boîte de réception",
      requests: {
        title: "Demandes",
        intro: "Toutes les demandes des particuliers, de la recherche jusqu'au rendez-vous.",
        searchLabel: "Rechercher une demande",
        searchPlaceholder: "Client, e-mail, artisan, ville, métier ou mot de la description",
        filtersLabel: "Filtrer les demandes",
        filters: {
          toutes: "Toutes",
          en_attente: "En attente de réponse",
          expirent: "Expirent sous 12 h",
          chantier: "Rendez-vous fixé",
          sans_suite: "Sans suite",
          non_envoyee: "Recherches non envoyées",
        },
        columns: {
          request: "Demande",
          client: "Client",
          artisans: "Artisans",
          stage: "Étape",
          created: "Créée",
        },
        stages: {
          non_envoyee: "Non envoyée",
          en_attente: "En attente de réponse",
          chantier: "Rendez-vous fixé",
          sans_suite: "Sans suite",
        } as Record<string, string>,
        tradeUnknown: "Métier à préciser",
        cityUnknown: "Ville à préciser",
        artisansNone: "Aucun artisan",
        artisansCount: (n: number) => (n > 1 ? `${n} artisans` : "1 artisan"),
        pendingCount: (n: number) => (n > 1 ? `${n} en attente` : "1 en attente"),
        open: (label: string) => `Ouvrir la demande : ${label}`,
        back: "Toutes les demandes",
        createdOn: (date: string) => `Créée le ${date}`,
        ai: (confidence: string) => `Analyse IA : confiance ${confidence}`,
        noAi: "Description non analysée par l'IA",
        description: "Description du client",
        message: "Message joint à la demande",
        criteria: "Critères",
        criteriaLabels: {
          lieu: "Lieu",
          rooms: "Pièces",
          works: "Travaux",
          surface: "Surface",
          address: "Adresse",
          date: "Début souhaité",
          urgency: "Urgence signalée",
        },
        yes: "Oui",
        no: "Non",
        photos: "Photos",
        noPhotos: "Aucune photo.",
        photoAlt: (n: number) => `Photo ${n} du projet`,
        artisans: "Artisans contactés",
        noArtisans: "La recherche n'a pas encore été envoyée à un artisan.",
        requestStatus: {
          envoyee: "En attente de réponse",
          acceptee: "Acceptée",
          refusee: "Refusée",
          expiree: "Expirée sans réponse",
          annulee: "Annulée par le client",
        } as Record<string, string>,
        sentOn: (date: string) => `Envoyée le ${date}`,
        answeredOn: (date: string) => `Réponse le ${date}`,
        cancelledOn: (date: string) => `Annulée le ${date}`,
        refusal: (reason: string) => `Motif : ${reason}`,
        refusalReasons: {
          trop_petit: "trop petit pour lui",
          trop_gros: "trop gros pour lui",
          planning_complet: "planning complet",
          hors_expertise: "hors de son expertise",
          hors_zone: "hors de sa zone",
          autre: "autre",
        } as Record<string, string>,
        openArtisan: (name: string) => `Ouvrir la fiche ${deMot(name)}`,
        openChantier: "Voir le chantier",
        client: "Client",
        chantier: "Chantier",
        noChantier: "Pas encore de rendez-vous.",
      },
      chantiers: {
        title: "Chantiers",
        intro: "Tous les chantiers, du rendez-vous à la clôture.",
        searchLabel: "Rechercher un chantier",
        searchPlaceholder: "Titre, ville, artisan, client ou e-mail",
        filtersLabel: "Filtrer les chantiers par étape",
        all: "Tous",
        columns: {
          chantier: "Chantier",
          artisan: "Artisan",
          client: "Client",
          status: "Étape",
          amounts: "Devis · payé",
          activity: "Dernière activité",
        },
        open: (title: string) => `Ouvrir le chantier : ${title}`,
        back: "Tous les chantiers",
        startOn: (date: string) => `Démarrage le ${date}`,
        // Litige encore ouvert sur le chantier (F-267).
        openDispute: "Litige en cours",
        history: "Historique",
        noHistory: "Aucun événement pour le moment.",
        by: {
          artisan: "artisan",
          particulier: "client",
          admin: "équipe MENAO",
          support: "équipe MENAO",
          systeme: "automatique",
        } as Record<string, string>,
        created: "Demande reçue par l'artisan",
        quotes: "Devis",
        noQuotes: "Aucun devis pour le moment.",
        quoteDraft: "Brouillon",
        quoteLabel: (numero: string | null, version: number) =>
          numero ? `Devis n° ${numero}` : `Devis, version ${version}`,
        quoteStatus: {
          brouillon: "Brouillon",
          envoye: "Envoyé au client",
          signe: "Signé",
          refuse: "Refusé",
          revision_demandee: "Modification demandée",
          renouvellement_devis: "Nouvelle version du devis",
          remplace: "Remplacé par une nouvelle version",
        } as Record<string, string>,
        sentOn: (date: string) => `envoyé le ${date}`,
        signedOn: (date: string) => `signé le ${date}`,
        pdf: (label: string) => `PDF : ${label}`,
        payments: "Paiements",
        noPayments: "Aucun paiement pour le moment.",
        paymentKinds: {
          acompte: "Acompte",
          demarrage: "Démarrage",
          solde: "Solde",
          acompte_avenant: "Acompte avenant",
        } as Record<string, string>,
        paymentStatus: {
          en_attente: "En attente",
          en_cours: "En cours",
          paye: "Payé",
          echoue: "Échoué",
          annule: "Annulé",
        } as Record<string, string>,
        paidOn: (date: string) => `payé le ${date}`,
        paymentsNote:
          "Payés par le client directement sur le compte Stripe de l'artisan : MENAO n'encaisse rien.",
        documents: "Documents",
        noDocuments: "Aucune facture ni PV pour le moment.",
        invoice: (kind: string, numero: string) => `Facture ${kind} n° ${numero}`,
        reception: (numero: string, reserves: boolean) =>
          `PV de réception n° ${numero}${reserves ? " (avec réserves)" : ""}`,
        artisan: "Artisan",
        client: "Client",
        origin: "Demande d'origine",
        openRequest: "Voir la demande",
        privacy:
          "Les messages entre le client et l'artisan restent privés : l'équipe n'y accède que sur un litige ou un signalement.",
      },
    },
    payments: {
      title: "Paiements des chantiers",
      intro:
        "Payés par les clients directement sur le compte Stripe de l'artisan : MENAO n'encaisse rien et suit seulement ces paiements.",
      searchLabel: "Rechercher un paiement",
      searchPlaceholder: "Chantier, artisan, client, e-mail ou n° de devis",
      filtersLabel: "Filtrer les paiements",
      filters: {
        tous: "Tous",
        payes: "Reçus",
        en_cours: "En cours",
        echoues: "Échoués",
        annules: "Annulés",
      } as Record<string, string>,
      summary: {
        paid: "Versé aux artisans (30 jours)",
        paidCount: (n: number) =>
          n === 0 ? "Aucun paiement" : n === 1 ? "1 paiement" : `${n} paiements`,
        paidTotal: "Versé depuis le lancement",
        paidTotalHint: "Acomptes et soldes reçus par les artisans.",
        pending: "En cours",
        pendingHint: (n: number) =>
          n === 0
            ? "Aucun paiement en attente de confirmation."
            : n === 1
              ? "1 paiement commencé, pas encore confirmé."
              : `${n} paiements commencés, pas encore confirmés.`,
        failed: "Échoués (7 jours)",
        failedHint: "Le client relance le paiement depuis son espace.",
      },
      columns: {
        chantier: "Chantier",
        artisan: "Artisan",
        payment: "Paiement",
        amount: "Montant",
        status: "Statut",
      },
      kinds: {
        acompte: "Acompte",
        demarrage: "Démarrage",
        solde: "Solde",
        acompte_avenant: "Acompte avenant",
      } as Record<string, string>,
      statuses: {
        en_attente: "Commencé",
        en_cours: "En cours",
        paye: "Reçu",
        echoue: "Échoué",
        annule: "Annulé",
      } as Record<string, string>,
      paidOn: (date: string) => `payé le ${date}`,
      startedOn: (date: string) => `commencé le ${date}`,
      webhooksAlert: (n: number) =>
        n > 1
          ? `${n} notifications Stripe ou DocuSeal sont en échec : des paiements ou abonnements peuvent ne pas être à jour.`
          : "1 notification Stripe ou DocuSeal est en échec : des paiements ou abonnements peuvent ne pas être à jour.",
      webhooksLink: "Notifications Stripe et DocuSeal",
    },
    /** Programme Partenaires (F-59, ADR 0136). */
    // Base des prospects des commerciaux (F-65, lot 2, ADR 0206).
    prospects: {
      title: "Base de prospects",
      lead: "Les entreprises du bâtiment actives d'un département, depuis l'API publique « Recherche d'entreprises » (registre Sirene), sans celles qui refusent la diffusion de leurs données ni celles qui ont demandé à ne plus être contactées.",
      total: (n: number) => `${n.toLocaleString("fr-FR")} entreprises dans la base`,
      followed: (n: number) => `${n.toLocaleString("fr-FR")} suivies par un commercial`,
      optOuts: (n: number) => `${n.toLocaleString("fr-FR")} à ne plus contacter`,
      lastImport: (date: string) => `Dernière mise à jour : ${date}`,
      never: "Aucun import pour l'instant.",
      byDepartement: "Par département",
      departementLabel: "Département",
      departementHint: "Code du département, par exemple 06.",
      start: "Importer ou mettre à jour",
      stop: "Arrêter",
      running: (code: string, page: number, pages: number) =>
        `Activité ${code} : page ${page} sur ${pages}`,
      progress: (n: number) => `${n.toLocaleString("fr-FR")} établissements enregistrés`,
      done: (n: number) =>
        `Import terminé : ${n.toLocaleString("fr-FR")} établissements enregistrés.`,
      stopped: (n: number) =>
        `Import arrêté : ${n.toLocaleString("fr-FR")} établissements enregistrés.`,
      keepOpen: "Gardez cette page ouverte pendant l'import (quelques minutes).",
      errors: {
        departement: "Code de département invalide.",
        api: "L'API « Recherche d'entreprises » ne répond pas. Réessayez plus tard.",
        save: "L'enregistrement a échoué. Réessayez.",
      },
    },
    // Résultats et primes des commerciaux (F-65, lot 3, ADR 0207).
    commercialResults: {
      columns: {
        signups: "Inscrits",
        validated: "Validés",
        subscribed: "Abonnés",
        followed: "Prospects suivis",
        toPay: "Primes à payer",
      },
      open: (name: string) => `Ouvrir la fiche ${deMot(name)}`,
      export: "Exporter les primes à payer (CSV)",
      settings: {
        title: "Primes des commerciaux",
        lead: "Montants décidés par les associés. Vides : aucune prime n'est calculée. Une prime est vérifiée après le délai (dossier toujours validé, abonnement toujours actif) avant d'être à payer.",
        validation: "Prime par artisan validé (€)",
        // Artisan venu de nos publicités, confié au commercial (F-186, ADR 0385).
        validationPub: "Artisan validé venu de nos publicités (€)",
        validationPubHint:
          "À la place de la prime par artisan validé, pour un artisan confié depuis nos publicités. Primes d'abonnement inchangées.",
        subscription: "Prime d'abonnement, offre 150 € (€)",
        subscriptionPremium: "Prime d'abonnement, offre 350 € (€)",
        subscriptionEnterprise: "Prime d'abonnement, offre 950 € (€)",
        subscriptionHint: "Vide : même prime que l'offre 150 €.",
        delay: "Délai de vérification (jours)",
        objective: "Objectif mensuel d'artisans validés par commercial",
        objectiveHint: "Facultatif : affiché au commercial dans « Mes gains ».",
        save: "Enregistrer les réglages",
        saved: "Réglages enregistrés.",
        notSet: "Montants des primes non fixés : aucune prime n'est calculée.",
      },
      detail: {
        back: "Commerciaux",
        zone: "Zone",
        zoneLabel: "Codes postaux de la zone",
        zoneHint:
          "Séparés par des virgules ; un début de code vaut pour tous ceux qui commencent ainsi (par exemple 061 pour 06100 à 06199). Vide : aucune zone, le commercial voit tout le département.",
        zoneSave: "Enregistrer la zone",
        // Secteurs des Alpes-Maritimes (ADR 0367) : remplissent la zone, à enregistrer ensuite.
        sectorsLabel: "Remplir avec un secteur",
        sector: (n: number, name: string) => `Secteur ${n} · ${name}`,
        sectorCurrent: (n: number, name: string) => `Zone actuelle : secteur ${n}, ${name}.`,
        zoneSaved: "Zone enregistrée.",
        zoneInvalid: (codes: string) => `Codes invalides : ${codes}`,
        transfer: "Ses prospects",
        transferLead: (n: number) =>
          `${n.toLocaleString("fr-FR")} prospect${n > 1 ? "s" : ""} suivi${n > 1 ? "s" : ""}. À transférer à un autre commercial, ou à libérer, s'il quitte MENAO.`,
        transferTo: "Transférer à",
        choose: "Choisir un commercial",
        releaseButton: "Libérer ses prospects",
        releaseHint: "Ils redeviennent libres : leurs suivis et leurs notes sont effacés.",
        releaseConfirm: "Confirmer : libérer tous ses prospects",
        releaseCancel: "Annuler",
        released: (n: number) =>
          `${n.toLocaleString("fr-FR")} prospect${n > 1 ? "s" : ""} libéré${n > 1 ? "s" : ""}.`,
        release: "Les libérer (plus suivis par personne)",
        transferSubmit: "Transférer",
        transferred: (n: number) =>
          `${n.toLocaleString("fr-FR")} prospect${n > 1 ? "s" : ""} transféré${n > 1 ? "s" : ""}.`,
        artisans: "Artisans inscrits avec son code",
        artisansEmpty: "Aucun artisan inscrit avec son code.",
        bonuses: "Primes",
        bonusesEmpty: "Aucune prime.",
        markPaid: "Marquer comme payées",
        reference: "Référence du virement",
        paid: (n: number) =>
          `${n.toLocaleString("fr-FR")} prime${n > 1 ? "s" : ""} marquée${n > 1 ? "s" : ""} payée${n > 1 ? "s" : ""}.`,
        cancel: "Annuler",
        cancelReason: "Motif de l'annulation",
        cancelled: "Prime annulée.",
        select: (label: string) => `Sélectionner : ${label}`,
      },
      errors: {
        amount: "Montant invalide.",
        delay: "Délai : entre 0 et 180 jours.",
        objective: "Objectif : entre 1 et 1 000.",
        generic: "L'opération a échoué. Réessayez.",
      },
    },
    // Tableaux de lancement (F-66, ADR 0208) : l'équipe et le planning de chacun.
    launch: {
      // Refonte « Nette » (lot 51, maquette AdminLancementNette).
      summaryLabel: "Chiffres de l'équipe",
      summary: {
        progress: "Avancement de l'équipe",
        week: "Cette semaine",
        weekHint: "tâches à faire",
        late: "En retard",
        lateHint: "dans l'équipe",
      },
      myWeek: "Mon planning",
      myWeekEmpty: "Rien d'autre à faire cette semaine.",
      myAll: "Voir tout mon planning",
      title: "Lancement",
      intro:
        "L'équipe de lancement et le planning de chacun : tâches datées, dates clés et rendez-vous réguliers. Chaque commercial voit ses tâches dans son espace, avec celles partagées avec toute l'équipe.",
      myPlanning: "Mon planning",
      milestones: "Prochaines dates clés de l'équipe",
      milestonesEmpty: "Aucune date clé à venir.",
      phases: "Les étapes du lancement",
      today: "Aujourd'hui",
      phaseDates: (from: string, to: string) => `${from} → ${to}`,
      phaseNoDates: "Pas encore de date",
      phasePercent: (percent: number) => `${percent} % fait`,
      phaseProgress: (phase: string, done: number, total: number) =>
        `${phase} : ${done} tâche${done > 1 ? "s" : ""} faite${done > 1 ? "s" : ""} sur ${total}`,
      team: "L'équipe",
      teamEmpty:
        "Personne dans l'équipe pour l'instant : ajoutez un membre ou importez le plan ci-dessous.",
      linked: "Compte relié",
      notLinked: "Sans compte",
      inactive: "Inactif",
      objective: (n: number) =>
        `Objectif : ${n.toLocaleString("fr-FR")} artisan${n > 1 ? "s" : ""} validé${n > 1 ? "s" : ""}`,
      late: (n: number) => `${n} en retard`,
      thisWeek: (n: number) => `${n} cette semaine`,
      openBoard: (name: string) => `Ouvrir le tableau ${deMot(name)}`,
      teamTasks: "Jalons et tâches de toute l'équipe",
      teamTasksEmpty: "Aucune tâche commune pour l'instant.",
      teamLate: "En retard dans l'équipe",
      teamLateEmpty: "Rien en retard dans l'équipe.",
      teamLateAll: (n: number) => `Voir les ${n} tâches en retard`,
      teamLateLess: "Voir seulement les 10 premières",
      owner: (name: string | null) => name ?? "Toute l'équipe",
      tools: "Outils",
      done: {
        membreSupprime: "Membre retiré de l'équipe. Ses tâches restent, pour toute l'équipe.",
        tache: "Tâche enregistrée.",
        tacheSupprimee: "Tâche supprimée.",
      },
      import: {
        title: "Importer le plan",
        lead: "Fichier .json préparé à part, hors du site (membres, tâches, et s'il y en a, cibles et réglages des chiffres). Une tâche déjà importée est mise à jour sans perdre ce qui a été coché. Les cibles du fichier remplacent toutes les cibles en place.",
        file: "Fichier du plan (.json)",
        // Cibles et réglages des chiffres (lot 2, ADR 0209) : mentionnés seulement s'il y en a.
        preview: (members: number, tasks: number, targets: number, settings: boolean) =>
          `Fichier prêt : ${[
            `${members} membre${members > 1 ? "s" : ""}`,
            `${tasks} tâche${tasks > 1 ? "s" : ""}`,
            targets > 0 ? `${targets} cible${targets > 1 ? "s" : ""}` : null,
            settings ? "réglages des chiffres" : null,
          ]
            .filter(Boolean)
            .join(", ")}.`,
        submit: "Importer",
        done: (r: {
          members_created: number;
          members_updated: number;
          tasks_created: number;
          tasks_updated: number;
          targets_created: number;
          targets_updated: number;
          targets_deleted: number;
          settings_updated: boolean;
          skipped: number;
        }) =>
          [
            `Import terminé : ${r.members_created} membre${r.members_created > 1 ? "s" : ""} ajouté${r.members_created > 1 ? "s" : ""}, ${r.members_updated} mis à jour`,
            `${r.tasks_created} tâche${r.tasks_created > 1 ? "s" : ""} ajoutée${r.tasks_created > 1 ? "s" : ""}, ${r.tasks_updated} mise${r.tasks_updated > 1 ? "s" : ""} à jour`,
            r.targets_created + r.targets_updated > 0
              ? `${r.targets_created} cible${r.targets_created > 1 ? "s" : ""} ajoutée${r.targets_created > 1 ? "s" : ""}, ${r.targets_updated} mise${r.targets_updated > 1 ? "s" : ""} à jour`
              : null,
            r.targets_deleted > 0
              ? `${r.targets_deleted} ancienne${r.targets_deleted > 1 ? "s" : ""} cible${r.targets_deleted > 1 ? "s" : ""} retirée${r.targets_deleted > 1 ? "s" : ""}`
              : null,
            r.settings_updated ? "réglages mis à jour" : null,
            r.skipped > 0
              ? `${r.skipped} ligne${r.skipped > 1 ? "s" : ""} ignorée${r.skipped > 1 ? "s" : ""} (invalide${r.skipped > 1 ? "s" : ""})`
              : null,
          ]
            .filter(Boolean)
            .join(" · ") + ".",
        errors: {
          choose: "Choisissez d'abord le fichier du plan.",
          read: "Fichier illisible : choisissez un fichier .json.",
          invalid: (detail: string) => `Fichier refusé. ${detail}`,
          task: (n: number) => `Tâche n° ${n}`,
          member: (n: number) => `Membre n° ${n}`,
          target: (n: number) => `Cible n° ${n}`,
          settings: "Réglages",
          field: (row: string, key: string) => `${row}, champ « ${key} »`,
          tooBig:
            "Fichier trop lourd pour un seul import (900 Ko au plus). Séparez les tâches en deux fichiers, chacun avec la liste des membres, et importez-les l'un après l'autre.",
          save: "L'import a échoué. Réessayez.",
        },
      },
      newMember: {
        title: "Ajouter un membre",
        lead: "Un associé, un commercial ou la personne qui valide les dossiers. Relié à un compte, il voit son planning dans son espace.",
      },
      copy: {
        title: "Copier un planning",
        lead: "Les tâches d'un membre, remises à faire, ajoutées au planning d'un autre : pratique pour un nouveau commercial. Les tâches partagées ne sont pas copiées : toute l'équipe les voit déjà.",
        from: "Copier le planning de",
        to: "Vers le planning de",
        choose: "Choisir un membre",
        submit: "Copier",
        confirm: (from: string, to: string) =>
          `Les tâches ${deMot(from)} (hors tâches partagées) seront ajoutées au planning ${deMot(to)}, à faire. Ses tâches actuelles restent.`,
        confirmButton: "Confirmer la copie",
        cancel: "Annuler",
        same: "Choisissez deux membres différents.",
        copied: (n: number) =>
          `${n} tâche${n > 1 ? "s" : ""} copiée${n > 1 ? "s" : ""} dans ce planning.`,
      },
      member: {
        back: "Lancement",
        addTask: "Ajouter une tâche",
        edit: "Le membre",
        saved: "Membre enregistré.",
        fields: {
          nom: "Nom",
          mission: "Mission",
          missionHint: "Une phrase, affichée en haut de son planning.",
          kind: "Rôle dans l'équipe",
          account: "Compte relié",
          accountNone: "Aucun compte",
          accountHint:
            "Le membre voit son planning dans son espace. Un commercial se relie à un compte commercial ; les autres, à un compte administrateur.",
          accountTaken: (name: string) => `${name} (déjà dans l'équipe)`,
          objective: "Objectif d'artisans validés",
          objectiveHint: "Facultatif. Interne : visible seulement dans le back-office.",
          ordre: "Ordre d'affichage",
          ordreHint: "Les plus petits d'abord.",
        },
        roles: { admin: "admin", commercial: "commercial" } as Record<string, string>,
        save: "Enregistrer",
        create: "Ajouter le membre",
        delete: "Retirer de l'équipe",
        deleteHint: "Ses tâches restent, pour toute l'équipe.",
        deleteConfirm: "Confirmer : retirer de l'équipe",
        cancel: "Annuler",
      },
      task: {
        newTitle: "Nouvelle tâche",
        editTitle: "Modifier la tâche",
        backTo: (name: string) => `Tableau ${deMot(name)}`,
        backTeam: "Lancement",
        fields: {
          titre: "Titre",
          detail: "Détail",
          member: "Responsable",
          team: "Toute l'équipe",
          phase: "Étape",
          categorie: "Catégorie",
          debut: "Début",
          echeance: "Échéance",
          echeanceHint: "Obligatoire, sauf pour un rendez-vous régulier.",
          recurrence: "Rendez-vous régulier",
          recurrenceHint:
            "Par exemple « Chaque lundi à 9 h ». Vide pour une tâche ponctuelle. Il ne compte pas dans l'avancement.",
          jalon: "Jalon : date clé, affichée en compte à rebours",
          partage: "Partagée avec toute l'équipe",
          partageHint:
            "Tous les membres la verront dans leur planning, y compris les commerciaux. Sinon : seulement le responsable et les administrateurs.",
          statut: "Où en est-elle ?",
        },
        save: "Enregistrer la tâche",
        delete: "Supprimer la tâche",
        deleteHint: "Elle disparaît du planning, définitivement.",
        deleteConfirm: "Confirmer : supprimer la tâche",
        cancel: "Annuler",
      },
      // Rythme des conseillers vers l'objectif commun (F-184, lot 78, ADR 0381).
      pace: {
        title: "Rythme",
        intro:
          "Le rythme de l'équipe vers l'objectif commun, et celui de chaque conseiller cette semaine.",
        settingsLink: "Régler les objectifs",
        noGoal:
          "Aucun objectif commun pour l'instant : réglez l'objectif et ses dates pour suivre le rythme de l'équipe.",
        alert: {
          behind: (n: number) => `En retard ${deMot(n)} artisan${n > 1 ? "s" : ""}.`,
          ahead: (n: number) => `En avance ${deMot(n)} artisan${n > 1 ? "s" : ""}.`,
          onTrack: "Pile dans le rythme.",
          gap: (n: number) =>
            ` Pour finir à l'objectif, il faut ${n} validé${n > 1 ? "s" : ""} de plus par semaine qu'aujourd'hui.`,
          candidates: "Voir les candidats",
        },
        kpis: {
          validated: (day: string) => `Validés au ${day}`,
          expected: (n: number) => `prévu : ${n.toLocaleString("fr-FR")} à ce jour`,
          rate: "Rythme des 3 dernières semaines",
          perWeek: (n: number) => `${n.toLocaleString("fr-FR")} / sem.`,
          needed: (n: number, day: string) => `il faut ${n} / sem. jusqu'au ${day}`,
          noRate: "pas encore de semaine terminée",
          projection: (day: string) => `Projection au ${day}`,
          projectionShort: (n: number) => `≈ ${n.toLocaleString("fr-FR")}`,
          missing: (n: number) =>
            n > 0
              ? `il manquerait environ ${n.toLocaleString("fr-FR")} artisan${n > 1 ? "s" : ""}`
              : "objectif atteint à ce rythme",
          active: "Conseillers actifs",
          points: (n: number) =>
            n === 0 ? "aucun point à prévoir" : `${n} point${n > 1 ? "s" : ""} à prévoir`,
        },
        curve: {
          title: (goal: number) => `Vers ${goal.toLocaleString("fr-FR")} artisans validés`,
          caption: "Artisans validés en cumul, semaine par semaine, face au plan",
          actual: "Validés, réel",
          plan: "Prévu",
          projection: "Au rythme actuel",
          today: (n: number) => `${n.toLocaleString("fr-FR")} aujourd'hui`,
          goal: (n: number, day: string) => `${n.toLocaleString("fr-FR")} au ${day}`,
          projected: (n: number) => `≈ ${n.toLocaleString("fr-FR")} au rythme actuel`,
          week: "Semaine",
          cumul: "Validés (cumul)",
          planned: "Prévu (cumul)",
        },
        channels: (n: number) => `D'où viennent les ${n.toLocaleString("fr-FR")}`,
        table: {
          title: "Les conseillers cette semaine",
          lead: (from: string, to: string) =>
            `semaine du ${from} au ${to} · mise à jour à chaque validation`,
          name: "Conseiller",
          done: "Validés / objectif",
          progress: "Avancement",
          average: "Moyenne 4 sem.",
          last: "Dernier validé",
          state: "État",
          none: "Aucun conseiller actif pour l'instant.",
          ownGoal: (n: number, reason: string | null) =>
            `objectif propre : ${n}${reason ? ` · ${reason}` : ""}`,
          never: "aucun",
          noGoal: "—",
        },
        states: {
          avance: "En avance",
          rythme: "Dans le rythme",
          retard: "En retard",
          point: "Point à prévoir",
          demarrage: "Démarrage",
        },
        rule: "« Point à prévoir » : deux semaines de suite sous la moitié de l'objectif. L'équipe propose un échange et un accompagnement. Les objectifs portent sur les artisans validés, jamais sur des horaires ou un nombre de visites.",
        settings: {
          title: "Régler les objectifs",
          intro:
            "L'objectif commun, le rythme de chaque conseiller et le suivi. Les conseillers voient leur objectif dans « Mes gains ».",
          back: "Retour au rythme",
          common: "Objectif commun",
          goal: "Artisans validés",
          goalHint: "Vide : aucun objectif commun.",
          end: "Pour le",
          start: "Départ du décompte",
          startHint: "Les validés d'avant comptent aussi. Mêmes dates que l'onglet Chiffres.",
          perCommercial: "Objectif par conseiller",
          perCommercialLead:
            "En artisans validés par semaine. L'objectif par métier des conseillers suit ce rythme.",
          rampWeeks: "Semaines de démarrage",
          rampWeeksHint: "Comptées depuis l'arrivée du conseiller.",
          ramp: "Pendant le démarrage",
          rampHint: "Validés par semaine.",
          rhythm: "Ensuite, par semaine",
          rhythmHint: (n: number) => `≈ ${n} par mois`,
          visits: "Repère affiché par jour",
          visitsHint: "Visites par jour : un repère, pas une obligation.",
          follow: "Suivi",
          email: "E-mail du lundi aux conseillers",
          emailHint: "À 8 h : leur semaine passée et l'objectif de la nouvelle.",
          ranking: "Classement visible des conseillers",
          rankingHint:
            "Prénom et initiale, moyenne sur 4 semaines. Décochez pour le garder pour l'équipe.",
          alert: "Alerte « Point à prévoir »",
          alertHint:
            "Deux semaines de suite sous 50 % de l'objectif : alerte dans « À traiter » et dans l'onglet Rythme.",
          save: "Enregistrer",
          saved: "Objectifs enregistrés.",
          // TODO(legal) : clause d'objectifs du contrat des conseillers à faire valider (ADR 0381).
          legal:
            "Les conseillers sont indépendants : le contrat fixe un objectif de résultats (artisans validés), pas d'horaires ni de visites imposées. Clause à faire valider par l'avocat avant les premières signatures.",
          own: {
            title: "Objectif propre à un conseiller",
            lead: "Temps partiel, arrivée en cours de mois : un autre objectif par semaine.",
            commercial: "Conseiller",
            choose: "Choisir un conseiller",
            perWeek: "Par semaine",
            perWeekHint: "Vide : il reprend le rythme commun.",
            reason: "Raison",
            reasonHint: "Temps partiel, démarrage en cours de mois…",
            save: "Enregistrer l'objectif",
            saved: "Objectif propre enregistré.",
            none: "Aucun objectif propre : tous suivent le rythme commun.",
            current: (n: number, reason: string | null) =>
              `${n} par semaine${reason ? ` · ${reason}` : ""}`,
          },
        },
        errors: {
          invalid: "Vérifiez les champs signalés.",
          generic: "L'enregistrement a échoué. Réessayez.",
          unavailable: "Le rythme est momentanément indisponible.",
        },
      },
      // Onglets des pages Lancement (F-66, lot 2, ADR 0209) : une seule entrée dans le menu.
      tabs: {
        label: "Pages du lancement",
        planning: "Planning",
        figures: "Chiffres",
        pace: "Rythme",
        codes: "Codes de suivi",
      },
      /** Canal d'arrivée d'une inscription d'artisan (LAUNCH_CHANNELS). */
      channels: {
        commercial: "Commerciaux",
        partenaire: "Partenaires",
        terrain: "Terrain",
        meta: "Publicité Facebook et Instagram",
        google: "Publicité Google",
        flyer: "Flyers",
        salon: "Salons",
        presse: "Presse",
        radio: "Radio",
        autre: "Autre",
        parrainage: "Parrainage",
        invitation: "Invitations",
        direct: "Sans code",
      } satisfies Record<LaunchChannel, string>,
      /** Indicateurs des cibles importées avec le plan (LAUNCH_INDICATORS). */
      indicators: {
        valides_cumul: "Artisans validés",
        inscrits_cumul: "Artisans inscrits",
        valides_semaine: "Validés dans la semaine",
        cases_sous_seuil: "Cases sous le seuil",
        dossiers_48h_pct: "Dossiers traités sous 48 h",
        fiches_completes_pct: "Fiches complètes",
        app_installee_pct: "Application installée",
        premier_devis_perso_pct: "Premier devis à ses propres clients",
        demandes_semaine: "Demandes cette semaine",
        demandes_par_artisan: "Demandes par artisan (médiane)",
        reponse_72h_pct: "Réponse sous 72 h",
        devis_envoye_pct: "Artisans avec un devis envoyé",
        abonnes_pct: "Abonnés après l'essai",
      } satisfies Record<LaunchIndicator, string>,
      // Chiffres du lancement en direct (F-66, lot 2, ADR 0209).
      figures: {
        title: "Chiffres",
        intro:
          "Les chiffres du lancement en direct, calculés sur les vraies données de MENAO, face aux cibles importées avec le plan.",
        error: "Les chiffres n'ont pas pu être chargés. Réessayez dans un instant.",
        none: "—",
        target: (value: string) => `Cible : ${value}`,
        status: { atteint: "Atteint", proche: "Proche", loin: "Loin" },
        hero: {
          title: "Artisans validés",
          count: (n: number) => `artisan${n > 1 ? "s" : ""} validé${n > 1 ? "s" : ""}`,
          objective: (n: number) => `Objectif d'équipe : ${n.toLocaleString("fr-FR")}`,
          noObjective: "Pas encore d'objectif d'équipe : il arrive avec les cibles du plan.",
          ring: "Part de l'objectif d'équipe atteinte",
          ringValue: (n: number, target: number) =>
            `${n.toLocaleString("fr-FR")} sur ${target.toLocaleString("fr-FR")}`,
          ahead: (n: number) => `${n.toLocaleString("fr-FR")} d'avance`,
          behind: (n: number) => `${n.toLocaleString("fr-FR")} de retard`,
          onTarget: "Pile sur la cible",
          gap: (done: number, target: number) =>
            `${done.toLocaleString("fr-FR")} validé${done > 1 ? "s" : ""} à ce jour pour une cible ${deMot(target.toLocaleString("fr-FR"))} cette semaine`,
          thisWeek: (n: number) => `${n.toLocaleString("fr-FR")} cette semaine`,
          daysLeft: (n: number) =>
            n === 0
              ? "Dernier jour du recrutement"
              : `${n.toLocaleString("fr-FR")} jour${n > 1 ? "s" : ""} avant la fin du recrutement`,
          ended: "Recrutement terminé",
        },
        curve: {
          title: "Validations semaine par semaine",
          lead: "Artisans validés en cumul, à la date de leur première validation (suspendus ou radiés depuis compris), face à la cible.",
          actual: "Validés en cumul",
          target: "Cible",
          empty: "Pas encore de semaine à montrer.",
          caption: "Artisans validés par semaine, en cumul, face à la cible",
          week: "Semaine du",
          validated: "Validés dans la semaine",
          cumul: "Validés en cumul",
          targetCumul: "Cible en cumul",
          signups: "Inscrits en cumul",
        },
        funnel: {
          title: "Entonnoir",
          lead: "De l'inscription à l'abonnement, avec la part qui passe d'une étape à la suivante.",
          steps: {
            inscrits: "Inscrits",
            dossiers_envoyes: "Dossiers envoyés",
            valides: "Validés",
            fiches_completes: "Fiches complètes",
            en_essai: "Essais commencés",
            abonnes: "Abonnés",
          },
          rate: (percent: string) => `${percent} de l'étape précédente`,
          caption: "Entonnoir, de l'inscription à l'abonnement",
          step: "Étape",
          count: "Artisans",
          rateColumn: "Part de l'étape précédente",
        },
        members: {
          title: "Par membre de l'équipe",
          lead: "Artisans validés grâce aux codes de chacun (code commercial et codes de suivi), face à son objectif.",
          empty: "Personne d'actif dans l'équipe pour l'instant.",
          objective: (n: number) => `Objectif : ${n.toLocaleString("fr-FR")}`,
          noObjective: "Sans objectif",
          validated: (n: number) => `${n.toLocaleString("fr-FR")} validé${n > 1 ? "s" : ""}`,
          signups: (n: number) => `${n.toLocaleString("fr-FR")} inscrit${n > 1 ? "s" : ""}`,
          thisWeek: (n: number) => `${n.toLocaleString("fr-FR")} cette semaine`,
          progress: (name: string, n: number, target: number) =>
            `${name} : ${n.toLocaleString("fr-FR")} validé${n > 1 ? "s" : ""} sur un objectif ${deMot(target.toLocaleString("fr-FR"))}`,
          weeks: "Validés par semaine, sur les 8 dernières semaines",
          week: (week: string, n: number) =>
            `Semaine du ${week} : ${n.toLocaleString("fr-FR")} validé${n > 1 ? "s" : ""}`,
          reviews: (n: number) =>
            `${n.toLocaleString("fr-FR")} dossier${n > 1 ? "s" : ""} traité${n > 1 ? "s" : ""}`,
          reviews48: (percent: string) => `${percent} sous 48 h (dossiers non renvoyés depuis)`,
          open: (name: string) => `Ouvrir le tableau ${deMot(name)}`,
        },
        channels: {
          title: "Canaux d'arrivée",
          lead: "D'où viennent les inscriptions : codes des commerciaux et des partenaires, codes de suivi, parrainage, invitations, ou sans code.",
          empty: "Aucune inscription pour l'instant.",
          share: (percent: string) => `${percent} des inscrits`,
          detail: (signups: number, validated: number) =>
            `${signups.toLocaleString("fr-FR")} inscrit${signups > 1 ? "s" : ""} · ${validated.toLocaleString("fr-FR")} validé${validated > 1 ? "s" : ""}`,
          thisWeek: (n: number) =>
            `+${n.toLocaleString("fr-FR")} validé${n > 1 ? "s" : ""} cette semaine`,
          caption: "Inscriptions par canal d'arrivée",
          channel: "Canal",
          signups: "Inscrits",
          shareColumn: "Part des inscrits",
          validated: "Validés",
          thisWeekColumn: "Validés cette semaine",
        },
        coverage: {
          title: "Couverture métier × zone",
          lead: (seuil: number) =>
            `Artisans validés qui interviennent dans chaque commune pilote, par métier. Seuil : ${seuil} par case.`,
          under: (n: number, total: number) =>
            `${n.toLocaleString("fr-FR")} case${n > 1 ? "s" : ""} sous le seuil, sur ${total.toLocaleString("fr-FR")}`,
          caption: "Artisans validés par métier et par commune pilote",
          trade: "Métier",
          legend: { vide: "Aucun artisan", faible: "Sous le seuil", ok: "Seuil atteint" },
          level: { vide: "aucun artisan", faible: "sous le seuil", ok: "seuil atteint" },
          cell: (trade: string, commune: string, n: number) =>
            `${trade} ${aLieu(commune)} : ${n.toLocaleString("fr-FR")} artisan${n > 1 ? "s" : ""}`,
          empty: "Pas de commune pilote ou de métier actif pour l'instant.",
        },
        quality: {
          title: "Qualité",
          reviews48: (n: number, total: number) =>
            `${n.toLocaleString("fr-FR")} sur ${total.toLocaleString("fr-FR")} décision${total > 1 ? "s" : ""}`,
          waiting: "En attente depuis plus de 48 h",
          waitingHint: (n: number) =>
            `${n.toLocaleString("fr-FR")} dossier${n > 1 ? "s" : ""} en attente en tout`,
          ofValidated: (n: number, total: number) =>
            `${n.toLocaleString("fr-FR")} sur ${total.toLocaleString("fr-FR")} validé${total > 1 ? "s" : ""}`,
          complete: (n: number, total: number, seuil: number) =>
            `${n.toLocaleString("fr-FR")} sur ${total.toLocaleString("fr-FR")} validé${total > 1 ? "s" : ""}, jauge à ${seuil} %${seuil < 100 ? " ou plus" : ""}`,
        },
        activity: {
          title: "Activité",
          lead: "Demandes des particuliers, réponses et devis, sur les 30 derniers jours sauf mention contraire. Les demandes directes à un artisan sont à part.",
          lastWeek: (n: number) => `${n.toLocaleString("fr-FR")} la semaine dernière`,
          fourPlus: "Artisans à 4 demandes ou plus",
          ofActive: (n: number) =>
            `sur ${n.toLocaleString("fr-FR")} artisan${n > 1 ? "s" : ""} validé${n > 1 ? "s" : ""}`,
          median: (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}`,
          medianHint: "Sur les artisans validés : un artisan sans demande compte pour 0",
          replies: (n: number, total: number) =>
            `${n.toLocaleString("fr-FR")} sur ${total.toLocaleString("fr-FR")} demande${total > 1 ? "s" : ""}`,
          quotes: (n: number, total: number) =>
            `${n.toLocaleString("fr-FR")} sur ${total.toLocaleString("fr-FR")} validé${total > 1 ? "s" : ""}`,
          subscribers: (n: number, ended: number, trials: number) =>
            `${n.toLocaleString("fr-FR")} abonné${n > 1 ? "s" : ""} sur ${ended.toLocaleString("fr-FR")} essai${ended > 1 ? "s" : ""} terminé${ended > 1 ? "s" : ""} · ${trials.toLocaleString("fr-FR")} en essai en ce moment`,
        },
        settings: {
          title: "Réglages des chiffres",
          lead: "Période du recrutement (semaines de la courbe, jours restants) et seuils. Le fichier du plan peut aussi les apporter.",
          debut: "Début du recrutement",
          fin: "Fin du recrutement",
          datesHint: "Vides : les 12 dernières semaines, jusqu'à la semaine en cours.",
          seuilCouverture: "Seuil de couverture (artisans par case)",
          seuilCouvertureHint: "De 1 à 20. Vide : 3.",
          seuilFiche: "Seuil d'une fiche complète (%)",
          seuilFicheHint: "Jauge de « Mon profil », de 50 à 100. Vide : 100.",
          save: "Enregistrer les réglages",
          saved: "Réglages enregistrés.",
        },
        // Carte « Résultats » du tableau d'un membre.
        results: {
          title: "Résultats",
          inactive: "Membre inactif : ses résultats ne sont plus suivis.",
          codes: "Ses codes de suivi",
          noCodes: "Aucun code de suivi à son nom.",
        },
      },
      // Codes de suivi /p/<code> (F-66, lot 2, ADR 0209).
      codes: {
        title: "Codes de suivi",
        intro:
          "Un code par support (publicité, flyers, salon, code personnel d'un associé) pour savoir d'où viennent les inscriptions d'artisans.",
        help: "Les liens /p/<code>/pro mènent à l'inscription artisan : l'artisan inscrit par ce lien, ou en saisissant le code, est compté pour ce code.",
        listLabel: "Codes de suivi",
        empty: "Aucun code de suivi pour l'instant.",
        noMember: "Sans responsable",
        active: "Actif",
        inactive: "Inactif",
        counts: (signups: number, validated: number) =>
          `${signups.toLocaleString("fr-FR")} inscrit${signups > 1 ? "s" : ""} · ${validated.toLocaleString("fr-FR")} validé${validated > 1 ? "s" : ""}`,
        link: (code: string) => `Lien d'inscription du code ${code}`,
        copy: "Copier le lien",
        copied: "Lien copié",
        qr: (code: string) => `QR code du code ${code}`,
        qrButton: "QR code",
        qrOpen: (code: string) => `Agrandir le QR code du code ${code}`,
        close: "Fermer",
        edit: (code: string) => `Modifier le code ${code}`,
        editShort: "Modifier",
        newTitle: "Nouveau code de suivi",
        newLead: "Le code ne pourra plus changer : il est imprimé sur les supports.",
        editTitle: (code: string) => `Code ${code}`,
        editLead: "Le code lui-même ne change plus ; le reste se modifie.",
        back: "Codes de suivi",
        fields: {
          code: "Code",
          codeHint:
            "3 à 32 caractères : minuscules, chiffres et tirets, par exemple salon-nice. Il ne pourra plus changer.",
          libelle: "Libellé",
          libelleHint:
            "Pour s'y retrouver : « Flyers boulangeries de Nice », « Salon de l'habitat ».",
          canal: "Canal",
          member: "Responsable",
          memberNone: "Aucun",
          active: "Actif : les nouvelles inscriptions avec ce code lui sont comptées",
        },
        create: "Créer le code",
        save: "Enregistrer",
        done: { cree: "Code de suivi créé.", modifie: "Code de suivi enregistré." },
      },
      errors: {
        generic: "L'opération a échoué. Réessayez.",
        invalid: "Vérifiez les champs signalés.",
      },
    },
    // Commerciaux de terrain (F-65, ADR 0205).
    // Candidats conseillers (F-183, lot 77, ADR 0380) : onglet « Candidats » des apporteurs.
    candidates: {
      title: "Candidats",
      intro:
        "Les candidatures de la page « Devenir commercial MENAO », avec leur CV, de l'entretien à la décision.",
      nextMeeting: "Prochaine réunion d'information",
      noMeeting: "Aucune réunion prévue",
      meetingSeats: (booked: number, capacity: number) =>
        `${booked} inscrit${booked > 1 ? "s" : ""} sur ${capacity}`,
      copyLink: "Copier le lien",
      copied: "Lien copié",
      manageMeetings: "Gérer les réunions",
      sourcesTitle: "D'où viennent les candidats · 30 derniers jours",
      sourcesEmpty: "Aucune candidature ces 30 derniers jours.",
      filtersLabel: "Étape",
      filters: {
        a_traiter: "À traiter",
        reunion: "Réunion prévue",
        retenus: "Retenus",
        non_retenus: "Non retenus",
        tous: "Tous",
      },
      columns: {
        candidate: "Candidat",
        received: "Reçue",
        source: "Venu par",
        profile: "Profil",
        progress: "Réunion, test",
        stage: "Étape",
      },
      empty: "Aucun candidat à cette étape.",
      seesArtisans: "Voit des artisans",
      stages: {
        nouveau: "Nouveau",
        a_appeler: "À appeler",
        reunion_prevue: "Réunion prévue",
        entretien: "Entretien",
        retenu: "Retenu",
        non_retenu: "Non retenu",
      },
      progress: {
        meeting: (day: string) => `Réunion ${day}`,
        present: (day: string) => `Présent le ${day}`,
        absent: (day: string) => `Absent le ${day}`,
        callback: "Rappel demandé",
        test: (score: number) => `Test ${score} / 20`,
        none: "—",
      },
      note: "La provenance est cochée par le candidat, ou remplie seule quand il arrive par le lien d'une annonce (menao.fr/devenir-conseiller?source=linkedin). Candidatures supprimées 2 ans après le dernier échange.",
      publicLink: "Voir la page publique",
      detail: {
        back: "Candidats",
        subtitle: (sector: string, status: string, experience: string) =>
          `${sector} · ${status} · ${experience} de vente terrain`,
        application: "Sa candidature",
        receivedOn: (date: string) => `reçue le ${date}`,
        // CV et profil LinkedIn (lot 79, ADR 0382).
        cv: "Ouvrir son CV",
        linkedin: "Profil LinkedIn",
        rows: {
          email: "E-mail",
          phone: "Téléphone",
          sector: "Secteur",
          legalStatus: "Statut",
          experience: "Vente terrain",
          availability: "Disponibilité",
          source: "Venu par",
          seesArtisans: "Voit déjà des artisans",
          meeting: "Réunion d'information",
        },
        yes: "Oui",
        no: "Non",
        meetingBooked: (day: string) => `Inscrit pour le ${day}`,
        meetingPresent: (day: string) => `Présent le ${day}`,
        meetingAbsent: (day: string) => `Absent le ${day}`,
        meetingNone: "Pas encore inscrit",
        callbackAsked: "Demande à être rappelé",
        grid: "Grille d'entretien",
        criteria: {
          presentation: "Présentation et aisance",
          ecoute: "Écoute, questions posées",
          connaissance: "Connaissance des artisans et du 06",
          telephone: "Aisance au téléphone",
          motivation: "Motivation, autonomie",
          disponibilite: "Disponibilité et secteur",
        },
        note: (criterion: string, n: number) => `${criterion} : ${n} sur 5`,
        notes: "Notes de l'entretien",
        saveGrid: "Enregistrer la grille",
        saved: "Grille enregistrée.",
        lastInterview: (date: string) => `Entretien noté le ${date}`,
        test: "Test de vente",
        testDone: "Fait",
        testNone: "Pas encore passé",
        testCriteria: "Détail de la note",
        testTips: "Conseils du coach",
        runTest: "Faire passer le test",
        redoTest: "Refaire un test",
        stage: "Étape",
        saveStage: "Changer l'étape",
        stageSaved: "Étape changée.",
        actions: "Actions",
        sendDemo: "Envoyer le lien de démo",
        demoSent: "Lien de démo envoyé par e-mail.",
        invite: "Inviter comme commercial",
        decline: "Ne pas retenir",
        declineConfirm:
          "Le candidat reçoit un e-mail de réponse polie et passe en « Non retenu ». Continuer ?",
        declined: "Candidat non retenu : la réponse est partie par e-mail.",
        actionsHelp:
          "« Inviter » ouvre l'invitation des commerciaux, déjà remplie. « Ne pas retenir » envoie un e-mail de réponse polie.",
        motivation: "Ce qu'il nous a écrit",
      },
      test: {
        title: "Test de vente",
        banner: (name: string) =>
          `Mode entretien : passez l'ordinateur à ${name}. La note du coach s'ajoute à sa fiche.`,
        quit: "Quitter le test",
        intro:
          "Le candidat répond à un artisan joué par l'IA, à l'écrit ou à la voix. À la fin, la note du coach et ses conseils s'ajoutent à sa fiche ; l'échange n'est pas gardé.",
      },
      meetings: {
        title: "Réunions d'information",
        back: "Candidats",
        intro:
          "Les créneaux proposés aux candidats juste après leur candidature. Collez le lien de la visio (Google Meet) : il part dans l'e-mail de confirmation et dans les rappels.",
        newTitle: "Nouvelle réunion",
        date: "Date",
        time: "Heure",
        duration: "Durée",
        durationOption: (minutes: number) => `${minutes} minutes`,
        capacity: "Places",
        url: "Lien de la visio",
        urlHint: "Commence par https:// (Google Meet, Zoom, Teams…).",
        create: "Ajouter la réunion",
        created: "Réunion ajoutée : elle est proposée aux candidats.",
        upcoming: "À venir",
        past: "Passées",
        noneUpcoming: "Aucune réunion à venir : les candidats demandent alors à être rappelés.",
        nonePast: "Aucune réunion passée.",
        seats: (booked: number, capacity: number) =>
          `${booked} inscrit${booked > 1 ? "s" : ""} sur ${capacity}`,
        cancelled: "Annulée",
        cancel: "Annuler la réunion",
        cancelConfirm:
          "Les inscrits reçoivent un e-mail et peuvent choisir une autre réunion. Annuler cette réunion ?",
        cancelDone: (n: number) =>
          n === 0
            ? "Réunion annulée."
            : `Réunion annulée : ${n} inscrit${n > 1 ? "s" : ""} prévenu${n > 1 ? "s" : ""}.`,
        attendees: "Inscrits",
        noAttendee: "Aucun inscrit pour l'instant.",
        present: "Présent",
        absent: "Absent",
        open: "Ouvrir la visio",
        errors: {
          date: "Choisissez une date et une heure à venir.",
          url: "Collez un lien qui commence par https://.",
        },
      },
      errors: {
        generic: "L'action n'a pas abouti. Réessayez.",
      },
    },
    commercials: {
      title: "Commerciaux",
      intro:
        "Les commerciaux de terrain : leur code d'inscription rattache à leur nom les artisans qu'ils inscrivent. Ils ne voient que leurs inscrits, jamais le back-office.",
      empty: "Aucun commercial pour l'instant.",
      listLabel: "Commerciaux",
      columns: {
        name: "Commercial",
        code: "Code",
        status: "Statut",
        signups: "Inscrits",
        validated: "Validés",
      },
      signups: (signups: number, validated: number) =>
        `${signups} inscrit${signups > 1 ? "s" : ""}, ${validated} validé${validated > 1 ? "s" : ""}`,
      status: { actif: "Actif", suspendu: "Suspendu" } as Record<string, string>,
      suspend: "Suspendre",
      reactivate: "Réactiver",
      statusError: "Le statut n'a pas pu être modifié. Réessayez.",
      newTitle: "Inviter un commercial",
      newLead:
        "Il reçoit un e-mail pour choisir son mot de passe. Le lien est valable une heure ; ensuite, « Mot de passe oublié » sur la page de connexion.",
      fields: {
        firstName: "Prénom",
        lastName: "Nom",
        email: "Adresse e-mail",
        code: "Code",
        codeHint:
          "3 à 32 caractères : minuscules, chiffres et tirets, par exemple julien-06. Il ne pourra plus changer : il est imprimé sur ses cartes.",
      },
      submit: "Envoyer l'invitation",
      invited: (email: string) => `Invitation envoyée à ${email}.`,
      errors: {
        invalid: "Vérifiez le prénom, le nom, l'adresse e-mail et le code.",
        code_taken: "Ce code est déjà utilisé : choisissez-en un autre.",
        email_taken:
          "Un compte existe déjà avec cette adresse. Commercial déjà invité : il choisit son mot de passe avec « Mot de passe oublié » sur la page de connexion. Sinon, utilisez une autre adresse.",
        forbidden: "Réservé aux administrateurs, avec la double authentification.",
        rate_limited: "Trop d'invitations en peu de temps. Réessayez dans une heure.",
        unavailable: "Le service est momentanément indisponible. Réessayez dans quelques minutes.",
      } as Record<string, string>,
    },
    partners: {
      title: "Partenaires",
      intro:
        "Professionnels qui recommandent MENAO : demandes de travaux qualifiées et artisans devenus abonnés payants, rémunérés par une prime fixe après un délai anti-fraude.",
      empty: "Aucun partenaire pour l'instant.",
      newTitle: "Nouveau partenaire",
      newLead:
        "Réservé aux professionnels (SIRET) : le partenaire facture MENAO pour ses commissions.",
      editTitle: "Fiche du partenaire",
      fields: {
        code: "Code du lien",
        codeHint: "3 à 32 caractères : minuscules, chiffres et tirets. Il ne pourra plus changer.",
        nom: "Nom de l'entreprise",
        siret: "SIRET",
        email: "E-mail de contact",
        status: "Statut",
        montantDemande: "Prime par demande qualifiée (€)",
        montantAbonne: "Prime par abonné payant (€)",
        montantHint: "Vide : montant par défaut du programme.",
        // Garde-fous (ADR 0145).
        phone: "Téléphone du partenaire",
        phoneHint: "Facultatif. Repère les demandes qu'il déposerait lui-même.",
        plafond: "Plafond de demandes rémunérées par mois",
        plafondHint:
          "Facultatif. Vide : plafond des réglages. Conseillé pour un nouveau partenaire.",
        notes: "Notes internes",
      },
      status: { actif: "Actif", suspendu: "Suspendu" } as Record<"actif" | "suspendu", string>,
      save: "Enregistrer",
      create: "Créer le partenaire",
      created: "Partenaire créé.",
      saved: "Modifications enregistrées.",
      columns: {
        partner: "Partenaire",
        projects: "Demandes attribuées",
        qualified: "Qualifiées",
        artisans: "Artisans inscrits",
        paying: "Abonnés payants",
        pending: "En attente",
        validated: "À payer",
        paid: "Payé",
      },
      links: {
        title: "Liens à donner au partenaire",
        clients: "Particuliers (demande de travaux)",
        pros: "Artisans (inscription)",
        note: "Le code suit l'adresse jusqu'à la demande ou l'inscription : aucun cookie, aucun traceur.",
      },
      settings: {
        title: "Réglages du programme",
        lead: "Montants par défaut, à décider par les fondateurs. Un montant négocié sur la fiche d'un partenaire passe avant.",
        montantDemande: "Prime par défaut par demande qualifiée (€)",
        montantAbonne: "Prime par défaut par abonné payant (€)",
        delai: "Délai de validation (jours)",
        delaiHint:
          "Une demande qualifiée devient payable après ce délai s'il y a eu une visite ou un devis, et si rien ne l'annule.",
        plafond: "Plafond de demandes rémunérées par partenaire et par mois",
        plafondHint:
          "Vide : sans plafond. Un plafond peut aussi être fixé sur la fiche d'un partenaire.",
        notSet: "Montants par défaut non réglés : les commissions sont enregistrées à 0 €.",
        save: "Enregistrer les réglages",
        saved: "Réglages enregistrés.",
      },
      // Qualité des demandes (ADR 0145) : entonnoir et primes « à vérifier ».
      quality: {
        title: "Qualité des demandes",
        lead: "Une prime n'est validée qu'avec un vrai contact : visite passée sans annulation, ou devis envoyé.",
        steps: {
          demandes: "Demandes attribuées",
          envoyees: "Envoyées à un artisan",
          acceptees: "Rendez-vous fixé",
          contact: "Visite passée ou devis envoyé",
          signees: "Devis signé",
        },
        rate: (n: number) => `${n} %`,
        empty: "Aucune demande attribuée pour l'instant.",
        toReview: (n: number) =>
          n === 1
            ? "1 prime à vérifier : elle ne sera pas validée sans votre décision."
            : `${n} primes à vérifier : elles ne seront pas validées sans votre décision.`,
        listToReview: (n: number) =>
          n === 1
            ? "1 prime à vérifier chez vos partenaires (fiche du partenaire, « Commissions »)."
            : `${n} primes à vérifier chez vos partenaires (fiche du partenaire, « Commissions »).`,
      },
      review: {
        badge: "À vérifier",
        clear: "Valider quand même",
        cleared: "Signal levé : la prime suit la validation normale (délai, visite ou devis).",
      },
      commissions: {
        title: "Commissions",
        empty: "Aucune commission pour l'instant.",
        kind: {
          demande_qualifiee: "Demande qualifiée",
          abonne_payant: "Abonné payant",
        } as Record<"demande_qualifiee" | "abonne_payant", string>,
        status: {
          en_attente: "En attente",
          validee: "À payer",
          payee: "Payée",
          annulee: "Annulée",
        } as Record<"en_attente" | "validee" | "payee" | "annulee", string>,
        columns: {
          date: "Date",
          kind: "Type",
          amount: "Montant",
          status: "Statut",
          detail: "Détail",
        },
        validateAfter: (date: string) => `Payable à partir du ${date}`,
        validatedOn: (date: string) => `Validée le ${date}`,
        paidOn: (date: string, reference: string) => `Payée le ${date} (${reference})`,
        cancelled: (reason: string) => `Annulée : ${reason}`,
        payTitle: "Enregistrer un virement",
        payLead: (count: number, amount: string) =>
          `${count} commission${count > 1 ? "s" : ""} à payer, ${amount} au total.`,
        reference: "Référence (facture du partenaire, virement)",
        pay: "Marquer comme payées",
        paid: (count: number) =>
          `${count} commission${count > 1 ? "s" : ""} marquée${count > 1 ? "s" : ""} payée${count > 1 ? "s" : ""}.`,
        cancel: "Annuler",
        cancelReason: "Motif de l'annulation",
        cancelDone: "Commission annulée.",
        export: "Exporter les commissions à payer (CSV)",
      },
      errors: {
        reference: "Indiquez la référence du paiement.",
        reason: "Indiquez le motif de l'annulation.",
        amount: "Montant invalide.",
        days: "Délai de validation : entre 0 et 180 jours.",
        cap: "Plafond : un nombre entier positif, ou vide.",
      },
      page: {
        title: "Page de recommandation",
        lead: "Une page « <Partenaire> vous recommande MENAO » avec son message et le formulaire de demande. Les demandes lui sont attribuées. Non indexée par Google.",
        publique: "Page en ligne",
        message: "Message de recommandation (facultatif, 400 caractères au plus)",
        messageHint:
          "Affiché sur la page, signé du nom du partenaire. Ex. : « Nous travaillons avec MENAO pour vous trouver des artisans vérifiés. »",
        link: "Adresse de la page",
        offline: "Page hors ligne : elle répond « introuvable ».",
        save: "Enregistrer la page",
        saved: "Page enregistrée.",
      },
      space: {
        title: "Espace partenaire",
        lead: "Lien privé à transmettre au partenaire : ses chiffres, ses montants, ses liens et son kit, sans compte à créer.",
        none: "Aucun lien pour l'instant.",
        link: "Lien de l'espace partenaire",
        create: "Créer le lien",
        renew: "Renouveler le lien",
        renewHint: "Renouveler désactive l'ancien lien.",
        renewed: "Nouveau lien créé.",
      },
      kit: {
        title: "Kit partenaire",
        lead: "Extraits à transmettre au partenaire, à coller sur son site. Aucun cookie, aucun traceur.",
        link: "Lien texte",
        button: "Bouton",
        widget: "Widget (formulaire intégré, hauteur automatique)",
        iframe: "Widget sans script (iframe seule)",
        copy: "Copier",
        copied: "Copié",
        disclosure:
          "Un créateur de contenu doit signaler le partenariat (« Publicité » ou « Collaboration commerciale »), loi du 9 juin 2023.",
      },
      back: "Tous les partenaires",
    },
    // Parrainages entre artisans dans le back-office (F-60, ADR 0137 et 0143).
    referrals: {
      title: "Parrainages",
      intro:
        "Artisans inscrits avec le code d'un confrère. Au premier paiement du filleul, le parrain gagne un mois offert (12 par an au plus). Le filleul reçoit un cadeau de bienvenue à la validation de son dossier : sa demande arrive dans les tickets (« Récompense »).",
      how: "Chaque artisan validé reçoit un code de 8 caractères à sa première visite de « Mon profil », avec le lien menao.fr/p/<code>/pro. Le confrère qui s'inscrit par ce lien, ou en saisissant le code, devient son filleul.",
      summary: {
        pending: "En attente",
        pendingHint: "Filleul inscrit, pas encore de paiement",
        rewarded: "Récompensés",
        rewardedHint: "Premier paiement du filleul reçu",
        months: "Mois offerts posés",
        monthsHint: (n: number) =>
          n === 0 ? "Aucun mois en attente de pose" : `${n} en attente de la prochaine facture`,
        gifts: "Cadeaux à envoyer",
        giftsHint: (n: number) =>
          n === 0 ? "Aucun cadeau à choisir" : `${n} à choisir par les filleuls`,
      },
      filtersLabel: "Filtrer les parrainages",
      filters: {
        tous: "Tous",
        en_attente: "En attente",
        recompense: "Récompensés",
        annule: "Annulés",
      } as Record<"tous" | "en_attente" | "recompense" | "annule", string>,
      status: {
        en_attente: "En attente",
        recompense: "Récompensé",
        annule: "Annulé",
      } as Record<"en_attente" | "recompense" | "annule", string>,
      columns: {
        date: "Inscription",
        referrer: "Parrain",
        referred: "Filleul",
        status: "Statut",
        months: "Récompenses",
        action: "Action",
      },
      month: {
        applique: "posé",
        a_appliquer: "en attente",
      } as Record<"applique" | "a_appliquer", string>,
      monthOf: (who: string, state: string) => `${who} : mois ${state}`,
      gift: {
        a_choisir: "cadeau à choisir",
        a_envoyer: "cadeau à envoyer",
        envoye: "cadeau envoyé",
      } as Record<"a_choisir" | "a_envoyer" | "envoye", string>,
      capped: "plafond de 12 mois atteint",
      referrerShort: "Parrain",
      referredShort: "Filleul",
      noMonth: "Aucune pour l'instant",
      rewardedOn: (date: string) => `Récompensé le ${date}`,
      cancelled: (reason: string) => `Annulé : ${reason}`,
      empty: "Aucun parrainage pour l'instant.",
      cancelReason: "Motif de l'annulation",
      cancel: "Annuler",
      cancelHint:
        "Seulement avant la récompense ; aucun mois ne sera offert et le cadeau pas encore choisi est retiré.",
      cancelDone: "Parrainage annulé.",
      errors: { reason: "Indiquez le motif de l'annulation." },
    },
    subscriptions: {
      title: "Abonnements des artisans",
      intro:
        "L'abonnement des artisans est le seul revenu de MENAO, encaissé par Stripe. Montants HT au tarif des formules, hors remises et coupons.",
      searchLabel: "Rechercher un abonnement",
      searchPlaceholder: "Entreprise, SIRET, e-mail ou formule",
      filtersLabel: "Filtrer les abonnements",
      filters: {
        tous: "Tous",
        actifs: "Actifs",
        essais: "En essai",
        impayes: "Impayés",
        fin_programmee: "Fin programmée",
        resilies: "Résiliés",
      } as Record<string, string>,
      summary: {
        mrr: "Revenu mensuel récurrent",
        mrrHint: (n: number) =>
          n === 0
            ? "Aucun abonnement payant pour le moment."
            : n === 1
              ? "1 abonnement payant, HT par mois."
              : `${n} abonnements payants, HT par mois.`,
        trials: "En période d'essai",
        trialsHint: (amount: string) => `${amount} HT par mois à la fin des essais.`,
        unpaid: "Impayés",
        unpaidHint: (amount: string) => `${amount} HT par mois en jeu ; Stripe relance l'artisan.`,
        cancelled: "Résiliations (30 jours)",
        churn: (rate: string) => `Taux de désabonnement : ${rate}.`,
        churnHint:
          "Abonnements en cours il y a 30 jours et résiliés depuis, parmi tous ceux en cours il y a 30 jours.",
        scheduled: "Fins programmées",
        scheduledHint: "Résiliation demandée pour la fin de la période en cours.",
      },
      plans: {
        title: "Par formule",
        plan: "Formule",
        price: "Prix HT par mois",
        paying: "Payants",
        trials: "En essai",
        mrr: "Revenu mensuel",
      },
      noPlan: (n: number) =>
        n > 1
          ? `${n} abonnements payants n'ont pas de formule reconnue : ils ne sont pas comptés dans le revenu.`
          : "1 abonnement payant n'a pas de formule reconnue : il n'est pas compté dans le revenu.",
      columns: {
        artisan: "Artisan",
        plan: "Formule",
        situation: "Situation",
        next: "Échéance",
        since: "Depuis",
      },
      situations: {
        actifs: "Actif",
        essais: "En essai",
        impayes: "Impayé",
        fin_programmee: "Fin programmée",
        resilies: "Résilié",
        autres: "Autre",
      } as Record<string, string>,
      unknownPlan: "Formule inconnue",
      perMonth: (amount: string) => `${amount} HT par mois`,
      trialUntil: (date: string) => `Essai jusqu'au ${date}`,
      renewsOn: (date: string) => `Prochaine échéance le ${date}`,
      endsOn: (date: string) => `Se termine le ${date}`,
      endedOn: (date: string) => `Terminé le ${date}`,
    },
    webhooks: {
      title: "Notifications Stripe et DocuSeal",
      intro:
        "Stripe et DocuSeal préviennent MENAO à chaque paiement, abonnement, compte d'artisan ou signature. Si le traitement échoue, le service renvoie la notification (pendant 3 jours pour Stripe, 48 heures pour DocuSeal) : en attendant, les données concernées peuvent être en retard.",
      help: "Une notification reste en échec ? Vérifiez l'état de Supabase et du service concerné. Une fois le problème réglé, renvoyez-la depuis le tableau de bord du service (Stripe : Développeurs, puis Événements) ou attendez la tentative suivante.",
      filtersLabel: "Filtrer les notifications",
      filters: {
        echecs: "En échec",
        retablies: "Rétablies",
        toutes: "Toutes",
      } as Record<string, string>,
      columns: {
        received: "Reçue",
        event: "Notification",
        state: "État",
        failures: "Échecs",
        error: "Dernière erreur",
      },
      sources: { stripe: "Stripe", docuseal: "DocuSeal", resend: "Resend" } as Record<
        string,
        string
      >,
      states: {
        en_echec: "En échec",
        bloquee: "Bloquée",
        retablie: "Rétablie",
        traitee: "Traitée",
        en_cours: "En cours",
      } as Record<string, string>,
      events: {
        "customer.subscription.created": "Abonnement créé",
        "customer.subscription.updated": "Abonnement modifié",
        "customer.subscription.deleted": "Abonnement terminé",
        "customer.subscription.paused": "Abonnement mis en pause",
        "customer.subscription.resumed": "Abonnement repris",
        "checkout.session.completed": "Paiement validé",
        "checkout.session.async_payment_succeeded": "Paiement différé réussi",
        "checkout.session.async_payment_failed": "Paiement différé échoué",
        "checkout.session.expired": "Paiement abandonné",
        "account.updated": "Compte Stripe d'un artisan mis à jour",
        "form.completed": "Signature terminée",
        "form.declined": "Signature refusée",
        "email.received": "Factures reçues par e-mail",
      } as Record<string, string>,
      lastFailure: (date: string) => `dernier échec le ${date}`,
      blockedHint: "Ni traitée ni en échec un quart d'heure après sa réception.",
      empty: "Aucune notification dans cette catégorie.",
      emptyFailures: "Aucune notification en échec : tout est à jour.",
    },
    // Entreprises reliées à la plateforme agréée SUPER PDP (lot 120, F-313, ADR 0504).
    einvoices: {
      title: "Factures électroniques",
      intro:
        "Entreprises reliées à la plateforme agréée SUPER PDP : MENAO relève leurs factures reçues toutes les 15 minutes et renvoie les statuts « Prise en charge » et « Refusée ».",
      help: "Erreur « jeton » : l'accès a été retiré ou a expiré, l'entreprise passe « À reconnecter ». Erreur « plateforme » ou « reseau » : la relève suivante reprend où elle s'était arrêtée. Un statut en échec 5 fois de suite reste à renvoyer à la main.",
      empty: "Aucune entreprise reliée pour le moment.",
      columns: {
        company: "Entreprise",
        state: "État",
        lastSync: "Dernière relève",
        received: "Reçues",
        statuses: "Statuts",
        error: "Dernière erreur",
      },
      env: { sandbox: "Bac à sable", production: "Production" } as Record<string, string>,
      states: {
        en_cours: "Vérification en cours",
        transfert: "Transfert en cours",
        reliee: "Reliée",
        ailleurs: "Reçoit ailleurs",
        refusee: "Non validée",
        a_reconnecter: "À reconnecter",
        deliee: "Déliée",
      } as Record<string, string>,
      neverSynced: "Jamais",
      statuses: (pending: number, failed: number) =>
        failed > 0
          ? `${pending} en attente · ${failed} en échec`
          : pending > 0
            ? `${pending} en attente`
            : "À jour",
      connectedOn: (day: string) => `reliée le ${day}`,
      errorOn: (day: string) => `le ${day}`,
      unnamed: "Entreprise sans nom",
      // Ventes aux particuliers (lot 121, F-315, ADR 0505) : l'équipe corrige les refus.
      ereporting: {
        column: "Ventes aux particuliers",
        by: { menao: "MENAO déclare", autre: "Un autre déclare" } as Record<string, string>,
        notAnswered: "Pas encore répondu",
        sent: (sent: number, failed: number) =>
          failed > 0 ? `${sent} transmis · ${failed} en correction` : `${sent} transmis`,
        declaration: {
          envoyee: (day: string) => `au ${day} · envoyée`,
          acceptee: (day: string) => `au ${day} · acceptée`,
          refusee: (day: string) => `au ${day} · refusée par le fisc`,
        } as Record<string, (day: string) => string>,
        help: "Un élément refusé 5 fois, ou une déclaration refusée par le fisc, est à corriger par l'équipe dans SUPER PDP (supprimer puis recréer l'élément corrigé). Erreur « regime_tva » : l'entreprise n'a pas confirmé sa TVA, rien n'est transmis.",
      },
      // Factures envoyées aux clients pros (lot 122, F-317, ADR 0506).
      emissions: {
        title: "Factures envoyées",
        empty: "Aucun envoi à surveiller.",
        columns: {
          company: "Entreprise",
          invoice: "Facture",
          detail: "Motif ou contrôle",
          state: "État",
        },
        states: {
          a_envoyer: "Nouvel essai à venir",
          en_correction: "Rejetée avant envoi",
          rejetee: "Rejetée",
          refusee: "Refusée par le client",
          litige: "En litige",
          suspendue: "Suspendue",
          deposee: "Sans nouvelles",
          recue: "Sans nouvelles",
        } as Record<string, string>,
        // Motifs connus (lot 122) ; une règle BR-… reste affichée telle quelle.
        errors: {
          vendeur: "Vendeur différent de l'entreprise reliée",
          acheteur: "Acheteur différent du client",
          validation: "Refusée par la plateforme",
          pdf: "PDF impossible à fabriquer",
          interne: "Erreur inattendue",
          reseau: "Réseau",
          plateforme: "Plateforme indisponible",
          siren_client: "SIREN du client manquant",
          siren: "SIREN de l'entreprise manquant",
          adresse: "Adresse manquante",
          nom: "Nom manquant",
          tva: "TVA incohérente",
          totaux: "Totaux incohérents",
          negatif: "Montant négatif",
        } as Record<string, string>,
        attempts: (n: number) => (n > 1 ? `${n} essais` : `${n} essai`),
        retry: "Renvoyer",
        retrying: "Envoi…",
        retried: "Repart à la prochaine relève",
        retryFailed: "Impossible de la renvoyer.",
        help: "« Rejetée avant envoi » : la facture ne passe pas un contrôle (code BR-…), son vendeur n'est pas l'entreprise reliée, ou une donnée manque (SIREN, adresse, totaux…). Corriger la fiche de l'entreprise ou du client, puis « Renvoyer ». Un refus du client se corrige par l'artisan (avoir puis nouvelle facture). « Sans nouvelles » : déposée depuis plus de 5 jours sans réponse de la plateforme du client.",
      },
    },
    // Factures de MENAO lui-même en facture électronique (lot 123, lot F, F-319, ADR 0507).
    menaoInvoices: {
      title: "Factures de MENAO",
      views: { envoyees: "Envoyées", recues: "Reçues" },
      month: "Mois",
      export: "Export du mois",
      closed:
        "Envoi fermé : les factures Stripe ne partent pas encore en facture électronique (interrupteur « factures_menao_actives »).",
      account: (name: string) => `Compte SUPER PDP : ${name}`,
      noAccount: "Compte SUPER PDP de Menao France pas encore relu.",
      lastSync: (when: string) => `Dernière relève : ${when}`,
      syncError: (code: string) => `Dernière relève interrompue (${code}).`,
      tiles: {
        sent: "Envoyées ce mois",
        cashed: "Encaissées",
        noPlatform: "Sans plateforme",
        toFix: "À corriger",
      },
      sentEmpty: "Aucune facture de MENAO ce mois-ci.",
      receivedEmpty: "Aucune facture reçue ce mois-ci.",
      columns: {
        client: "Client",
        supplier: "Fournisseur",
        number: "Numéro",
        date: "Date",
        amount: "Montant TTC",
        state: "État",
      },
      creditNote: "Avoir",
      noArtisan: "Client Stripe inconnu",
      states: {
        a_envoyer: "À envoyer",
        sans_plateforme: "Copie PDF · sans plateforme",
        en_correction: "Rejetée avant envoi",
        deposee: "Déposée",
        recue: "Reçue",
        prise_en_charge: "Prise en charge",
        approuvee: "Approuvée",
        litige: "En litige",
        suspendue: "Suspendue",
        refusee: "Refusée par le client",
        rejetee: "Rejetée",
        encaissee: "Encaissée",
      } as Record<string, string>,
      received: {
        prise_en_charge: "Prise en charge",
        refusee: "Refusée",
        pending: "Statut à renvoyer",
      },
      pdf: "PDF",
      pdfFailed: "PDF indisponible.",
      refuse: "Refuser",
      refuseTitle: "Refuser cette facture",
      refuseReason: "Motif",
      refuseNote: "Message au fournisseur (facultatif)",
      refuseSubmit: "Refuser la facture",
      refusing: "Envoi…",
      refuseFailed: "Impossible de la refuser.",
      cancel: "Annuler",
      reasons: {
        prix: "Prix ou quantités erronés",
        deja_payee: "Déjà payée",
        pas_pour_nous: "Pas pour Menao France",
        doublon: "Doublon",
        autre: "Autre motif",
      } as Record<string, string>,
      sentHelp:
        "Chaque facture Stripe (abonnement, recharge, avoir) part en facture électronique par le compte SUPER PDP de Menao France. « Copie PDF · sans plateforme » : l'artisan n'a pas encore d'adresse dans l'annuaire, il garde le PDF de Stripe. « Rejetée avant envoi » : corriger la fiche de l'entreprise (SIREN, adresse), puis « Renvoyer ».",
      receivedHelp:
        "Les fournisseurs français de Menao France l'envoient par leur plateforme. « Prise en charge » part tout seul ; refuser reste un geste de l'admin, avec un motif.",
    },
    /** Paramètres de la plateforme : décisions [À VALIDER] réglables par un admin. */
    settings: {
      title: "Paramètres de la plateforme",
      on: "Activé",
      off: "Désactivé",
      enable: "Activer",
      disable: "Désactiver",
      clientRatingsVisible: "Notes des clients visibles des artisans (F-23)",
      clientRatingsVisibleHelp:
        "Les artisans validés qui reçoivent une demande voient la moyenne des notes du client par les autres artisans (jamais les commentaires). À activer seulement après validation juridique (décision D11) et mise à jour de la politique de confidentialité.",
    },
    clientRatings: {
      title: "Notes des artisans sur ce client",
      empty: "Aucune note pour le moment.",
      item: (artisan: string, date: string) => `${artisan} · ${date}`,
      values: (welcome: number, clarity: number, payment: number) =>
        `Accueil ${welcome}\u00a0% · Clarté ${clarity}\u00a0% · Paiements ${payment}\u00a0%`,
    },
    references: {
      title: "Métiers et travaux",
      intro:
        "Ces listes servent à l'inscription des artisans, aux demandes des particuliers et à leur analyse par l'IA. Une entrée désactivée n'est plus proposée ; les dossiers et demandes qui la citent ne changent pas. Chaque modification est inscrite au journal d'audit.",
      sections: { metier: "Métiers", travail: "Travaux", piece: "Pièces" } as Record<
        string,
        string
      >,
      hints: {
        metier: "Corps de métier choisis par les artisans et reconnus dans les demandes.",
        travail: "Spécialités de chaque métier.",
        piece: "Pièces concernées par une demande.",
      } as Record<string, string>,
      newLabel: {
        metier: "Nouveau métier",
        travail: "Nouveau travail",
        piece: "Nouvelle pièce",
      } as Record<string, string>,
      tradeLabel: "Métier",
      add: "Ajouter",
      codeHint:
        "Le code est tiré du libellé et ne change plus : il est repris par les dossiers, les demandes et l'IA.",
      code: (code: string) => `code ${code}`,
      artisans: (n: number) => (n === 0 ? null : n === 1 ? "1 artisan" : `${n} artisans`),
      demandes: (n: number) => (n === 0 ? null : n === 1 ? "1 demande" : `${n} demandes`),
      inactive: "Désactivée",
      renameShort: "Renommer",
      rename: (label: string) => `Renommer ${label}`,
      works: (n: number) => (n === 0 ? "aucun travail" : n === 1 ? "1 travail" : `${n} travaux`),
      renameLabel: "Libellé",
      save: "Enregistrer",
      deactivate: "Désactiver",
      activate: "Réactiver",
      up: (label: string) => `Monter ${label}`,
      down: (label: string) => `Descendre ${label}`,
      added: (label: string) => `« ${label} » est ajouté en fin de liste.`,
      renamed: "Libellé enregistré.",
      noWork: "Aucun travail pour ce métier.",
      errors: {
        label:
          "Indiquez un libellé de 100 caractères au plus, avec au moins une lettre ou un chiffre.",
        duplicate: "Une entrée porte déjà ce code : choisissez un autre libellé.",
        trade: "Choisissez le métier de ce travail.",
      },
    },
    journal: {
      title: "Journal d'audit",
      intro:
        "Les actions de l'équipe MENAO et les actions automatiques : qui a fait quoi, quand et sur quoi.",
      searchLabel: "Rechercher dans le journal",
      searchPlaceholder: "Auteur, entreprise, personne, motif…",
      filtersLabel: "Filtrer le journal",
      filters: {
        tous: "Tout",
        artisans: "Artisans",
        comptes: "Comptes",
        moderation: "Modération",
        litiges: "Litiges",
        listes: "Listes",
        automatique: "Automatique",
      } as Record<string, string>,
      columns: { when: "Date", action: "Action", target: "Concerne", actor: "Par" },
      automatic: "MENAO (automatique)",
      unknownActor: "Compte supprimé",
      open: "Ouvrir la fiche",
      // Un libellé par code écrit par la base (F-267) : la liste vient de @menao/core, un test
      // vérifie qu'elle couvre toutes les migrations.
      actions: {
        "agents.minutes_offertes": "Minutes de voix offertes",
        "artisan.valide": "Dossier validé",
        "artisan.refuse": "Dossier refusé",
        "artisan.complement": "Complément demandé",
        "artisan.suspendu": "Fiche artisan suspendue",
        "artisan.reactive": "Fiche artisan réactivée",
        "artisan.suspendu_auto": "Fiche suspendue : document obligatoire expiré",
        "artisan.reactive_auto": "Fiche réactivée : documents obligatoires à jour",
        "artisan.radie": "Artisan radié",
        "artisan.controle_tire": "Contrôle aléatoire : dossier tiré au sort",
        "artisan.controle_conforme": "Contrôle aléatoire : conforme",
        "artisan.controle_non_conforme": "Contrôle aléatoire : non conforme",
        "avis.masque": "Avis masqué",
        "avis.republie": "Avis republié",
        "avis_google.saisis": "Avis Google saisis",
        "avis_google.retires": "Avis Google retirés",
        "certification.verifiee": "Certification vérifiée",
        "certification.annulee": "Vérification d'une certification annulée",
        "code_essai.cree": "Code d'essai créé",
        "code_essai.desactive": "Code d'essai désactivé",
        "commercial.alertes": "Alertes du conseiller réglées",
        "commercial.annonce": "Annonce publiée aux conseillers",
        "commercial.annonce_retiree": "Annonce aux conseillers retirée",
        "commercial.coach_reglages": "Réglages du copilote des conseillers",
        "commercial.contrat": "Contrat du conseiller enregistré",
        "commercial.cree": "Conseiller ajouté",
        "commercial.defi": "Défi des conseillers enregistré",
        "commercial.facture_payee": "Relevé du conseiller payé",
        "commercial.prime_annulee": "Prime du conseiller annulée",
        "commercial.prospects_liberes": "Prospects du conseiller libérés",
        "commercial.prospects_transferes": "Prospects du conseiller transférés",
        "commercial.rythme": "Rythme du conseiller modifié",
        "commercial.statut": "Statut du conseiller modifié",
        "commercial.zone": "Secteur du conseiller modifié",
        "commercial.zone_ajoutee": "Secteur ajouté au conseiller",
        "commerciaux.primes_payees": "Primes des conseillers payées",
        "commerciaux.reglages_primes": "Barème des primes modifié",
        "compte.suspendu": "Accès au compte suspendu",
        "compte.retabli": "Accès au compte rétabli",
        "compte.lien_mot_de_passe": "Lien de réinitialisation du mot de passe envoyé",
        "compte.export": "Données du compte exportées (RGPD)",
        "compte.efface": "Compte effacé",
        "compte_essai.supprime": "Compte d'essai supprimé",
        "conversation.consultee": "Conversation du chantier consultée",
        "demande.transmise": "Demandes vérifiées et transmises aux artisans",
        "demande.bloquee": "Demandes retenues : particulier à vérifier",
        "demande.signalement": "Signalement d'une demande décidé (retenu ou non)",
        "demande.nouvelle_selection": "Nouvelle sélection d'artisans envoyée au particulier",
        "demandes.ouverture": "Date d'ouverture des demandes et code SMS réglés",
        "demo_commerciale.activee": "Démonstration de l'espace conseiller activée",
        "demo_commerciale.desactivee": "Démonstration de l'espace conseiller désactivée",
        "demo_commerciale.lien_change": "Lien de démonstration renouvelé",
        "document.valide": "Document validé",
        "document.refuse": "Document refusé",
        "equipe.invitation": "Membre de l'équipe MENAO invité",
        "equipe.acces": "Accès d'un membre de l'équipe MENAO modifié",
        "equipe.retrait": "Membre de l'équipe MENAO retiré",
        "equipe_artisan.invitation": "Membre invité dans l'équipe d'un artisan",
        "equipe_artisan.role": "Rôle d'un membre de l'équipe changé",
        "equipe_artisan.suspension": "Membre de l'équipe suspendu",
        "equipe_artisan.reactivation": "Membre de l'équipe réactivé",
        "equipe_artisan.retrait": "Membre retiré de l'équipe d'un artisan",
        "equipe_artisan.chantier": "Équipe du chantier modifiée",
        "equipe_artisan.chantiers": "Chantiers d'un membre de l'équipe modifiés",
        "factures_menao.renvoi": "Facture de MENAO renvoyée",
        "factures_menao.refus": "Facture reçue par MENAO refusée",
        "lancement.import": "Tableau de lancement importé",
        "lancement.reglages": "Réglages du lancement modifiés",
        "lancement.rythme": "Rythme du lancement modifié",
        "lancement.code_enregistre": "Code de lancement enregistré",
        "lancement.membre_enregistre": "Membre du lancement enregistré",
        "lancement.membre_supprime": "Membre du lancement retiré",
        "lancement.statut": "Tâche du lancement mise à jour",
        "lancement.tache_enregistree": "Tâche du lancement enregistrée",
        "lancement.tache_supprimee": "Tâche du lancement supprimée",
        "lancement.taches_copiees": "Tâches du lancement copiées",
        "litige.pris_en_charge": "Litige pris en charge",
        "litige.rendu": "Litige rendu à l'équipe",
        "litige.reponse": "Réponse de l'équipe au litige",
        "litige.clos": "Litige clos",
        "message.masque": "Message masqué",
        "message.republie": "Message republié",
        objectif_demandes: "Objectif de demandes modifié",
        "parrainage.annule": "Parrainage annulé",
        "partenaire.cree": "Partenaire ajouté",
        "partenaire.modifie": "Partenaire modifié",
        "partenaire.lien_espace": "Espace du partenaire relié",
        "partenaire.page": "Page du partenaire modifiée",
        "partenaires.commission_annulee": "Commission du partenaire annulée",
        "partenaires.commission_verifiee": "Commission du partenaire vérifiée",
        "partenaires.commissions_payees": "Commissions des partenaires payées",
        "partenaires.reglages": "Réglages des partenaires modifiés",
        platform_setting: "Réglage de la plateforme modifié",
        "prospects.import": "Prospects importés",
        "pub.campagne_enregistree": "Campagne publicitaire enregistrée",
        "pub.campagne_rattachee": "Campagne publicitaire rattachée",
        "pub.depense_saisie": "Dépense publicitaire saisie",
        "referentiel.ajoute": "Entrée ajoutée",
        "referentiel.renomme": "Libellé modifié",
        "referentiel.active": "Entrée réactivée",
        "referentiel.desactive": "Entrée désactivée",
        "referentiel.deplace": "Entrée déplacée",
        "ticket.indesirable": "Message classé indésirable",
        "ticket.retabli": "Message rétabli dans la boîte",
      } satisfies Record<AuditAction, string> as Record<string, string>,
      kinds: { metier: "Métier", travail: "Travail", piece: "Pièce" } as Record<string, string>,
      details: {
        motif: (value: string) => `Motif : ${value}`,
        message: (value: string) => `Message : ${value}`,
        before: (value: string) => `Ancien libellé : ${value}`,
        up: "monté dans la liste",
        down: "descendu dans la liste",
      },
    },
    ai: {
      // Minutes de voix des agents IA des artisans (F-82, ADR 0231).
      // Recharges de minutes vendues (ADR 0233).
      topUps: {
        title: "Recharges de minutes, ce mois-ci",
        empty: "Aucune recharge vendue ce mois-ci.",
        sold: "Recharges vendues",
        revenue: "Encaissé HT",
        minutes: "Minutes vendues",
        margin: "Marge estimée",
        marginHint: "Si toutes les minutes sont utilisées, à 0,09 € la minute.",
      },
      voice: {
        title: "Minutes de voix des artisans, ce mois-ci",
        intro:
          "Secrétaires dédiées, devis dictés en conversation et rappels : minutes comptées pour chaque artisan. Coût estimé à 0,09 € la minute.",
        empty: "Aucune minute utilisée ce mois-ci.",
        company: "Entreprise",
        plan: "Formule",
        calls: "Appels",
        minutes: "Minutes",
        cost: "Coût estimé",
        error: "Le suivi des minutes est momentanément indisponible.",
      },
      title: "Suivi de l'IA",
      intro:
        "Appels aux modèles d'IA : analyse des demandes, transcription de la voix et dictée des devis. Ce suivi ne garde aucune donnée personnelle. Le coût exact se lit dans les consoles des fournisseurs.",
      periodsLabel: "Choisir la période",
      periods: { "1": "24 heures", "7": "7 jours", "30": "30 jours" } as Record<string, string>,
      summary: {
        calls: "Appels aux modèles",
        callsHint: (n: number) =>
          n === 0
            ? "Aucun appel sur la période."
            : "Un second appel compte quand le premier est peu sûr.",
        failures: "Échecs",
        failuresHint: (n: number) =>
          n === 0
            ? "Aucun échec sur la période."
            : n === 1
              ? "1 réponse illisible, refusée ou en erreur."
              : `${n} réponses illisibles, refusées ou en erreur.`,
        unsure: "Réponses peu sûres",
        unsureHint: "Le modèle de repli, plus puissant, reprend alors la demande.",
        audio: "Audio transcrit",
        audioHint: "Dictées des particuliers et des artisans.",
      },
      functions: {
        title: "Par fonction",
        name: "Fonction",
        calls: "Appels",
        ok: "Réussis",
        unsure: "Peu sûrs",
        invalid: "Illisibles",
        refused: "Refus",
        errors: "Erreurs",
        latency: "Latence médiane",
        latencyHint: (p95: string) => `95 % sous ${p95}`,
        volume: "Volume",
      },
      functionNames: {
        "analyze-need": "Analyse des demandes",
        transcribe: "Transcription de la voix",
        "quote-from-voice": "Dictée des devis",
        "read-document": "Lecture des documents",
        "suggest-need": "Suggestions de saisie",
        "describe-photo": "Description des photos",
        "read-expense": "Lecture des factures fournisseurs",
        "pro-assistant": "Assistant des pages Pro",
      } as Record<string, string>,
      models: { title: "Par modèle", model: "Modèle", calls: "Appels", failures: "Échecs" },
      daily: {
        title: "Appels par jour",
        legendCalls: "Appels",
        legendFailures: "Échecs",
        day: (day: string, calls: number, failures: number) =>
          `${day} : ${calls} appel${calls > 1 ? "s" : ""}, ${failures} échec${failures > 1 ? "s" : ""}`,
      },
      recent: {
        title: "Derniers échecs",
        intro: "Les 20 derniers, toutes périodes confondues.",
        empty: "Aucun échec enregistré.",
        open: "Voir la demande",
      },
      outcomes: {
        ok: "Réussi",
        peu_sur: "Peu sûr",
        invalide: "Réponse illisible",
        refus: "Refus du modèle",
        erreur: "Erreur d'appel",
      } as Record<string, string>,
      tokens: (input: string, output: string) => `${input} jetons en entrée, ${output} en sortie`,
      audioMinutes: (minutes: string) => `${minutes} min d'audio`,
      empty: "Aucun appel sur cette période.",
    },
    tickets: {
      // Horaires d'accueil de l'équipe (F-81, ADR 0230).
      reception: {
        title: "Horaires d'accueil",
        intro:
          "Manon s'en sert pour dire quand l'équipe rappelle. Plus tard, ils aiguilleront la ligne téléphonique : l'équipe aux heures d'accueil, Manon le reste du temps.",
        openNow: (time: string) => `Ouvert maintenant, jusqu'à ${time}`,
        closedNow: (when: string) => `Fermé, réouverture ${when}`,
        closedUnknown: "Fermé, aucune plage d'ouverture dans les deux semaines",
        hoursTitle: "Plages de la semaine",
        hoursText: "Heure de Paris. Plusieurs plages par jour pour une pause.",
        hoursSave: "Enregistrer les horaires",
        hoursNone: "Aucune plage : l'accueil est toujours fermé.",
        closuresTitle: "Fermetures",
        closures: "Fermetures exceptionnelles",
        closuresHint: "Une date par ligne, par exemple 24/12/2026.",
        holidays: "Fermé les jours fériés (France métropolitaine)",
        closuresSave: "Enregistrer les fermetures",
        saved: "Enregistré.",
        readOnly: "Seuls les administrateurs modifient les horaires.",
        summaryDays: ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"],
      },
      title: "Boîte de réception",
      types: {
        dossier_recherche: "Dossier de recherche",
        contact: "Message de la page Contact",
        suppression_compte: "Demande de suppression de compte (RGPD, réponse sous un mois)",
        expertise: "Expertise d'un autre corps de métier (signalée par un artisan)",
        reserves: "Levée des réserves non confirmée (30 jours après le signalement)",
        avis: "Avis signalé",
        message: "Message signalé",
        litige: "Litige sur un chantier",
        recompense: "Récompense à expédier (tenue de niveau ou cadeau de bienvenue)",
        demande_sans_reponse:
          "Demande sans réponse : aucun artisan n'a accepté (72 h écoulées ou refus)",
        particulier_a_verifier:
          "Demande retenue : correspondance avec un artisan inscrit (recoupement automatique)",
        faux_particulier: "Faux particulier signalé par un artisan",
        accompagnement:
          "Nouvel artisan à accompagner : demandes reçues sans être choisi (alerte automatique)",
        invitation_artisan:
          "Invitation d'un artisan par un client : le rappeler (« Un de vos clients vous recommande »)",
        rappel_pro: "Artisan à rappeler (demande faite depuis l'assistant des pages Pro)",
        // Lot 117 (ADR 0501) : mauvaise demande signalée, décision sous 48 heures.
        demande_signalee: "Demande signalée par l'artisan (décision sous 48 h)",
      },
      dispute: {
        chantier: (title: string, status: string) => `Chantier : ${title} (${status})`,
        category: (label: string) => `Nature : ${label}`,
        thread: "Échanges avec le déclarant",
        reporter: "Déclarant",
        support: "Équipe MENAO",
        replyLabel: "Réponse au déclarant",
        replyToAccount:
          "Le déclarant reçoit votre réponse dans son espace (« Mes échanges avec MENAO »), avec une notification.",
        replyByEmail: (email: string) =>
          `Le déclarant n'a pas de compte : votre réponse lui est envoyée par e-mail à ${email}.`,
        replySubmit: "Répondre",
        decisionLegend: "Décision",
        outcomes: {
          reprise: "Reprise du chantier (retour à l'état d'avant le litige)",
          annulation: "Annulation du chantier",
        },
        decisionLabel: "Explication de la décision (envoyée aux deux parties)",
        decide: "Clore le litige",
      },
      // Réponses types du SAV (ADR 0159) : préremplissent la réponse, toujours relue avant l'envoi.
      templates: {
        label: "Réponse type",
        choose: "Choisir une réponse type (facultatif)",
        common: [
          {
            label: "Accusé de réception",
            body: "Bonjour,\n\nMerci pour votre message : l'équipe MENAO l'a bien reçu et revient vers vous très vite.\n\nBonne journée,\nL'équipe MENAO",
          },
          {
            label: "Demande réglée",
            body: "Bonjour,\n\nNous espérons que votre demande est réglée. Si besoin, répondez simplement à ce message.\n\nBonne journée,\nL'équipe MENAO",
          },
        ],
        byType: {
          demande_sans_reponse: [
            {
              label: "Proposer d'autres artisans",
              body: "Bonjour,\n\nLes artisans contactés n'ont pas pu donner suite à votre demande. D'autres artisans vérifiés de votre secteur peuvent la recevoir : choisissez-les depuis votre projet, sans tout ressaisir. Si aucun ne vous convient, répondez-nous et nous chercherons avec vous, y compris un peu plus loin.\n\nL'équipe MENAO",
            },
          ],
          litige: [
            {
              label: "Prise en charge du signalement",
              body: "Bonjour,\n\nNous avons bien reçu votre signalement. L'équipe qualité contacte l'autre partie sous 48 h pour recueillir sa version, puis revient vers vous pour chercher une solution amiable.\n\nL'équipe MENAO",
            },
          ],
          faux_particulier: [
            {
              label: "Remercier l'artisan",
              body: "Bonjour,\n\nMerci pour votre signalement. L'équipe MENAO vérifie cette demande en toute discrétion et prendra les mesures nécessaires si elle se confirme.\n\nL'équipe MENAO",
            },
          ],
          suppression_compte: [
            {
              label: "Suppression en cours",
              body: "Bonjour,\n\nNous avons bien reçu votre demande de suppression de compte. Elle sera traitée dans un délai d'un mois au plus, et nous vous confirmerons sa réalisation par e-mail. Certaines données, comme les factures, sont conservées pendant la durée prévue par la loi.\n\nL'équipe MENAO",
            },
            {
              // À envoyer juste avant « Effacer le compte » (F-261) : l'adresse est ensuite remplacée.
              label: "Suppression effectuée",
              body: "Bonjour,\n\nVotre compte MENAO est supprimé : vos données personnelles sont effacées. Les documents des chantiers réalisés (devis, factures, procès-verbaux) restent conservés par l'artisan pendant la durée prévue par la loi.\n\nL'équipe MENAO",
            },
          ],
          recompense: [
            {
              label: "Envoi en préparation",
              body: "Bonjour,\n\nVotre envoi est en préparation : nous l'expédions à l'adresse indiquée et vous prévenons dès son départ.\n\nL'équipe MENAO",
            },
          ],
          invitation_artisan: [
            {
              label: "Artisan contacté",
              body: "Bonjour,\n\nMerci pour votre recommandation ! Nous avons contacté l'artisan de votre part pour lui présenter MENAO. Nous vous tiendrons au courant s'il nous rejoint.\n\nL'équipe MENAO",
            },
          ],
          dossier_recherche: [
            {
              label: "Recherche en cours",
              body: "Bonjour,\n\nNous avons bien reçu votre dossier. Nous recherchons un artisan vérifié pour votre projet et revenons vers vous dans les meilleurs délais.\n\nL'équipe MENAO",
            },
          ],
        } as Record<string, readonly { label: string; body: string }[]>,
      },
      // Demandes retenues par le recoupement automatique (ADR 0157).
      // Lot 117 (ADR 0501) : signalement d'une demande par l'artisan, décision sous 48 heures.
      requestReport: {
        title: "Signalement de l'artisan",
        reason: "Motif",
        reasons: {
          injoignable: "Client injoignable",
          faux_particulier: "Faux particulier",
          doublon: "Demande en double",
          pas_serieuse: "Demande pas sérieuse",
        } as Record<string, string>,
        artisan: "Artisan",
        plan: "Formule",
        detail: "Précision de l'artisan",
        attempts: (messages: number, calls: number) =>
          `${messages} message${messages > 1 ? "s" : ""} et ${calls} appel${calls > 1 ? "s" : ""} depuis MENAO`,
        firstAttempt: (date: string) => `premier essai le ${date}`,
        clientReplied: "Le client a répondu depuis le premier essai.",
        noReply: "Aucune réponse du client depuis le premier essai.",
        crossChecks: "Recoupements",
        crossCheck: {
          telephone: "téléphone d'un artisan inscrit",
          nom: "nom d'un artisan inscrit",
          adresse: "adresse d'un artisan inscrit",
        } as Record<string, string>,
        rule: "Sans décision sous 48 heures, le signalement est retenu d'office : la demande ne compte pas.",
        noteLabel: "Note pour l'artisan (facultative)",
        confirm: "Retenir : la demande ne compte pas",
        refuse: "Ne pas retenir",
        confirmed: "Signalement retenu : la demande ne compte pas.",
        refused: "Signalement non retenu : la demande compte.",
        status: {
          en_verification: "En vérification",
          confirme: "Retenu",
          refuse: "Non retenu",
        } as Record<string, string>,
        auto: "retenu d'office",
      },
      // Nouvelle sélection quand plus aucun artisan ne suit le projet (lot 117, ADR 0501).
      selection: {
        title: "Nouvelle sélection",
        intro:
          "Artisans proposés par le classement habituel, sans ceux déjà contactés. Le particulier reçoit la sélection et choisit : rien ne part sans lui.",
        none: "Aucun autre artisan disponible pour ce projet.",
        distance: (km: number) => `${km.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} km`,
        availableNow: "disponible",
        submit: "Envoyer la sélection au particulier",
        pick: "Choisissez au moins un artisan.",
        sent: "Sélection envoyée au particulier.",
      },
      heldRequests: {
        title: "Demandes retenues",
        intro:
          "Le recoupement automatique a trouvé une correspondance avec un artisan inscrit : le détail est dans les notes internes. Vérifiez avant de transmettre.",
        release: "Transmettre aux artisans",
        block: "Bloquer la demande",
        reasonLabel: "Motif du blocage (interne)",
        released: (n: number) =>
          n > 1 ? `${n} demandes transmises aux artisans.` : "Demande transmise à l'artisan.",
        blocked: "Demande bloquée.",
      },
      // Conversation du chantier, consultée depuis un litige ou un message signalé (ADR 0277).
      conversation: {
        title: "Conversation du chantier",
        intro:
          "Les messages entre le client et l'artisan sont privés. Ouvrez-les seulement si le dossier l'exige : chaque consultation est inscrite au journal du back-office.",
        open: "Voir la conversation",
        back: "Retour au ticket",
        notice:
          "Lecture seule. Cette consultation est inscrite au journal du back-office (qui, quand, quel chantier).",
        empty: "Aucun message dans cette conversation.",
        client: "Client",
        artisan: "Artisan",
        deleted: "Compte supprimé",
        reported: "Message signalé",
        hidden: (reason: string) => `Masqué : ${reason}`,
        photo: "Ouvrir la photo",
        file: "Ouvrir le document",
        read: "Lu",
        count: (n: number) => (n === 1 ? "1 message" : `${n} messages`),
        // Maquette du lot 38 : en-tête du chantier, jours, repères à droite.
        readOnly: "Lecture seule",
        between: (artisan: string) => `avec ${artisan}`,
        legendTitle: "Repères",
        legend: {
          client: "Client, à gauche",
          artisan: "Artisan, à droite",
          reported: "Message signalé",
          hidden: "Message masqué, avec son motif",
        },
      },
      reportedMessage: {
        title: "Message concerné",
        hidden: (reason: string) => `Masqué : ${reason}`,
        attachment: "Pièce jointe (photo ou document)",
        reasonLabel: "Motif du masquage (communiqué en interne)",
        hide: "Masquer le message",
        restore: "Rétablir le message",
      },
      review: {
        title: "Avis concerné",
        meta: (author: string, score: number) => `${author} · ${score}\u00a0%`,
        hidden: (reason: string) => `Masqué : ${reason}`,
        reasonLabel: "Motif du masquage (communiqué en interne)",
        hide: "Masquer l'avis",
        republish: "Republier l'avis",
        rule: "Un avis n'est jamais masqué pour la seule raison qu'il est négatif.",
      },
      empty: "Aucun ticket.",
      open: "À traiter",
      closed: "Résolus",
      due: (date: string) => `Réponse attendue le ${date}`,
      late: "En retard",
      contact: "Contact",
      project: "Projet",
      message: "Message",
      noMessage: "Pas de message.",
      status: { ouvert: "Ouvert", en_cours: "En cours", resolu: "Résolu" },
      markInProgress: "Passer en cours",
      markResolved: "Marquer résolu",
      reopen: "Rouvrir",
      // Démarchage reçu par la page Contact (F-267).
      junk: {
        title: "Indésirable",
        text: "Démarchage ou message sans rapport avec MENAO : classez-le sans y répondre.",
        junkText: "Message classé indésirable : il ne demande aucune réponse.",
        mark: "Classer en indésirable",
        restore: "Rétablir dans la boîte",
        badge: "Indésirable",
      },
      // Boîte de réception (ADR 0049).
      intro: "Messages, signalements et litiges à traiter, les plus urgents d'abord.",
      searchLabel: "Rechercher un ticket",
      searchPlaceholder: "Objet, message, e-mail, déclarant ou chantier",
      filtersLabel: "Filtrer les tickets",
      // Chiffres de la boîte de réception (refonte « Nette », ADR 0252).
      figuresLabel: "Boîte de réception en chiffres",
      figuresTodoHint: (disputes: number) =>
        disputes === 0
          ? "aucun litige"
          : disputes === 1
            ? "dont 1 litige"
            : `dont ${disputes} litiges`,
      figuresLateHint: "réponse promise sous 7 jours",
      figuresMineHint: "dont vous êtes responsable",
      filters: {
        a_traiter: "À traiter",
        en_retard: "En retard",
        mes_tickets: "Mes tickets",
        litiges: "Litiges",
        signalements: "Signalements",
        messages: "Messages",
        suppressions: "Suppressions de compte",
        clos: "Clos",
        tous: "Tous",
      } as Record<string, string>,
      columns: {
        ticket: "Ticket",
        declarant: "Déclarant",
        status: "Statut",
        handler: "Pris en charge par",
        due: "Échéance",
      },
      noSubject: "Sans objet",
      nobody: "Personne",
      notesCount: (n: number) => (n > 1 ? `${n} notes internes` : "1 note interne"),
      openTicket: (label: string) => `Ouvrir le ticket : ${label}`,
      back: "Tous les tickets",
      createdOn: (date: string) => `Reçu le ${date}`,
      dueOn: (date: string) => `réponse attendue le ${date}`,
      lateSince: (date: string) => `en retard depuis le ${date}`,
      resolvedOn: (date: string) => `clos le ${date}`,
      declarant: "Déclarant",
      openPerson: "Voir sa fiche",
      linked: "Lié à",
      linkedRequest: "Demande",
      linkedChantier: "Chantier",
      originalMessage: "Message d'origine",
      handling: "Prise en charge",
      handledBy: (name: string) => `Pris en charge par ${name}.`,
      notHandled: "Personne ne s'en occupe pour l'instant.",
      take: "Je m'en occupe",
      release: "Rendre la main",
      notes: "Notes internes",
      notesHint: "Visibles de l'équipe seulement, jamais du déclarant.",
      noNotes: "Aucune note pour le moment.",
      noteLabel: "Nouvelle note",
      addNote: "Ajouter la note",
      noteRequired: "Écrivez la note.",
      noteBy: (name: string, date: string) => `${name} · ${date}`,
      someone: "Un membre de l'équipe",
      statusTitle: "Statut",
    },
    watch: {
      title: "À surveiller",
      renewals: "Renouvellements à vérifier",
      noRenewals: "Aucun renouvellement en attente.",
      expiring: "Documents et certifications arrivant à échéance (30 jours) ou expirés",
      noExpiring: "Aucune échéance proche.",
      columns: {
        artisan: "Artisan",
        document: "Document",
        date: "Fin de validité",
        status: "Échéance",
      },
      certification: (type: string) => `Certification ${type}`,
    },
    mfa: {
      enrollTitle: "Activer la double authentification",
      enrollIntro:
        "L'accès au back-office exige une double authentification. Scannez ce QR code avec une application d'authentification (Google Authenticator, Microsoft Authenticator, 1Password…), puis saisissez le code à 6 chiffres affiché.",
      secretLabel: "Clé à saisir manuellement si vous ne pouvez pas scanner le code",
      qrAlt: "QR code d'activation de la double authentification",
      verifyTitle: "Double authentification",
      verifyIntro:
        "Saisissez le code à 6 chiffres affiché par votre application d'authentification.",
      code: "Code à 6 chiffres",
      submit: "Vérifier",
      invalidCode: "Code incorrect ou expiré. Réessayez.",
      error: "La double authentification n'a pas pu être initialisée. Réessayez.",
    },
    list: {
      title: "Dossiers artisans",
      empty: "Aucun dossier dans cette catégorie.",
      // Nombre de dossiers par statut (onglets) et renvoi depuis un onglet vide.
      tab: (status: string, n: number) =>
        n === 0 ? `${status}, aucun dossier` : `${status}, ${n} dossier${n > 1 ? "s" : ""}`,
      elsewhere: "Des dossiers attendent ailleurs :",
      elsewhereItem: (status: string, n: number) => `${status.toLowerCase()} (${n})`,
      filters: "Filtrer par statut",
      columns: {
        company: "Entreprise",
        siret: "SIRET",
        trades: "Métiers",
        submitted: "Envoyé le",
        alerts: "Points d'attention",
      },
      apeWarning: "APE hors bâtiment",
      open: (name: string) => `Ouvrir le dossier ${deMot(name)}`,
      // Refonte « Nette » (ADR 0252) : chiffres par statut et état de chaque document.
      intro:
        "Vérifiez les documents, l'entreprise et la charte avant de rendre un artisan visible.",
      figuresLabel: "Dossiers par statut",
      stalledHint: "pas encore terminées",
      pendingHint: "les plus anciens en premier",
      validHint: "visibles ou bientôt visibles",
      refusedHint: "SIRET fermé, document absent…",
      suspendedHint: "documents expirés ou impayés",
      documents: "Documents",
      docShort: {
        kbis: "Kbis",
        decennale: "Décennale",
        rc_pro: "RC Pro",
        identite: "Identité",
        urssaf: "URSSAF / MSA",
      } as Record<string, string>,
      docState: {
        valide: "vérifié",
        en_attente: "à vérifier",
        refuse: "refusé",
        manquant: "manquant",
      } as Record<string, string>,
    },
    /** Inscriptions bloquées et relances automatiques (ADR 0219). */
    stalled: {
      title: "Inscriptions en cours",
      intro:
        "Artisans qui n'ont pas terminé : dossier pas encore envoyé, compléments attendus, dossier envoyé mais attestations encore attendues, ou dossier validé mais profil pas encore visible. MENAO les relance automatiquement trois fois ; au-delà, un appel aide souvent.",
      empty: "Aucune inscription bloquée.",
      count: (n: number) => (n === 1 ? "1 inscription en cours" : `${n} inscriptions en cours`),
      columns: {
        company: "Entreprise",
        state: "Où il en est",
        missing: "Il manque",
        since: "Depuis",
        reminders: "Relances",
      },
      states: {
        dossier: "Dossier en cours",
        complement: "Compléments demandés",
        // Inscription progressive (ADR 0376) : rien à vérifier de plus tant qu'elles manquent.
        attestations: "Dossier envoyé, attestations attendues",
        activation: "Validé, pas encore visible",
      } as Record<string, string>,
      steps: {
        entreprise: "entreprise",
        metiers: "métiers",
        zone: "zone",
        charte: "charte",
        documents: "Kbis ou pièce d'identité",
        profil: "présentation",
        decennale: "décennale",
        rc_pro: "RC Pro",
        urssaf: "URSSAF / MSA",
        paiements: "paiements",
        formule: "formule",
      } as Record<string, string>,
      readyToSend: "prêt à envoyer",
      days: (n: number) => (n <= 0 ? "aujourd'hui" : n === 1 ? "1 jour" : `${n} jours`),
      reminders: (n: number, last: string | null, max: number = 3) =>
        n === 0 ? "aucune" : last ? `${n} sur ${max} (dernière le ${last})` : `${n} sur ${max}`,
    },
    statuses: {
      brouillon: "Brouillon",
      en_verification: "En vérification",
      valide: "Validés",
      refuse: "Refusés",
      suspendu: "Suspendus",
      radie: "Radiés",
    },
    /** Statut d'un dossier, au singulier (badge de la fiche). */
    status: {
      brouillon: "Brouillon",
      en_verification: "En vérification",
      valide: "Validé",
      refuse: "Refusé",
      suspendu: "Suspendu",
      radie: "Radié",
    },
    detail: {
      // Fiche publique et choix de l'artisan pour Google (F-61, ADR 0144).
      publicPage: {
        link: "Fiche publique",
        none: "Pas encore d'adresse (fixée à la validation du dossier)",
        googleLabel: "Moteurs de recherche",
        google: (on: boolean) => (on ? "Dans Google" : "Retirée de Google par l'artisan"),
      },
      // Parrainage de l'artisan sur sa fiche (F-60, ADR 0143).
      referral: {
        title: "Parrainage",
        code: "Code de parrainage",
        noCode:
          "Pas encore de code : il est créé à sa première visite de « Mon profil », une fois le dossier validé.",
        link: "Lien",
        referrer: "Parrainé par",
        noReferrer: "Inscrit sans parrain",
        referred: (n: number) => `Filleul${n > 1 ? "s" : ""} (${n})`,
        noReferred: "Aucun filleul pour l'instant",
        months: "Mois offerts",
        monthsValue: (applied: number, pending: number, thisYear: number) =>
          `${applied} posé${applied > 1 ? "s" : ""}, ${pending} en attente (${thisYear} sur 12 cette année)`,
        gift: "Cadeau de bienvenue",
        giftValue: (state: string, item: string | null) => (item ? `${item} : ${state}` : state),
        giftTicket: "Voir la demande",
        since: (date: string) => `inscrit le ${date}`,
        seeAll: "Tous les parrainages",
      },
      coverage: (trades: string) => `Métiers couverts selon l'artisan : ${trades}`,
      uncovered: (trades: string) => `Non couverts : ${trades} (à vérifier)`,
      decennaleExempt:
        "Décennale : l'artisan déclare ses métiers non soumis. À vérifier avant de valider le dossier.",
      back: "Retour aux dossiers",
      suspensionReasons: {
        documents_expires: "Suspendu automatiquement : assurance expirée",
        decision_admin: "Suspendu par décision MENAO",
        plaintes: "Suspendu automatiquement : 2 plaintes de clients en 12 mois (enquête en cours)",
      },
      company: "Entreprise",
      contact: "Dirigeant",
      phone: "Téléphone",
      tva: "TVA",
      tvaNo: "Non assujetti (art. 293 B du CGI)",
      trades: "Métiers et spécialités",
      experience: (n: number | null) =>
        n === null ? "Expérience non renseignée" : `${n} ans d'expérience`,
      diploma: (label: string | null) =>
        label ? `Diplôme déclaré : ${label}` : "Aucun diplôme déclaré",
      // Score MENAO de l'artisan et avis Google relevés par l'équipe (ADR 0155).
      menaoScore: {
        title: "Score MENAO",
        googleTitle: "Avis Google",
        googleIntro:
          "Relevez sur la fiche Google de l'entreprise sa note et son nombre d'avis : ils servent de base au critère « Avis des clients » et s'affichent sur la fiche avec un lien vers leur source.",
        url: "Lien de la fiche Google",
        rating: "Note sur 5",
        count: "Nombre d'avis",
        save: "Enregistrer",
        clear: "Retirer les avis Google",
        saved: "Avis Google enregistrés.",
        cleared: "Avis Google retirés.",
        current: (rating: string, count: number, date: string) =>
          `${rating}/5, ${count} avis, relevés le ${date}`,
        none: "Aucun avis Google saisi.",
      },
      zone: "Zone d'intervention",
      zoneFrance: "Toute la France",
      zoneRayon: (label: string | null, km: number | null) =>
        `${km ?? "?"} km autour ${deLieu(label ?? "?")}`,
      certifications: "Certifications",
      certVerified: "Vérifiée",
      certRgeConfirmed: (organisme: string, date: string) =>
        `Confirmée par l'annuaire RGE (${organisme}, jusqu'au ${date})`,
      certRgeUnknown: "Absente de l'annuaire RGE : à vérifier sur le site de l'organisme.",
      rge: "Qualifications RGE (annuaire officiel de l'ADEME)",
      rgeNone: "Aucune qualification RGE pour ce SIRET.",
      rgeNever: "Annuaire pas encore consulté.",
      rgeCheckedOn: (date: string) => `Annuaire consulté le ${date}.`,
      rgeExpired: "expirée",
      rgeCertificate: "Certificat",
      rgeRefresh: "Revérifier le RGE",
      rgeStatus: {
        ok: "Annuaire RGE consulté.",
        rate_limited: "Trop de demandes : réessayez dans une heure.",
        siret_missing: "SIRET absent ou invalide.",
        unavailable: "L'annuaire RGE ne répond pas pour l'instant.",
      },
      certVerify: "Marquer comme vérifiée",
      certUnverify: "Annuler la vérification",
      charter: "Charte qualité",
      charterSigned: (date: string, version: string, name: string) =>
        `Signée le ${date} (version ${version}) par ${name}.`,
      charterIdentity: (company: string, siret: string) => `${company} · SIRET ${siret}`,
      engagementSigned: (version: string | null) =>
        version
          ? `Engagement de l'artisan certifié avec la charte (version ${version}).`
          : "Engagement de l'artisan non signé : signature antérieure à l'engagement.",
      charterSignature: "Tracé de la signature",
      charterMissing: "Charte qualité non signée.",
      documents: "Documents",
      docMissing: "Non déposé",
      docValidate: "Valider le document",
      docRefuse: "Refuser le document",
      docReason: "Motif du refus",
      docReasonChoose: "Choisir un motif",
      docDetail: "Précision pour l'artisan",
      docDetailHint: "Facultative, sauf pour « Autre ». Ajoutée au motif dans le message.",
      // Motifs de refus (ADR 0120) : libellés envoyés tels quels à l'artisan.
      refusalReasons: {
        illisible: "Document illisible : reprenez la photo à plat, bien éclairée, sans reflet.",
        incomplet:
          "Document incomplet : toutes les pages ou le recto et le verso sont nécessaires.",
        expire: "Document expiré ou trop ancien : envoyez une version à jour.",
        mauvais_document: "Ce n'est pas le document demandé.",
        nom_different: "Le nom ou l'entreprise ne correspond pas à votre dossier.",
        siret_different: "Le SIRET ne correspond pas à celui de votre entreprise.",
        dates_differentes: "Les dates saisies ne correspondent pas à celles du document.",
        couverture_insuffisante: "L'assurance ne couvre pas les métiers que vous avez déclarés.",
        code_securite_invalide:
          "Le code de sécurité de l'attestation n'a pas pu être vérifié sur le site de l'URSSAF ou de la MSA.",
        autre: "Autre motif",
      },
      // Vue côte à côte (ADR 0120).
      docPreview: (label: string) => `Aperçu : ${label}`,
      docOpen: "Ouvrir dans un nouvel onglet",
      // Pièce d'identité recto verso (ADR 0378).
      docPiece: "Pièce",
      docRecto: "Recto",
      docVerso: "Verso",
      docViewVerso: "Voir le verso",
      docStripe: "Transmission à Stripe",
      docStripeYes: "Acceptée",
      docStripeNo: "Refusée par l'artisan",
      docNoPreview: "Aperçu impossible pour ce format : ouvrez le document.",
      docReplaced: "Remplacé",
      docEntered: "Saisi par l'artisan",
      docDeposited: (date: string) => `Déposé le ${date}`,
      // Kbis remplacé par la vérification au registre (ADR 0217).
      docRegistry: (date: string) =>
        `Entreprise vérifiée automatiquement au registre le ${date}, inscrit trouvé parmi les dirigeants`,
      docChecks: "À contrôler",
      docCompany: "Fiche de l'entreprise",
      docCompanyName: "Raison sociale",
      docCompanySiret: "SIRET",
      docCompanySigner: "Signataire de la charte",
      docCompanyAddress: "Adresse",
      docEmission: "Date d'émission",
      docEnd: "Fin de validité",
      docNumber: "Numéro",
      docSecurityCode: "Code de sécurité",
      docInsurer: "Assureur",
      docCoverage: "Couverture",
      checks: {
        kbis: [
          "Raison sociale et SIRET identiques à la fiche de l'entreprise",
          "Extrait de moins de 3 mois",
          "Le dirigeant est bien le signataire de la charte",
        ],
        decennale: [
          "Raison sociale ou nom identiques à la fiche",
          "Période de validité conforme aux dates saisies",
          "Activités couvertes : les métiers déclarés (ci-dessous)",
        ],
        rc_pro: [
          "Raison sociale ou nom identiques à la fiche",
          "Période de validité conforme aux dates saisies",
        ],
        identite: [
          "Nom identique à celui du dirigeant et du signataire de la charte",
          "Document en cours de validité, recto et verso lisibles",
        ],
        urssaf: [
          "Code de sécurité vérifié sur le site de l'URSSAF ou de la MSA",
          "Raison sociale et SIRET identiques à la fiche",
          "Date d'émission conforme (moins de 6 mois)",
        ],
      },
      docHistory: (count: number) =>
        count === 1
          ? "Historique : 1 version précédente"
          : `Historique : ${count} versions précédentes`,
      docDecidedBy: (date: string, name: string | null) =>
        name ? `Décision le ${date} par ${name}` : `Décision le ${date}`,
      decidedBy: (name: string) => `par ${name}`,
      profile: "Profil public",
      visibility: "Visibilité",
      visible: "Visible des particuliers",
      hiddenBecause: (missing: string) => `Invisible — manque : ${missing}`,
      connect: (charges: boolean, payouts: boolean) =>
        `Stripe Connect : encaissements ${charges ? "actifs" : "inactifs"}, virements ${payouts ? "actifs" : "inactifs"}`,
      subscription: "Abonnement",
      noSubscription: "Aucun abonnement.",
      subscriptionStatus: {
        trialing: "Période d'essai",
        active: "Actif",
        past_due: "Paiement en échec, Stripe réessaie",
        unpaid: "Impayé",
        canceled: "Résilié",
        incomplete: "Paiement initial non finalisé",
        incomplete_expired: "Expiré avant le premier paiement",
        paused: "En pause",
      } as Record<string, string>,
      trialUntil: (date: string) => `essai jusqu'au ${date}`,
      cancelAt: (date: string) => `résiliation programmée le ${date}`,
      // Mois offert de démarrage (ADR 0160) : aucun devis signé pendant les 2 premiers mois payants.
      starterMonth: (applied: string | null, granted: string) =>
        applied
          ? `Mois offert de démarrage (aucun chantier sur les 2 premiers mois payants) : posé dans Stripe le ${applied}.`
          : `Mois offert de démarrage (aucun chantier sur les 2 premiers mois payants) : accordé le ${granted}, posé dans Stripe à la prochaine facture.`,
      history: "Historique des décisions",
      noHistory: "Aucune décision pour le moment.",
      decision: "Décision sur le dossier",
      decisionNotPending: "Ce dossier n'est pas en attente de vérification.",
      // Fiche réorganisée (ADR 0133) : en-tête fixe, navigation, ce qui reste à vérifier.
      // Fiche en quatre onglets (ADR 0285).
      tabs: {
        label: "Onglets de la fiche",
        verification: "Vérification",
        entreprise: "Entreprise et profil",
        activite: "Activité",
        compte: "Compte",
      },
      summary: {
        score: "Score MENAO",
        leads: "Demandes ce mois",
        leadsValue: (received: number, target: number) => `${received} sur ${target}`,
        subscription: "Abonnement",
        signedUp: "Inscrit le",
      },
      accountTitle: "Bloquer la connexion",
      openAccount: "Voir son compte (connexion, mot de passe, données)",
      effectLabel: "Ce que ça fait :",
      keepsLabel: "Ce qui ne change pas :",
      decide: "Décider",
      checklist: {
        title: "Ce qui reste à vérifier",
        ready: "Tout est vérifié : le dossier peut être validé.",
        readyValidated: "Rien à vérifier pour le moment.",
        pendingDocuments: (n: number) =>
          n > 1 ? `${n} documents déposés à vérifier` : "1 document déposé à vérifier",
        missingDocuments: (n: number) =>
          n > 1 ? `${n} documents manquants ou à refaire` : "1 document manquant ou à refaire",
        refusedDocuments: (n: number) =>
          n > 1
            ? `${n} documents refusés, en attente d'un nouveau dépôt`
            : "1 document refusé, en attente d'un nouveau dépôt",
        pendingCertifications: (n: number) =>
          n > 1 ? `${n} certifications à vérifier` : "1 certification à vérifier",
        siretUnchecked: "SIRET pas encore vérifié auprès de l'INSEE",
        siretInactive: "Entreprise inactive dans Sirene",
        charterMissing: "Charte qualité pas encore signée",
      },
      validate: "Valider le dossier",
      validateHint:
        "Possible quand les documents obligatoires sont validés et en cours de validité.",
      refuse: "Refuser le dossier",
      complement: "Demander un complément",
      message: "Message à l'artisan",
      messageHint:
        "Obligatoire pour un refus ou une demande de complément. L'artisan le verra dans son espace.",
      decisions: {
        valide: "Dossier validé",
        refuse: "Dossier refusé",
        complement: "Complément demandé",
      },
      done: "Décision enregistrée.",
      error:
        "Action impossible : vérifiez que les conditions sont remplies (documents validés, message renseigné).",
    },
  },
  /** Diplômes du métier (ADR 0155). */
  diplomesMetier: {
    cap: "CAP",
    bep: "BEP",
    bac_pro: "Bac pro",
    bp: "Brevet professionnel (BP)",
    bts: "BTS",
    brevet_maitrise: "Brevet de maîtrise",
    titre_pro: "Titre professionnel",
    autre: "Autre diplôme du bâtiment",
  } as Record<DiplomeMetier, string>,
  certificationTypes: {
    rge: "RGE",
    qualifelec: "Qualifelec",
    qualibat: "Qualibat",
    qualipac: "QualiPAC",
    qualipv: "QualiPV",
    qualisol: "Qualisol",
    qualibois: "Qualibois",
    autre: "Autre",
  },
  /** Catégories juridiques INSEE les plus fréquentes chez les artisans. */
  formesJuridiques: FORMES_JURIDIQUES as Record<string, string>,
  zoneErrors: {
    addressRequired: "Choisissez une adresse dans la liste proposée.",
  },
  errors: {
    siretTaken:
      "Ce SIRET est déjà associé à un compte MENAO. Contactez-nous si vous pensez qu'il s'agit d'une erreur.",
    generic: "Une erreur est survenue. Réessayez dans quelques instants.",
    invalidCredentials: "Adresse e-mail ou mot de passe incorrect.",
    emailNotConfirmed: "Confirmez d'abord votre adresse e-mail grâce au lien reçu par e-mail.",
    rateLimited: "Trop de tentatives. Patientez quelques minutes avant de réessayer.",
    weakPassword: "Ce mot de passe est trop faible. Choisissez-en un plus long ou moins courant.",
    accessBlocked:
      "Votre accès à MENAO est bloqué. Le motif vous a été envoyé par e-mail ; pour toute question, écrivez à contact@menao.fr.",
  },
  /**
   * Espace pro « vivant » sur le site (lot 102, F-246, ADR 0444) : mêmes éléments que l'appli du
   * lot 101 (étapes en couleurs, anneau du délai, photo du chantier, mois face au mois précédent).
   */
  proLive: {
    stages: {
      visite: "Visite",
      devis: "Devis",
      signe: "Signé",
      travaux: "Travaux",
      reception: "Réception",
      clos: "Clôture",
    },
    // Nom précis de l'étape « Signé » selon l'état, comme l'appli (F-268, P2-32 ter).
    stageNow: {
      acompte_paye: "Acompte reçu",
      planifie: "Date fixée",
    } as Record<string, string>,
    stageOf: (n: number, total: number) => `Étape ${n} sur ${total}`,
    stageLong: (n: number, total: number, stage: string) => `Étape ${n} sur ${total} · ${stage}`,
    stepsLabel: "Étapes du chantier",
    stepState: { done: "terminée", now: "en cours", next: "à venir" },
    hoursLeft: (h: number) => (h > 99 ? `${Math.floor(h / 24)}\u00a0j` : `${h}\u00a0h`),
    expired: "Expirée",
    hoursLeftLabel: (h: number) =>
      h > 0 ? `Encore ${h} heure${h > 1 ? "s" : ""} pour répondre` : "Délai de réponse dépassé",
    barLabel: (month: string, amount: string) => `${month} : ${amount} encaissés`,
    barsLabel: "Encaissements des derniers mois",
    home: {
      heroChantier: "Votre chantier du jour",
      heroAppointment: "Votre prochain rendez-vous",
      heroRequest: "La demande la plus pressée",
      workDay: (index: number, count: number) => `Jour ${index} sur ${count}`,
      addPhoto: "Ajouter une photo",
      openChantier: "Ouvrir le chantier",
      seeRequest: "Voir la demande",
      dayTitle: "Votre journée",
      agenda: "Agenda",
      now: "Maintenant",
      emptyDay: "Rien de prévu aujourd'hui dans votre agenda.",
      kinds: {
        visite: "Visite",
        demarrage: "Démarrage",
        chantier: "Chantier",
        creneau: "Créneau bloqué",
        propose: "Créneau proposé",
        occupe: "Occupé",
      },
      todoTitle: "À faire maintenant",
      seeAll: "Tout voir",
      seeLess: "Réduire",
      monthTitle: "Ce mois-ci",
      collectedIn: (month: string) => `Encaissé en ${month}`,
      against: {
        depasse: (month: string) =>
          `${month.charAt(0).toUpperCase()}${month.slice(1)} entier déjà dépassé`,
        en_cours: (percent: number, month: string) => `${percent}\u00a0% ${deMot(month)} entier`,
      },
      previousMonth: (month: string, amount: string) =>
        `${month.charAt(0).toUpperCase()}${month.slice(1)} : ${amount}`,
      since: (month: string, amount: string) => `Depuis ${month} : ${amount}`,
      upcoming: "À venir",
      upcomingHint: "Reste à payer sur vos devis signés",
      toCollect: "Soldes à réclamer",
      toCollectHint: "Chantiers réceptionnés non soldés",
      money: "Argent",
      watchTitle: "À surveiller",
      documentNames: {
        decennale: "décennale",
        rc_pro: "RC Pro",
        identite: "pièce d'identité",
        urssaf: "attestation URSSAF",
      },
      documentAlert: (name: string, days: number) =>
        days < 0
          ? `Votre ${name} a expiré`
          : days === 0
            ? `Votre ${name} expire aujourd'hui`
            : `Votre ${name} expire dans ${days} jour${days > 1 ? "s" : ""}`,
      documentAlertText: (date: string, expired: boolean) =>
        expired
          ? "Déposez un nouveau document pour rester visible des particuliers."
          : `Déposez le nouveau document avant le ${date} pour rester visible des particuliers.`,
      documentAction: "Mettre à jour",
      level: (level: number, points: number) => `Mon niveau · ${points} points`,
      levelBadge: (level: number) => `Niveau ${level}`,
      toNext: (points: number, reward: string | null) =>
        reward
          ? `Encore ${points} points pour la récompense : ${reward}`
          : `Encore ${points} points pour le niveau suivant`,
      maxLevel: "Dernier niveau atteint",
      review: (name: string) => `Nouvel avis ${deMot(name)}`,
      reviewScore: (score: number) => `Note ${score} sur 100`,
      respond: "Répondre",
    },
    requests: {
      newChip: "Nouvelle",
      distance: (km: number) => `${km}\u00a0km`,
      ago: (when: string) => when,
      preview: "Aperçu de la demande",
      openFull: "Ouvrir la fiche complète",
      choose: "Choisissez une demande pour l'afficher ici.",
      budget: "Budget",
      distanceLabel: "Distance",
      when: "Quand",
      place: "Lieu",
      whenAsap: "Dès que possible",
      whenUnknown: "Date à définir",
      whenDate: (date: string) => `À partir du ${date}`,
      leftLine: (hours: number, who: string | null) =>
        [hours > 0 ? `Encore ${hours}\u00a0h pour répondre` : "Délai dépassé", who]
          .filter(Boolean)
          .join(" · "),
      photos: (n: number) => `${n} photo${n > 1 ? "s" : ""}`,
      mostUrgent: "La plus urgente",
      mostUrgentShort: "plus urgente",
      unknown: "Non précisé",
      clientWords: "Ce que dit le client",
      accepted: "Rendez-vous fixé : la demande est devenue un chantier.",
      openChantier: "Ouvrir le chantier",
      gone: "Cette demande n'est plus disponible.",
      loading: "Chargement de la demande…",
    },
    chantiers: {
      all: "Tous",
      filtersLabel: "Filtrer par étape",
      count: (n: number, ongoing: number) =>
        `${n} chantier${n > 1 ? "s" : ""}${ongoing > 0 ? ` · ${ongoing} en travaux` : ""}`,
      paid: (paid: string, total: string) => `${paid} payés sur ${total}`,
      cover: "Photo du chantier",
      progress: "Avancement",
      stageOf: (n: number, total: number) => `Étape ${n} sur ${total}`,
      noMatch: "Aucun chantier dans cette étape.",
    },
    schedule: {
      title: "Échéancier",
      tranches: { signature: "Acompte", demarrage: "Démarrage", reception: "Solde" },
      paidOn: (date: string) => `Payé le ${date}`,
      due: { signature: "À la signature", demarrage: "Au démarrage", reception: "À la réception" },
      spoken: (name: string, amount: string, state: string) => `${name} : ${amount}, ${state}`,
      collected: (amount: string) => `${amount} encaissés`,
      paid: "payé",
      paidUndated: "Payé",
      notPaid: "à venir",
    },
    money: {
      tab: "Vue d'ensemble",
      title: "Vue d'ensemble",
      collectedIn: (month: string) => `Encaissé en ${month}`,
      since: (month: string, amount: string, count: number) =>
        `Depuis ${month} : ${amount} en ${count} paiement${count > 1 ? "s" : ""}`,
      upcoming: "À venir",
      upcomingHint: (n: number) =>
        n > 0
          ? `Reste à payer sur ${n} devis signé${n > 1 ? "s" : ""}`
          : "Aucun devis signé en cours",
      pending: "En attente de signature",
      pendingHint: (n: number) =>
        n > 0 ? `${n} devis envoyé${n > 1 ? "s" : ""}` : "Aucun devis en attente",
      toCollect: "Soldes à réclamer",
      toCollectHint: (n: number) =>
        n > 0
          ? `${n} chantier${n > 1 ? "s" : ""} réceptionné${n > 1 ? "s" : ""} non soldé${n > 1 ? "s" : ""}`
          : "Aucun chantier réceptionné non soldé",
      marginTitle: (month: string) => `Marge ${deMot(month)}`,
      marginHint: "Facturé − dépenses (HT)",
      invoiced: "Facturé HT",
      expenses: (n: number) => `Dépenses HT · ${n} pièce${n > 1 ? "s" : ""}`,
      addExpense: "Ajouter une dépense",
      // « Marge de mes chantiers » (lot 115 B, F-301, ADR 0494).
      profitsTitle: "Marge de mes chantiers",
      profitLine: (client: string | null, n: number) =>
        [client, `${n} dépense${n > 1 ? "s" : ""}`].filter(Boolean).join(" · "),
      profitPercent: (percent: number) => `${percent} %`,
      profitLoss: "à perte",
      openProfit: (title: string) => `Ouvrir l'argent du chantier ${title}`,
      quotesTitle: "Devis récents",
      allQuotes: "Voir tous les devis",
      noQuotes: "Aucun devis pour l'instant.",
      states: { brouillon: "Brouillon", envoye: "Envoyés", signe: "Signés", refuse: "Refusés" },
      stateCount: (state: string, n: number) => `${state} ${n}`,
      sentOn: (date: string) => `envoyé le ${date}`,
      openQuote: (title: string) => `Ouvrir le devis « ${title} »`,
      marginLabel: (month: string) => `Répartition ${deMot(month)} : facturé et dépenses`,
      error: "Impossible d'afficher votre argent pour le moment. Réessayez dans quelques instants.",
    },
    payment: {
      title: "Paiement reçu",
      amount: (amount: string) => `+${amount}`,
      text: (client: string, kind: string, chantier: string) =>
        `${client} a réglé ${kind} de « ${chantier} ».`,
      kinds: {
        acompte: "l'acompte",
        demarrage: "le démarrage",
        solde: "le solde",
        acompte_avenant: "l'acompte de l'avenant",
        retenue: "la retenue de garantie",
      },
      someone: "Votre client",
      open: "Voir le chantier",
      close: "Fermer",
    },
  },
} as const;
