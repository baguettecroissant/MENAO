/**
 * Outils de l'assistante personnelle (F-422, ADR 0590) : ce que le modèle peut lire et faire dans
 * l'espace de l'artisan, selon sa place dans l'entreprise, et contrôle de ce qu'il envoie. Il ne
 * voit jamais d'identifiant de base : chaque chantier, demande ou devis porte un repère court
 * (« C-00a4 »), traduit par le serveur.
 */
import { habitFields } from "./assistant-habits";
import { EXPENSE_CATEGORIES } from "./expense-reading";
import {
  AGENT_MEMORY_TOPICS,
  AGENT_STEP_STATES,
  type AgentSource,
  saidByArtisan,
} from "./space-agent-memory";
import { spellMenao } from "./menao-name";
import { QUOTE_LINE_TYPES, QUOTE_UNITS } from "./quote";
import { AGENT_SCREENS, type AgentScreen } from "./space-map";
import { teamCan, type TeamPermission, type TeamPosition } from "./team";

type Schema = { type: "object"; properties: Record<string, unknown>; required: string[] };
export type AgentTool = { name: AgentToolName; description: string; input_schema: Schema };

// ---------------------------------------------------------------------------
// Repères
// ---------------------------------------------------------------------------

/** Initiale du repère de chaque chose que le modèle peut désigner. */
export const AGENT_REF_LETTERS = {
  chantier: "C",
  demande: "D",
  devis: "V",
  client: "K",
  avis: "N",
  appel: "S",
  creneau: "B",
  absence: "X",
  rappel: "R",
  memoire: "M",
  geste: "G",
  appel_offres: "O",
  equipier: "E",
  consigne: "J",
  facture: "F",
  fichier: "P",
  depense: "A",
  virement: "T",
  poste: "L",
  courrier: "Q",
  habitude: "H",
} as const;
export type AgentRefKind = keyof typeof AGENT_REF_LETTERS;

const REF = /\b[CDVKNSBXRMGOEFPATLJQH]-[0-9a-f]{4,32}\b/g;

/**
 * Repères d'une question : lettre et fin de l'identifiant, donc les mêmes d'une question à
 * l'autre ; plus longs quand deux identifiants se terminent pareil.
 */
export function agentRefs() {
  const ids = new Map<string, string>();
  const refs = new Map<string, string>();
  return {
    ref(kind: AgentRefKind, id: string): string {
      const known = refs.get(`${kind}:${id}`);
      if (known) return known;
      const hex = id.replace(/-/g, "").toLowerCase();
      let size = 4;
      let ref = `${AGENT_REF_LETTERS[kind]}-${hex.slice(-size)}`;
      while (ids.has(ref) && size < hex.length) {
        size += 2;
        ref = `${AGENT_REF_LETTERS[kind]}-${hex.slice(-size)}`;
      }
      ids.set(ref, id);
      refs.set(`${kind}:${id}`, ref);
      return ref;
    },
    id(kind: AgentRefKind, ref: string): string | null {
      const clean = ref.trim().replace(/^\[|\]$/g, "");
      return clean.startsWith(`${AGENT_REF_LETTERS[kind]}-`) ? (ids.get(clean) ?? null) : null;
    },
  };
}
export type AgentRefs = ReturnType<typeof agentRefs>;

/** Réponse sans repère : l'artisan lit des noms, jamais « C-00a4 ». */
export function withoutAgentRefs(text: string): string {
  return text
    .replace(
      /[ \u00a0]?[([]\s*[CDVKNSBXRMGOEFPATLJQH]-[0-9a-f]{4,32}(?:\s*,\s*[CDVKNSBXRMGOEFPATLJQH]-[0-9a-f]{4,32})*\s*[)\]]/g,
      "",
    )
    .replace(REF, "")
    .replace(/[ \u00a0]{2,}/g, " ")
    .replace(/ +([,.;:)])/g, (_, mark: string) => (/[;:]/.test(mark) ? ` ${mark}` : mark));
}

// ---------------------------------------------------------------------------
// Écrans à ouvrir
// ---------------------------------------------------------------------------

/**
 * Écran d'une chose précise : chantier, demande, conversation, devis, appel, appel d'offres, facture ;
 * « note_technique » est privée, « itineraire » ouvre la carte du téléphone vers l'adresse du chantier.
 */
export const AGENT_ITEM_SCREENS = [
  "chantier",
  "demande",
  "conversation",
  "preparer_devis",
  "note_technique",
  "appel",
  "appel_offres",
  "itineraire",
  "facture",
  "courrier",
] as const;
export type AgentItemScreen = (typeof AGENT_ITEM_SCREENS)[number];

// ---------------------------------------------------------------------------
// Description des outils
// ---------------------------------------------------------------------------

const str = (description: string) => ({ type: "string", description });
const int = (description: string) => ({ type: "integer", description });
const bool = (description: string) => ({ type: "boolean", description });
const list = (description: string) => ({ type: "array", items: { type: "string" }, description });
const chantier = str("Repère du chantier (C-…)");
const date = str("Jour, AAAA-MM-JJ");
const time = str("Heure de Paris, HH:MM");
const client = {
  prenom: str("Prénom"),
  nom: str("Nom"),
  societe: str("Raison sociale, pour un client professionnel"),
  telephone: str("Téléphone"),
  email: str("E-mail"),
  adresse: str("Numéro et rue"),
  code_postal: str("Code postal"),
  ville: str("Commune"),
};

const number = (description: string) => ({ type: "number", description });
const choice = (description: string, values: readonly (string | number)[], type = "string") => ({
  type,
  enum: [...values],
  description,
});
const rows = (
  description: string,
  properties: Record<string, unknown>,
  required: string[] = [],
) => ({
  type: "array",
  description,
  items: { type: "object", properties, required },
});
const vatRate = (description: string) => choice(description, [5.5, 10, 20], "number");
/** Une ligne de devis, de facture ou d'avenant. */
const invoiceLine = {
  designation: str("Nom de la prestation, en mots de métier"),
  type: choice("Nature de la ligne", QUOTE_LINE_TYPES),
  quantite: str(
    "Quantité, ou le calcul des mesures dites : « 12 », « 20 x 0,8 x 0,4 ». Vide si elle n'est pas dite",
  ),
  unite: choice("Unité", QUOTE_UNITS),
  prix: number(
    "Prix en euros, SEULEMENT s'il l'a dit ou si tu l'as lu avec un outil. Sinon n'en donne pas : la ligne reste à chiffrer",
  ),
  prix_est: choice(
    "Ce que ce prix désigne (unitaire_ht par défaut) : prix d'une unité ou de toute la ligne, HT ou TTC",
    ["unitaire_ht", "unitaire_ttc", "total_ht", "total_ttc"],
  ),
  code: str(
    "À la place du prix : code d'un ouvrage donné par trouver_prix, ou « heure » pour son prix de l'heure",
  ),
  tva: vatRate("Taux de cette ligne, seulement s'il l'a dit"),
};
const line = {
  ...invoiceLine,
  prix_lu: bool(
    "true : ce prix est écrit sur un fichier qu'il a joint (son ancien devis, son tarif) ; il sera montré comme à vérifier",
  ),
  designation: str("Nom de la prestation, 80 caractères au plus, en mots de métier"),
  description: str(
    "Détail lu par le client, une ou deux phrases précises : dimensions et épaisseurs, matériau et gamme (standard, milieu de gamme…), mise en œuvre (type de pose, fixation, nombre de couches), ce qui est compris. D'abord ce que l'artisan a dit ; le reste, l'usage du métier. Jamais une marque ou une référence qu'il n'a pas donnée",
  ),
};
const quoteLine = {
  ...line,
  partie: str("Partie du devis où ranger la ligne (« Démolition »), quand le devis en a"),
  option: bool("true : en option, hors du total"),
  offert: bool("true : ligne offerte, à 0 €"),
  estime: {
    type: "object",
    description:
      "Ni prix dit, ni ouvrage trouvé : ton estimation de métreur, pour TOUTE la quantité de la ligne. Le prix est calculé avec son prix de l'heure et son coefficient, et montré comme estimé",
    properties: {
      heures: number("Heures de travail, toutes personnes comprises"),
      fournitures: number("Achats HT en euros : matériaux, location, évacuation"),
    },
  },
  deduite: bool(
    "true : ligne que l'artisan n'a pas dite, que tu ajoutes parce que ces travaux la demandent",
  ),
  hypothese: str(
    "D'où vient la quantité : la surface ou l'objet mesuré, et ce que tu as supposé (« murs de la douche, hauteur 2,50 m supposée »). Sur chaque ligne au métré",
  ),
};
const payment = {
  moyen: choice("Comment il a été payé", ["virement", "cheque", "especes", "carte"]),
  recu_le: str("Jour où il l'a reçu, AAAA-MM-JJ (aujourd'hui par défaut)"),
  reference: str("Numéro du chèque ou libellé du virement (facultatif)"),
};

