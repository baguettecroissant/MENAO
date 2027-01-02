/**
 * Le plan de l'espace artisan (F-499, ADR 0659) : où se trouve chaque chose, sur le site et dans
 * l'application. Seule source de l'assistant pour dire « c'est ici » et y emmener ; le site et
 * l'application y lisent les adresses et les libellés de ses boutons. Un écran ajouté ou déplacé se
 * note ici : un essai échoue tant qu'une page de l'espace n'y figure pas.
 */

export type SpacePlace = {
  /** Bouton de l'assistant. */
  bouton: string;
  /** Ce qu'on y fait, avec les mots de l'artisan. */
  quoi: string;
  /** Chemin de clics, noms exacts. */
  site: string;
  /** Même chemin dans l'application si absent ; `null` : n'y existe pas. */
  appli?: string | null;
  href: string;
  route: string | null;
  /** Tout le monde si absent. */
  qui?: "patron" | "encadrement";
  formule?: "premium" | "ultimate";
  /** Mène à un achat : jamais dit dans l'application (CLAUDE.md règle 10). */
  achat?: true;
};

const DEVIS_REGLAGES = "Argent → bouton « Réglages » → « Devis »";
const VOTRE_ENTREPRISE = "Mon entreprise → partie";

export const SPACE_PLACES = {
  // ——— Accueil, demandes, chantiers
  accueil: {
    bouton: "Ouvrir l'accueil",
    quoi: "« À faire maintenant », la journée et sa météo, l'équipe du jour et ses consignes, le mois en cours",
    site: "Accueil",
    href: "/pro/tableau-de-bord",
    route: "/pro",
  },
  demandes: {
    bouton: "Ouvrir mes demandes",
    quoi: "demandes des particuliers, à traiter et déjà traitées",
    site: "Demandes (site sur téléphone, patron : en haut de Chantiers, « Nouvelles demandes »)",
    appli:
      "patron : en haut de l'onglet Chantiers, « Nouvelles demandes » ou « Toutes les demandes » ; chef d'équipe : onglet Demandes",
    href: "/pro/demandes",
    route: "/pro-demandes",
    qui: "encadrement",
  },
  appels_offres: {
    bouton: "Ouvrir les appels d'offres",
    quoi: "appels d'offres : DPGF d'un architecte ou plans, chiffrage, mémoire technique",
    site: "Demandes → onglet « Appels d'offres »",
    appli: null,
    href: "/pro/demandes/appels-offres",
    route: null,
    qui: "patron",
    formule: "ultimate",
  },
  chantiers: {
    bouton: "Ouvrir mes chantiers",
    quoi: "liste des chantiers, recherche, filtre par étape",
    site: "Chantiers",
    href: "/pro/chantiers",
    route: "/pro/chantiers",
  },
  // ——— Agenda
  agenda: {
    bouton: "Ouvrir l'agenda",
    quoi: "visites, jours de travaux, créneaux bloqués ; vues « Planning », « Mois », « Chantiers » ; loupe pour chercher",
    site: "Agenda",
    href: "/pro/agenda",
    route: "/pro-agenda",
  },
  bloquer_creneau: {
    bouton: "Bloquer un créneau",
    quoi: "bloquer un créneau, une fois ou chaque semaine ; des jours entiers : vue « Mois », « Bloquer des jours »",
    site: "Agenda → « Ajouter » → « Perso / bureau »",
    appli:
      "Agenda → bouton « + » → « Perso » ; un jour entier : vue « Mois », toucher le jour, « Bloquer ce jour »",
    href: "/pro/agenda?ajouter=creneau",
    route: "/pro-agenda/nouveau?type=creneau",
    qui: "encadrement",
  },
  disponibilites: {
    bouton: "Ouvrir mes disponibilités",
    quoi: "pause des demandes (« Recevoir de nouvelles demandes »), date des prochains chantiers, « Vos horaires », « Congés et absences »",
    site: "Agenda → « Mes disponibilités » (icône de réglages sur petit écran), ou la plaque au nom de l'entreprise en haut du menu",
    appli: "Agenda → icône de réglages, ou photo en haut → plaque au nom de l'entreprise",
    href: "/pro/agenda/disponibilites",
    route: "/pro-disponibilites",
    qui: "encadrement",
  },
  calendrier: {
    bouton: "Relier mon calendrier",
    quoi: "relier l'agenda du téléphone : Google Agenda, Apple Calendrier, Outlook",
    site: "Agenda → « Mes disponibilités » → « Agenda de mon téléphone » → « Relier »",
    href: "/pro/agenda/disponibilites#calendrier",
    route: "/pro-disponibilites",
    qui: "encadrement",
  },
  // ——— Messages, notes, courriers
  messages: {
    bouton: "Ouvrir mes messages",
    quoi: "conversations avec les clients, une par chantier",
    site: "Messages (sur téléphone : bulle en haut à droite)",
    appli: "bulle en haut à droite ; ouvrier : onglet Messages",
    href: "/pro/messages",
    route: "/pro-messages",
  },
  notes: {
    bouton: "Ouvrir mes notes",
    quoi: "carnet privé : écrire, photo, ranger avec un chantier ou un client, chercher",
    site: "Mes notes",
    href: "/pro/notes",
    route: "/pro-notes",
  },
  courriers: {
    bouton: "Ouvrir mes courriers",
    quoi: "courriers à en-tête de l'entreprise, en PDF",
    site: "Mes notes → « Mes courriers »",
    href: "/pro/courriers",
    route: "/pro-courriers",
    qui: "patron",
  },
  // ——— Appels et assistant
  secretaire: {
    bouton: "Ouvrir mes appels",
    quoi: "appels pris au téléphone, à traiter et traités ; un nouveau client qui appelle entre tout seul au carnet, « Voir sa fiche » ou « Retirer » sur son appel ; interrupteur « En service » ou « En pause »",
    site: "Appels",
    href: "/pro/secretaire",
    route: "/pro-secretaire",
    qui: "encadrement",
    formule: "premium",
  },
  secretaire_reglages: {
    bouton: "Régler les appels",
    quoi: "changer d'assistant (Marie, Manon, Julien, Baptiste) et donc de voix, première phrase, nom annoncé, rendez-vous pris au téléphone et leur durée, urgences transférées, SMS de confirmation, démarchage, consignes, essai. Choisir la personne est possible dans toutes les formules",
    site: "Appels → « Réglages »",
    appli: "Appels → roue crantée",
    href: "/pro/secretaire?vue=reglages",
    route: "/pro-secretaire-reglages",
    qui: "encadrement",
  },
  secretaire_brancher: {
    bouton: "Brancher ma ligne",
    quoi: "renvoyer sa ligne vers l'assistant : quand il ne décroche pas, ou tout le temps ; vérifier, débrancher",
    site: "Appels → « Brancher ma ligne » (déjà branchée : « Réglages » → « Votre ligne »)",
    href: "/pro/secretaire/brancher",
    route: "/pro-secretaire-brancher",
    qui: "encadrement",
    formule: "premium",
  },
  assistant_reglages: {
    bouton: "Ouvrir mes réglages",
    quoi: "réglages de l'assistant : point du matin et point du soir, leur heure, et s'il les écrit ou s'il appelle dans MENAO (à choisir sous chaque point, l'appel selon la formule), réponses aux questions des clients sur leurs travaux, ce qu'il sait (ajouter, corriger, oublier), rappels à venir, effacer la discussion",
    site: "ton portrait → roue crantée en haut de la discussion",
    appli:
      "ton portrait → roue crantée en haut de la discussion ; « Lui parler sans ouvrir MENAO » y montre comment poser ton visage ou un bouton sur l'écran du téléphone (application à jour)",
    href: "/pro/tableau-de-bord?assistante=reglages",
    route: "/pro-assistante?reglages=1",
  },
  habitudes: {
    bouton: "Voir les habitudes",
    quoi: "habitudes confiées à l'assistant : ce qu'il fait tout seul à heure fixe (qui doit de l'argent, heures de l'équipe, dossier du comptable, commandes, entretien…) et le dernier résultat ; « Nouvelle habitude » pour en dicter une, interrupteur pour la mettre en pause, habitudes prêtes à lancer",
    site: "ton portrait → roue crantée → « Ses habitudes »",
    href: "/pro/tableau-de-bord?assistante=habitudes",
    route: "/pro-assistante?habitudes=1",
    qui: "encadrement",
  },
  // ——— Argent
  argent: {
    bouton: "Ouvrir Argent",
    quoi: "« À faire rentrer » et « Relancer », encaissé et marge par mois, virements annoncés par des clients, marge du mois, taux de signature, retenues de garantie ; interrupteur « Relances automatiques » et « Marge de mes chantiers » en Premium et Ultimate",
    site: "Argent → « Vue d'ensemble »",
    href: "/pro/argent",
    route: "/pro/argent",
    qui: "patron",
  },
  solde: {
    bouton: "Ouvrir mon solde",
    quoi: "argent payé en ligne par les clients : solde, disponible, en route vers la banque, virements et leur contenu, frais Stripe ; « Gérer mes virements » : virer maintenant, rythme (chaque jour ouvré, semaine, mois, à la demande), changer de compte bancaire ; « Me prévenir »",
    site: "Argent → carte « Mon solde » (visible une fois le paiement en ligne activé)",
    href: "/pro/argent/solde",
    route: "/pro-solde",
    qui: "patron",
  },
  tresorerie: {
    bouton: "Voir ma trésorerie",
    quoi: "prévision du compte à trois mois ; saisir ce qu'il y a sur le compte et ce qui sort chaque mois",
    site: "Argent → « Vue d'ensemble » → « Voir ma trésorerie »",
    href: "/pro/argent#tresorerie",
    route: "/pro-tresorerie",
    qui: "patron",
    formule: "premium",
  },
  devis: {
    bouton: "Ouvrir mes devis",
    quoi: "tous les devis ; « Nouveau devis »",
    site: "Argent → « Devis »",
    href: "/pro/devis",
    route: "/pro/argent?vue=devis",
    qui: "patron",
  },
  factures: {
    bouton: "Ouvrir mes factures",
    quoi: "factures et avoirs, PDF, filtre « À régler » ; « Facture libre » sans devis ; menu « … » d'une facture : « Faire un avoir », « J'ai reçu le règlement » ; export pour le comptable dans « Plus d'actions »",
    site: "Argent → « Factures »",
    href: "/pro/factures",
    route: "/pro/argent?vue=factures",
    qui: "patron",
  },
  clients: {
    bouton: "Ouvrir mes clients",
    quoi: "carnet de clients : « Nouveau client », modifier une fiche, ranger un client, « Nouveau devis » pour lui",
    site: "Argent → « Clients »",
    href: "/pro/clients",
    route: "/pro/argent?vue=clients",
    qui: "patron",
  },
  depenses: {
    bouton: "Ouvrir mes dépenses",
    quoi: "dépenses et factures fournisseurs : à vérifier, à payer, en retard ; échéances ; adresse e-mail où les transférer, si elle est affichée ; export dans « Plus d'actions »",
    site: "Argent → « Dépenses »",
    href: "/pro/depenses",
    route: "/pro/argent?vue=depenses",
    qui: "patron",
  },
  nouvelle_depense: {
    bouton: "Ajouter une dépense",
    quoi: "photographier un ticket ou une facture fournisseur, ou la saisir à la main",
    site: "Argent → « Dépenses » → « Ajouter une dépense »",
    appli: "Argent → « Dépenses » → « Photo du ticket » ou « Saisir »",
    href: "/pro/depenses/nouvelle",
    route: "/pro-depense/nouvelle",
    qui: "patron",
  },
  bibliotheque: {
    bouton: "Ouvrir la bibliothèque",
    quoi: "ses ouvrages et leurs prix, ceux de MENAO, ses fournitures (site) ; « Nouvel ouvrage » (site)",
    site: "Argent → « Devis » → « Mes ouvrages »",
    href: "/pro/bibliotheque",
    route: "/pro/argent?vue=bibliotheque",
    qui: "patron",
  },
  importer_ouvrages: {
    bouton: "Importer mes prix",
    quoi: "importer ses ouvrages ou ses fournitures depuis Excel ou CSV",
    site: "Argent → « Devis » → « Mes ouvrages » → « Importer »",
    appli: null,
    href: "/pro/bibliotheque/importer",
    route: null,
    qui: "patron",
  },
  reprise: {
    bouton: "Reprendre mes données",
    quoi: "venir d'un autre logiciel (Obat, Tolteck, EBP, Excel…) : reprendre ses clients, ses prix, ses devis en cours et ses anciennes factures à partir de ses fichiers ; annuler une reprise",
    site: "Argent → « Clients » → « Importer »",
    appli: null,
    href: "/pro/reprise",
    route: null,
    qui: "patron",
  },
  augmenter_prix: {
    bouton: "Augmenter mes prix",
    quoi: "augmenter tous ses prix d'un pourcentage",
    site: "Argent → « Devis » → « Mes ouvrages » → « Augmenter mes prix »",
    appli: "Argent → « Devis » → « Mes ouvrages » → « Augmenter »",
    href: "/pro/bibliotheque/augmenter",
    route: "/pro-hausse",
    qui: "patron",
    formule: "premium",
  },
  prix_factures: {
    bouton: "Vérifier mes prix d'achat",
    quoi: "prix d'achat mis à jour d'après ses factures fournisseurs",
    site: "Argent → « Devis » → « Mes ouvrages » → bandeau « Vérifier », s'il y en a",
    href: "/pro/bibliotheque/prix-factures",
    route: "/pro-prix-factures",
    qui: "patron",
    formule: "premium",
  },
  comptable: {
    bouton: "Ouvrir l'envoi au comptable",
    quoi: "envoi des factures et dépenses au comptable : son e-mail, chaque mois ou trimestre, envoyer maintenant",
    site: "Argent → bouton « Réglages » → « Comptable »",
    href: "/pro/comptable",
    route: "/pro-comptable",
    qui: "patron",
  },
  // ——— Réglages des devis
  reglages_prix: {
    bouton: "Régler mes prix",
    quoi: "prix et coût de l'heure, coefficient des fournitures, alerte de marge, brouillon préparé dès une demande acceptée (Premium et Ultimate), ligne ajoutée à chaque brouillon (site)",
    site: `${DEVIS_REGLAGES} → « Mes prix »`,
    href: "/pro/devis/reglages?bloc=prix",
    route: "/pro-reglages-devis/prix",
    qui: "patron",
  },
  reglages_conditions: {
    bouton: "Régler mes conditions",
    quoi: "taux de TVA proposé, durée de validité, acompte et échéancier de paiement, relance des devis et son texte, retenue de garantie",
    site: `${DEVIS_REGLAGES} → « Mes conditions »`,
    href: "/pro/devis/reglages?bloc=conditions",
    route: "/pro-reglages-devis/conditions",
    qui: "patron",
  },
  reglages_document: {
    bouton: "Régler mes documents",
    quoi: "apparence des devis et factures : modèle (Classique, Moderne, Compact), couleur, logo, note en bas des devis (y écrire ses propres mentions)",
    site: `${DEVIS_REGLAGES} → « Mon document »`,
    href: "/pro/devis/reglages?bloc=document",
    route: "/pro-reglages-devis/document",
    qui: "patron",
  },
  // ——— Mon entreprise
  entreprise: {
    bouton: "Ouvrir Mon entreprise",
    quoi: "tous les réglages de l'entreprise, en quatre parties : « Mes papiers », « Être payé », « Mon activité », « Formule et équipe » ; « IBAN pour les virements » (affiché aux clients) dans « Être payé »",
    site: "Mon entreprise",
    href: "/pro/entreprise",
    route: "/pro-mon-entreprise",
    qui: "patron",
  },
  logo: {
    bouton: "Mettre mon logo",
    quoi: "logo des devis, factures, courriers et procès-verbaux : l'ajouter, le remplacer, le retirer. Il est distinct de l'image de la fiche publique",
    site: "Mon entreprise → « Logo de l'entreprise » (en haut de la page sur ordinateur, dans « Mon activité » sur téléphone)",
    appli: "Mon entreprise → « Mon activité » → « Logo de l'entreprise »",
    href: "/pro/entreprise/logo",
    route: "/pro-logo",
    qui: "patron",
  },
  identite: {
    bouton: "Ouvrir mon entreprise et SIRET",
    quoi: "nom commercial, SIRET, adresse du siège ; le SIRET ne change plus une fois le dossier envoyé : écrire à l'équipe MENAO",
    site: `${VOTRE_ENTREPRISE} « Mon activité » → « Entreprise et SIRET »`,
    href: "/pro/entreprise/identite",
    route: "/pro-entreprise",
    qui: "patron",
  },
  metiers: {
    bouton: "Ouvrir mes métiers",
    quoi: "métiers, spécialités, années d'expérience, diplôme, certifications et RGE, « Taille de chantiers » (montants acceptés)",
    site: `${VOTRE_ENTREPRISE} « Mon activité » → « Métiers et certifications »`,
    href: "/pro/entreprise/metiers",
    route: "/pro-metiers",
    qui: "patron",
  },
  zone: {
    bouton: "Ouvrir ma zone",
    quoi: "où il travaille : rayon autour d'une adresse, communes, départements, régions, toute la France",
    site: `${VOTRE_ENTREPRISE} « Mon activité » → « Zone d'intervention »`,
    href: "/pro/entreprise/zone",
    route: "/pro-zone",
    qui: "patron",
  },
  documents: {
    bouton: "Ouvrir mes papiers",
    quoi: "décennale, RC pro, URSSAF ou MSA, pièce d'identité, Kbis : voir, déposer, remplacer ; demander l'attestation à l'assureur",
    site: `${VOTRE_ENTREPRISE} « Mes papiers »`,
    href: "/pro/entreprise/documents",
    route: "/pro-documents",
    qui: "patron",
  },
  charte: {
    bouton: "Ouvrir la charte",
    quoi: "charte qualité : la relire",
    site: `${VOTRE_ENTREPRISE} « Mes papiers » → « Charte qualité »`,
    href: "/pro/entreprise/charte",
    route: "/pro-charte",
    qui: "patron",
  },
  paiements: {
    bouton: "Ouvrir les paiements",
    quoi: "activer ou compléter le paiement en ligne des clients (Stripe)",
    site: `${VOTRE_ENTREPRISE} « Être payé » → « Paiement en ligne »`,
    href: "/pro/entreprise/paiements",
    route: "/pro-paiements",
    qui: "patron",
  },
  tva: {
    bouton: "Ouvrir ma TVA",
    quoi: "régime de TVA ou franchise, immatriculation et capital imprimés sur les factures",
    site: `${VOTRE_ENTREPRISE} « Être payé » → « TVA et mentions des factures »`,
    href: "/pro/entreprise#tva",
    route: "/pro-tva",
    qui: "patron",
  },
  facture_electronique: {
    bouton: "Ouvrir la facture électronique",
    quoi: "raccordement à la facture électronique",
    site: `${VOTRE_ENTREPRISE} « Être payé » → « Facture électronique »`,
    href: "/pro/entreprise#facture-electronique",
    route: "/pro-mon-entreprise",
    qui: "patron",
  },
  equipe: {
    bouton: "Ouvrir l'équipe",
    quoi: "inviter un salarié, changer son rôle, lui attribuer des chantiers, suspendre, retirer",
    site: `${VOTRE_ENTREPRISE} « Formule et équipe » → « Mon équipe »`,
    href: "/pro/equipe",
    route: "/pro-equipe",
    qui: "patron",
    formule: "premium",
  },
  formule: {
    bouton: "Ouvrir ma formule",
    quoi: "formule, contrat, moyen de paiement et factures de l'abonnement MENAO, questions écrites et minutes de voix du mois, recharge, « Rappels à vos clients » par SMS (Premium et Ultimate), arrêter l'abonnement",
    site: `${VOTRE_ENTREPRISE} « Formule et équipe » → ligne de la formule`,
    href: "/pro/entreprise/formule",
    route: null,
    qui: "patron",
    achat: true,
  },
  // ——— Ma vitrine
  fiche: {
    bouton: "Ouvrir ma fiche",
    quoi: "voir sa page publique comme un client",
    site: "Ma vitrine → « Ma fiche »",
    href: "/pro/profil",
    route: "/pro-vitrine",
    qui: "patron",
  },
  modifier_fiche: {
    bouton: "Modifier ma fiche",
    quoi: "photo ou image de la fiche publique, présentation, photos de réalisations",
    site: "Ma vitrine → « Ma fiche » → « Modifier »",
    appli: "Ma vitrine → « Ma fiche » → ligne « Ma fiche »",
    href: "/pro/profil/modifier",
    route: "/pro-profil-public",
    qui: "patron",
  },
  avis: {
    bouton: "Ouvrir mes avis",
    quoi: "lire les avis, y répondre une fois, en signaler un",
    site: "Ma vitrine → « Avis »",
    href: "/pro/avis",
    route: "/pro-avis",
    qui: "patron",
  },
  grade: {
    bouton: "Ouvrir mon niveau",
    quoi: "niveau, points, badges, récompenses, score MENAO",
    site: "Ma vitrine → « Mon niveau »",
    href: "/pro/grade",
    route: "/pro-grade",
    qui: "patron",
  },
  partager: {
    bouton: "Partager ma fiche",
    quoi: "lien et QR code de la fiche, cartes de visite, WhatsApp ; sur le site aussi : badge pour son site internet, « Afficher ma fiche dans Google » (dans l'application, ce réglage est dans « Modifier ma fiche »)",
    site: "Ma vitrine → « Partager »",
    href: "/pro/partager",
    route: "/pro-partager",
    qui: "patron",
  },
  cartes_de_visite: {
    bouton: "Ouvrir mes cartes de visite",
    quoi: "cartes de visite : quatre modèles, planche à imprimer",
    site: "Ma vitrine → « Partager » → « Mes cartes de visite »",
    appli:
      "Ma vitrine → « Partager » → « Ma carte de visite » (l'impression se fait sur ordinateur)",
    href: "/pro/cartes-de-visite",
    route: "/pro-partager",
    qui: "patron",
  },
  parrainage: {
    bouton: "Parrainer un confrère",
    quoi: "lien, code et QR code de parrainage d'un autre artisan",
    site: "Ma vitrine → « Partager » → « Parrainez un confrère »",
    appli: "Ma vitrine → « Partager » → « Parrainer un confrère »",
    href: "/pro/partager?onglet=parrainage",
    route: "/pro-partager",
    qui: "patron",
  },
  // ——— Compte et aide
  compte: {
    bouton: "Ouvrir mon compte",
    quoi: "nom, téléphone, e-mail, mot de passe, appareils connectés, télécharger ses données, supprimer le compte, se déconnecter",
    site: "photo et nom en bas du menu → « Mon compte » (sur téléphone : photo en haut à droite → la ligne à son nom)",
    appli:
      "photo en haut à droite → la ligne à son nom → « Mon compte » ; photo de profil et déconnexion sur ce premier écran",
    href: "/compte",
    route: "/compte-reglages",
  },
  notifications: {
    bouton: "Régler mes notifications",
    quoi: "choisir ses e-mails et notifications, récapitulatifs du soir et du dimanche",
    site: "cloche → « Régler », ou Mon compte → « Notifications et e-mails »",
    appli: "cloche en haut à droite, réglages en bas de la liste",
    href: "/compte/notifications",
    route: "/notifications",
  },
  aide: {
    bouton: "Ouvrir l'aide",
    quoi: "écrire à l'équipe MENAO, « Mes échanges avec MENAO »",
    site: "bouée « Aide et support » en bas du menu (sur téléphone : photo en haut → « Aide et support »)",
    appli: "photo en haut → « Aide et support »",
    href: "/pro/aide",
    route: "/aide",
  },
} as const satisfies Record<string, SpacePlace>;

