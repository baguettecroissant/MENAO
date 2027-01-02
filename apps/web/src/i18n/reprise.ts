import type {
  ClientGap,
  ClientMatch,
  ClientRole,
  ImportPile,
  ImportRejection,
  ImportRole,
  ImportSource,
  QuoteBlocker,
} from "@menao/core";

/**
 * Textes de la reprise des données (F-519, ADR 0676), repris de la maquette validée. Un fichier à
 * part : seuls les écrans de la reprise le chargent.
 */
const s = (n: number) => (n > 1 ? "s" : "");
const number = new Intl.NumberFormat("fr-FR");
const count = (n: number, one: string, many = `${one}s`) =>
  `${number.format(n)} ${n > 1 ? many : one}`;

/** Un chemin à suivre dans l'ancien logiciel, ou une demande à faire à son éditeur. */
export type ExportPath = readonly string[] | "ask";
export type ImportGuide = {
  name: string;
  /** Ses propres fichiers (Excel, Word) : rien à sortir d'un logiciel. */
  own?: true;
  warning?: string;
  tips?: Partial<Record<ImportPile, string>>;
} & Partial<Record<ImportPile, ExportPath>>;

/** Où cliquer, logiciel par logiciel : d'après leurs aides publiques, lues le 2 janvier 2027. */
export const GUIDES: Record<ImportSource, ImportGuide> = {
  obat: {
    name: "Obat",
    clients: "ask",
    prix: "ask",
    devis: ["Ouvrez le devis", "Option", "Exporter des lignes"],
    factures: ["Paramètres", "Comptabilité", "Exercice et exports", "Archive PDF"],
    tips: {
      devis: "Devis signé : prenez son PDF.",
      factures: "Cochez « Inclure les documents déjà exportés ».",
    },
  },
  tolteck: {
    name: "Tolteck",
    clients: ["Clients", "Icône de téléchargement", "Export Excel"],
    prix: "ask",
    devis: ["Ouvrez le devis", "Télécharger le PDF"],
    factures: ["Devis & factures", "Ouvrez la facture", "Télécharger le PDF"],
  },
  batappli: {
    name: "Batappli",
    clients: "ask",
    prix: "ask",
    devis: ["Ouvrez le devis", "Imprimer", "PDF"],
    factures: ["Impression", "PDF"],
  },
  ebp: {
    name: "EBP",
    clients: ["Mes paramètres", "Imports/Exports", "Export paramétrable", "Clients"],
    prix: ["Mes paramètres", "Imports/Exports", "Export paramétrable", "Éléments"],
    devis: ["Ventes", "Sélectionnez les devis", "Plus d'actions", "Exporter"],
    factures: ["Ventes", "Sélectionnez les factures", "Plus d'actions", "Exporter"],
  },
  vertuoza: {
    name: "Vertuoza",
    clients: "ask",
    prix: "ask",
    devis: "ask",
    factures: "ask",
    warning: "Téléchargez tout avant la fin de votre contrat : Vertuoza laisse 24 heures ensuite.",
  },
  costructor: {
    name: "Costructor",
    clients: "ask",
    prix: ["Bibliothèque", "Exporter"],
    devis: "ask",
    factures: ["Factures", "Exporter", "Joindre les PDF"],
  },
  batigest: {
    name: "Sage Batigest",
    clients: ["Liste des clients", "Clic droit", "Exporter", "Excel"],
    prix: ["Liste des ouvrages", "Clic droit", "Exporter", "Excel"],
    devis: ["Liste des devis", "Clic droit", "Exporter", "Excel"],
    factures: "ask",
  },
  progbat: {
    name: "ProGBat",
    clients: ["Liste des clients", "Bouton de téléchargement", "Excel"],
    prix: "ask",
    devis: ["Ouvrez le devis", "PDF"],
    factures: "ask",
  },
  henrri: {
    name: "Henrri",
    clients: ["Liste des clients", "Export Excel"],
    prix: ["Liste des articles", "Export Excel"],
    devis: ["Ouvrez le devis", "PDF"],
    factures: ["Gérer mes options", "Téléchargement de documents"],
  },
  excel: { name: "Excel ou Word", own: true },
  autre: {
    name: "Un autre logiciel",
    clients: "ask",
    prix: "ask",
    devis: "ask",
    factures: "ask",
  },
};