const tool = (
  name: string,
  description: string,
  properties: Record<string, unknown> = {},
  required: string[] = [],
) => ({ name, description, input_schema: { type: "object" as const, properties, required } });

const TOOLS = [
  // Lire.
  tool(
    "voir_chantier",
    "Tout sur un chantier : client et coordonnées, adresse, demande d'origine, rendez-vous et notes de visite, devis et montants, paiements, jours de travaux, équipe, notes d'équipe, ses propres notes et derniers messages.",
    { chantier },
    ["chantier"],
  ),
  tool(
    "voir_note_technique",
    "Note technique du devis d'un chantier, privée : quantités à acheter par fournisseur, matériel à charger, gestes, temps par poste, séchages, points d'attention, ordre des travaux. Pour « qu'est-ce que j'achète ? », « combien de sacs ? », « combien de jours ? ».",
    { chantier },
    ["chantier"],
  ),
  tool(
    "voir_demande",
    "Détail d'une demande reçue : travaux, budget, délai, lieu, message du client.",
    { demande: str("Repère de la demande (D-…)") },
    ["demande"],
  ),
  tool(
    "lire_messages",
    "Conversation avec un client, du plus ancien au plus récent (40 derniers messages).",
    { chantier },
    ["chantier"],
  ),
  tool(
    "chercher",
    "Cherche un nom, un mot, une ville ou un numéro dans les chantiers (terminés compris), les clients, les devis, les factures, les messages et son carnet de notes. À utiliser dès que l'artisan cite quelqu'un ou quelque chose qui n'est pas dans la situation donnée.",
    { texte: str("Un nom ou un ou deux mots, sans phrase") },
    ["texte"],
  ),
  tool(
    "voir_agenda",
    "Agenda jour par jour (rendez-vous, travaux, créneaux bloqués, absences, moments libres) pour une période de 35 jours au plus. Inutile pour les 14 prochains jours, déjà donnés.",
    { du: date, au: date },
    ["du", "au"],
  ),
  tool(
    "trouver_creneaux",
    "Trouve des moments libres pour un rendez-vous, dans les horaires de l'artisan et hors de tout ce qui est inscrit à l'agenda.",
    {
      duree_min: int("Durée du rendez-vous en minutes (60 par défaut)"),
      du: date,
      au: date,
      moment: { type: "string", enum: ["matin", "apres_midi"], description: "Si demandé" },
      nombre: int("Nombre de créneaux voulus (3 par défaut, 10 au plus)"),
    },
  ),
  tool(
    "voir_argent",
    "Argent de l'entreprise : ce mois-ci et le mois dernier (devis signés, encaissé, dépenses), ce qui reste à encaisser et depuis quand, dernières factures et dernières dépenses. Avec mois : tout un mois pour le comptable, factures et dépenses, et ce qui manque (tickets, TVA).",
    { mois: str("AAAA-MM, pour un mois précis (facultatif)") },
  ),
  tool(
    "voir_tresorerie",
    "Trésorerie sur 90 jours : ce qui va rentrer et sortir, le jour où le compte est au plus bas, quoi faire pour l'éviter. « Est-ce que je peux payer mes gars en février ? », « je peux acheter un camion ? ». Le solde et les charges qu'il vient de dire sont gardés.",
    {
      solde: number("Solde de son compte aujourd'hui en euros, seulement s'il vient de le dire"),
      charges: rows(
        "Charges qu'il vient de dire : loyer, salaires, URSSAF, assurance, crédit, TVA. Le même nom remplace, un montant de 0 retire.",
        {
          libelle: str("Son nom court (« Loyer », « Salaires »)"),
          montant: number("Montant en euros"),
          rythme: {
            type: "string",
            enum: ["mois", "trimestre", "an", "une_fois"],
            description: "Tous les mois par défaut",
          },
          le: date,
        },
        ["libelle", "montant"],
      ),
    },
  ),
  tool(
    "voir_rentabilite",
    "Ce que ses chantiers finis ont rapporté sur un an : marge, marge par jour travaillé, métiers et tailles qui rapportent, prix à monter, part de devis signés. Avec un chantier : son bilan, prévu et réel (achats, jours, marge).",
    { chantier: str("Repère du chantier (C-…), pour son bilan seul") },
  ),
  tool(
    "comparer_achats",
    "Prix payés chez ses fournisseurs, lus sur ses factures : où un article est le moins cher, ce qui a augmenté, combien il dépense chez chacun. À utiliser avant de lui dire où acheter.",
    { texte: str("L'article, en un ou deux mots ; vide pour tout voir") },
  ),
  tool(
    "remplir_agenda",
    "Jours libres des trois prochaines semaines, chantiers signés sans date qui tiennent dedans, au plus près de ses autres chantiers, et devis en attente. « Qu'est-ce que je peux mettre jeudi ? », « remplis mes trous ».",
  ),
  tool(
    "voir_equipe",
    "Qui est où dans l'équipe, aujourd'hui et les jours suivants : chantiers, heures, consignes données et ce qui est fait. Donne les repères des personnes (E-…) et des consignes (J-…). Un ouvrier n'y voit que sa propre journée.",
    {
      du: str("Premier jour, AAAA-MM-JJ ; aujourd'hui par défaut"),
      jours: number("1 à 7 ; 2 par défaut"),
    },
  ),
  tool(
    "voir_meteo",
    "Prévisions des neuf prochains jours aux heures de chantier (pluie, vent, gel) et travaux dehors menacés. À utiliser plutôt que le web pour la météo de ses chantiers.",
    {
      chantier: str(
        "Repère du chantier (C-…), pour la météo de sa commune ; sinon autour de chez lui",
      ),
    },
  ),
  tool(
    "voir_appels",
    "Derniers appels que tu as pris au téléphone pour l'entreprise, avec leur résumé. Avec un repère d'appel : le détail et la conversation.",
    { appel: str("Repère de l'appel (S-…), pour en lire un en entier") },
  ),
  tool(
    "voir_avis",
    "Derniers avis publiés, avec les réponses de l'artisan et ceux qui en attendent une.",
  ),
  tool(
    "voir_appels_offres",
    "Appels d'offres de l'entreprise : tous ses dossiers avec leur date de remise ou, avec un repère, un dossier en entier (total, lots, postes sans prix, pièces). Avec un texte en plus : les postes du bordereau qui portent ces mots, avec quantité et prix.",
    {
      appel_offres: str("Repère du dossier (O-…), pour le lire en entier"),
      texte: str("Un ou deux mots à retrouver dans les postes de ce dossier (« carrelage »)"),
    },
  ),
  tool(
    "trouver_prix",
    "Prix de vente HT, temps de travail et fournitures d'un ouvrage : sa bibliothèque, ses anciens devis, puis la bibliothèque MENAO chiffrée à ses tarifs. À utiliser dès qu'il demande un prix, un temps de pose ou ce qu'il facture d'habitude.",
    {
      texte: str("L'ouvrage, en quelques mots de métier (« pose carrelage sol 60x60 »)"),
      quantite: number("Quantité, si elle est donnée : le montant et le temps sont alors calculés"),
      recherches: rows(
        "Plusieurs ouvrages d'un coup, 30 au plus : toutes les lignes d'un devis dans un seul appel",
        { texte: str("L'ouvrage, en quelques mots de métier"), quantite: number("Quantité") },
        ["texte"],
      ),
    },
  ),
  tool(
    "voir_notes",
    "Son carnet privé « Mes notes » : ses dernières notes ou, avec des mots, celles qui les portent (texte, chantier ou client). Les notes d'un chantier viennent déjà avec voir_chantier.",
    { texte: str("Un ou deux mots à retrouver (facultatif)") },
  ),
  tool(
    "voir_courriers",
    "Ses courriers à en-tête déjà écrits : les derniers, ou le texte entier de l'un d'eux avec son repère (Q-…), pour le relire ou le reprendre.",
    { courrier: str("Repère du courrier à lire en entier (facultatif)") },
  ),
  tool(
    "voir_entreprise",
    "Dossier de l'entreprise : SIRET, adresse, assurances et papiers avec leurs numéros et leurs échéances, métiers, zone, tarifs, demandes reçues ce mois-ci, équipe, et ce qui est réglé ou manque : logo, paiement en ligne, fiche publique.",
  ),
  tool(
    "relire_conversations",
    "Retrouve ce que vous vous êtes dit dans d'anciennes conversations (90 jours) : une décision, un prix, une idée. Avec des mots, avec une période, ou les deux.",
    {
      texte: str("Un ou deux mots à retrouver"),
      du: str("À partir du, AAAA-MM-JJ"),
      au: str("Jusqu'au, AAAA-MM-JJ"),
    },
  ),
  tool(
    "etapes",
    "Tient la liste des étapes d'une longue demande (quatre gestes ou plus, plusieurs clients, plusieurs chantiers) : l'artisan la voit avancer. Donne la liste entière au début, puis à chaque étape finie, dans le même tour que la suite du travail. Inutile pour une demande courte.",
    {
      etapes: rows(
        "Toutes les étapes, dans l'ordre",
        {
          texte: str("L'étape, en quelques mots (« Relancer Camille pour son devis »)"),
          etat: choice("Où elle en est", AGENT_STEP_STATES),
          note: str("Bloquée : pourquoi, en quelques mots"),
        },
        ["texte", "etat"],
      ),
    },
    ["etapes"],
  ),
  // Vers le client : préparé, l'artisan confirme.
  tool(
    "envoyer_message",
    "Prépare un message au client d'un chantier ; l'artisan le relit et l'envoie d'un toucher. Pour un client de l'entreprise (hors MENAO), c'est un SMS prêt à partir de son téléphone. Écris-le comme l'artisan l'écrirait : poli, court, prêt à partir, sans crochet à compléter.",
    {
      chantier,
      texte: str("Le message, entier"),
      raison: str(
        "Pourquoi ce message, dit à l'artisan en une phrase de 8 mots au plus (« Il demande quand vous revenez », « Les travaux passent à vendredi »)",
      ),
    },
    ["chantier", "texte"],
  ),
  tool(
    "proposer_creneaux",
    "Prépare une proposition de créneaux de visite : le client en choisit un d'un toucher. Pour une demande : 2 ou 3 créneaux. Dans la conversation d'un chantier : 1 à 3.",
    {
      demande: str("Repère de la demande (D-…)"),
      chantier: str("Repère du chantier (C-…), si ce n'est pas une demande"),
      creneaux: list("Créneaux, AAAA-MM-JJ HH:MM (heure de Paris)"),
      texte: str("Message qui les accompagne dans une conversation (facultatif)"),
    },
    ["creneaux"],
  ),
  tool(
    "fixer_rendez_vous",
    "Prépare un rendez-vous à une date et une heure convenues : pour une demande (elle est alors acceptée), pour la visite d'un client de l'entreprise, ou pour déplacer la visite déjà prévue d'un chantier.",
    {
      demande: str("Repère de la demande (D-…)"),
      chantier: str("Repère du chantier (C-…), si ce n'est pas une demande"),
      date,
      heure: time,
      duree_min: int("Durée en minutes (60 par défaut)"),
    },
    ["date", "heure"],
  ),
  tool(
    "annuler_visite",
    "Prépare l'annulation de la visite à venir d'un chantier ; un client MENAO est prévenu, un client de l'entreprise non.",
    {
      chantier,
      motif: {
        type: "string",
        enum: ["empechement", "meteo", "client", "autre"],
        description: "Motif",
      },
    },
    ["chantier", "motif"],
  ),
  tool(
    "refuser_demande",
    "Prépare le refus d'une demande reçue.",
    {
      demande: str("Repère de la demande (D-…)"),
      motif: {
        type: "string",
        enum: [
          "planning_complet",
          "hors_expertise",
          "hors_zone",
          "trop_petit",
          "trop_gros",
          "autre",
        ],
        description: "Motif",
      },
      precision: str("Précision facultative"),
    },
    ["demande", "motif"],
  ),
  tool(
    "prevenir_en_route",
    "Prépare l'avis « l'artisan est en route » pour un rendez-vous du jour d'un client MENAO (client de l'entreprise : envoyer_message).",
    { chantier, minutes: int("Arrivée dans combien de minutes (5 à 180)") },
    ["chantier", "minutes"],
  ),
  tool(
    "relancer",
    "Prépare une relance : le client pour un devis sans réponse, ou pour un paiement en attente. « renvoyer_devis » : il n'a pas reçu l'e-mail de son devis (client de l'entreprise).",
    { chantier, objet: choice("Ce qui attend", ["devis", "paiement", "renvoyer_devis"]) },
    ["chantier", "objet"],
  ),
  tool(
    "confirmer_demarrage",
    "Prépare la date de démarrage des travaux d'un chantier dont l'acompte est réglé ; un client MENAO est prévenu, un client de l'entreprise non.",
    { chantier, date, heure: time },
    ["chantier", "date", "heure"],
  ),
  tool(
    "prevenir_jours_travaux",
    "Prépare l'envoi à un client MENAO des jours de travaux inscrits à l'agenda (client de l'entreprise : envoyer_message).",
    { chantier },
    ["chantier"],
  ),
  tool(
    "declarer_travaux_termines",
    "Prépare la déclaration de fin des travaux d'un chantier en cours ; un client MENAO est invité à faire la réception.",
    { chantier },
    ["chantier"],
  ),
  tool(
    "repondre_avis",
    "Prépare la réponse publique à un avis, une seule fois possible.",
    { avis: str("Repère de l'avis (N-…)"), texte: str("La réponse, entière") },
    ["avis", "texte"],
  ),
  tool(
    "nouveau_chantier",
    "Ouvre un chantier pour un client de l'entreprise, avec sa fiche s'il n'est pas au carnet et sa première visite si elle est convenue. Cherche d'abord si le client existe. Tu reçois le repère du chantier : enchaîne aussitôt avec ecrire_devis si l'artisan a dicté des travaux.",
    {
      client: str("Repère du client (K-…) s'il est déjà au carnet"),
      ...client,
      titre: str("Titre du chantier, par exemple « Remplacement du chauffe-eau »"),
      date: str("Jour de la première visite, AAAA-MM-JJ (facultatif)"),
      heure: str("Heure de la première visite, HH:MM"),
      duree_min: int("Durée de la visite en minutes (60 par défaut)"),
    },
    ["titre"],
  ),
  tool(
    "noter_reception",
    "Prépare la réception des travaux d'un client de l'entreprise, avec ou sans réserves (« Fabre a réceptionné, il reste une plinthe à reprendre »).",
    {
      chantier,
      le: str("Jour de la réception, AAAA-MM-JJ (aujourd'hui par défaut)"),
      reserves: str("Ce qu'il reste à reprendre ; absent : sans réserve"),
    },
    ["chantier"],
  ),
  tool(
    "lever_reserves",
    "Prépare la levée des réserves d'un chantier, une fois les reprises faites. Client MENAO : il est prévenu et confirme.",
    {
      chantier,
      le: str("Jour de la levée, AAAA-MM-JJ (aujourd'hui par défaut)"),
      texte: str("Pour un client MENAO : ce qui a été repris, en une phrase"),
    },
    ["chantier"],
  ),
  tool(
    "demander_photos",
    "Prépare une demande de photos à un client MENAO, dans sa conversation (client de l'entreprise : envoyer_message).",
    { chantier, texte: str("Ce qu'il faut photographier, poliment") },
    ["chantier", "texte"],
  ),
  tool(
    "montrer_avant_apres",
    "Chantier fini d'un client MENAO : prépare la demande d'accord pour montrer l'avant et l'après sur la fiche publique de l'artisan. MENAO prend la première et la dernière photo du chantier ; pour en choisir d'autres, ouvre la fiche du chantier.",
    {
      chantier,
      titre: str("Ce qui a été fait, en moins de 80 caractères, sans nom ni adresse"),
      texte: str(
        "Une ou deux phrases pour les futurs clients : ce qui a été fait, avec quoi. Ni nom, ni adresse, ni prix, rien qui ne soit pas vrai",
      ),
    },
    ["chantier", "titre", "texte"],
  ),
  tool(
    "envoyer_lien_devis",
    "Prépare un SMS avec le lien pour lire et signer un devis déjà envoyé, pour un client de l'entreprise qui ne retrouve pas son e-mail.",
    { chantier, texte: str("Le SMS, sans le lien : MENAO l'ajoute à la fin") },
    ["chantier", "texte"],
  ),
  tool(
    "verifier_virement",
    "Prépare la réponse à un virement annoncé par un client : bien reçu (l'étape est réglée et facturée), ou pas arrivé.",
    { virement: str("Repère du virement (T-…)"), recu: bool("true : il est arrivé sur le compte") },
    ["virement", "recu"],
  ),
  tool(
    "suite_appel",
    "Donne suite à un appel : fixe un rendez-vous avec cette personne (date et heure), ou range l'appel dans le chantier d'un client de l'entreprise (chantier).",
    {
      appel: str("Repère de l'appel (S-…)"),
      date: str("Jour du rendez-vous, AAAA-MM-JJ"),
      heure: time,
      duree_min: int("Durée en minutes (60 par défaut)"),
      lieu: str("Adresse ou commune"),
      chantier: str("Ou repère du chantier (C-…) où le ranger"),
    },
    ["appel"],
  ),
  tool(
    "ecrire_presentation",
    "Prépare la présentation de l'entreprise sur sa fiche publique : trois à six phrases simples, à partir de ce que tu sais vraiment d'elle.",
    { texte: str("La présentation, entière") },
    ["texte"],
  ),
  tool(
    "supprimer_depense",
    "Prépare la suppression d'une dépense notée par erreur ou en double.",
    { depense: str("Repère de la dépense (A-…)") },
    ["depense"],
  ),
  // Dans l'espace : fait aussitôt, avec « Annuler ».
  tool(
    "decaler_travaux",
    "Décale les jours de travaux d'un chantier déjà inscrits à l'agenda : le premier va au nouveau jour, les suivants suivent, sans week-end ni absence. Le client n'est pas prévenu : prépare ensuite prevenir_jours_travaux (client MENAO) ou envoyer_message.",
    {
      chantier,
      nouveau_debut: str("Nouveau jour du premier jour décalé, AAAA-MM-JJ"),
      a_partir_du: str(
        "Ne décaler que les jours à partir du, AAAA-MM-JJ (tous ceux à venir par défaut)",
      ),
    },
    ["chantier", "nouveau_debut"],
  ),
  tool(
    "ecrire_suivi",
    "Ajoute un mot au suivi d'un chantier commencé (« les meubles sont posés, demain le plan de travail »). Un client MENAO le lit : le geste attend alors sa confirmation.",
    { chantier, texte: str("Le mot, écrit pour le client") },
    ["chantier", "texte"],
  ),
  tool(
    "corriger_depense",
    "Corrige une dépense déjà notée, ou la marque payée. Ne donne que ce qui change. Trouve-la d'abord avec chercher ou voir_argent.",
    {
      depense: str("Repère de la dépense (A-…)"),
      payee_le: str("Payée le, AAAA-MM-JJ"),
      montant: number("Nouveau montant TTC, tel qu'il l'a dit"),
      tva: choice("Taux de TVA, s'il l'a dit", [0, 2.1, 5.5, 10, 20], "number"),
      objet: str("Ce qui a été acheté"),
      fournisseur: str("Où"),
      categorie: choice("Catégorie", EXPENSE_CATEGORIES),
      chantier: str("Repère du chantier (C-…), ou « aucun »"),
      date: str("Jour de l'achat, AAAA-MM-JJ"),
      a_payer_le: str("Pas encore payée : à régler le, AAAA-MM-JJ"),
    },
    ["depense"],
  ),
  tool(
    "chiffrer_appel_offres",
    "Pose des prix unitaires HT dans un appel d'offres : ceux qu'il dit, ou ceux que tu as trouvés avec trouver_prix. Lis d'abord le dossier avec voir_appels_offres, il donne le repère des postes.",
    {
      postes: rows(
        "Postes à chiffrer, 100 au plus",
        { poste: str("Repère du poste (L-…)"), prix: number("Prix unitaire HT en euros") },
        ["poste", "prix"],
      ),
    },
    ["postes"],
  ),
  tool("ajouter_client", "Ajoute un client au carnet de l'entreprise.", client),
  tool(
    "bloquer_creneau",
    "Bloque un moment de l'agenda de l'artisan.",
    {
      date,
      debut: time,
      fin: time,
      motif: str("Motif, 80 caractères au plus"),
      lieu: str("Lieu (facultatif)"),
      chaque_semaine_jusquau: str("Répété chaque semaine jusqu'à ce jour, AAAA-MM-JJ (facultatif)"),
    },
    ["date", "debut", "fin"],
  ),
  tool(
    "liberer_creneau",
    "Retire un créneau bloqué de l'agenda.",
    { creneau: str("Repère du créneau (B-…)") },
    ["creneau"],
  ),
  tool(
    "poser_absence",
    "Pose des congés ou une absence sur des journées entières : aucun rendez-vous n'est plus proposé ces jours-là.",
    { du: date, au: date, motif: str("Motif (facultatif)") },
    ["du", "au"],
  ),
  tool(
    "retirer_absence",
    "Retire une absence de l'agenda.",
    { absence: str("Repère de l'absence (X-…)") },
    ["absence"],
  ),
  tool(
    "planifier_travaux",
    "Inscrit des jours de travaux d'un chantier à l'agenda. Le client n'est pas prévenu : utilise ensuite prevenir_jours_travaux si l'artisan le veut.",
    { chantier, jours: list("Jours, AAAA-MM-JJ"), debut: time, fin: time },
    ["chantier", "jours"],
  ),
  tool(
    "pause_demandes",
    "Met en pause ou reprend la réception des nouvelles demandes.",
    { en_pause: bool("true : plus de nouvelles demandes ; false : elles reprennent") },
    ["en_pause"],
  ),
  tool(
    "noter",
    "Garde une note, jamais vue du client. « carnet » (par défaut) : son carnet privé « Mes notes », rangée si besoin avec un chantier ou un client. « equipe » : lue par toute l'équipe du chantier. « visite » : dans le compte rendu de la visite.",
    {
      texte: str("La note, telle que l'artisan la dicterait"),
      pour: choice("Où la garder", ["carnet", "equipe", "visite"]),
      chantier: str("Repère du chantier (C-…) ; obligatoire pour l'équipe et la visite"),
      client: str("Repère du client (K-…), pour une note de carnet sans chantier"),
    },
    ["texte"],
  ),
  tool(
    "ecrire_devis",
    "Écrit le devis d'un chantier, ou le modifie : c'est TOI qui écris les lignes, tout de suite, dans son vrai devis. Un seul appel pour tout ce qu'il vient de dire. Une ligne par prestation, dans l'ordre du chantier. Un prix : celui qu'il a dit, le code d'un ouvrage trouvé, ou ton estimation ; sans rien de tout cela, la ligne reste à chiffrer. MENAO pose les prix et calcule les totaux ; tu reçois le devis relu, avec le numéro de chaque ligne.",
    {
      chantier,
      ajouter: rows("Lignes à ajouter", {
        ...quoteLine,
        apres_ligne: int("Numéro de la ligne après laquelle la mettre (à la fin par défaut)"),
      }),
      modifier: rows(
        "Lignes du devis à changer ; ne donne que ce qui change",
        { ligne: int("Son numéro dans le devis"), ...quoteLine },
        ["ligne"],
      ),
      retirer: {
        type: "array",
        items: { type: "integer" },
        description: "Numéros des lignes à retirer",
      },
      recommencer: bool("true : repartir d'un devis vide, avant les lignes de ajouter"),
      tva: vatRate("Taux de tout le devis, s'il l'a dit"),
      remise: {
        type: "object",
        description: "Remise sur tout le devis ; un seul champ, 0 pour la retirer",
        properties: {
          pourcent: number("En %"),
          euros_ht: number("En euros HT"),
          euros_ttc: number("En euros TTC (« enlève-lui 200 euros » sur le total à payer)"),
          total_ttc: number(
            "Total TTC voulu (« fais-lui à 5 000 tout rond ») : la remise se calcule",
          ),
          total_ht: number("Total HT voulu"),
        },
      },
      ajuster_prix: {
        type: "object",
        description:
          "Monter ou baisser les prix déjà au devis, en % ou en euros ; les lignes ajoutées ou chiffrées dans cet appel ne bougent pas",
        properties: {
          pourcent: number("+5 pour monter de 5 %, -10 pour baisser de 10 %"),
          euros: number("Ou euros HT de plus (+5) ou de moins (-5) sur chaque prix unitaire"),
          lignes: {
            type: "array",
            items: { type: "integer" },
            description: "Seulement ces lignes ; toutes par défaut",
          },
        },
      },
      note: str("Mot au client en bas de ce devis"),
    },
    ["chantier"],
  ),
  tool(
    "envoyer_devis",
    "Prépare l'envoi du devis au client : l'artisan relit la carte, coche qu'il l'a vérifié et l'envoie d'un toucher. Il faut le jour de début et la durée des travaux : demande-les ensemble s'il ne les a pas dits. L'acompte et la validité viennent de ses réglages.",
    {
      chantier,
      debut: str("Début des travaux, AAAA-MM-JJ"),
      duree_jours: int("Durée des travaux, en jours"),
      acompte_pourcent: int("Acompte à la signature, s'il en veut un autre que d'habitude"),
      demarrage_pourcent: int("Paiement au démarrage, s'il en veut un autre que d'habitude"),
      valable_jusquau: str("Fin de validité, AAAA-MM-JJ, s'il en veut une autre"),
    },
    ["chantier"],
  ),
  tool(
    "refaire_devis",
    "Prépare la reprise d'un devis envoyé qui a expiré, avec les mêmes lignes, pour le corriger et le renvoyer : l'artisan confirme sur la carte.",
    { chantier },
    ["chantier"],
  ),
  tool(
    "enregistrer_prix",
    "Garde un prix de vente dans la bibliothèque de l'artisan (« mon m² de faïence, c'est 65 € »), pour ses prochains devis.",
    {
      designation: str("L'ouvrage, en mots de métier"),
      unite: choice("Unité du prix", QUOTE_UNITS),
      prix: number("Prix de vente d'une unité, tel qu'il l'a dit"),
      prix_est: choice("HT par défaut ; ttc s'il l'a dit TTC ou tout compris", ["ht", "ttc"]),
      tva: vatRate("Taux du prix TTC, s'il l'a dit ; sinon son taux habituel"),
    },
    ["designation", "unite", "prix"],
  ),
  // Facturer et encaisser : préparé, l'artisan confirme.
  tool(
    "creer_facture",
    "Prépare une facture directe, sans devis (dépannage, petite intervention, fourniture) pour un client de l'entreprise. Toutes ses lignes ont un prix. Pour l'acompte, le démarrage ou le solde d'un devis signé, ce n'est pas elle : c'est noter_reglement, qui fait la facture.",
    {
      client: str("Repère du client (K-…) s'il est au carnet"),
      chantier: str("Ou repère du chantier (C-…) d'un client de l'entreprise"),
      ...client,
      titre: str("Objet de la facture (« Dépannage chauffe-eau »)"),
      lignes: rows("Lignes de la facture", invoiceLine, ["designation"]),
      corrige: str(
        "Une facture attend déjà sa confirmation : son repère (G-…) si celle-ci la remplace, « non » si c'est une autre facture",
      ),
      echeance: str("À régler avant le, AAAA-MM-JJ (30 jours par défaut)"),
      ...payment,
      moyen: choice("Seulement si elle est déjà payée : comment", [
        "virement",
        "cheque",
        "especes",
        "carte",
      ]),
    },
    ["titre", "lignes"],
  ),
  tool(
    "noter_reglement",
    "Prépare un paiement reçu hors MENAO (« Martin m'a payé l'acompte par virement ») : l'étape est réglée et sa facture se fait en même temps. Pour un chantier, l'étape attendue ; pour une facture directe, son repère.",
    {
      chantier: str("Repère du chantier (C-…)"),
      etape: choice("Ce qui est payé ; sinon l'étape attendue", [
        "acompte",
        "demarrage",
        "solde",
        "retenue",
        "acompte_avenant",
      ]),
      facture: str("Repère de la facture (F-…), à la place du chantier"),
      montant: number("Montant reçu en euros, s'il l'a dit : il est vérifié"),
      ...payment,
    },
    ["moyen"],
  ),
  tool(
    "faire_avoir",
    "Prépare un avoir sur une facture déjà faite (erreur, geste commercial), en entier ou en partie.",
    {
      facture: str("Repère de la facture (F-…) ; cherche-la d'abord"),
      montant: number("Montant TTC de l'avoir ; tout ce qui reste de la facture par défaut"),
      motif: str("Pourquoi, en une phrase : le client le lit"),
    },
    ["facture", "motif"],
  ),
  tool(
    "facturer_avancement",
    "Prépare une facture de situation : ce qui est fait à ce jour sur un devis signé (« je suis à la moitié, facture »). MENAO déduit ce qui est déjà facturé et les acomptes.",
    {
      chantier,
      pourcent: int("Avancement de tout le chantier, en %, depuis le début"),
      detail: rows("Ou avancement partie par partie, ou ligne par ligne", {
        partie: str("Nom de la partie du devis"),
        ligne: int("Ou numéro de la ligne du devis signé"),
        pourcent: int("Avancement depuis le début, en %"),
      }),
    },
    ["chantier"],
  ),
  tool(
    "ecrire_avenant",
    "Écrit l'avenant d'un devis signé, ou complète celui qui est en préparation : travaux en plus, lignes du devis signé retirées ou réduites, jours en plus. Ne donne que ce qui change, le reste de l'avenant est gardé. Lis d'abord voir_chantier pour le numéro des lignes du devis signé. Tu reçois l'avenant relu, avec le numéro de ses propres lignes.",
    {
      chantier,
      en_plus: rows("Travaux en plus à ajouter", line, ["designation"]),
      en_moins: rows(
        "Lignes du devis signé à retirer ou à réduire",
        {
          ligne: int("Numéro de la ligne du devis signé"),
          quantite: str("Quantité à retirer ; toute la ligne par défaut"),
        },
        ["ligne"],
      ),
      modifier: rows(
        "Lignes déjà dans l'avenant à changer",
        { ligne: int("Son numéro dans l'avenant"), ...line },
        ["ligne"],
      ),
      retirer: {
        type: "array",
        items: { type: "integer" },
        description: "Numéros des lignes de l'avenant à enlever",
      },
      recommencer: bool("true : repartir d'un avenant vide"),
      jours_en_plus: int("Jours de travaux en plus au total (négatif : en moins)"),
      acompte_pourcent: int(
        "Acompte à la signature de l'avenant ; 0 : aucun, tout s'ajoute au solde",
      ),
    },
    ["chantier"],
  ),
  tool(
    "envoyer_avenant",
    "Prépare l'envoi au client de l'avenant en préparation, pour qu'il le signe : l'artisan relit la carte, coche qu'il l'a vérifié et l'envoie d'un toucher.",
    { chantier },
    ["chantier"],
  ),
  tool(
    "annuler_chantier",
    "Prépare l'annulation d'un chantier dont le devis n'est pas signé.",
    { chantier, motif: str("Pourquoi, en une phrase") },
    ["chantier", "motif"],
  ),
  // Réglages : faits aussitôt, avec « Annuler ».
  tool(
    "regler_devis",
    "Change les réglages de ses prochains devis (« mets-moi 40 % d'acompte », « mon heure est à 55 € »). Ne donne que ce qui change.",
    {
      acompte_pourcent: int("Acompte à la signature, en %"),
      demarrage_pourcent: int("Paiement au démarrage des travaux, en %"),
      tva: vatRate("Taux de TVA proposé"),
      validite_jours: choice("Durée de validité", [15, 30, 60, 90], "integer"),
      note: str("Note en bas de tous ses devis ; vide pour la retirer"),
      relance_jours: int(
        "Relance automatique d'un devis sans réponse, après combien de jours ; 0 : aucune",
      ),
      relance_avant_fin: bool("Relance aussi avant la fin de validité"),
      prix_heure: number("Son prix de l'heure vendu, tel qu'il l'a dit"),
      prix_heure_est: choice("HT par défaut ; ttc s'il l'a dit TTC", ["ht", "ttc"]),
    },
  ),
  tool(
    "modifier_client",
    "Corrige la fiche d'un client du carnet : téléphone, e-mail, adresse, nom, note. Ne donne que ce qui change.",
    {
      client: str("Repère du client (K-…)"),
      chantier: str("Ou repère de son chantier (C-…)"),
      ...client,
      note: str("Note privée sur ce client"),
    },
  ),
  tool(
    "changer_horaires",
    "Change ses horaires de travail habituels, jour par jour ; les jours non cités ne bougent pas. Pour un jour ou une période : bloquer_creneau ou poser_absence.",
    {
      jours: rows(
        "Jours à changer",
        {
          jour: choice("Jour", [
            "lundi",
            "mardi",
            "mercredi",
            "jeudi",
            "vendredi",
            "samedi",
            "dimanche",
          ]),
          plages: list("Plages du jour, « 08:00-12:00 » ; vide : fermé"),
        },
        ["jour", "plages"],
      ),
    },
    ["jours"],
  ),
  tool(
    "rappel",
    "Programme un rappel : l'artisan reçoit une notification à l'heure dite.",
    {
      texte: str("Ce qu'il faut lui rappeler, en une phrase courte"),
      date,
      heure: time,
      chantier: str("Repère du chantier (C-…) si le rappel en concerne un"),
    },
    ["texte", "date", "heure"],
  ),
  tool("retirer_rappel", "Retire un rappel à venir.", { rappel: str("Repère du rappel (R-…)") }, [
    "rappel",
  ]),
  tool(
    "noter_habitude",
    "Note une habitude que l'artisan te confie : une chose à faire régulièrement (« chaque vendredi, dis-moi qui me doit de l'argent », « le 5 du mois, prépare le dossier du comptable », « un an après une chaudière, propose l'entretien »). Tu la feras toute seule à l'heure dite, tu lui montreras, et rien ne partira sans lui. Une seule fois : c'est un rappel, pas une habitude.",
    { ...habitFields, habitude: str("Repère de l'habitude à corriger (H-…), sinon rien") },
    ["titre", "consigne", "rythme"],
  ),
  tool(
    "arreter_habitude",
    "Met une habitude en pause, la relance, ou la retire pour de bon.",
    {
      habitude: str("Repère de l'habitude (H-…)"),
      faire: choice("Ce qu'il demande", ["pause", "reprendre", "retirer"]),
    },
    ["habitude", "faire"],
  ),
  tool(
    "retenir",
    "Retient une chose durable : habitude, prix, horaires, fournisseur, façon d'écrire à ses clients ; ou, avec sa fiche, ce qui sert chez un client ou sur un chantier (code du portail, chien, préférence, promesse). Jamais un fait qui passe ; jamais de santé, d'opinion, de vie privée, de mot de passe ni de numéro de compte.",
    {
      texte: str("Ce qu'il faut retenir, 240 caractères au plus"),
      sujet: choice("De quoi il s'agit", AGENT_MEMORY_TOPICS),
      client: str("Repère du client (K-…), si cela le concerne"),
      chantier: str("Ou repère du chantier (C-…)"),
      remplace: str("Repère de la chose retenue que celle-ci corrige (M-…)"),
    },
    ["texte"],
  ),
  tool("oublier", "Oublie une chose retenue.", { memoire: str("Repère (M-…)") }, ["memoire"]),
  tool(
    "regler_secretaire",
    "Règle tes réponses au téléphone : les met en pause ou les relance, ou ajoute une consigne à suivre avec les clients qui appellent.",
    {
      en_pause: bool("true : tu ne prends plus les appels ; false : tu les reprends"),
      consigne: str("Consigne à ajouter, par exemple « Pas de dépannage le week-end »"),
    },
  ),
  tool("appel_traite", "Marque un appel comme traité.", { appel: str("Repère de l'appel (S-…)") }, [
    "appel",
  ]),
  tool(
    "noter_depense",
    "Note une dépense de l'entreprise (« j'ai pris 45 € de gasoil », « 230 € chez le grossiste pour le chantier Martin »). Le montant est celui qu'il a payé, TVA comprise. Il a joint la photo ou le PDF du ticket ou de la facture : donne son repère dans fichier, sans montant ni TVA ; MENAO les lit dessus et garde la pièce avec la dépense. Un appel par ticket.",
    {
      fichier: str("Repère du ticket ou de la facture joint (P-…)"),
      montant: {
        type: "number",
        description: "Montant TTC en euros, tel qu'il l'a dit ; absent avec un fichier",
      },
      objet: str(
        "Ce qui a été acheté, en quelques mots (« Gasoil », « Tubes et raccords ») ; facultatif avec un fichier",
      ),
      fournisseur: str("Où, s'il l'a dit"),
      categorie: { type: "string", enum: [...EXPENSE_CATEGORIES], description: "La plus proche" },
      chantier: str("Repère du chantier (C-…), seulement s'il l'a dit"),
      date: str("Jour de l'achat, AAAA-MM-JJ (aujourd'hui par défaut)"),
      a_payer_le: str("AAAA-MM-JJ, seulement si elle n'est pas encore payée"),
      tva: {
        type: "number",
        enum: [0, 2.1, 5.5, 10, 20],
        description: "Taux de TVA, seulement s'il l'a dit ; ne le devine jamais",
      },
    },
    [],
  ),
  tool(
    "ranger_photos",
    "Range dans un chantier des photos qu'il a jointes : au suivi une fois les travaux planifiés, avec la visite avant. Un client qui a un compte MENAO les voit : le geste attend alors sa confirmation.",
    { chantier, photos: list("Repères des photos ou des images de vidéo (P-…)") },
    ["chantier", "photos"],
  ),
  tool(
    "affecter_equipe",
    "Prépare l'ajout ou le retrait de personnes de l'équipe sur un chantier ; celles qu'on ajoute sont prévenues. Lis d'abord voir_chantier : il donne les repères de l'équipe.",
    {
      chantier,
      ajouter: list("Repères des personnes à mettre sur le chantier (E-…)"),
      retirer: list("Repères des personnes à en retirer (E-…)"),
    },
    ["chantier"],
  ),
  tool(
    "donner_consigne",
    "Donne une consigne à une personne de l'équipe pour un jour : elle la reçoit sur son téléphone et la coche une fois faite. « Dis à Karim de prendre le perforateur demain ». Pour une remarque à toute l'équipe d'un chantier, noter pour l'équipe. Lis d'abord voir_equipe : il donne les repères des personnes.",
    {
      personne: str("Repère de la personne (E-…)"),
      texte: str(
        "La consigne telle qu'elle la lira, claire et courte, à la deuxième personne du singulier (« Prends le perforateur »)",
      ),
      date: str("Jour où la faire, AAAA-MM-JJ ; aujourd'hui par défaut"),
      chantier: str(
        "Repère du chantier (C-…), si elle porte sur un chantier où la personne travaille",
      ),
    },
    ["personne", "texte"],
  ),
  tool(
    "consigne_faite",
    "Coche une consigne (J-…) quand il dit que c'est fait, avec un mot si quelque chose est à signaler. Lis d'abord voir_equipe.",
    { consigne: str("Repère de la consigne (J-…)"), mot: str("Ce qu'il signale, s'il le dit") },
    ["consigne"],
  ),
  tool(
    "ecrire_courrier",
    "Écrit un vrai courrier à en-tête de l'entreprise, prêt en PDF à imprimer ou à envoyer lui-même : assureur, fournisseur, syndic, mairie, banque, client. MENAO pose l'en-tête, le logo, le lieu, la date, l'objet et la signature : ne les écris pas dans le texte. Pour reprendre un courrier (plus ferme, une adresse à corriger) : le même outil avec son repère, et seulement ce qui change.",
    {
      courrier: str("Repère du courrier à reprendre (Q-…) ; rien pour un nouveau"),
      destinataire: str(
        "Nom tel qu'il s'écrit sur l'enveloppe ; inutile si c'est le client du chantier",
      ),
      adresse: list(
        "Lignes de l'adresse : rue, puis code postal et ville. Seulement si elle est connue, jamais devinée",
      ),
      au_client: bool(
        "true : il écrit au client du chantier ou du carnet ; son nom et son adresse sont repris",
      ),
      chantier: str("Repère du chantier dont parle le courrier (C-…)"),
      client: str("Repère du client (K-…), sans chantier"),
      objet: str("Objet, court, sans le mot « Objet »"),
      texte: str(
        "Tout le courrier, de la formule d'appel (« Madame, Monsieur, ») à la formule de politesse, un paragraphe par idée séparé par une ligne vide",
      ),
    },
  ),
  // Reprendre un geste déjà préparé ou déjà fait.
  tool(
    "confirmer_gestes",
    "Confirme un ou plusieurs gestes que tu as préparés dans ta dernière réponse, quand l'artisan vient de dire oui (« oui », « envoie », « c'est bon »). Refusé s'il ne l'a pas dit.",
    { gestes: list("Repères des gestes (G-…)") },
    ["gestes"],
  ),
  tool(
    "annuler_geste",
    "Défait un geste déjà fait et annulable, quand l'artisan le demande.",
    { geste: str("Repère du geste (G-…)") },
    ["geste"],
  ),
  // Répondre.
  tool(
    "repondre",
    "Donne ta réponse à l'artisan. À appeler une fois, à la fin ; possible dans le même tour que tes gestes quand rien ne reste à lire.",
    {
      texte: str(
        "La réponse, courte et directe, sans repère ni mise en forme autre que des tirets",
      ),
      ouvrir: {
        type: "array",
        description: "Un ou deux écrans utiles à ouvrir, sinon rien",
        items: {
          type: "object",
          properties: {
            ecran: { type: "string", enum: [...AGENT_ITEM_SCREENS, ...AGENT_SCREENS] },
            repere: str(
              "Repère de la chose à ouvrir (C-…, D-…, S-…, O-…, F-… ou Q-…), pour un écran précis",
            ),
          },
          required: ["ecran"],
        },
      },
      sources: list("Adresses des pages web dont vient ta réponse, si tu as cherché sur le web"),
      suggestions: list(
        "Deux ou trois suites utiles, à la première personne, 60 caractères au plus",
      ),
    },
    ["texte"],
  ),
];