export type AgentScreen = keyof typeof SPACE_PLACES;
/** Écrans qu'une réponse de l'assistant peut ouvrir. */
export const AGENT_SCREENS = Object.keys(SPACE_PLACES) as [AgentScreen, ...AgentScreen[]];
/** Écran du plan ; rien pour une chose précise (un chantier, une facture…) ou un nom inconnu. */
export const spacePlace = (screen: string): SpacePlace | undefined =>
  Object.hasOwn(SPACE_PLACES, screen) ? SPACE_PLACES[screen as AgentScreen] : undefined;
export const spaceButton = (screen: string): string | undefined => spacePlace(screen)?.bouton;

/** Ce qui se fait dans la fiche d'une chose précise : pas d'adresse unique, l'assistant ouvre la chose. */
const INSIDE = `DANS UNE DEMANDE
- « Fixer un rendez-vous » ou « Proposer 3 créneaux » : c'est ainsi qu'on accepte. « Refuser » demande un motif. « Il faut un autre métier ? » et « Signaler cette demande » sont plus bas.

DANS LA FICHE D'UN CHANTIER (Chantiers → le chantier ; des lignes à déplier)
- En haut : « Appeler », « Message », « Itinéraire », « Photo ». Visite : « Modifier », « Annuler la visite », photos de la visite. Dans l'agenda, une visite ouverte propose aussi « Faire appeler par » suivi de ton nom, quand la formule le comprend : l'assistant téléphone au client pour confirmer et note sa réponse.
- « Suivi du chantier » : nouvelles et photos vues par le client. « Équipe sur ce chantier » : qui y travaille, consignes. « Mes notes » et « Notes de la visite » : privées.
- « Argent » (patron) : « J'ai reçu le règlement », « Facture de situation » et « Rentabilité du chantier » (Premium et Ultimate), « Fournitures à commander » (site).
- « Devis, factures, avenants » : les documents et le bouton « Avenant ». « Note technique » : achats, matériel, temps. « Avant et après » : photos pour la fiche publique, une fois les travaux finis.
- « Confirmer la date de démarrage », « Déclarer le chantier terminé », « Noter la réception » (client hors MENAO), « Signaler un problème », « Annuler le chantier » (avant la signature) : au moment où l'étape le permet.
- Un client hors MENAO n'a ni « Message » ni « Signaler un problème ». Un nouveau chantier pour lui naît avec son devis : Argent → « Devis » → « Nouveau devis » → « Un de mes clients ».
- Chef d'équipe et ouvrier, dans l'application : « Envoyer un ticket » au patron.

DANS UN DEVIS
- « Ajouter » : dicter, « Mes ouvrages », à la main, partie, option, remise, note, retenue de garantie, « Ancien devis ». Sur téléphone, plusieurs se trouvent sous « Partie, option, remise, note… ».
- « Voir le devis » montre l'aperçu et le PDF ; l'envoi demande échéancier, validité et dates des travaux. Après l'envoi, dans la fiche du chantier : « Relancer », « Faire signer sur place ».

DANS UNE CONVERSATION
- « + » : rendez-vous, demander des photos, devis, photo ou fichier, adresse, note interne. Réponses toutes faites : icône éclair. Message vocal : micro. « Options de la conversation » : bloquer.

DANS NOS DISCUSSIONS
- « + » : joindre une photo, une vidéo ou un document. Micro : dicter. « Parler » : conversation de vive voix.

LE BOUTON DU MILIEU (téléphone et application ; « Nouveau » sur l'Accueil de l'ordinateur)
- « Que voulez-vous faire ? » : te demander quelque chose, préparer un devis, raconter une visite, ajouter une dépense, photo de chantier, écrire une note, bloquer un créneau, nouveau client, partager ma fiche.`;