const ASKED: Record<ImportPile, string> = {
  clients: "la liste de mes clients, en Excel ou CSV",
  prix: "ma bibliothèque de prix, en Excel ou CSV",
  devis: "mes devis en cours, en PDF",
  factures: "toutes mes factures, en PDF",
};

/** Motifs décidés avant l'envoi, dans le navigateur. */
export type LocalRejection =
  | "ancien_excel"
  | "word"
  | "trop_lourd"
  | "photo"
  | "zip"
  | "type"
  | "trop"
  | "envoi"
  | "lecture"
  | "quota";

export const reprise = {
  back: "Retour",
  close: "Fermer",
  retry: "Réessayer",
  failed: "Pas enregistré. Réessayez.",
  kinds: {
    clients: "Mes clients",
    prix: "Mes prix",
    devis: "Mes devis en cours",
    factures: "Mes anciennes factures",
  } satisfies Record<ImportPile, string>,

  origin: {
    title: "D'où venez-vous ?",
    lead: "MENAO reprend vos clients, vos prix, vos devis en cours et vos anciennes factures.",
    choices: "Votre ancien logiciel",
    past: "Déjà repris",
    pastLine: (day: string, source: string) => `Le ${day}, depuis ${source}`,
    pastSource: { excel: "Excel ou Word", autre: "un autre logiciel" } as Partial<
      Record<ImportSource, string>
    >,
    undo: "Annuler",
  },

  deposit: {
    back: "Changer de logiciel",
    titleFrom: (name: string) =>
      `Sortez vos données ${/^[AEIOUY]/.test(name) ? "d'" : "de "}${name}`,
    titleOwn: "Rassemblez vos fichiers",
    own: {
      clients: "Votre fichier Excel, tel qu'il est.",
      prix: "Votre fichier Excel, tel qu'il est.",
      devis: "Les fichiers ou les PDF des devis encore ouverts.",
      factures: "Tous les PDF, même dans un dossier ZIP.",
    } satisfies Record<ImportPile, string>,
    ask: (name: string | null) => (name ? `À demander à ${name}.` : "À demander à votre logiciel."),
    copyMessage: "Copier le message",
    messageTitle: (name: string | null) => (name ? `Votre message à ${name}` : "Votre message"),
    message: (asked: readonly ImportPile[], signature: readonly string[]) =>
      [
        "Bonjour,",
        "",
        "Pouvez-vous m'envoyer un export de mes données :",
        ...asked.map((k) => `- ${ASKED[k]}`),
        "",
        "Merci d'avance,",
        ...signature,
      ].join("\n"),
    copy: "Copier",
    copied: "Message copié",
    copyRefused: "Copie refusée par le navigateur",
    box: "Mettez tout dans le carton",
    boxLead: "Dans le désordre. MENAO trie.",
    choose: "Choisir mes fichiers",
    formats: "Excel, CSV, PDF, photos ou dossier ZIP",
    dropHere: "Déposez ici",
    sorting: "MENAO trie vos fichiers",
    sorted: "Tout est rangé",
    sortedPart: "Presque tout est rangé",
    elsewhere: "Vous pouvez ouvrir un autre écran de MENAO, le tri continue.",
    opening: "Ouverture du dossier…",
    sending: (done: number, total: number) =>
      total > 1 ? `Envoi, ${number.format(done)} sur ${number.format(total)}` : "Envoi…",
    reading: (done: number, total: number) =>
      total > 1 ? `Lecture, ${number.format(done)} sur ${number.format(total)}` : "Lecture…",
    waiting: "En attente",
    check: "Vérifier",
    add: "Ajouter un fichier",
    remove: (name: string) => `Retirer ${name}`,
    found: {
      clients: (n: number) => count(n, "client"),
      prix: (n: number) => `${number.format(n)} prix`,
      devis: (n: number) => `${number.format(n)} devis`,
      factures: (n: number) => count(n, "facture"),
      autre: (n: number) => `${number.format(n)} de côté`,
    },
    aside: (n: number) => `${count(n, "fichier")} de côté`,
    rejected: {
      illisible: "MENAO n'a pas pu le lire",
      achat: "Facture d'un fournisseur : ajoutez-la dans Dépenses",
      liste: "Une liste, sans les documents : déposez leurs PDF",
      prix_pdf: "Des prix en PDF : déposez-les en Excel ou CSV",
      clients_pdf: "Des clients en PDF : déposez-les en Excel ou CSV",
      trop_de_pages: "Plus de 300 pages : coupez ce PDF en deux",
      decoupe: "",
      autre: "Rien à reprendre dans ce fichier",
      ancien_excel: "Ancien format Excel : enregistrez-le en .xlsx",
      word: "Document Word : enregistrez-le en PDF",
      trop_lourd: "Plus de 15 Mo",
      photo: "Photo illisible ici : prenez-la en JPEG",
      zip: "Ce dossier ZIP ne s'ouvre pas",
      type: "Ce type de fichier ne se reprend pas",
      trop: "1 500 fichiers au plus : finissez d'abord ceux-ci",
      envoi: "Pas envoyé : choisissez-le à nouveau",
      lecture: "La lecture n'a pas abouti",
      quota: "Trop de fichiers d'un coup : reprenez dans une heure",
    } satisfies Record<ImportRejection | LocalRejection, string>,
  },

  piles: {
    title: "Tout est rangé. Jetez un œil.",
    back: "Mes fichiers",
    names: {
      clients: (n: number) => `client${s(n)}`,
      prix: () => "prix",
      devis: () => "devis en cours",
      factures: (n: number) => (n > 1 ? "anciennes factures" : "ancienne facture"),
    } satisfies Record<ImportPile, (n: number) => string>,
    toComplete: (n: number) => `${number.format(n)} à compléter`,
    allGood: "Tout est bon",
    alreadyHere: (n: number) => `${number.format(n)} déjà chez vous`,
    toRead: (n: number) => `${number.format(n)} à relire`,
    allRead: "Tout est relu",
    filed: "Rangées",
    toCheckColumns: "Colonnes à indiquer",
    old: (n: number) => `${number.format(n)} de plus d'un an`,
    first: {
      clients: "Commencer par les clients",
      prix: "Voir les prix",
      devis: "Relire les devis",
      factures: "Voir les factures",
    } satisfies Record<ImportPile, string>,
    takeAll: "Tout reprendre",
    takeReady: "Reprendre ce qui est prêt, finir plus tard",
    all: "Tout vérifier",
    empty: "Rien à reprendre dans ces fichiers.",
  },

  taking: {
    title: "MENAO range tout chez vous",
    steps: {
      clients: "Vos clients",
      prix: "Vos prix",
      devis: "Vos devis",
      factures: "Vos anciennes factures",
    } satisfies Record<ImportPile, string>,
    part: (done: number, total: number) => `${number.format(done)} sur ${number.format(total)}`,
    stopped: "La reprise s'est arrêtée. Ce qui est déjà rangé le reste.",
  },

  clients: {
    title: "Vos clients",
    ready: (n: number) => `${count(n, "client")} prêt${s(n)}.`,
    toFix: "À compléter",
    done: "Fait",
    unnamed: (reach: string) => `Ligne sans nom, ${reach}`,
    gaps: {
      nom: { why: "Il manque le nom", label: "Nom", bad: "Écrivez son nom." },
      tel: { why: "Le téléphone est incomplet", label: "Téléphone", bad: "Il faut dix chiffres." },
      mail: {
        why: "L'e-mail est incomplet",
        label: "E-mail",
        bad: "Il manque la fin de l'e-mail.",
      },
    } satisfies Record<ClientGap, { why: string; label: string; bad: string }>,
    missingDigits: (n: number) =>
      n === 1 ? "Il manque un chiffre au téléphone" : `Il manque ${n} chiffres au téléphone`,
    keep: "Garder",
    empty: "Laisser vide",
    skip: "Ne pas le reprendre",
    more: (n: number) => (n > 1 ? `Voir les ${number.format(n)} autres` : "Voir la dernière"),
    known: "Déjà chez vous",
    by: {
      mail: "Même e-mail",
      tel: "Même téléphone",
      nom: "Même nom",
    } satisfies Record<ClientMatch, string>,
    completed: "Fiche complétée",
    unchanged: "Rien à ajouter",
    repeated: (n: number) =>
      n > 1
        ? `${number.format(n)} clients en double comptés une fois`
        : "Un client en double compté une fois",
    columns: "Vos colonnes",
    recognized: (n: number) => `${number.format(n)} reconnue${s(n)}`,
    column: (name: string) => `Où va la colonne ${name}`,
    untitled: (letter: string) => `Colonne ${letter}`,
    nameMissing: "Dites quelle colonne contient le nom.",
    roles: {
      nom: "Nom",
      prenom: "Prénom",
      societe: "Société",
      tel: "Téléphone",
      mail: "E-mail",
      adresse: "Adresse",
      cp: "Code postal",
      ville: "Ville",
      siren: "SIREN",
      note: "Note",
      non: "Laisser",
    } satisfies Record<ClientRole, string>,
    tooLong: "Seules les 5 000 premières lignes sont reprises.",
    ok: "C'est bon pour les clients",
    later: "Les compléter plus tard",
  },

  prices: {
    title: "Vos prix",
    conflicts: (n: number) =>
      n > 1
        ? `${number.format(n)} prix sont déjà dans votre bibliothèque`
        : "Un prix est déjà dans votre bibliothèque",
    choices: "Prix déjà présents",
    take: "Prendre les prix du fichier",
    takeNote: "Ils remplacent ceux de MENAO",
    keep: "Garder ceux de MENAO",
    keepNote: (n: number) =>
      n === 0
        ? "Rien d'autre à ajouter"
        : n > 1
          ? `Seuls les ${number.format(n)} autres sont ajoutés`
          : "Seul l'autre est ajouté",
    read: (n: number) => `${number.format(n)} prix lu${s(n)}`,
    kept: "Gardé",
    here: "Chez MENAO",
    others: (n: number) => (n > 1 ? `Et ${number.format(n)} autres` : "Et un autre"),
    skipped: (n: number) =>
      n > 1
        ? `${number.format(n)} lignes sans prix lisible sont laissées de côté.`
        : "Une ligne sans prix lisible est laissée de côté.",
    columns: "Revoir les colonnes",
    missing: "Dites où sont la désignation et le prix.",
    roles: {
      designation: "Désignation",
      unit: "Unité",
      price: "Prix HT",
      vat: "TVA",
      description: "Détail",
      reference: "Référence",
      supplier: "Fournisseur",
      ignore: "Laisser",
    } satisfies Record<ImportRole, string>,
    ok: "C'est bon pour les prix",
  },

  quotes: {
    title: "Vos devis en cours",
    untitled: (numero: string | null) => (numero ? `Devis ${numero}` : "Devis sans titre"),
    noClient: "Client à préciser",
    toRead: "À relire",
    states: { attente: "En attente", signe: "Signé" },
    unreadable: "Illisible",
    readFirst: "Relire le premier",
    ok: "C'est bon pour les devis",
    old: (n: number) =>
      n > 1 ? `${number.format(n)} devis de plus d'un an` : "Un devis de plus d'un an",
    oldNote: "Laissés de côté, sauf si vous les voulez.",
    takeToo: "Le reprendre aussi",
    none: "Aucun devis en cours.",
  },

  review: {
    back: "Devis en cours",
    faces: { lu: "Ce que MENAO a lu", orig: "Le devis d'origine" },
    face: "Affichage",
    reading: "MENAO lit ce devis…",
    read: "Ce que MENAO a lu",
    original: "Le devis d'origine",
    originalSheet: "C'est un fichier Excel.",
    open: "L'ouvrir",
    large: "Ouvrir en grand",
    each: (price: string, unit: string) => `${price} / ${unit}`,
    option: "Option",
    quantity: "Quantité",
    price: "Prix HT",
    vat: "TVA",
    confirm: "C'est ça",
    edit: (name: string) => `Corriger ${name}`,
    badQuantity: "Écrivez la quantité.",
    badPrice: "Écrivez le prix.",
    doubt: {
      quantite: "Le total imprimé ne tombe pas juste",
      prix: "Prix à vérifier",
      tva: "TVA à préciser",
    },
    discount: "Remise",
    total: "Total TTC",
    printed: (amount: string) => `Sur l'original : ${amount}`,
    client: "Nom du client",
    state: "Où en est ce devis ?",
    waiting: "J'attends sa réponse",
    waitingNote: "MENAO prépare un devis à lui renvoyer",
    signed: "Il est signé",
    signedNote: "Le chantier s'ouvre, l'original est joint",
    signedOriginal: "Il faut le devis signé, en PDF ou en photo",
    deposit: "Acompte déjà reçu",
    left: "Reste à facturer",
    siren: "SIREN du client",
    next: "C'est bon, devis suivant",
    last: "C'est bon",
    blockers: {
      quantite: "Vérifiez la ligne surlignée",
      prix: "Vérifiez la ligne surlignée",
      tva: "Vérifiez la ligne surlignée",
      client: "Écrivez le nom du client",
      total: "Le total n'est pas celui de l'original",
      siren: "Écrivez le SIREN du client",
      acompte: "L'acompte dépasse le total",
      original: "Il faut le devis signé",
    } satisfies Record<QuoteBlocker, string>,
    skip: "Ne pas le reprendre",
    skipSure: "Oui, le laisser",
    unreadable: "MENAO n'a pas pu lire ce devis.",
    unavailable: "La lecture n'a pas abouti.",
  },

  invoices: {
    title: "Vos anciennes factures",
    lead: "Rangées par année, en PDF. Leurs numéros ne changent pas.",
    count: (n: number) => count(n, "facture"),
    undated: "Sans date",
    untitled: "Facture sans numéro",
    credit: "Avoir",
    more: (n: number) => (n > 1 ? `Voir les ${number.format(n)} autres` : "Voir la dernière"),
    open: (name: string) => `Ouvrir ${name}`,
    ok: "C'est bon pour les factures",
  },

  before: {
    none: "Aucune facture ne correspond.",
  },

  done: {
    title: "Vous êtes chez vous.",
    found: {
      clients: (n: number) => count(n, "client"),
      prix: (n: number) => `${number.format(n)} prix`,
      devis: (n: number) => `${number.format(n)} devis`,
      factures: (n: number) => count(n, "facture"),
    } satisfies Record<ImportPile, (n: number) => string>,
    completed: (n: number) => `${number.format(n)} fiche${s(n)} complétée${s(n)}`,
    left: (n: number) => `${number.format(n)} à finir`,
    finish: "Finir de vérifier",
    clients: "Voir mes clients",
    undo: "Annuler cette reprise",
    refused: (title: string, why: string | null) =>
      `${title} n'a pas été repris. ${why ?? "Relisez-le puis réessayez."}`,
  },

  cancel: {
    title: "Annuler cette reprise ?",
    text: "Ce que MENAO a ajouté est retiré. Ce que vous avez modifié depuis reste.",
    keep: "Tout garder",
    confirm: "Annuler la reprise",
    done: "Reprise annulée.",
    kept: (parts: readonly string[]) =>
      `Reprise annulée. Modifiés depuis, ils restent : ${parts.join(", ")}.`,
  },
};