export type AgentToolName =
  | "voir_chantier"
  | "voir_note_technique"
  | "voir_notes"
  | "voir_courriers"
  | "ecrire_courrier"
  | "voir_demande"
  | "lire_messages"
  | "chercher"
  | "voir_agenda"
  | "trouver_creneaux"
  | "voir_argent"
  | "voir_tresorerie"
  | "voir_rentabilite"
  | "comparer_achats"
  | "remplir_agenda"
  | "voir_equipe"
  | "voir_meteo"
  | "voir_appels"
  | "voir_avis"
  | "voir_appels_offres"
  | "trouver_prix"
  | "voir_entreprise"
  | "relire_conversations"
  | "etapes"
  | "noter_reception"
  | "lever_reserves"
  | "demander_photos"
  | "montrer_avant_apres"
  | "envoyer_lien_devis"
  | "verifier_virement"
  | "suite_appel"
  | "ecrire_presentation"
  | "supprimer_depense"
  | "decaler_travaux"
  | "ecrire_suivi"
  | "corriger_depense"
  | "chiffrer_appel_offres"
  | "envoyer_message"
  | "proposer_creneaux"
  | "fixer_rendez_vous"
  | "annuler_visite"
  | "refuser_demande"
  | "prevenir_en_route"
  | "relancer"
  | "confirmer_demarrage"
  | "prevenir_jours_travaux"
  | "declarer_travaux_termines"
  | "repondre_avis"
  | "nouveau_chantier"
  | "ajouter_client"
  | "bloquer_creneau"
  | "liberer_creneau"
  | "poser_absence"
  | "retirer_absence"
  | "planifier_travaux"
  | "pause_demandes"
  | "noter"
  | "ecrire_devis"
  | "envoyer_devis"
  | "refaire_devis"
  | "enregistrer_prix"
  | "creer_facture"
  | "noter_reglement"
  | "faire_avoir"
  | "facturer_avancement"
  | "ecrire_avenant"
  | "envoyer_avenant"
  | "annuler_chantier"
  | "regler_devis"
  | "modifier_client"
  | "changer_horaires"
  | "rappel"
  | "retirer_rappel"
  | "noter_habitude"
  | "arreter_habitude"
  | "retenir"
  | "oublier"
  | "regler_secretaire"
  | "noter_depense"
  | "ranger_photos"
  | "affecter_equipe"
  | "donner_consigne"
  | "consigne_faite"
  | "appel_traite"
  | "confirmer_gestes"
  | "annuler_geste"
  | "repondre";