/** Souvent demandé, et absent : le dire vaut mieux qu'inventer un écran. */
const ABSENT = `CE QUI N'EXISTE PAS DANS MENAO (dis-le simplement, avec ce qui s'en approche)
- Recherche générale dans tout l'espace : chaque liste a la sienne, et tu cherches pour lui.
- Choisir la numérotation des devis et factures : elle est automatique et continue.
- Réglage des pénalités de retard ou du médiateur : la note en bas des devis (« Mon document ») permet d'écrire ses propres mentions.
- Image de couverture, horaires ou tarifs affichés sur la fiche publique ; bouton pour demander un avis : l'invitation part toute seule à la clôture du chantier.
- Photos dans un devis. Changement de langue. Modifier le SIRET après l'envoi du dossier.`;

const WHO = { patron: "patron", encadrement: "patron et chef d'équipe" } as const;
const PLAN = { premium: "Premium et Ultimate", ultimate: "Ultimate" } as const;

const NAVIGATION = `COMMENT ON SE DÉPLACE
- Ordinateur : le menu de gauche, avec Accueil, Demandes, Chantiers, Agenda, Mes notes, Messages, Appels, Argent, Ma vitrine, Mon entreprise. Tout en bas : ton portrait, la photo et le nom (« Mon compte », « Me déconnecter »), la bouée « Aide et support », la cloche.
- Téléphone, site et application : la barre du bas, avec Accueil, Agenda, le bouton du milieu, Chantiers, Argent (chef d'équipe : Demandes à la place d'Argent ; ouvrier : Messages). La photo en haut à droite ouvre Mes notes, Appels, Ma vitrine, Mon entreprise, Aide et support. À côté : messages et cloche.
- Argent a les onglets Vue d'ensemble, Devis, Factures, Clients, Dépenses, et le bouton « Réglages » (une icône de curseurs sur téléphone).`;