/** Droit nécessaire à chaque outil (ADR 0241 et 0466) ; absent : ouvert à toute l'équipe. */
const PERMISSION: Partial<Record<AgentToolName, TeamPermission>> = {
  voir_demande: "requests",
  proposer_creneaux: "requests",
  fixer_rendez_vous: "requests",
  refuser_demande: "requests",
  annuler_visite: "chantierDecisions",
  confirmer_demarrage: "chantierDecisions",
  prevenir_jours_travaux: "chantierDecisions",
  declarer_travaux_termines: "chantierDecisions",
  planifier_travaux: "chantierDecisions",
  trouver_creneaux: "agenda",
  bloquer_creneau: "agenda",
  liberer_creneau: "agenda",
  poser_absence: "agenda",
  retirer_absence: "agenda",
  pause_demandes: "agenda",
  voir_appels: "secretary",
  regler_secretaire: "secretary",
  appel_traite: "secretary",
  voir_argent: "money",
  voir_tresorerie: "dossier",
  voir_rentabilite: "dossier",
  comparer_achats: "dossier",
  remplir_agenda: "dossier",
  voir_appels_offres: "money",
  trouver_prix: "money",
  voir_entreprise: "dossier",
  relancer: "money",
  ecrire_devis: "money",
  envoyer_devis: "money",
  refaire_devis: "money",
  enregistrer_prix: "money",
  creer_facture: "money",
  noter_reglement: "money",
  faire_avoir: "money",
  facturer_avancement: "money",
  ecrire_avenant: "money",
  envoyer_avenant: "money",
  regler_devis: "money",
  modifier_client: "money",
  annuler_chantier: "chantierDecisions",
  changer_horaires: "agenda",
  noter_depense: "money",
  affecter_equipe: "assignChantiers",
  donner_consigne: "assignChantiers",
  noter_habitude: "assignChantiers",
  arreter_habitude: "assignChantiers",
  voir_courriers: "money",
  ecrire_courrier: "money",
  nouveau_chantier: "money",
  ajouter_client: "money",
  voir_avis: "storefront",
  repondre_avis: "storefront",
  noter_reception: "chantierDecisions",
  lever_reserves: "chantierDecisions",
  demander_photos: "chantierDecisions",
  decaler_travaux: "chantierDecisions",
  montrer_avant_apres: "money",
  envoyer_lien_devis: "money",
  verifier_virement: "money",
  corriger_depense: "money",
  supprimer_depense: "money",
  chiffrer_appel_offres: "money",
  suite_appel: "secretary",
  ecrire_presentation: "storefront",
};

/** Outils ouverts à une place : le modèle ne connaît pas les autres. */
export function agentToolsFor(position: TeamPosition | null | undefined): AgentTool[] {
  return (TOOLS as AgentTool[]).filter(({ name }) => {
    const needed = PERMISSION[name];
    return needed === undefined || teamCan(position, needed);
  });
}

/** Outils de lecture : une réponse attend toujours d'avoir lu leur résultat. */
const READS: ReadonlySet<AgentToolName> = new Set<AgentToolName>([
  "voir_chantier",
  "voir_note_technique",
  "voir_notes",
  "voir_courriers",
  "voir_demande",
  "lire_messages",
  "chercher",
  "voir_agenda",
  "trouver_creneaux",
  "voir_argent",
  "voir_tresorerie",
  "voir_rentabilite",
  "comparer_achats",
  "remplir_agenda",
  "voir_equipe",
  "voir_meteo",
  "voir_appels",
  "voir_avis",
  "voir_appels_offres",
  "trouver_prix",
  "voir_entreprise",
  "relire_conversations",
]);
export const isAgentRead = (name: AgentToolName) => READS.has(name);

/** Sans accents, ponctuation ni majuscules. */
const bare = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const ACT =
  "envoyer|confirmer|valider|publier|y aller|le faire|les faire|tout envoyer|tout confirmer";