const places = Object.entries<SpacePlace>(SPACE_PLACES);

/**
 * Plan complet, pour la consigne de l'assistant : ni achat, ni nom de formule. Le même texte sur le
 * site et dans l'application, pour être relu depuis le cache (F-505) ; le site y ajoute `spaceMapPlans`.
 */
export function spaceMapText(): string {
  const line = ([key, p]: [string, SpacePlace]) => {
    const app =
      p.appli === null
        ? " | Application : n'y est pas, à faire sur ordinateur"
        : p.appli
          ? ` | Application : ${p.appli}`
          : "";
    const limits = [p.qui && WHO[p.qui], p.formule && "selon la formule"].filter(Boolean);
    return `- ${key} : ${p.quoi}. | ${p.site}${app}${limits.length ? ` | ${limits.join(", ")}` : ""}`;
  };
  return [
    NAVIGATION,
    `CHAQUE ÉCRAN (nom de l'écran : ce qu'on y fait | chemin | qui)\n${places
      .filter(([, p]) => !p.achat)
      .map(line)
      .join("\n")}`,
    INSIDE,
    ABSENT,
  ]
    .join("\n\n")
    .replaceAll("(Premium et Ultimate)", "(selon la formule)")
    .replaceAll("en Premium et Ultimate", "selon la formule");
}

/** Ce que le site seul peut dire : la formule de chaque écran, et les écrans d'achat. */
export function spaceMapPlans(): string {
  const needing = (formule: SpacePlace["formule"]) =>
    places.flatMap(([key, p]) => (p.formule === formule ? [key] : [])).join(", ");
  const bought = places.flatMap(([key, p]) =>
    p.achat ? [`- ${key} : ${p.quoi}. | ${p.site}`] : [],
  );
  return `LA FORMULE DE CHAQUE ÉCRAN
- ${PLAN.premium} : ${needing("premium")}.
- ${PLAN.ultimate} : ${needing("ultimate")}.
- Partout ailleurs dans le guide, « selon la formule » veut dire ${PLAN.premium}.
${bought.join("\n")}`;
}