/** Un accord qui ne laisse pas de doute. */
const YES = `oui|ouais|vas y|allez y|go|(?:envoie|envoyez|confirme|confirmez|valide|validez|publie|publiez)(?: (?:le|la|les|lui|leur|tout|ca)){0,2}(?: (?:message|messages|sms|tout))?|(?:fais|faites) (?:le|les|ca)|(?:tu peux|vous pouvez) (?:l |les |la |le |tout )?(?:${ACT})`;
/** Accord faible : il vaut seul, jamais avec un merci (« ok merci » clôt souvent l'échange). */
const FINE = "ok|okay|d accord|c est bon|c est parfait";
/** Ce qui accompagne un accord sans rien y ajouter. */
const POLITE =
  "(?:inscri[st]|inscrivez|note|notez|ajoute|ajoutez|bloque|bloquez|fixe|fixez|mets|mettez|previens|prevenez|relance|relancez|enregistre|enregistrez|lance|lancez) (?:le|la|les|ca)|parfait|nickel|top|super|tres bien|bien sur|allez|merci|manon|stp|svp|s il te plait|s il vous plait|les deux|tout";
const PHRASES = new RegExp(`^(?:(?:${YES}|${FINE}|${POLITE})(?: |$))+$`);
const STRONG = new RegExp(`(?:^| )(?:${YES})(?: |$)`);
const WEAK = new RegExp(`(?:^| )(?:${FINE})(?: |$)`);

/**
 * L'artisan vient de confirmer : sa phrase entière est un accord (« oui, vas-y », « ok, envoie »),
 * sans rien d'autre. Seule cette phrase, écrite par lui, autorise l'assistante à envoyer elle-même
 * ce qu'elle a préparé ; « tu peux me dire… », « envoie-moi… » ou « parfait, merci » n'y suffisent pas.
 */
export function agentConfirms(question: string): boolean {
  const said = bare(question);
  if (said.length > 60 || !PHRASES.test(said)) return false;
  return STRONG.test(said) || (WEAK.test(said) && !/(?:^| )merci(?: |$)/.test(said));
}

/** Un devis ou une facture se réfléchit autant à la voix qu'à l'écrit ; le reste doit aller vite. */
const THINKS = /(?<!\p{L})(?:devis|factur|avenant|chiffr|estim)/iu;
export const spokenEffort = (question: string): "low" | "medium" =>
  THINKS.test(question) ? "medium" : "low";

/** Mots de l'artisan qui demandent bien ce geste. */
const ASKED: Record<string, RegExp> = {
  decaler_travaux:
    /\b(decal|repouss|avanc|recul|report|deplac|retard|pluie|pleut|meteo|commenc|demarr|plus tard|plus tot|chang|mets|met)/,
  consigne:
    /\b(dis|dit|dites|demand|consigne|rappel|previen|prevoi|donn|faut|doit|doivent|pens|ajout|note|envoi|charg|occup|prenne|fasse|aille|passe|apporte|oublie)/,
  corriger_depense:
    /\b(depens|achat|ticket|facture|montant|tva|corrig|chang|modifi|tromp|erreur|mets|met|c est|c etait|range|chantier)/,
  depense_payee: /\b(paye|payer|paie|regle|regler|vire|virement|cheque|depens|facture)/,
  tresorerie:
    /(\d|\b(compte|solde|tresorerie|banque|loyers?|salaires?|urssaf|charges?|assurance|credit|prelev\w*|euros?|mille)\b)/,
  prix_appel_offres: /\b(prix|chiffr|tarif|appel|offre|poste|lot|euros?|bordereau|dpgf|mets|met)/,
  depense:
    /\b(depens|achet|achat|pris|prend|paye|payer|regle|regler|coute|depot|note|noter|ajout|mets|plein|gasoil|essence|ticket|facture|euros?)/,
  retenir:
    /\b(retien|retenir|souvien|memoris|note|noter|n oublie|garde en tete|sache|toujours|jamais|d habitude|prefere|par defaut)/,
  habitude:
    /\b(chaque|tou(s|tes) les|le \d+|premier|dernier|fin du mois|habitude|regulierement|apres|semaine|mois|matin|soir|jours?|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|heures?|chang|plutot)/,
  habitude_pause: /\b(pause|arret|stop|suspen|plus|reprend|repris|relance|reactiv|remet|habitude)/,
  retirer_habitude: /\b(arret|stop|plus|retir|enlev|supprim|habitude|laisse)/,
  pause:
    /\b(pause|arret|stop|suspen|coupe|debord|complet|reprend|repris|relance|reactiv|remet|rouvr|nouvelles? demandes?)/,
  secretaire_pause:
    /\b(pause|arret|stop|suspen|coupe|etein|allum|reprend|relance|reactiv|remet|branche|debranche|decroch|(prends?|reponds?) (plus|aux?))/,
  devis:
    /\b(devis|lignes?|prix|chiffr|tarif|descriptif|redig|ecri|note|noter|notes|ajout|met|mets|chang|modifi|retir|enlev|supprim|remise|rabais|tva|ttc|ht|euros?|option|travaux|refais|recommenc|augment|baiss|arrondi|quantite)/,
  refaire_devis: /\b(devis|renvoi|refai|rouvr|repren|expir)/,
  avenant: /\b(avenant|en plus|en moins|suppl|ajout|retir|enlev|chang|modifi|jours?)/,
  nouveau_chantier:
    /\b(chantier|client|devis|travaux|visite|rendez|rdv|nouve|cre|ajout|ouvr|factur|intervention)/,
  reglages_devis:
    /\b(acompte|demarrage|reglage|defaut|tva|validite|valable|note|relanc|heure|horaire|taux|toujours|d habitude|prochains?|modalites?|paiements?|chang|modifi|met|mets)/,
  ouvrage: /\b(prix|tarif|bibliotheque|retien|garde|enregistr|note|ajout|euros?|coute|factur)/,
  modifier_client:
    /\b(client|numero|telephone|portable|mail|adresse|nom|prenom|fiche|coordonnees|note|corrig|chang|modifi|met|mets|c est)/,
  horaires:
    /\b(horaire|heures?|travail|bosse|ouvert|ferme|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|semaine|matin|midi|soir)/,
  absence:
    /\b(absen|conge|vacance|repos|off|ferme|pas la|dispo|indispo|pont|semaine|malad|arret|part|pars|bloque|formation|week)/,
};

/**
 * Geste direct qui change ce que les autres voient ou ce qu'elle retient pour toujours : il se fait
 * aussitôt si les mots de l'artisan le demandent, sinon il attend sa confirmation. Une consigne
 * glissée dans le message d'un client ne suffit donc jamais. `answering` : ce qu'il répond quand la
 * réponse d'avant portait ce même geste. `content` : ce qu'elle veut retenir.
 */
export function agentAskedFor(
  kind: string,
  question: string,
  answering = "",
  content = "",
): boolean {
  const words = ASKED[kind];
  if (!words) return true;
  // « C'est noté » ne demande rien.
  const said = bare(question).replace(/\b(?:c est|bien|j ai|je) notes?\b/g, " ");
  if (words.test(said)) return true;
  // Une chose dite en passant (« le code c'est 4512 ») se retient avec ses propres mots.
  if (kind === "retenir" && content && saidByArtisan(content, question)) return true;
  // Elle vient d'écrire le devis : « 22 m² », « plutôt 14 » lui répond.
  return FIGURED.has(kind) && /\d/.test(answering) && !answering.includes("?");
}
/** Gestes qu'un simple nombre peut compléter. */
const FIGURED = new Set(["devis", "avenant"]);

// ---------------------------------------------------------------------------
// Contrôle des appels
// ---------------------------------------------------------------------------

export type AgentInput = Record<string, unknown>;
export type AgentCall = { tool: AgentToolName; input: AgentInput };

/**
 * Appel reçu du modèle : outil ouvert à la personne et champs obligatoires présents. Le détail de
 * chaque champ est contrôlé au moment de lire ou de préparer le geste.
 */
export function parseAgentCall(
  name: string,
  input: unknown,
  tools: readonly AgentTool[],
): { ok: true; call: AgentCall } | { ok: false; error: string } {
  const known = tools.find((t) => t.name === name);
  if (!known) return { ok: false, error: `outil inconnu ou non permis : ${name}` };
  const fields =
    input && typeof input === "object" && !Array.isArray(input) ? (input as AgentInput) : {};
  const missing = known.input_schema.required.filter((key) => {
    const value = fields[key];
    return value === undefined || value === null || value === "";
  });
  return missing.length
    ? { ok: false, error: `il manque : ${missing.join(", ")}` }
    : { ok: true, call: { tool: known.name, input: fields } };
}

// ---------------------------------------------------------------------------
// Réponse
// ---------------------------------------------------------------------------

export const AGENT_ANSWER_MAX_LENGTH = 3000;
/** Un devis se dicte d'une traite : la demande peut être longue. */
export const AGENT_QUESTION_MAX_LENGTH = 5000;

export type AgentLink = {
  ecran: AgentScreen | AgentItemScreen;
  id?: string;
  titre?: string;
  /** Où aller, pour « itineraire ». */
  adresse?: string;
};

/** Carte du téléphone ou du navigateur, itinéraire prêt. */
export const agentRouteUrl = (address: string, maps: "apple" | "google") =>
  maps === "apple"
    ? `https://maps.apple.com/?daddr=${encodeURIComponent(address)}`
    : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
export type AgentResult = {
  ouvrir: AgentLink[];
  suggestions: string[];
  /** Pages web dont vient la réponse. */
  sources?: AgentSource[];
};

const ITEM_REF: Record<AgentItemScreen, AgentRefKind> = {
  chantier: "chantier",
  conversation: "chantier",
  preparer_devis: "chantier",
  note_technique: "chantier",
  demande: "demande",
  appel: "appel",
  appel_offres: "appel_offres",
  itineraire: "chantier",
  facture: "facture",
  courrier: "courrier",
};

/** Réponse mise au propre : texte sans mise en forme ni repère, écrans connus, suites courtes. */
export function agentAnswer(
  raw: unknown,
  refs: Pick<AgentRefs, "id">,
  titleOf: (kind: AgentRefKind, id: string) => string | null = () => null,
  addressOf: (chantierId: string) => string | null = () => null,
): { ok: true; text: string; result: AgentResult } | { ok: false; error: string } {
  const input = (raw ?? {}) as { texte?: unknown; ouvrir?: unknown; suggestions?: unknown };
  let text = spellMenao(withoutAgentRefs(typeof input.texte === "string" ? input.texte : ""))
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/^\s*[*•]\s+/gm, "- ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!text) return { ok: false, error: "réponse vide" };
  if (text.length > AGENT_ANSWER_MAX_LENGTH) {
    text = `${text.slice(0, AGENT_ANSWER_MAX_LENGTH - 1).trimEnd()}…`;
  }
  const links: AgentLink[] = [];
  for (const item of Array.isArray(input.ouvrir) ? input.ouvrir : []) {
    const { ecran, repere } = (item ?? {}) as { ecran?: unknown; repere?: unknown };
    const precise = AGENT_ITEM_SCREENS.find((s) => s === ecran);
    if (precise) {
      const kind = ITEM_REF[precise];
      const id = typeof repere === "string" ? refs.id(kind, repere) : null;
      const title = id ? titleOf(kind, id) : null;
      const address = id && precise === "itineraire" ? addressOf(id) : null;
      // Sans adresse, pas de carte : la fiche du chantier dit ce qui manque.
      const screen = precise === "itineraire" && !address ? "chantier" : precise;
      if (id && !links.some((l) => l.ecran === screen && l.id === id)) {
        links.push({
          ecran: screen,
          id,
          ...(title ? { titre: title } : {}),
          ...(address ? { adresse: address } : {}),
        });
      }
    } else {
      const screen = AGENT_SCREENS.find((s) => s === ecran);
      if (screen && !links.some((l) => l.ecran === screen)) links.push({ ecran: screen });
    }
  }
  const suggestions = (Array.isArray(input.suggestions) ? input.suggestions : [])
    .flatMap((s) => (typeof s === "string" ? [spellMenao(withoutAgentRefs(s)).trim()] : []))
    // Un accord se donne sur la carte, ou de la main de l'artisan : jamais soufflé.
    .filter(
      (s, at, all) => s.length > 1 && s.length <= 80 && all.indexOf(s) === at && !agentConfirms(s),
    )
    .slice(0, 3);
  return { ok: true, text, result: { ouvrir: links.slice(0, 3), suggestions } };
}
