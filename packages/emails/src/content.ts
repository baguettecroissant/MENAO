/**
 * Contenu des e-mails de notification (F-41), en français. Les données viennent de la table
 * `notifications` (remplie par la base) : chaque champ est facultatif et le texte s'adapte.
 * Les imports portent leur extension : ce paquet est aussi chargé par Deno (fonction notify).
 */
import { aLieu, deLieu, deMot, firstOfMonth, queMot } from "../../core/src/french.ts";
import { RECAP_DUES_LONG, readRecapDues, recapDuesSentence } from "../../core/src/recap-dues.ts";
import { CALL_LINK } from "../../core/src/push-actions.ts";
import { assistantOf } from "../../core/src/secretary-voice.ts";
import { shortTitle } from "../../core/src/short-title.ts";

export const NOTIFICATION_TYPES = [
  "nouvelle_demande",
  "rdv_fixe",
  "rdv_modifie",
  "rdv_rappel",
  "chantier_annule",
  "devis_recu",
  "devis_refuse",
  "devis_modification",
  "devis_signe",
  "acompte_paye",
  "chantier_planifie",
  "demarrage_modifie",
  "travaux_termines",
  "chantier_nouveautes",
  "pv_signe",
  "reserves_emises",
  "levee_signalee",
  "levee_confirmee",
  "levee_relance",
  "solde_paye",
  "avis_recu",
  "avis_relance",
  "nouveaux_messages",
  "litige_ouvert",
  "litige_clos",
  "reponse_support",
  "dossier_valide",
  "dossier_refuse",
  "dossier_complement",
  "document_refuse",
  "document_a_renouveler",
  "document_a_renouveler_equipe",
  "compte_suspendu",
  "compte_reactive",
  "demande_annulee",
  "acces_suspendu",
  "acces_retabli",
  "equipe_nouveau_ticket",
  "equipe_dossier_a_verifier",
  "equipe_ticket_en_retard",
  "acompte_relance",
  "badge_debloque",
  "niveau_atteint",
  "planning_relance",
  "inscription_relance",
  "compte_radie",
  "reponse_contact",
  "demande_relance",
  "demande_sans_reponse",
  "abonnement_impaye",
  "parrainage_suggestion",
  "mois_offert",
  "recommandation_partenaire",
  // Notifications ajoutées par l'audit du 24 octobre 2026 (ADR 0183).
  "demande_envoyee",
  "dossier_envoye",
  "devis_relance",
  "devis_expire",
  "avis_reponse",
  "demarrage_rappel",
  "filleul_valide",
  // Relances de l'inscription : validé pas encore visible, compte Google ou Apple (ADR 0219).
  "activation_relance",
  "finalisation_relance",
  // Accepter en un toucher : créneaux proposés au client, créneau choisi (ADR 0222).
  "creneaux_proposes",
  "creneau_choisi",
  // Rendez-vous avec le commercial du secteur pris par la secrétaire vocale (ADR 0226).
  "rdv_commercial",
  // Récapitulatif du matin de Manon, pour l'équipe (ADR 0230).
  "equipe_recap_camille",
  // Minutes de voix des agents IA de l'artisan (ADR 0231).
  "agents_minutes_80",
  "agents_minutes_epuisees",
  // Message ou rendez-vous pris par la secrétaire dédiée de l'artisan (ADR 0232).
  "secretaire_message",
  "assistante_rappel",
  // Point du matin, point du soir ou longue mission terminée (F-472, ADR 0635).
  "assistante_message",
  // Synthèse du mois de l'agent comptable avancé (ADR 0237).
  "synthese_mois",
  // Relance d'un paiement dû, au nom de l'artisan (ADR 0238).
  "paiement_relance",
  // Chantier attribué à un membre de l'équipe de l'artisan (ADR 0243).
  "chantier_attribue",
  // Échéancier réglable (F-146, ADR 0301) : paiement au démarrage dû (client), puis reçu.
  "demarrage_du",
  "demarrage_paye",
  // Recrutement des conseillers MENAO (ADR 0380) : e-mails aux candidats, qui n'ont pas de compte.
  "recrutement_reunion",
  "recrutement_rappel",
  "recrutement_annulation",
  "recrutement_reponse",
  "recrutement_demo",
  // E-mail du lundi aux conseillers (ADR 0381).
  "conseiller_semaine",
  // Bonne réception d'une candidature de commercial (ADR 0382).
  "recrutement_recue",
  "essai_fin_proche",
  "abonnement_reconduction",
  "abonnement_arret",
  // Nouvelle candidature de commercial, pour les administrateurs (ADR 0389).
  "equipe_nouvelle_candidature",
  // Attestation Urssaf d'un conseiller à renouveler (ADR 0394).
  "conseiller_urssaf",
  // Moments forts des conseillers (ADR 0396).
  "conseiller_prime",
  "conseiller_relance",
  "conseiller_fin_essai",
  "conseiller_lien",
  // Relevé mensuel des primes d'un conseiller, le 25 (ADR 0397).
  "conseiller_releve",
  // Contact chaud du secteur, annonce MENAO importante (ADR 0399).
  "conseiller_contact",
  "conseiller_annonce",
  // Présentation ouverte par un artisan, mot reçu dans le livre d'or (ADR 0673).
  "conseiller_livret",
  "conseiller_mot",
  // Jours de travaux d'un chantier modifiés dans l'agenda de l'artisan (ADR 0401).
  "travaux_modifies",
  // « En route » : l'artisan arrive (ADR 0403).
  "artisan_en_route",
  // Récapitulatif du soir (le lendemain) et du dimanche (la semaine) de l'artisan (ADR 0432).
  "recap_demain",
  "recap_semaine",
  // Brouillon de devis prêt dès l'acceptation, au patron (ADR 0433).
  "brouillon_devis_pret",
  // Visite encore à venir annulée par l'artisan après l'envoi du devis (ADR 0466).
  "rdv_annule",
  // Devis envoyé au client de l'artisan, sans compte MENAO, par lien sécurisé (ADR 0480).
  "devis_client",
  // Avenant au devis signé (ADR 0488) : reçu par le particulier, signé ou refusé pour l'artisan.
  "avenant_recu",
  "avenant_signe",
  "avenant_refuse",
  // Acompte d'un avenant payé par carte ou noté, pour l'artisan (ADR 0490).
  "acompte_avenant_paye",
  // Payer depuis le lien (lot 113, ADR 0491) : virement annoncé par le client, situation payée
  // par carte, pour l'artisan.
  "virement_annonce",
  "situation_payee",
  // Retenue de garantie (lot 114, ADR 0492) : échéance à l'artisan (30 jours avant puis le jour J),
  // réserve signalée par le client, réserve levée pour le particulier.
  "retenue_echeance",
  "retenue_reserve",
  "retenue_reserve_levee",
  // Ticket envoyé par un membre de l'équipe, pour le patron (lot 115 C, ADR 0495) : application et
  // push seulement, jamais d'e-mail (app.email_wanted).
  "ticket_envoye",
  // Factures reçues par e-mail, pour le patron (lot 115 C, ADR 0497) : application et push
  // seulement (app.email_wanted) ; pièces refusées : l'explication, avec e-mail.
  "factures_email_recues",
  "factures_email_refusees",
  // Demandes prêtes pour l'ouverture (lot 117, ADR 0501) : décision sur le signalement d'une
  // demande (artisan), artisan qui n'arrive pas à joindre le client, nouvelle sélection proposée
  // par l'équipe (particulier). E-mail et push, jamais de SMS.
  "signalement_decide",
  "artisan_injoignable",
  "nouvelle_selection",
  // Avoir créé tout seul après un remboursement fait dans Stripe (lot 118, ADR 0502), pour
  // l'artisan.
  "avoir_remboursement",
  // Factures électroniques reçues des fournisseurs (lot 119, ADR 0503), pour le patron :
  // application et push seulement (app.email_wanted).
  "factures_electroniques_recues",
  // Lot 6 de l'agenda (F-333, ADR 0516) : le client répond « Je dois décaler » au rappel de la
  // veille, pour l'artisan.
  "rdv_a_decaler",
  // « Besoin d'aide ? » dans l'inscription (lot 126, ADR 0521) : l'équipe et le commercial qui a
  // inscrit l'artisan ; puis, pour l'artisan, la visio, l'appel manqué et le lien envoyé.
  "equipe_aide_demandee",
  "conseiller_aide",
  "aide_visio",
  "aide_injoignable",
  "aide_lien",
  // « Mon solde » (F-498, ADR 0658) : virement de Stripe parti, arrivé ou refusé, au patron seul.
  "virement_parti",
  "virement_arrive",
  "virement_refuse",
  // Assistante d'un artisan au-delà du coût prévu dans le mois (F-511, ADR 0670), pour l'équipe.
  "equipe_cout_assistante",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export type EmailContent = {
  subject: string;
  /** Aperçu affiché par les messageries à côté de l'objet. */
  preview: string;
  title: string;
  paragraphs: string[];
  /** Message libre (motif d'annulation, réponse de l'équipe), affiché en citation. */
  quote: string | null;
  /** Phrase affichée après la citation, avant le bouton. */
  postscript?: string;
  cta: { label: string; url: string };
};

export type EmailContext = {
  /** Adresse du site, sans barre finale (ex. https://menao.fr). */
  siteUrl: string;
  /** Prénom du destinataire. */
  firstName: string | null;
};

export const EMAIL_FOOTER =
  "Vous recevez cet e-mail car vous avez un compte MENAO. Message envoyé automatiquement : merci de ne pas y répondre.";
/** Pied des e-mails envoyés aux candidats conseillers (ADR 0380) : ils n'ont pas de compte. */
export const RECRUITMENT_EMAIL_FOOTER =
  "Vous recevez cet e-mail car vous avez candidaté pour devenir conseiller MENAO. Vos données sont gardées 2 ans au plus ; demandez leur suppression depuis la page Contact. Message envoyé automatiquement : merci de ne pas y répondre.";
/** Pied des e-mails au client d'un artisan (ADR 0480) : pas de compte, donc pas de préférences. */
export const CLIENT_QUOTE_EMAIL_FOOTER =
  "Vous recevez cet e-mail car un artisan vous a envoyé un devis avec MENAO, son logiciel de devis et de suivi de chantier. Message envoyé automatiquement : pour toute question, contactez directement l'artisan.";
/** Les e-mails aux candidats conseillers (sans compte, donc sans préférences). */
export const isRecruitmentEmail = (type: NotificationType) => type.startsWith("recrutement_");
/** Lien du pied de page vers les préférences d'e-mail (page /notifications, ADR 0219). */
export const EMAIL_PREFERENCES_LABEL = "Gérer mes e-mails";

const PARIS = "Europe/Paris";
/** Date en lettres, avec « 1er » pour le premier du mois (`Intl` écrit « 1 janvier »). */
function inWords(options: Intl.DateTimeFormatOptions) {
  const format = new Intl.DateTimeFormat("fr-FR", options);
  return { format: (date: Date) => firstOfMonth(format.format(date)) };
}
const dayFormat = inWords({ weekday: "long", day: "numeric", month: "long", timeZone: PARIS });
const timeFormat = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: PARIS,
});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/** Nature d'un problème signalé (enum public.dispute_category). */
const DISPUTE_CATEGORIES: Record<string, string> = {
  retard: "retard",
  malfacon: "malfaçon",
  comportement: "comportement",
  paiement: "paiement",
  autre: "autre",
};

/** Motifs de refus d'un devis par le client (enum public.quote_refusal_reason), vus par l'artisan. */
const REFUSAL_REASONS: Record<string, string> = {
  trop_cher: "prix trop élevé",
  autre_artisan: "un autre artisan a été choisi",
  projet_reporte: "projet reporté",
  autre: "autre raison",
};

/** Motifs d'annulation par le client (enum public.client_cancel_reason), vus par l'artisan. */
/**
 * Motif d'une visite annulée depuis l'agenda (F-333, ADR 0516), au fil d'une phrase ; « autre » :
 * aucune raison donnée. Même liste que `artisan_cancel_visit`.
 */
const VISIT_CANCEL_REASONS: Record<string, string> = {
  empechement: "à cause d'un empêchement",
  meteo: "à cause de la météo",
};

/** Lien de confirmation du rappel de la veille (/r/<code>, F-333) : 16 caractères aléatoires. */
export const VISIT_CONFIRMATION_CODE = /^[A-Za-z0-9_-]{16}$/;

const CLIENT_CANCEL_REASONS: Record<string, string> = {
  plus_besoin: "les travaux ne sont plus nécessaires",
  autre_artisan: "un autre artisan a été choisi",
  delai: "le délai ne convient pas",
  budget: "le budget ne convient pas",
  autre: "autre raison",
};

/** Documents du dossier (enum public.document_type), au fil d'une phrase. */
const DOCUMENTS: Record<string, string> = {
  kbis: "extrait Kbis",
  decennale: "attestation d'assurance décennale",
  rc_pro: "attestation de responsabilité civile professionnelle",
  identite: "pièce d'identité du dirigeant",
  urssaf: "attestation de vigilance URSSAF ou MSA",
};
/** Documents dont l'expiration suspend l'artisan : assurances (F-51) et URSSAF (ADR 0115). */
const SUSPENDING = ["decennale", "rc_pro", "urssaf"];
/** Types de tickets, dans les alertes de l'équipe (ADR 0050). */
const TICKET_TYPES: Record<string, string> = {
  contact: "message de la page Contact",
  dossier_recherche: "dossier de recherche",
  suppression_compte: "demande de suppression de compte",
  expertise: "expertise signalée par un artisan",
  reserves: "levée des réserves non confirmée",
  avis: "avis signalé",
  message: "message signalé",
  litige: "litige sur un chantier",
  recompense: "récompense à expédier",
};

/** Étapes manquantes d'un dossier, en clair (relances des conseillers, ADR 0396). */
const STEP_LABELS: Record<string, string> = {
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
};

/** Étapes du parcours guidé, comme sur l'écran de l'artisan (« Besoin d'aide ? », ADR 0521). */
const GUIDE_STEP_LABELS: Record<string, string> = {
  entreprise: "Entreprise",
  metiers: "Métiers",
  zone: "Zone",
  charte: "Charte qualité",
  kbis: "Kbis",
  identite: "Pièce d'identité",
  profil: "Fiche",
  formule: "Formule",
  attestations: "Attestations",
  paiements: "Paiements",
};
/** Page de l'étape où reprendre (miroir de guideStepPath, @menao/core). */
const guideStepUrl = (step: string | null) =>
  !step || !GUIDE_STEP_LABELS[step]
    ? "/pro/onboarding"
    : step === "kbis" || step === "identite"
      ? `/pro/onboarding/documents?type=${step}`
      : `/pro/onboarding/${step}`;
const MEET_LINK = /^https:\/\/meet\.google\.com\/[a-z0-9-]{3,40}$/;

/** Où répondre à l'équipe depuis son espace (litige ou autre échange, ADR 0041). */
const replyWhere = (dispute: boolean) =>
  dispute
    ? "Vous pouvez lui répondre depuis la page du signalement."
    : "Vous pouvez lui répondre depuis « Mes échanges avec MENAO ».";

function text(data: Record<string, unknown>, key: string): string | null {
  const value = data[key];
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

/** Montant en centimes → « 330,00 € ». */
function amount(data: Record<string, unknown>, key: string): string | null {
  const value = data[key];
  return typeof value === "number" && Number.isInteger(value) && value >= 0
    ? euros.format(value / 100)
    : null;
}

/** Nombre entier positif (compteurs des nouveautés), sinon 0. */
function count(data: Record<string, unknown>, key: string): number {
  const value = data[key];
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : 0;
}

/** « 2026-10 » → « octobre 2026 ». */
function monthLabel(code: string): string {
  const [year, month] = code.split("-").map(Number) as [number, number];
  return new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 15)));
}

/** Entier positif ou nul (jours restants), sinon null. */
function integer(data: Record<string, unknown>, key: string): number | null {
  const value = data[key];
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}

/** Date AAAA-MM-JJ → « jeudi 29 octobre ». */
function dateDay(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : dayFormat.format(date);
}

const fullDayFormat = inWords({ dateStyle: "long", timeZone: "UTC" });
const monthDayFormat = inWords({ day: "numeric", month: "long", timeZone: "UTC" });

/** Date AAAA-MM-JJ → « 3 janvier » (notification courte). */
function dateMonthDay(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : monthDayFormat.format(date);
}

/** Date AAAA-MM-JJ → « 15 mars 2028 » (échéances lointaines, l'année compte). */
function dateFull(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : fullDayFormat.format(date);
}

/** Échéance d'un document : « aujourd'hui », « demain », « le jeudi 29 octobre (dans 20 jours) ». */
function deadline(data: Record<string, unknown>): string {
  const days = integer(data, "jours");
  const day = dateDay(text(data, "date_fin"));
  if (days === 0) return "aujourd'hui";
  if (days === 1) return "demain";
  if (day) return days === null ? `le ${day}` : `le ${day} (dans ${days}\u00a0jours)`;
  return days === null ? "bientôt" : `dans ${days}\u00a0jours`;
}

function uuid(data: Record<string, unknown>, key: string): string | null {
  const value = text(data, key);
  return value && UUID.test(value) ? value : null;
}

/** « jeudi 20 février » et « 16h30 », à l'heure de Paris. */
function moment(iso: string | null): { day: string; time: string } | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return { day: dayFormat.format(date), time: timeFormat.format(date).replace(":", "h") };
}

/** Un événement d'un récapitulatif (ADR 0432) : jour « AAAA-MM-JJ », heure, ligne à afficher. */
type RecapEvent = { jour: string; genre: "rdv" | "chantier"; time: string; line: string };

const RECAP_GENRES: Record<string, { genre: RecapEvent["genre"]; label: string }> = {
  rdv: { genre: "rdv", label: "Rendez-vous" },
  travaux: { genre: "chantier", label: "Travaux" },
  demarrage: { genre: "chantier", label: "Démarrage des travaux" },
};

/** Événements d'un récapitulatif, lus sans rien supposer du contenu (au plus 60). */
function recapEvents(data: Record<string, unknown>): RecapEvent[] {
  const list = Array.isArray(data["evenements"]) ? (data["evenements"] as unknown[]) : [];
  const events: RecapEvent[] = [];
  for (const raw of list.slice(0, 60)) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const jour = text(item, "jour");
    const kind = RECAP_GENRES[text(item, "genre") ?? ""];
    const start = moment(text(item, "debut"));
    if (!jour || !/^\d{4}-\d{2}-\d{2}$/.test(jour) || !kind || !start) continue;
    const client = text(item, "client");
    const ville = text(item, "ville");
    const fullTitle = text(item, "titre");
    const titre = fullTitle && shortTitle(fullTitle);
    events.push({
      jour,
      genre: kind.genre,
      time: start.time,
      line: `${start.time} · ${kind.label}${client ? ` chez ${client}` : ""}${ville ? ` ${aLieu(ville)}` : ""}${titre ? ` (${quoted(titre)})` : ""}`,
    });
  }
  return events;
}

/** « 2 rendez-vous et 1 chantier », ou rien si la liste est vide. */
function recapCounts(events: RecapEvent[]): string | null {
  const rdv = events.filter((e) => e.genre === "rdv").length;
  const chantiers = events.length - rdv;
  const parts = [
    ...(rdv ? [`${rdv} rendez-vous`] : []),
    ...(chantiers ? [`${chantiers} chantier${chantiers > 1 ? "s" : ""}`] : []),
  ];
  return parts.length ? parts.join(" et ") : null;
}

/** Ce qui attend l'artisan : demandes, devis, paiements. Rien si tout est à jour. */
function recapPending(data: Record<string, unknown>): string | null {
  const demandes = count(data, "demandes");
  const devis = count(data, "devis");
  const paiements = count(data, "a_encaisser");
  const total = amount(data, "a_encaisser_cents");
  // Lot 114 : retenues de garantie libérables, à réclamer.
  const retenues = count(data, "retenues");
  const parts = [
    ...(demandes ? [`${demandes} demande${demandes > 1 ? "s" : ""} sans réponse`] : []),
    ...(devis ? [`${devis} devis envoyé${devis > 1 ? "s" : ""} sans réponse`] : []),
    ...(paiements
      ? [
          `${paiements} paiement${paiements > 1 ? "s" : ""} à encaisser${total ? ` (${total})` : ""}`,
        ]
      : []),
    ...(retenues ? [`${retenues} retenue${retenues > 1 ? "s" : ""} de garantie à réclamer`] : []),
  ];
  return parts.length ? `En attente : ${parts.join(", ")}.` : null;
}

/** Jour « AAAA-MM-JJ » décalé de n jours. */
function shiftDay(jour: string, days: number): string {
  const date = new Date(`${jour}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** « AAAA-MM-JJ » → « lundi 7 décembre ». */
function recapDay(jour: string): string {
  return dayFormat.format(new Date(`${jour}T12:00:00Z`));
}

const hello = (firstName: string | null) => (firstName ? `Bonjour ${firstName},` : "Bonjour,");

/** Avenant (ADR 0488) : « l'avenant n° 2 au devis n° DEVIS-2026-0041 », sans ce qui manque. */
function amendmentName(data: Record<string, unknown>): string {
  const n = integer(data, "avenant");
  const numero = text(data, "numero");
  return `l'avenant${n ? ` n°\u00a0${n}` : ""}${numero ? ` au devis n°\u00a0${numero}` : ""}`;
}

/** Montant d'un avenant : « de 255,20 € TTC » ou « une moins-value de 110,00 € TTC », sinon rien. */
function amendmentAmount(data: Record<string, unknown>): string | null {
  const montant = amount(data, "montant_ttc");
  if (!montant) return null;
  return data.sens === "moins"
    ? `une moins-value de ${montant} TTC`
    : `un montant ${deMot(montant)} TTC`;
}

/**
 * Paiement de l'avenant (lot 112 F2) : acompte demandé à la signature (en %, sans montant : la
 * notification est aussi copiée au chef d'équipe), sinon ajouté au solde.
 */
function amendmentPercent(data: Record<string, unknown>): number | null {
  const percent = integer(data, "acompte_pourcent");
  return percent !== null && percent >= 1 && percent <= 99 ? percent : null;
}

/** « Le montant de l'avenant s'ajoute au solde… » ou « Un acompte de 30 % … ». */
function amendmentPaymentText(data: Record<string, unknown>): string {
  const percent = amendmentPercent(data);
  return percent
    ? `Un acompte de ${percent}\u00a0% du montant de l'avenant est demandé à la signature ; le reste s'ajoute au solde, réglé à la réception des travaux.`
    : "Le montant de l'avenant s'ajoute au solde, réglé à la réception des travaux.";
}

/**
 * Avenant signé, côté client (lot 112 F2) : acompte à régler, ou avoir de trop-perçu et
 * remboursement par l'entreprise. Rien pour un avenant simplement ajouté au solde.
 * TODO(legal) : délai de remboursement du trop-perçu à indiquer au client, à faire confirmer.
 */
function signedAmendmentClientTexts(data: Record<string, unknown>, artisan: string): string[] {
  const percent = amendmentPercent(data);
  const credit = amendmentCredit(data);
  return [
    ...(percent
      ? [
          `Un acompte de ${percent}\u00a0% du montant de l'avenant est à régler à ${artisan} ; le reste s'ajoute au solde, réglé à la réception des travaux.`,
        ]
      : []),
    ...(credit
      ? [
          `Avec cet avenant, vous avez déjà payé plus que le nouveau total des travaux : ${artisan} a émis l'avoir ${credit} et vous remboursera la différence.`,
        ]
      : []),
  ];
}

/** Avoir de trop-perçu émis à la signature (lot 112 F2) : « AV-2026-0003 », sinon null. */
function amendmentCredit(data: Record<string, unknown>): string | null {
  const numero = text(data, "avoir_numero");
  return numero ? numero.slice(0, 120) : null;
}

/** Effet sur le planning : « 2 jours de travaux en plus », « 1 jour de travaux en moins ». */
function amendmentDays(data: Record<string, unknown>): string | null {
  const value = data.jours;
  if (typeof value !== "number" || !Number.isInteger(value) || value === 0) return null;
  const n = Math.abs(value);
  return `${n}\u00a0jour${n > 1 ? "s" : ""} de travaux en ${value > 0 ? "plus" : "moins"}`;
}

/** Jours de travaux (ADR 0401) : « lundi 8 décembre, de 08h00 à 17h00 », dans l'ordre. */
function workDays(data: Record<string, unknown>): string[] {
  const value = data.jours;
  if (!Array.isArray(value)) return [];
  return value.flatMap((d: unknown) => {
    if (!d || typeof d !== "object") return [];
    const { debut, fin } = d as { debut?: unknown; fin?: unknown };
    const start = moment(typeof debut === "string" ? debut : null);
    const end = moment(typeof fin === "string" ? fin : null);
    return start && end ? [`${start.day}, ${deMot(start.time)} à ${end.time}`] : [];
  });
}

/** Délai de réponse habituel (ADR 0221) : tranche communiquée au particulier, jamais un chiffre. */
const RESPONSE_BAND_LABELS: Record<string, string> = {
  deux_heures: "en moins de 2 h",
  six_heures: "en moins de 6 h",
  journee: "dans la journée",
};
function responseDelays(data: Record<string, unknown>): string[] {
  const value = data.delais;
  if (!Array.isArray(value)) return [];
  const lines = value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const { nom, tranche } = item as { nom?: unknown; tranche?: unknown };
      const band = typeof tranche === "string" ? RESPONSE_BAND_LABELS[tranche] : undefined;
      return typeof nom === "string" && nom.trim() && band
        ? `${nom.trim()} répond en général ${band}.`
        : null;
    })
    .filter((line): line is string => line !== null)
    .slice(0, 3);
  return lines.length > 0
    ? [...lines, "C'est une indication tirée de ses réponses passées, pas un engagement."]
    : [];
}

/** Étapes de l'inscription encore à faire (relances, ADR 0219), dans l'ordre du parcours. */
export const SIGNUP_STEP_LABELS: Record<string, string> = {
  entreprise: "les informations de votre entreprise",
  metiers: "vos métiers",
  zone: "votre zone d'intervention",
  charte: "la charte qualité",
  documents: "vos documents",
  profil: "votre présentation",
  paiements: "l'activation de vos paiements",
  formule: "le choix de votre formule",
};
function missingSteps(data: Record<string, unknown>): string[] {
  const value = data.manque;
  if (!Array.isArray(value)) return [];
  return value
    .map((step) => (typeof step === "string" ? SIGNUP_STEP_LABELS[step] : undefined))
    .filter((label): label is string => typeof label === "string");
}
const listing = (items: readonly string[]) =>
  items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;

/** Guillemets français avec espaces insécables (jamais de « » » seul en début de ligne). */
export const quoted = (value: string) => `«\u00a0${value}\u00a0»`;

/**
 * Client professionnel servi en facture électronique (lot 122, F-317) : l'e-mail n'en est qu'une
 * copie. TODO(legal) : formulation de la copie à confirmer par l'expert-comptable.
 */
function einvoiceCopy(data: Record<string, unknown>): string[] {
  return data.einvoice_copie === true
    ? [
        "Ce message est une copie : la facture qui fait foi vous est transmise par votre plateforme de facturation électronique.",
      ]
    : [];
}

/**
 * Somme d'argent du chantier (lot 113) : « l'acompte », « le solde », « la facture de situation
 * n° 1 »… et son intitulé court (« Situation n° 1 »).
 */
function moneyItem(data: Record<string, unknown>): { what: string; label: string } {
  const n = integer(data, "avenant");
  const sit = integer(data, "situation");
  switch (text(data, "tranche")) {
    case "situation":
      return {
        what: `la facture de situation n°\u00a0${sit ?? 1}`,
        label: `Situation n°\u00a0${sit ?? 1}`,
      };
    case "solde":
      return { what: "le solde", label: "Solde" };
    case "demarrage":
      return { what: "le paiement prévu au démarrage", label: "Paiement au démarrage" };
    case "acompte_avenant":
      return {
        what: `l'acompte de l'avenant${n ? ` n°\u00a0${n}` : ""}`,
        label: `Acompte de l'avenant${n ? ` n°\u00a0${n}` : ""}`,
      };
    // Lot 114 (ADR 0492) : retenue de garantie libérée, réclamée par l'artisan.
    case "retenue":
      return { what: "la retenue de garantie", label: "Retenue de garantie" };
    default:
      return { what: "l'acompte", label: "Acompte" };
  }
}

export function notificationContent(
  type: NotificationType,
  data: Record<string, unknown>,
  ctx: EmailContext,
): EmailContent {
  const link = (path: string) => `${ctx.siteUrl.replace(/\/+$/, "")}${path}`;
  // Titre court (P2-52) : le résumé entier remplissait l'objet et la notification.
  const rawTitre = text(data, "titre");
  const titre = rawTitre ? shortTitle(rawTitre) : "votre projet";
  const artisan = text(data, "artisan") ?? "L'artisan";
  const rdv = moment(text(data, "rendez_vous"));
  const chantierId = uuid(data, "chantier_id");
  // Vue du chantier du client (F-12), sinon son espace.
  const myChantier = (label: string) => ({
    label,
    url: link(chantierId ? `/mon-espace/chantiers/${chantierId}` : "/mon-espace"),
  });
  // Avis sur l'artisan (F-28) : « Comment s'est passée votre expérience ? ».
  const artisanName = text(data, "artisan");
  const reviewCta = {
    label: artisanName ? `Noter ${artisanName}` : "Donner mon avis",
    url: link(chantierId ? `/mon-espace/chantiers/${chantierId}/avis` : "/mon-espace"),
  };

  switch (type) {
    // Demande envoyée (ADR 0183) : confirmation au client, une par envoi. 72 heures :
    // REQUEST_RESPONSE_HOURS (@menao/core).
    case "demande_envoyee": {
      const nb = integer(data, "nb") ?? 0;
      const projectId = uuid(data, "project_id");
      const to = nb > 1 ? `${nb} artisans` : nb === 1 ? "1 artisan" : null;
      return {
        subject: to ? `Votre demande a été envoyée à ${to}` : "Votre demande a bien été envoyée",
        preview: `Réponse sous 72 heures pour ${quoted(titre)}.`,
        title: "Demande envoyée",
        paragraphs: [
          hello(ctx.firstName),
          to
            ? `Votre demande pour ${quoted(titre)} a bien été envoyée à ${to} vérifié${nb > 1 ? "s" : ""}.`
            : `Votre demande pour ${quoted(titre)} a bien été envoyée.`,
          "Chaque artisan a 72 heures pour vous répondre. Vous serez prévenu dès qu'un artisan fixe un rendez-vous ; sans réponse, nous vous proposerons d'autres artisans.",
          // Délai de réponse habituel de chaque artisan (ADR 0221).
          ...responseDelays(data),
        ],
        quote: null,
        // La demande elle-même (F-267), comme « Mes demandes » ; l'espace sans identifiant.
        cta: {
          label: "Suivre ma demande",
          url: link(projectId ? `/recherche/${projectId}/artisans` : "/mon-espace"),
        },
      };
    }
    // Dossier envoyé (ADR 0183) : accusé de réception à l'artisan.
    case "dossier_envoye": {
      const again = data.renvoi === true;
      return {
        subject: again
          ? "Votre dossier complété est bien reçu"
          : "Votre dossier MENAO est bien reçu",
        preview: "L'équipe MENAO vérifie votre entreprise et vos documents.",
        title: "Dossier reçu",
        paragraphs: [
          hello(ctx.firstName),
          "Merci ! Votre dossier est bien arrivé : l'équipe MENAO vérifie maintenant votre entreprise et vos documents.",
          // Inscription progressive (ADR 0376) : les attestations se déposent aussi après l'envoi.
          "Votre fiche sera en ligne dès que vos attestations (assurance décennale, responsabilité civile professionnelle, vigilance URSSAF) seront déposées et validées. Vous pouvez les ajouter à tout moment depuis votre inscription.",
        ],
        quote: null,
        cta: { label: "Voir mon dossier", url: link("/pro/onboarding") },
      };
    }
    // Devis sans réponse (ADR 0183) : relances du client 3 jours après l'envoi et 3 jours avant la
    // fin de validité. Après cette date, le devis ne se signe plus, mais le client peut encore
    // demander une nouvelle version.
    case "devis_relance": {
      const soon = text(data, "moment") === "expire_bientot";
      const day = dateDay(text(data, "date_fin"));
      const quoteId = uuid(data, "quote_id");
      return {
        subject:
          soon && day ? `Votre devis expire le ${day}` : `Le devis ${deMot(artisan)} vous attend`,
        preview: soon
          ? `Le devis ${deMot(artisan)} pour ${quoted(titre)} est valable${day ? ` jusqu'au ${day}` : " encore quelques jours"}.`
          : `${artisan} vous a envoyé un devis pour ${quoted(titre)}.`,
        title: soon ? "Votre devis expire bientôt" : "Un devis vous attend",
        paragraphs: soon
          ? [
              hello(ctx.firstName),
              `Le devis ${deMot(artisan)} pour ${quoted(titre)} est valable${day ? ` jusqu'au ${day}` : " encore quelques jours"}.`,
              "Passé cette date, il ne pourra plus être signé, mais vous pourrez demander une nouvelle version à l'artisan. D'ici là, vous pouvez le signer, demander une modification ou le refuser.",
            ]
          : [
              hello(ctx.firstName),
              `${artisan} vous a envoyé son devis pour ${quoted(titre)} il y a quelques jours.`,
              "Vous pouvez le signer en ligne, demander une modification ou le refuser : l'artisan sera prévenu.",
            ],
        // Mot de l'artisan joint à ses relances (ADR 0480).
        quote: text(data, "message"),
        cta: {
          label: "Voir le devis",
          url: link(quoteId ? `/mon-espace/devis/${quoteId}` : "/mon-espace"),
        },
      };
    }
    // Devis au client de l'artisan, sans compte (ADR 0480) : envoi, relances, devis signé. Le
    // lien porte un jeton à usage de lecture, effacé de la file une fois l'e-mail parti.
    case "devis_client": {
      const lien = text(data, "lien");
      const url = link(lien && /^[0-9a-f]{64}$/.test(lien) ? `/devis/${lien}` : "/");
      const numero = text(data, "numero");
      const montant = amount(data, "montant_ttc");
      const day = dateDay(text(data, "date_fin"));
      const what = `${numero ? `n° ${numero} ` : ""}pour ${quoted(titre)}`;
      switch (text(data, "moment")) {
        case "signe":
          return {
            subject: `Votre devis signé avec ${artisan}`,
            preview: `Le devis ${what} est signé. Gardez-le précieusement.`,
            title: "Votre devis est signé",
            paragraphs: [
              hello(ctx.firstName),
              `Merci : le devis ${deMot(artisan)} ${what} est signé.`,
              "Vous pouvez le relire et le télécharger à tout moment depuis le lien ci-dessous. L'artisan revient vers vous pour la suite.",
            ],
            quote: null,
            cta: { label: "Voir le devis signé", url },
          };
        case "expire_bientot":
          return {
            subject: day
              ? `Votre devis expire le ${day}`
              : `Le devis ${deMot(artisan)} expire bientôt`,
            preview: `Le devis ${deMot(artisan)} ${what} est valable${day ? ` jusqu'au ${day}` : " encore quelques jours"}.`,
            title: "Votre devis expire bientôt",
            paragraphs: [
              hello(ctx.firstName),
              `Le devis ${deMot(artisan)} ${what} est valable${day ? ` jusqu'au ${day}` : " encore quelques jours"}.`,
              "Vous pouvez le signer en ligne en quelques minutes, ou le refuser : l'artisan sera prévenu.",
            ],
            quote: text(data, "message"),
            cta: { label: "Voir le devis", url },
          };
        case "sans_reponse":
          return {
            subject: `Le devis ${deMot(artisan)} vous attend`,
            preview: `${artisan} vous a envoyé un devis ${what}.`,
            title: "Un devis vous attend",
            paragraphs: [
              hello(ctx.firstName),
              `${artisan} vous a envoyé son devis ${what} il y a quelques jours.`,
              "Vous pouvez le signer en ligne, sans créer de compte, ou le refuser : l'artisan sera prévenu.",
            ],
            quote: text(data, "message"),
            cta: { label: "Voir le devis", url },
          };
        // Avenant au devis signé (ADR 0488) : à signer, puis signé.
        case "avenant": {
          const amendment = amendmentName(data);
          const value = amendmentAmount(data);
          const days = amendmentDays(data);
          return {
            subject: `${artisan} vous propose un avenant`,
            preview: `${artisan} vous propose ${amendment} pour ${quoted(titre)}.`,
            title: "Un avenant à votre devis",
            paragraphs: [
              hello(ctx.firstName),
              `${artisan} vous propose ${amendment} pour ${quoted(titre)}${value ? `, pour ${value}` : ""}.`,
              `Les autres lignes du devis signé restent inchangées. ${days ? `Planning : ${days}. ` : ""}${amendmentPaymentText(data)}`,
              "Lisez-le en ligne et signez-le en quelques minutes, sans créer de compte. Vous pouvez aussi le refuser : l'artisan sera prévenu.",
            ],
            quote: null,
            cta: { label: "Voir et signer l'avenant", url },
          };
        }
        // Payer depuis le lien, sans compte (lot 113, ADR 0491) : facture de situation à régler,
        // relance d'une somme due, reçu d'un paiement par carte.
        // TODO(legal) : contenu et fréquence des relances au client, mentions du reçu de paiement.
        case "facture": {
          const item = moneyItem(data);
          const due = amount(data, "montant");
          const until = dateDay(text(data, "echeance"));
          return {
            subject: `${artisan} : ${item.label.charAt(0).toLowerCase()}${item.label.slice(1)} à régler`,
            preview: `${item.what.charAt(0).toUpperCase()}${item.what.slice(1)}${due ? ` (${due})` : ""} de votre chantier ${quoted(titre)} est disponible.`,
            title: "Une facture à régler",
            paragraphs: [
              hello(ctx.firstName),
              `${item.what.charAt(0).toUpperCase()}${item.what.slice(1)}${due ? ` (${due})` : ""} de votre chantier ${quoted(titre)} est disponible${until ? `, à régler avant le ${until}` : ""}.`,
              "Vous pouvez la consulter et la payer en ligne, sans créer de compte : par carte ou par virement.",
              `Le paiement est versé directement à ${artisan}.`,
              ...einvoiceCopy(data),
            ],
            quote: null,
            cta: { label: due ? `Payer ${due}` : "Payer", url },
          };
        }
        case "relance_paiement": {
          const item = moneyItem(data);
          const due = amount(data, "montant");
          return {
            subject: `Rappel : ${item.label.charAt(0).toLowerCase()}${item.label.slice(1)} à régler`,
            preview: `${artisan} vous rappelle ${item.what}${due ? ` ${deMot(due)}` : ""} à régler.`,
            title: `${item.label} à régler`,
            paragraphs: [
              hello(ctx.firstName),
              `Voici un petit rappel pour ${item.what}${due ? ` ${deMot(due)}` : ""} de votre chantier ${quoted(titre)}. Vous pouvez le consulter et le payer en ligne, sans créer de compte.`,
              `Le paiement est versé directement à ${artisan}.`,
              "Si vous avez déjà réglé, merci de ne pas tenir compte de ce message.",
            ],
            quote: null,
            cta: { label: due ? `Payer ${due}` : "Payer", url },
          };
        }
        // Retenue de garantie (lot 114, ADR 0492) : réclamée par l'artisan un an après la
        // réception, puis réserve levée (la retenue redevient due).
        // TODO(legal) : délai de paiement de la retenue à sa libération, forme de la réserve.
        case "retenue": {
          const due = amount(data, "montant");
          const since = dateFull(text(data, "echeance"));
          return {
            subject: `${artisan} : retenue de garantie à régler`,
            preview: `La retenue de garantie${due ? ` (${due})` : ""} de votre chantier ${quoted(titre)} est libérable.`,
            title: "Retenue de garantie à régler",
            paragraphs: [
              hello(ctx.firstName),
              `Un an après la réception des travaux, la retenue de garantie${due ? ` (${due})` : ""} de votre chantier ${quoted(titre)} est libérable${since ? ` depuis le ${since}` : ""}.`,
              "Vous pouvez la payer en ligne, sans créer de compte : par carte ou par virement. Si une réserve n'est pas levée, signalez-la depuis le même lien : la retenue reste bloquée le temps de régler le problème.",
              `Le paiement est versé directement à ${artisan}.`,
            ],
            quote: null,
            cta: { label: due ? `Payer ${due}` : "Payer", url },
          };
        }
        case "reserve_levee":
          return {
            subject: `${artisan} a levé votre réserve`,
            preview: `La retenue de garantie de votre chantier ${quoted(titre)} est de nouveau à régler.`,
            title: "Réserve levée",
            paragraphs: [
              hello(ctx.firstName),
              `${artisan} indique avoir levé la réserve que vous aviez signalée sur votre chantier ${quoted(titre)}.`,
              "La retenue de garantie est de nouveau à régler. Vous pouvez la payer en ligne, sans créer de compte, ou signaler une nouvelle réserve depuis le même lien si le problème persiste.",
            ],
            quote: null,
            cta: { label: "Voir et payer", url },
          };
        case "recu": {
          const item = moneyItem(data);
          const paid = amount(data, "montant");
          const facture = text(data, "facture");
          const invoiceId = uuid(data, "invoice_id");
          // Retenue de garantie (lot 114) : réglée sans nouvelle facture (elle figure déjà sur
          // les situations et le solde).
          if (text(data, "tranche") === "retenue") {
            return {
              subject: paid ? `Paiement reçu : ${paid}` : "Paiement reçu",
              preview: `${item.label}${paid ? `, ${paid}` : ""} versés directement à ${artisan}.`,
              title: "Paiement reçu",
              paragraphs: [
                hello(ctx.firstName),
                `Merci : votre paiement${paid ? ` ${deMot(paid)}` : ""} pour ${item.what} de votre chantier ${quoted(titre)} est reçu. Il est versé directement à ${artisan}.`,
                "La retenue figure déjà sur les factures du chantier : aucune nouvelle facture n'est émise.",
              ],
              quote: null,
              cta: { label: "Voir le chantier", url },
            };
          }
          return {
            subject: paid ? `Paiement reçu : ${paid}` : "Paiement reçu",
            preview: `${item.label}${paid ? `, ${paid}` : ""} versés directement à ${artisan}.`,
            title: "Paiement reçu",
            paragraphs: [
              hello(ctx.firstName),
              `Merci : votre paiement${paid ? ` ${deMot(paid)}` : ""} pour ${item.what} de votre chantier ${quoted(titre)} est reçu. Il est versé directement à ${artisan}.`,
              facture
                ? `La facture acquittée ${facture} est disponible en ligne.`
                : "La facture acquittée est disponible en ligne.",
              ...einvoiceCopy(data),
            ],
            quote: null,
            cta: {
              label: "La facture acquittée",
              url:
                lien && /^[0-9a-f]{64}$/.test(lien) && invoiceId
                  ? link(`/devis/${lien}/factures/${invoiceId}/pdf`)
                  : url,
            },
          };
        }
        case "avenant_signe": {
          const amendment = amendmentName(data);
          return {
            subject: `Votre avenant signé avec ${artisan}`,
            preview: `${amendment.charAt(0).toUpperCase()}${amendment.slice(1)} est signé.`,
            title: "Votre avenant est signé",
            paragraphs: [
              hello(ctx.firstName),
              `Merci : ${amendment} pour ${quoted(titre)} est signé.`,
              ...signedAmendmentClientTexts(data, artisan),
              "Vous pouvez le relire et le télécharger à tout moment depuis le lien ci-dessous.",
            ],
            quote: null,
            cta: { label: "Voir l'avenant signé", url },
          };
        }
        default:
          return {
            subject: `Votre devis de ${artisan}`,
            preview: `${artisan} vous envoie son devis ${what}${montant ? `, ${montant} TTC` : ""}.`,
            title: "Votre devis est prêt",
            paragraphs: [
              hello(ctx.firstName),
              `${artisan} vous envoie son devis ${what}${montant ? `, d'un montant ${deMot(montant)} TTC` : ""}${day ? `, valable jusqu'au ${day}` : ""}.`,
              "Lisez-le en ligne et signez-le en quelques minutes, sans créer de compte. Vous pouvez aussi le refuser : l'artisan sera prévenu.",
            ],
            quote: text(data, "message"),
            cta: { label: "Voir et signer le devis", url },
          };
      }
    }
    // Devis expiré sans réponse (ADR 0183) : l'artisan est prévenu.
    case "devis_expire": {
      const client = text(data, "client") ?? "votre client";
      const day = dateDay(text(data, "date_fin"));
      return {
        subject: `Votre devis pour ${quoted(titre)} a expiré`,
        preview: `${client} n'a pas répondu avant la fin de validité du devis.`,
        title: "Devis expiré",
        paragraphs: [
          hello(ctx.firstName),
          `Votre devis pour ${quoted(titre)} n'est plus valable${day ? ` depuis le ${day}` : ""} : ${client} ne l'a ni signé ni refusé, et ne peut plus le signer.`,
          "Contactez-le par la messagerie MENAO : s'il est toujours intéressé, il peut vous demander une nouvelle version.",
        ],
        quote: null,
        cta: {
          label: "Voir le chantier",
          url: link(chantierId ? `/pro/chantiers/${chantierId}` : "/pro/chantiers"),
        },
      };
    }
    // Réponse de l'artisan à un avis (ADR 0183) : le client est prévenu.
    case "avis_reponse": {
      const reply = text(data, "reponse");
      return {
        subject: `${artisan} a répondu à votre avis`,
        preview: `Sa réponse est publiée sous votre avis, sur sa fiche MENAO.`,
        title: "Réponse à votre avis",
        paragraphs: [
          hello(ctx.firstName),
          `${artisan} a répondu à l'avis que vous avez laissé pour ${quoted(titre)}.`,
          "Sa réponse est publiée sous votre avis, sur sa fiche MENAO.",
        ],
        quote: reply,
        cta: myChantier("Voir mon chantier"),
      };
    }
    // Démarrage des travaux demain (ADR 0183) : rappel au client et à l'artisan.
    case "demarrage_rappel": {
      const forArtisan = text(data, "destinataire") === "artisan";
      const start = moment(text(data, "demarrage"));
      const client = text(data, "client");
      const adresse = text(data, "adresse");
      const when = start ? `demain, ${start.day} à ${start.time}` : "demain";
      return {
        subject: start
          ? `Démarrage des travaux demain à ${start.time}`
          : "Démarrage des travaux demain",
        preview: forArtisan
          ? `Démarrage ${when} pour ${quoted(titre)}.`
          : `${artisan} commence les travaux ${when}.`,
        title: "Les travaux commencent demain",
        paragraphs: forArtisan
          ? [
              hello(ctx.firstName),
              `Vous démarrez le chantier ${quoted(titre)}${client ? ` ${deMot(client)}` : ""} ${when}.`,
              ...(adresse ? [`Adresse : ${adresse}.`] : []),
            ]
          : [
              hello(ctx.firstName),
              `${artisan} commence les travaux ${deMot(quoted(titre))} ${when}.`,
              "Vous suivrez l'avancement du chantier, photos à l'appui, depuis votre espace.",
            ],
        quote: null,
        cta: forArtisan
          ? {
              label: "Voir le chantier",
              url: link(chantierId ? `/pro/chantiers/${chantierId}` : "/pro/chantiers"),
            }
          : myChantier("Voir mon chantier"),
      };
    }
    // Filleul validé (ADR 0183) : le parrain est prévenu. Rien sur l'abonnement : la notification
    // part aussi dans l'application (règle 10).
    case "filleul_valide": {
      const filleul = text(data, "filleul") ?? "Votre filleul";
      return {
        subject: `${filleul} a rejoint MENAO`,
        preview: "Votre parrainage a abouti : son dossier est validé.",
        title: "Votre filleul est validé",
        paragraphs: [
          hello(ctx.firstName),
          `Bonne nouvelle : ${filleul}, que vous avez parrainé, vient d'être validé par l'équipe MENAO.`,
          "Merci de faire grandir le réseau MENAO ! Retrouvez le suivi de vos parrainages dans Ma vitrine, onglet Partager.",
        ],
        quote: null,
        cta: { label: "Voir mes parrainages", url: link("/pro/partager?onglet=parrainage") },
      };
    }
    case "nouvelle_demande": {
      const client = text(data, "client") ?? "Un particulier";
      const ville = text(data, "ville");
      const deadline = moment(text(data, "expire_le"));
      const requestId = uuid(data, "request_id");
      return {
        subject: `Nouvelle demande de chantier${ville ? ` ${aLieu(ville)}` : ""}`,
        preview: `${client} vous a choisi pour ${quoted(titre)}.`,
        title: "Nouvelle demande de chantier",
        paragraphs: [
          hello(ctx.firstName),
          `${client} vous a choisi pour son projet ${quoted(titre)}${ville ? ` ${aLieu(ville)}` : ""}.`,
          ...(data.urgence === true ? ["Le client indique que les travaux sont urgents."] : []),
          deadline
            ? `Répondez avant le ${deadline.day} à ${deadline.time} : fixez un rendez-vous ou refusez la demande.`
            : "Fixez un rendez-vous ou refusez la demande depuis votre espace pro.",
        ],
        quote: null,
        cta: {
          label: "Voir la demande",
          url: link(requestId ? `/pro/demandes/${requestId}` : "/pro/demandes"),
        },
      };
    }
    case "rdv_fixe":
      return {
        subject: rdv ? `Rendez-vous fixé le ${rdv.day} à ${rdv.time}` : "Rendez-vous fixé",
        preview: `${artisan} vient voir votre projet ${quoted(titre)}.`,
        title: "Votre rendez-vous est fixé",
        paragraphs: [
          hello(ctx.firstName),
          rdv
            ? `${artisan} a fixé un rendez-vous pour votre projet ${quoted(titre)} : le ${rdv.day} à ${rdv.time}.`
            : `${artisan} a fixé un rendez-vous pour votre projet ${quoted(titre)}.`,
          "Ses coordonnées sont maintenant disponibles dans votre espace, si vous devez le joindre.",
        ],
        quote: null,
        cta: myChantier("Voir mon chantier"),
      };
    case "rdv_modifie":
      return {
        subject: rdv
          ? `Rendez-vous déplacé au ${rdv.day} à ${rdv.time}`
          : "Votre rendez-vous a été déplacé",
        preview: `${artisan} a modifié la date du rendez-vous.`,
        title: "Votre rendez-vous a été déplacé",
        paragraphs: [
          hello(ctx.firstName),
          rdv
            ? `${artisan} a déplacé le rendez-vous pour votre projet ${quoted(titre)} au ${rdv.day} à ${rdv.time}.`
            : `${artisan} a déplacé le rendez-vous pour votre projet ${quoted(titre)}.`,
        ],
        quote: null,
        cta: myChantier("Voir mon chantier"),
      };
    case "rdv_annule": {
      // Motif choisi dans l'agenda (F-333) : empêchement, météo, à la demande du client, autre.
      const motif = text(data, "motif");
      const why = motif ? VISIT_CANCEL_REASONS[motif] : undefined;
      const when = rdv ? `le rendez-vous du ${rdv.day} à ${rdv.time}` : "le rendez-vous prévu";
      return {
        subject: rdv ? `Rendez-vous du ${rdv.day} annulé` : "Votre rendez-vous a été annulé",
        preview: `${artisan} a annulé le rendez-vous.`,
        title: "Votre rendez-vous est annulé",
        paragraphs: [
          hello(ctx.firstName),
          motif === "client"
            ? `Comme vous le lui avez demandé, ${artisan} a annulé ${when} pour votre projet ${quoted(titre)}.`
            : `${artisan} a annulé ${when} pour votre projet ${quoted(titre)}${why ? `, ${why}` : ""}.`,
          ...(motif
            ? ["Vous pourrez convenir d'une nouvelle date avec lui depuis votre espace."]
            : []),
        ],
        quote: null,
        cta: myChantier("Voir mon chantier"),
      };
    }
    case "rdv_rappel": {
      const forArtisan = text(data, "destinataire") === "artisan";
      const client = text(data, "client");
      const adresse = text(data, "adresse");
      const when = rdv ? `demain, ${rdv.day} à ${rdv.time}` : "demain";
      // Lien de confirmation, sans connexion (F-333) : client seulement.
      const code = text(data, "confirmation");
      const confirm = !forArtisan && code && VISIT_CONFIRMATION_CODE.test(code) ? code : null;
      return {
        subject: rdv ? `Rappel : rendez-vous demain à ${rdv.time}` : "Rappel : rendez-vous demain",
        preview: `Rendez-vous ${when} pour ${quoted(titre)}.`,
        title: "Rendez-vous demain",
        paragraphs: forArtisan
          ? [
              hello(ctx.firstName),
              `Vous avez rendez-vous ${when}${client ? ` chez ${client}` : ""} pour ${quoted(titre)}.`,
              ...(adresse ? [`Adresse : ${adresse}.`] : []),
            ]
          : [
              hello(ctx.firstName),
              `${artisan} vient ${when} pour votre projet ${quoted(titre)}.`,
              ...(confirm
                ? [
                    "Un toucher suffit pour confirmer que vous serez là, ou pour prévenir que vous devez décaler.",
                  ]
                : []),
            ],
        quote: null,
        cta: forArtisan
          ? {
              label: "Voir le rendez-vous",
              url: link(chantierId ? `/pro/chantiers/${chantierId}` : "/pro/chantiers"),
            }
          : confirm
            ? { label: "Confirmer ou décaler", url: link(`/r/${confirm}`) }
            : myChantier("Voir mon chantier"),
      };
    }
    case "rdv_a_decaler": {
      // Le client ne pourra pas être là (F-333) : l'artisan propose d'autres créneaux.
      const client = text(data, "client") ?? "Votre client";
      return {
        subject: rdv ? `Visite du ${rdv.day} à décaler` : "Une visite est à décaler",
        preview: `${client} ne pourra pas être là : proposez-lui d'autres créneaux.`,
        title: "Visite à décaler",
        paragraphs: [
          hello(ctx.firstName),
          rdv
            ? `${client} ne pourra pas être là le ${rdv.day} à ${rdv.time} pour ${quoted(titre)}.`
            : `${client} ne pourra pas être là pour la visite de ${quoted(titre)}.`,
          "Proposez-lui d'autres créneaux depuis la conversation : il choisira d'un toucher.",
        ],
        quote: null,
        cta: {
          label: "Proposer d'autres créneaux",
          url: link(chantierId ? `/pro/messages/${chantierId}` : "/pro/messages"),
        },
      };
    }
    case "chantier_annule": {
      // Annulation par le client (F-12) : l'artisan est prévenu.
      if (text(data, "destinataire") === "artisan") {
        const client = text(data, "client") ?? "Le client";
        const raison = CLIENT_CANCEL_REASONS[text(data, "raison") ?? ""];
        return {
          subject: `${client} a annulé le chantier`,
          preview: `Le chantier ${quoted(titre)} est annulé.`,
          title: "Chantier annulé par le client",
          paragraphs: [
            hello(ctx.firstName),
            `${client} a annulé le chantier ${quoted(titre)} : le rendez-vous est annulé.`,
            ...(raison ? [`Motif : ${raison}.`] : []),
          ],
          quote: text(data, "message"),
          cta: {
            label: "Voir le chantier",
            url: link(chantierId ? `/pro/chantiers/${chantierId}` : "/pro/chantiers"),
          },
        };
      }
      // Plus aucun artisan ne suit le projet (lot 117, ADR 0501) : retour au choix des artisans.
      const reselect = data.nouvelle_selection === true ? uuid(data, "project_id") : null;
      return {
        subject: `${artisan} a annulé le rendez-vous`,
        preview: `Votre projet ${quoted(titre)} : vous pouvez choisir un autre artisan.`,
        title: "Rendez-vous annulé",
        paragraphs: [
          hello(ctx.firstName),
          `${artisan} a annulé le rendez-vous prévu pour votre projet ${quoted(titre)}.`,
          "Vous pouvez choisir un autre artisan depuis votre espace.",
        ],
        quote: text(data, "motif"),
        cta: reselect
          ? { label: "Choisir d'autres artisans", url: link(`/recherche/${reselect}/artisans`) }
          : { label: "Choisir un autre artisan", url: link("/mon-espace") },
      };
    }
    // Signalement « injoignable » de l'artisan (lot 117, ADR 0501) : le particulier est prévenu.
    case "artisan_injoignable": {
      const forProject = rawTitre ? `pour votre projet ${quoted(titre)}` : "pour votre projet";
      return {
        subject: `${artisan} n'arrive pas à vous joindre`,
        preview: "Répondez-lui dans la conversation ou rappelez-le.",
        title: "Un artisan essaie de vous joindre",
        paragraphs: [
          hello(ctx.firstName),
          `${artisan} a essayé de vous joindre plusieurs fois ${forProject}, sans réponse. Répondez-lui dans la conversation ou rappelez-le.`,
        ],
        quote: null,
        cta: myChantier("Répondre"),
      };
    }
    // Décision sur le signalement d'une demande (lot 117, ADR 0501), par l'équipe ou d'office
    // sans réponse sous 48 heures.
    case "signalement_decide": {
      const requestId = uuid(data, "request_id");
      const forRequest = rawTitre ? `pour ${quoted(titre)}` : "pour cette demande";
      const confirmed = data.confirme === true;
      const uncounted =
        "cette demande ne compte ni dans votre plafond du mois, ni dans votre objectif.";
      return {
        subject: confirmed ? "Demande signalée : elle ne compte pas" : "Signalement non retenu",
        preview: confirmed
          ? "Elle ne compte ni dans votre plafond du mois, ni dans votre objectif."
          : "La demande compte dans votre plafond du mois.",
        title: confirmed ? "Signalement retenu" : "Signalement non retenu",
        paragraphs: [
          hello(ctx.firstName),
          !confirmed
            ? `Votre signalement ${forRequest} n'est pas retenu : la demande compte.`
            : data.auto === true
              ? `Sans réponse de l'équipe sous 48 heures, votre signalement ${forRequest} est retenu d'office : ${uncounted}`
              : `Votre signalement ${forRequest} est retenu : ${uncounted}`,
        ],
        // Note de l'équipe, s'il y en a une.
        quote: text(data, "note"),
        cta: {
          label: "Voir la demande",
          url: link(requestId ? `/pro/demandes/${requestId}` : "/pro/demandes"),
        },
      };
    }
    // Nouvelle sélection proposée par l'équipe (lot 117, ADR 0501) : rien ne part sans le
    // particulier ; le lien ouvre la page d'envoi avec ces artisans (sendPagePath du site).
    case "nouvelle_selection": {
      const projectId = uuid(data, "project_id");
      const ids = (Array.isArray(data.artisan_ids) ? data.artisan_ids : [])
        .filter((id): id is string => typeof id === "string" && UUID.test(id))
        .slice(0, 3);
      const names = (Array.isArray(data.artisans) ? data.artisans : [])
        .filter((name): name is string => typeof name === "string" && name.trim() !== "")
        .map((name) => name.trim())
        .slice(0, 3);
      const forProject = rawTitre ? `pour ${quoted(titre)}` : "pour votre projet";
      const params = new URLSearchParams();
      for (const id of ids) params.append("artisan", id);
      return {
        subject: "De nouveaux artisans pour votre projet",
        preview: "Vérifiez et envoyez votre demande : rien ne part sans vous.",
        title: "De nouveaux artisans pour votre projet",
        paragraphs: [
          hello(ctx.firstName),
          names.length
            ? `L'équipe MENAO a choisi ${forProject} : ${names.join(", ")}. Vérifiez et envoyez votre demande : rien ne part sans vous.`
            : `L'équipe MENAO a choisi de nouveaux artisans ${forProject}. Vérifiez et envoyez votre demande : rien ne part sans vous.`,
        ],
        quote: null,
        cta: {
          label: "Voir la sélection",
          url: link(projectId ? `/recherche/${projectId}/envoyer?${params}` : "/mon-espace"),
        },
      };
    }
    case "demande_annulee": {
      const client = text(data, "client") ?? "Le client";
      const ville = text(data, "ville");
      const details = [text(data, "metier"), ville && aLieu(ville)].filter(Boolean).join(", ");
      const raison = CLIENT_CANCEL_REASONS[text(data, "raison") ?? ""];
      return {
        subject: `${client} a annulé sa demande`,
        preview: "Une demande de chantier a été annulée avant votre réponse.",
        title: "Demande annulée par le client",
        paragraphs: [
          hello(ctx.firstName),
          `${client} a annulé sa demande de chantier${details ? ` (${details})` : ""} : vous n'avez plus à y répondre.`,
          ...(raison ? [`Motif : ${raison}.`] : []),
        ],
        quote: text(data, "message"),
        cta: { label: "Voir mes demandes", url: link("/pro/demandes") },
      };
    }
    case "devis_recu": {
      const numero = text(data, "numero");
      const montant = amount(data, "montant_ttc");
      const quoteId = uuid(data, "quote_id");
      return {
        subject: "Nouveau devis disponible pour votre chantier !",
        preview: `${artisan} vous a envoyé son devis pour ${quoted(titre)}.`,
        title: "Nouveau devis disponible pour votre chantier !",
        paragraphs: [
          hello(ctx.firstName),
          `${artisan} vous a envoyé son devis${numero ? ` n° ${numero}` : ""} pour votre projet ${quoted(titre)}${montant ? `, d'un montant ${deMot(montant)} TTC` : ""}.`,
          "Consultez-le dans votre espace pour y répondre.",
        ],
        quote: null,
        cta: {
          label: "Voir le devis",
          url: link(quoteId ? `/mon-espace/devis/${quoteId}` : "/mon-espace"),
        },
      };
    }
    // Avenant au devis signé (ADR 0488) : proposé au particulier, signé ou refusé pour l'artisan.
    case "avenant_recu": {
      const what = amendmentName(data);
      const value = amendmentAmount(data);
      const days = amendmentDays(data);
      return {
        subject: `${artisan} vous propose un avenant`,
        preview: `${artisan} vous propose ${what} pour ${quoted(titre)}.`,
        title: "Un avenant à votre devis",
        paragraphs: [
          hello(ctx.firstName),
          `${artisan} vous propose ${what} pour votre projet ${quoted(titre)}${value ? `, pour ${value}` : ""}.`,
          `Les autres lignes du devis signé restent inchangées. ${days ? `Planning : ${days}. ` : ""}${amendmentPaymentText(data)}`,
          "Consultez-le dans votre espace pour le signer ou le refuser.",
        ],
        quote: null,
        cta: {
          label: "Voir l'avenant",
          url: link(chantierId ? `/mon-espace/chantiers/${chantierId}` : "/mon-espace"),
        },
      };
    }
    case "avenant_signe":
    case "avenant_refuse": {
      const client = text(data, "client") ?? "Le client";
      const what = amendmentName(data);
      const value = amendmentAmount(data);
      const amendmentId = uuid(data, "amendment_id");
      const signed = type === "avenant_signe";
      return {
        subject: signed ? `${client} a signé votre avenant` : `${client} a refusé votre avenant`,
        preview: `${what.charAt(0).toUpperCase()}${what.slice(1)} pour ${quoted(titre)} est ${signed ? "signé" : "refusé"}.`,
        title: signed ? "Avenant signé" : "Avenant refusé",
        paragraphs: [
          hello(ctx.firstName),
          `${client} a ${signed ? "signé" : "refusé"} ${what} pour ${quoted(titre)}${value ? `, pour ${value}` : ""}.`,
          signed
            ? amendmentPercent(data)
              ? `Les travaux de l'avenant peuvent commencer. Un acompte de ${amendmentPercent(data)}\u00a0% est demandé à votre client ; le reste s'ajoute au solde du chantier.`
              : "Les travaux de l'avenant peuvent commencer. Son montant s'ajoute au solde du chantier."
            : "Les travaux de l'avenant ne sont pas à faire. Le devis signé reste inchangé.",
          // Trop-perçu (lot 112 F2) : avoir émis par MENAO, remboursement à faire par l'artisan.
          ...(signed && amendmentCredit(data)
            ? [
                `Avec cet avenant, votre client a déjà payé plus que le nouveau total : l'avoir ${amendmentCredit(data)} a été émis. Remboursez-lui le trop-perçu depuis l'avenant, par carte ou en notant votre remboursement.`,
              ]
            : []),
        ],
        quote: null,
        cta: {
          label: "Voir l'avenant",
          url: link(
            chantierId && amendmentId
              ? `/pro/chantiers/${chantierId}/avenants/${amendmentId}`
              : chantierId
                ? `/pro/chantiers/${chantierId}`
                : "/pro/chantiers",
          ),
        },
      };
    }
    // Lot 113 (ADR 0491) : le client dit avoir fait un virement ; rien n'est marqué payé sans
    // l'artisan (montant absent de la copie au chef d'équipe).
    case "virement_annonce": {
      const client = text(data, "client") ?? "Votre client";
      const item = moneyItem(data);
      const due = amount(data, "montant");
      return {
        subject: `${client} dit avoir fait un virement`,
        preview: `${item.label}${due ? `, ${due}` : ""}. Vérifiez votre compte puis confirmez.`,
        title: "Virement annoncé",
        paragraphs: [
          hello(ctx.firstName),
          `${client} dit avoir fait un virement pour ${item.what}${due ? ` (${due})` : ""} de ${quoted(titre)}.`,
          "Vérifiez votre compte, puis confirmez dans Argent : « Je l'ai reçu » le note comme payé, « Pas encore » le remet à encaisser.",
          "Un virement annoncé n'est jamais compté comme payé : c'est vous qui confirmez.",
        ],
        quote: null,
        cta: { label: "Vérifier dans Argent", url: link("/pro/argent") },
      };
    }
    // Retenue de garantie (lot 114, ADR 0492) : échéance à l'artisan, 30 jours avant puis le jour J
    // (montant absent de la copie au chef d'équipe).
    case "retenue_echeance": {
      const client = text(data, "client");
      const whose = client ? deMot(client) : `de ${quoted(titre)}`;
      const due = amount(data, "montant");
      const day = dateMonthDay(text(data, "echeance"));
      const full = dateFull(text(data, "echeance"));
      const today = text(data, "moment") === "jour";
      return {
        subject: today
          ? `Retenue ${whose} libérable aujourd'hui`
          : due
            ? `${due} à récupérer dans 30\u00a0jours`
            : "Retenue de garantie à récupérer dans 30\u00a0jours",
        preview: today
          ? "Réclamez-la en une touche : il reçoit le lien pour payer."
          : `Retenue de garantie ${whose}, libérable ${day ? `le ${day}` : "dans 30\u00a0jours"}.`,
        title: today ? "Retenue de garantie libérable" : "Retenue de garantie bientôt libérable",
        paragraphs: [
          hello(ctx.firstName),
          `La retenue de garantie ${whose}${client ? ` sur ${quoted(titre)}` : ""}${due ? ` (${due})` : ""} est libérable ${today ? "aujourd'hui" : full ? `le ${full}` : "dans 30\u00a0jours"}, un an après la réception des travaux.`,
          today
            ? "Réclamez-la depuis Argent : votre client est prévenu et peut la payer directement sur votre compte."
            : "Le jour venu, réclamez-la depuis Argent : votre client est prévenu et peut la payer directement sur votre compte.",
        ],
        quote: null,
        cta: { label: "Voir dans Argent", url: link("/pro/argent") },
      };
    }
    case "retenue_reserve": {
      const client = text(data, "client") ?? "Votre client";
      return {
        subject: `${client} signale une réserve`,
        preview: `Sur ${quoted(titre)} : la retenue de garantie est bloquée.`,
        title: "Réserve signalée",
        paragraphs: [
          hello(ctx.firstName),
          `${client} signale une réserve sur ${quoted(titre)}. La retenue de garantie est bloquée et les relances sont arrêtées.`,
          "Une fois le problème réglé, marquez la réserve levée dans Argent : votre client est prévenu et la retenue redevient due.",
        ],
        quote: text(data, "reserve"),
        cta: { label: "Voir la réserve", url: link("/pro/argent") },
      };
    }
    case "retenue_reserve_levee":
      return {
        subject: `${artisan} a levé votre réserve`,
        preview: `La retenue de garantie de votre chantier ${quoted(titre)} est de nouveau à régler.`,
        title: "Réserve levée",
        paragraphs: [
          hello(ctx.firstName),
          `${artisan} indique avoir levé la réserve que vous aviez signalée sur votre chantier ${quoted(titre)}.`,
          `La retenue de garantie est de nouveau à régler. Le paiement est versé directement à ${artisan}.`,
        ],
        quote: null,
        cta: myChantier("Voir mon chantier"),
      };
    // Lot 115 C (ADR 0495) : ticket envoyé par un ouvrier ou un chef d'équipe, au patron seul. Ce
    // qui a été lu (fournisseur, montant) et le chantier indiqué ; la pièce attend dans « À vérifier ».
    case "ticket_envoye": {
      const sender = text(data, "prenom");
      const where = rawTitre ? `pour ${shortTitle(rawTitre)}` : null;
      const read = [text(data, "fournisseur"), amount(data, "montant"), where]
        .filter(Boolean)
        .join(", ");
      const summary = read ? `${read.charAt(0).toUpperCase()}${read.slice(1)}. ` : "";
      const subject = sender ? `${sender} a envoyé un ticket` : "Un ticket a été envoyé";
      return {
        subject,
        preview: `${summary}À vérifier.`,
        title: subject,
        paragraphs: [hello(ctx.firstName), `${summary}À vérifier dans Dépenses.`],
        quote: null,
        cta: { label: "Voir les dépenses", url: link("/pro/depenses") },
      };
    }
    // Lot 115 C (ADR 0497) : factures arrivées sur l'adresse e-mail de l'entreprise, au patron
    // seul. Une notification par message : nombre de pièces gardées et fournisseurs lus.
    case "factures_email_recues": {
      const n = Math.max(1, count(data, "nombre"));
      const names = Array.isArray(data.fournisseurs)
        ? data.fournisseurs.filter((name): name is string => typeof name === "string" && !!name)
        : [];
      const shown = names.slice(0, 3);
      const others = names.length - shown.length;
      const list =
        others > 0
          ? `${shown.join(", ")} et ${others} autre${others > 1 ? "s" : ""}`
          : shown.length > 1
            ? `${shown.slice(0, -1).join(", ")} et ${shown.at(-1)}`
            : (shown[0] ?? "");
      const read = list ? `${list} ${names.length > 1 ? "sont lues" : "est lue"}. ` : "";
      const subject = n > 1 ? `${n} factures reçues par e-mail` : "1 facture reçue par e-mail";
      return {
        subject,
        preview: `${read}À vérifier dans Dépenses.`,
        title: subject,
        paragraphs: [hello(ctx.firstName), `${read}À vérifier dans Dépenses.`],
        quote: null,
        cta: { label: "Voir les dépenses", url: link("/pro/depenses") },
      };
    }
    // Lot 119 (ADR 0503) : factures électroniques des fournisseurs, au patron seul, montants
    // verrouillés (ceux du fournisseur). Rien n'est compté avant sa validation.
    case "factures_electroniques_recues": {
      const n = Math.max(1, count(data, "nombre"));
      const names = Array.isArray(data.fournisseurs)
        ? [
            ...new Set(
              data.fournisseurs.filter(
                (name): name is string => typeof name === "string" && !!name,
              ),
            ),
          ]
        : [];
      const total = n === 1 ? amount(data, "montant") : null;
      const subject =
        n > 1
          ? `${n} factures électroniques reçues`
          : names[0]
            ? `Facture électronique de ${names[0]}`
            : "1 facture électronique reçue";
      const detail = total ? `${total} TTC. ` : "";
      return {
        subject,
        preview: `${detail}À vérifier dans Dépenses.`,
        title: subject,
        paragraphs: [hello(ctx.firstName), `${detail}À vérifier dans Dépenses.`],
        quote: null,
        cta: { label: "Voir les dépenses", url: link("/pro/depenses") },
      };
    }
    // Pièces d'un message refusées (ADR 0497) : l'explication, au patron seul, jamais à
    // l'expéditeur. Rien du message n'est repris, seulement des compteurs.
    case "factures_email_refusees": {
      const pieces = (n: number) => `${n} pièce${n > 1 ? "s" : ""}`;
      const tooMany = count(data, "trop_nombreuses");
      const tooHeavy = count(data, "trop_lourdes");
      const wrongType = count(data, "type_refuse");
      const full = count(data, "boite_pleine");
      const reasons = [
        tooMany > 0 ? `${pieces(tooMany)} en trop : 20 pièces au plus par message.` : null,
        tooHeavy > 0 ? `${pieces(tooHeavy)} de plus de 10 Mo.` : null,
        wrongType > 0
          ? `${pieces(wrongType)} qui ne ${wrongType > 1 ? "sont" : "est"} ni un PDF ni une image (JPEG ou PNG).`
          : null,
        full > 0
          ? `${pieces(full)} refusée${full > 1 ? "s" : ""} : votre liste « À vérifier » est pleine (300 pièces en attente).`
          : null,
        data.trop_de_messages === true
          ? "Trop de messages reçus en une heure : un message n'a pas été lu."
          : null,
      ].filter((reason): reason is string => reason !== null);
      const subject = "Des pièces reçues par e-mail n'ont pas été gardées";
      return {
        subject,
        preview: reasons[0] ?? "À vérifier dans Dépenses.",
        title: subject,
        paragraphs: [
          hello(ctx.firstName),
          "Un message reçu sur votre adresse de factures contenait des pièces que MENAO n'a pas pu garder :",
          ...reasons,
          "Renvoyez-les en plusieurs messages, ou déposez-les dans Dépenses.",
        ],
        quote: null,
        cta: { label: "Voir les dépenses", url: link("/pro/depenses") },
      };
    }
    // Lot 118 (ADR 0502) : remboursement fait dans Stripe, avoir créé tout seul.
    case "avoir_remboursement": {
      const refunded = amount(data, "montant");
      const facture = text(data, "facture");
      const avoir = text(data, "avoir");
      return {
        subject: refunded
          ? `Avoir créé : remboursement de ${refunded}`
          : "Avoir créé après un remboursement",
        preview: "Un remboursement fait dans Stripe a maintenant son avoir. Rien d'autre à faire.",
        title: "Avoir créé",
        paragraphs: [
          hello(ctx.firstName),
          `Vous avez remboursé ${refunded ?? "une somme"} dans Stripe${titre ? ` pour ${quoted(titre)}` : ""}. MENAO a créé l'avoir${avoir ? ` ${avoir}` : ""}${facture ? ` sur la facture ${facture}` : ""}.`,
          "Il apparaît dans vos factures et dans l'export pour votre comptable. Rien d'autre à faire.",
        ],
        quote: null,
        cta: { label: "Voir mes factures", url: link("/pro/factures") },
      };
    }
    // Lot 113 (ADR 0491) : situation payée par carte depuis le lien, sur le compte Stripe.
    case "situation_payee": {
      const client = text(data, "client") ?? "Votre client";
      const item = moneyItem({ ...data, tranche: "situation" });
      const paid = amount(data, "montant");
      const facture = text(data, "facture");
      return {
        subject: paid ? `${client} a payé ${paid}` : `${client} a payé ${item.what}`,
        preview: `${item.label}, par carte. L'argent arrive sur votre compte Stripe.`,
        title: "Situation payée",
        paragraphs: [
          hello(ctx.firstName),
          `${client} a payé ${item.what}${facture ? ` (${facture})` : ""} pour ${quoted(titre)}, directement sur votre compte Stripe.`,
          "La facture est marquée payée dans le dossier du chantier.",
        ],
        quote: null,
        cta: {
          label: "Voir le chantier",
          url: link(chantierId ? `/pro/chantiers/${chantierId}` : "/pro/chantiers"),
        },
      };
    }
    case "acompte_avenant_paye": {
      // F-297 (ADR 0490) : acompte d'un avenant reçu, sans montant (copié au chef d'équipe).
      const client = text(data, "client") ?? "Votre client";
      const n = integer(data, "avenant");
      const what = `l'acompte de l'avenant${n ? ` n°\u00a0${n}` : ""}`;
      const facture = text(data, "facture");
      const noted = text(data, "moyen") !== null;
      const amendmentId = uuid(data, "amendment_id");
      return {
        subject: `Acompte de l'avenant${n ? ` n°\u00a0${n}` : ""} reçu`,
        preview: noted
          ? `Règlement de ${what} noté pour ${quoted(titre)}.`
          : `${client} a payé ${what} pour ${quoted(titre)}.`,
        title: `Acompte de l'avenant${n ? ` n°\u00a0${n}` : ""} reçu`,
        paragraphs: [
          hello(ctx.firstName),
          noted
            ? `Le règlement de ${what} pour ${quoted(titre)} est noté.`
            : `${client} a payé ${what} pour ${quoted(titre)}, directement sur votre compte Stripe.`,
          facture
            ? `La facture d'acompte ${facture} est disponible dans le dossier du chantier ; le reste de l'avenant s'ajoute au solde.`
            : "La facture d'acompte est disponible dans le dossier du chantier ; le reste de l'avenant s'ajoute au solde.",
        ],
        quote: null,
        cta: {
          label: "Voir l'avenant",
          url: link(
            chantierId && amendmentId
              ? `/pro/chantiers/${chantierId}/avenants/${amendmentId}`
              : chantierId
                ? `/pro/chantiers/${chantierId}`
                : "/pro/chantiers",
          ),
        },
      };
    }
    case "brouillon_devis_pret": {
      // Brouillon préparé par MENAO dès l'acceptation (ADR 0433) : rien n'est envoyé au client.
      const client = text(data, "client");
      const lignes = integer(data, "lignes") ?? 0;
      const aChiffrer = integer(data, "a_chiffrer") ?? 0;
      const total = amount(data, "total_ht_centimes");
      const demandeId = uuid(data, "demande_id");
      const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
      const details = [
        lignes > 0 ? plural(lignes, "ligne") : null,
        total ? `${total} HT` : null,
        aChiffrer > 0 ? `${plural(aChiffrer, "ligne")} à chiffrer` : null,
      ].filter((d): d is string => d !== null);
      return {
        subject: "Votre devis est prêt à relire",
        preview: [client ? `${titre}, ${client}` : titre, ...details].join(" · "),
        title: "Votre devis est prêt à relire",
        paragraphs: [
          hello(ctx.firstName),
          `MENAO a préparé le brouillon de votre devis pour ${quoted(titre)}${client ? ` (${client})` : ""}, d'après la demande et vos prix.`,
          ...(details.length ? [`${details.join(" · ")}.`] : []),
          aChiffrer > 0
            ? "Les lignes à chiffrer sont à 0 € : indiquez votre prix ou retirez-les avant l'envoi."
            : "Relisez chaque ligne pendant ou après la visite.",
          `Rien n'est envoyé${client ? ` à ${client}` : " au client"} : vous relisez, ajustez, puis envoyez.`,
        ],
        quote: null,
        cta: {
          label: "Relire le brouillon",
          url: link(
            chantierId
              ? `/pro/chantiers/${chantierId}`
              : demandeId
                ? `/pro/demandes/${demandeId}`
                : "/pro/demandes",
          ),
        },
      };
    }
    case "devis_refuse": {
      const client = text(data, "client") ?? "Le client";
      const numero = text(data, "numero");
      const motif = REFUSAL_REASONS[text(data, "motif") ?? ""];
      return {
        subject: `${client} a refusé votre devis`,
        preview: `Votre devis pour ${quoted(titre)} a été refusé.`,
        title: "Devis refusé",
        paragraphs: [
          hello(ctx.firstName),
          `${client} a refusé votre devis${numero ? ` n° ${numero}` : ""} pour ${quoted(titre)}.`,
          ...(motif ? [`Motif indiqué : ${motif}.`] : []),
        ],
        quote: text(data, "message"),
        cta: {
          label: "Voir le chantier",
          url: link(chantierId ? `/pro/chantiers/${chantierId}` : "/pro/chantiers"),
        },
      };
    }
    case "devis_modification": {
      const client = text(data, "client") ?? "Le client";
      const numero = text(data, "numero");
      return {
        subject: `${client} demande une modification de votre devis`,
        preview: `Modification demandée pour ${quoted(titre)}.`,
        title: "Modification du devis demandée",
        paragraphs: [
          hello(ctx.firstName),
          `${client} souhaite une modification de votre devis${numero ? ` n° ${numero}` : ""} pour ${quoted(titre)} :`,
          "Une nouvelle version reprenant vos lignes vous attend : modifiez-la, puis envoyez-la.",
        ],
        quote: text(data, "message"),
        cta: {
          label: "Modifier le devis",
          url: link(chantierId ? `/pro/chantiers/${chantierId}/devis` : "/pro/devis"),
        },
      };
    }
    case "devis_signe": {
      const client = text(data, "client") ?? "Le client";
      const numero = text(data, "numero");
      const montant = amount(data, "montant_ttc");
      // Devis sans acompte (F-146) : la date se fixe dès la signature.
      const sansAcompte = data.sans_acompte === true;
      return {
        subject: `${client} a signé votre devis`,
        preview: `Votre devis pour ${quoted(titre)} est signé.`,
        title: "Devis signé",
        paragraphs: [
          hello(ctx.firstName),
          `${client} a signé votre devis${numero ? ` n° ${numero}` : ""} pour ${quoted(titre)}${montant ? `, d'un montant ${deMot(montant)} TTC` : ""}.`,
          ...(sansAcompte
            ? [
                "Votre devis ne prévoit pas d'acompte : confirmez dès maintenant la date et l'heure de démarrage des travaux, votre client en sera informé.",
              ]
            : []),
          "Le devis signé est disponible depuis le chantier, dans votre espace pro.",
        ],
        quote: null,
        cta: {
          label: sansAcompte ? "Confirmer la date de démarrage" : "Voir le chantier",
          url: link(chantierId ? `/pro/chantiers/${chantierId}` : "/pro/chantiers"),
        },
      };
    }
    case "badge_debloque": {
      // F-24 : notification push seulement (jamais d'e-mail), maquette « Nouveau badge débloqué ».
      const badge = text(data, "badge");
      return {
        subject: "Nouveau badge débloqué !",
        preview: badge
          ? `Votre travail de qualité est récompensé : vous avez débloqué le badge ${quoted(badge)}.`
          : "Votre travail de qualité est récompensé : vous avez débloqué un nouveau badge MENAO.",
        title: "Nouveau badge MENAO débloqué !",
        paragraphs: [
          hello(ctx.firstName),
          badge
            ? `Félicitations : vous avez débloqué le badge ${quoted(badge)}.`
            : "Félicitations : vous avez débloqué un nouveau badge MENAO.",
          "Retrouvez votre collection de badges et vos prochains objectifs dans « Mon niveau ».",
        ],
        quote: null,
        cta: { label: "Voir mes badges", url: link("/pro/grade") },
      };
    }
    case "planning_relance": {
      // Charte qualité : « un rappel chaque semaine pour mettre ton planning à jour » (ADR 0107),
      // envoyé seulement si le planning n'a ni changé ni été confirmé depuis 7 jours.
      const jours = integer(data, "jours");
      const since =
        jours === null
          ? "Vous n'avez pas encore confirmé votre planning sur MENAO."
          : `Votre planning n'a pas été mis à jour depuis ${jours}\u00a0jours.`;
      return {
        subject: "Votre planning est-il à jour ?",
        preview: since,
        title: "Votre planning est-il à jour ?",
        paragraphs: [
          hello(ctx.firstName),
          since,
          `Vérifiez vos horaires, vos absences et votre date de disponibilité : MENAO vous envoie en priorité les demandes qui tombent quand vous êtes libre. Sans changement, un appui sur ${quoted("Mon planning est à jour")} suffit.`,
          "Un planning tenu à jour compte dans votre score MENAO, qui détermine votre place quand un client cherche un artisan.",
        ],
        quote: null,
        cta: { label: "Mettre à jour mon planning", url: link("/pro/agenda/disponibilites") },
      };
    }
    case "inscription_relance": {
      // Inscription artisan abandonnée (ADR 0112) : trois relances au plus (J+1, J+3, J+7), vers
      // « Faire vérifier mon entreprise ». Le texte suit l'état du dossier.
      const etape = integer(data, "etape") ?? 1;
      // Dossier envoyé, attestations encore attendues (ADR 0376) : quatre rappels au plus.
      if (text(data, "phase") === "attestations") {
        const names: Record<string, string> = {
          decennale: "votre attestation d'assurance décennale",
          rc_pro: "votre attestation de responsabilité civile professionnelle",
          urssaf: "votre attestation de vigilance URSSAF ou MSA",
        };
        const missing = (Array.isArray(data.manque) ? data.manque : [])
          .map((type) => (typeof type === "string" ? names[type] : undefined))
          .filter((name): name is string => typeof name === "string");
        const what = missing.length > 0 ? listing(missing) : "vos attestations";
        const last = etape >= 4;
        return {
          subject: last
            ? "Dernier rappel : votre fiche MENAO n'est pas encore en ligne"
            : "Il manque vos attestations pour mettre votre fiche en ligne",
          preview: "Déposez-les en photo : votre fiche est en ligne dès leur validation.",
          title: "Votre fiche attend vos attestations",
          paragraphs: [
            hello(ctx.firstName),
            `Votre dossier est bien reçu. Pour que les particuliers de votre zone voient votre fiche, il nous manque encore ${what}.`,
            "Une photo suffit. Si vous ne les avez pas sous la main, MENAO prépare le message à envoyer à votre assureur.",
            ...(last ? ["C'est notre dernier rappel. Votre inscription reste accessible."] : []),
          ],
          quote: null,
          cta: { label: "Déposer mes attestations", url: link("/pro/onboarding/attestations") },
        };
      }
      const cta = { label: "Reprendre mon inscription", url: link("/pro/onboarding") };
      // Étapes manquantes jointes depuis l'ADR 0219.
      const remaining = missingSteps(data);
      const remainingLine = remaining.length > 0 ? `Il vous reste : ${listing(remaining)}.` : null;
      if (data.complement === true) {
        return {
          subject: "Votre dossier MENAO attend vos compléments",
          preview: "Ajoutez les éléments demandés pour que l'équipe vérifie votre entreprise.",
          title: "Votre dossier attend vos compléments",
          paragraphs: [
            hello(ctx.firstName),
            "L'équipe MENAO vous a demandé des compléments pour vérifier votre entreprise. Le détail est indiqué dans votre dossier.",
            "Ajoutez-les, puis renvoyez votre dossier : nous le vérifions dès sa réception.",
          ],
          quote: null,
          cta: { label: "Compléter mon dossier", url: link("/pro/onboarding") },
        };
      }
      if (data.pret === true) {
        return {
          subject: "Votre dossier MENAO est prêt : envoyez-le",
          preview: "Tout est prêt : il ne reste qu'à envoyer votre dossier à l'équipe MENAO.",
          title: "Il ne reste qu'à envoyer votre dossier",
          paragraphs: [
            hello(ctx.firstName),
            "Votre dossier est complet. Il ne reste qu'à l'envoyer à l'équipe MENAO pour qu'elle vérifie votre entreprise.",
            "Une fois votre entreprise vérifiée, votre profil peut apparaître auprès des clients de votre secteur.",
          ],
          quote: null,
          cta: { label: "Envoyer mon dossier", url: link("/pro/onboarding") },
        };
      }
      if (etape >= 3) {
        return {
          subject: "Dernier rappel : votre profil MENAO attend sa vérification",
          preview: "Les clients ne voient que les artisans vérifiés.",
          title: "Votre profil attend sa vérification",
          paragraphs: [
            hello(ctx.firstName),
            "Votre profil MENAO est créé, mais votre entreprise n'est pas encore vérifiée : les clients de votre secteur ne le voient pas.",
            remainingLine ??
              "Ajoutez vos documents et signez la charte qualité : tout est enregistré au fur et à mesure, vous reprenez là où vous en étiez.",
            "C'est notre dernier rappel. Votre inscription reste accessible depuis votre espace pro.",
          ],
          quote: null,
          cta,
        };
      }
      if (etape === 2) {
        return {
          subject: "Vos documents en photo, depuis votre téléphone",
          preview: "Kbis, assurances, pièce d'identité : une photo suffit.",
          title: "Vos documents en photo",
          paragraphs: [
            hello(ctx.firstName),
            "Pour faire vérifier votre entreprise, une photo de chaque document suffit : attestations d'assurance décennale et de responsabilité civile, attestation URSSAF, pièce d'identité. Votre entreprise est vérifiée au registre : le Kbis n'est demandé que si cette vérification échoue.",
            "Prenez-les depuis votre téléphone, un document à la fois. Vous pouvez vous arrêter et reprendre plus tard.",
            ...(remainingLine ? [remainingLine] : []),
          ],
          quote: null,
          cta,
        };
      }
      return {
        subject: "Votre inscription MENAO n'est pas terminée",
        preview: "Votre profil est créé : faites vérifier votre entreprise.",
        title: "Votre inscription n'est pas terminée",
        paragraphs: [
          hello(ctx.firstName),
          "Votre profil MENAO est créé. Il reste à faire vérifier votre entreprise : vos documents en photo et la charte qualité, en quelques minutes.",
          ...(remainingLine ? [remainingLine] : []),
          "Tout est enregistré au fur et à mesure : vous reprenez là où vous en étiez.",
        ],
        quote: null,
        cta,
      };
    }
    case "activation_relance": {
      // Dossier validé, profil pas encore visible (ADR 0219) : paiements et/ou formule, trois
      // relances au plus. E-mail seulement : la formule se choisit sur le web (règle 10).
      const etape = integer(data, "etape") ?? 1;
      const steps = Array.isArray(data.manque) ? data.manque : [];
      const needsPayments = steps.includes("paiements");
      const needsPlan = steps.includes("formule");
      const todo = [
        needsPayments && "activer vos paiements (votre compte Stripe, à votre nom)",
        needsPlan && "choisir votre formule, avec 2 mois d'essai gratuits",
      ].filter((step): step is string => typeof step === "string");
      const cta = {
        label: needsPayments ? "Activer mes paiements" : "Choisir ma formule",
        url: link(needsPayments ? "/pro/onboarding/paiements" : "/pro/onboarding/formule"),
      };
      const what =
        todo.length > 0 ? `il vous reste à ${todo.join(" et à ")}` : "il vous reste une étape";
      if (etape >= 3) {
        return {
          subject: "Dernier rappel : votre profil MENAO n'est pas encore visible",
          preview:
            "Votre entreprise est vérifiée : terminez votre inscription pour recevoir des demandes.",
          title: "Votre profil n'est pas encore visible",
          paragraphs: [
            hello(ctx.firstName),
            `Votre entreprise est vérifiée, mais les particuliers de votre zone ne voient pas encore votre profil : ${what}.`,
            "C'est notre dernier rappel. Votre inscription reste accessible depuis votre espace pro.",
          ],
          quote: null,
          cta,
        };
      }
      return {
        subject:
          etape === 2
            ? "Plus qu'une étape pour recevoir vos premières demandes"
            : "Votre entreprise est vérifiée : terminez votre inscription",
        preview: "Votre profil apparaîtra auprès des particuliers de votre zone.",
        title: etape === 2 ? "Plus qu'une étape" : "Votre entreprise est vérifiée",
        paragraphs: [
          hello(ctx.firstName),
          `Votre dossier est validé. Pour apparaître dans les recherches des particuliers de votre zone, ${what}.`,
          "Vos clients vous paient directement sur votre compte : MENAO ne prend aucune commission sur vos chantiers.",
        ],
        quote: null,
        cta,
      };
    }
    case "finalisation_relance": {
      // Compte créé avec Google ou Apple, jamais finalisé (ADR 0219) : deux relances au plus.
      const etape = integer(data, "etape") ?? 1;
      return {
        subject:
          etape >= 2
            ? "Dernier rappel : votre compte MENAO n'est pas terminé"
            : "Votre compte MENAO n'est pas terminé",
        preview: "Quelques informations suffisent pour terminer la création de votre compte.",
        title: "Terminez la création de votre compte",
        paragraphs: [
          hello(ctx.firstName),
          "Vous avez commencé à créer votre compte MENAO, mais il n'est pas encore terminé.",
          "Quelques informations suffisent : vous reprenez en un instant, avec le même compte Google ou Apple.",
          ...(etape >= 2 ? ["C'est notre dernier rappel."] : []),
        ],
        quote: null,
        cta: { label: "Terminer mon compte", url: link("/finaliser-compte") },
      };
    }
    case "creneaux_proposes": {
      // L'artisan accepte la demande et propose 1 à 3 créneaux (ADR 0222), avec un mot s'il le veut (F-483) : le client choisit.
      const who = text(data, "artisan") ?? "L'artisan";
      const slots = (Array.isArray(data.creneaux) ? data.creneaux : [])
        .map((value) => moment(typeof value === "string" ? value : null))
        .filter((slot): slot is { day: string; time: string } => slot !== null)
        .map((slot) => `le ${slot.day} à ${slot.time}`);
      return {
        subject: `${who} vous propose ${slots.length > 1 ? `${slots.length} créneaux` : "un rendez-vous"}`,
        preview: "Choisissez le créneau qui vous convient : le rendez-vous est fixé aussitôt.",
        title: "Choisissez votre rendez-vous",
        paragraphs: [
          hello(ctx.firstName),
          `${who} accepte votre demande et vous propose de venir voir votre projet${slots.length ? ` : ${slots.join(", ")}` : ""}.`,
          "Choisissez le créneau qui vous convient dans votre espace : le rendez-vous est fixé aussitôt, et ses coordonnées vous sont communiquées.",
        ],
        quote: text(data, "message"),
        cta: { label: "Choisir mon créneau", url: link("/mon-espace") },
      };
    }
    case "creneau_choisi": {
      // Le client a choisi l'un des créneaux proposés (ADR 0222) : rendez-vous fixé.
      const rdv = moment(text(data, "rendez_vous"));
      const chantierId = uuid(data, "chantier_id");
      return {
        subject: rdv ? `Rendez-vous fixé le ${rdv.day} à ${rdv.time}` : "Rendez-vous fixé",
        preview: "Votre client a choisi l'un des créneaux que vous lui avez proposés.",
        title: "Votre client a choisi son créneau",
        paragraphs: [
          hello(ctx.firstName),
          rdv
            ? `Votre client a choisi le ${rdv.day} à ${rdv.time} parmi les créneaux que vous lui avez proposés : le rendez-vous est inscrit dans votre agenda.`
            : "Votre client a choisi l'un des créneaux que vous lui avez proposés : le rendez-vous est inscrit dans votre agenda.",
          "Ses coordonnées et l'adresse du chantier sont maintenant disponibles.",
        ],
        quote: null,
        cta: {
          label: "Voir le chantier",
          url: link(chantierId ? `/pro/chantiers/${chantierId}` : "/pro/chantiers"),
        },
      };
    }
    case "rdv_commercial": {
      // Rendez-vous pris par Manon, la secrétaire vocale (ADR 0226), pour le commercial du secteur.
      // Les coordonnées de l'artisan sont sur l'Accueil, jamais dans l'e-mail.
      const rdv = moment(text(data, "rendez_vous"));
      const visit = text(data, "type") === "visite";
      const who = [text(data, "prenom"), text(data, "metier"), text(data, "commune")]
        .filter(Boolean)
        .join(", ");
      const reason = text(data, "motif");
      return {
        subject: rdv
          ? `Nouveau rendez-vous le ${rdv.day} à ${rdv.time}`
          : "Nouveau rendez-vous pris par Manon",
        preview:
          "Manon, la secrétaire vocale de MENAO, vous a réservé un rendez-vous avec un artisan.",
        title: visit ? "Une visite à faire" : "Un appel à passer",
        paragraphs: [
          hello(ctx.firstName),
          `Manon vous a réservé ${visit ? "une visite" : "un rendez-vous téléphonique"}${rdv ? ` le ${rdv.day} à ${rdv.time}` : ""}${who ? ` avec ${who}` : ""}.`,
          visit
            ? "L'adresse et le numéro de l'artisan sont sur votre Accueil."
            : "Appelez l'artisan à l'heure prévue : son numéro est sur votre Accueil.",
        ],
        quote: reason,
        cta: { label: "Ouvrir mon accueil", url: link("/commercial/journee") },
      };
    }
    case "secretaire_message": {
      // Ni prénom ni « secrétaire » : l'artisan a choisi son assistant, que l'envoi ne connaît pas
      // (F-459, ADR 0623).
      // Secrétaire dédiée (ADR 0232) : le numéro du client est dans l'espace de l'artisan, jamais
      // dans l'e-mail. F-423 (ADR 0591) : la notification ouvre la fiche de l'appel.
      const rdv = moment(text(data, "rendez_vous"));
      const type = text(data, "type");
      const who = [text(data, "prenom"), text(data, "commune")].filter(Boolean).join(", ");
      const urgent = data.urgent === true;
      const call = text(data, "appel_id");
      const url = link(call ? `/pro/secretaire/appels/${call}` : "/pro/secretaire");
      if (type === "ligne") {
        // Ligne toujours renvoyée alors que la formule ne comprend plus la secrétaire.
        const code = text(data, "code") ?? "##002#";
        return {
          subject: "Un client n'a pas pu vous joindre : votre ligne est encore renvoyée",
          preview: "Votre ligne renvoie encore vos appels vers MENAO.",
          title: "Votre ligne est encore renvoyée",
          paragraphs: [
            hello(ctx.firstName),
            "Un client vient d'appeler. Votre ligne renvoie encore vos appels vers MENAO, mais votre formule ne comprend plus la réponse au téléphone : personne n'a pu lui répondre.",
            `Pour reprendre vos appels, composez ${code} depuis le téléphone de cette ligne, puis appelez.`,
          ],
          quote: null,
          cta: { label: "Voir l'appel", url },
        };
      }
      if (type === "manque") {
        return {
          subject: "Un appel à rappeler",
          preview: "Quelqu'un a cherché à vous joindre.",
          title: "Appel à rappeler",
          paragraphs: [
            hello(ctx.firstName),
            text(data, "raison") === "pause"
              ? "Quelqu'un vous a appelé pendant la pause de votre réponse au téléphone."
              : "Quelqu'un vous a appelé et a raccroché sans laisser de message.",
            "Son numéro est dans votre espace.",
          ],
          quote: null,
          cta: { label: "Voir l'appel", url },
        };
      }
      if (type === "deplace" || type === "annule") {
        // F-425 (ADR 0593) : le client a changé lui-même son rendez-vous en rappelant.
        const moved = type === "deplace";
        const when = rdv ? `${rdv.day} à ${rdv.time}` : null;
        return {
          subject: moved
            ? `Rendez-vous déplacé${when ? ` au ${when}` : ""}${who ? ` avec ${who}` : ""}`
            : `Rendez-vous annulé${when ? ` : ${when}` : ""}${who ? ` avec ${who}` : ""}`,
          preview: "Votre agenda est à jour.",
          title: moved ? "Rendez-vous déplacé" : "Rendez-vous annulé",
          paragraphs: [
            hello(ctx.firstName),
            moved
              ? `Le client a rappelé pour déplacer son rendez-vous${when ? ` au ${when}` : ""}. Votre agenda est à jour.`
              : `Le client a rappelé pour annuler son rendez-vous${when ? ` du ${when}` : ""}. Le créneau est de nouveau libre dans votre agenda.`,
          ],
          quote: null,
          cta: { label: "Voir l'appel", url },
        };
      }
      const isRdv = type === "rendez_vous";
      return {
        subject: isRdv
          ? rdv
            ? `Rendez-vous pris le ${rdv.day} à ${rdv.time}${who ? ` avec ${who}` : ""}`
            : "Rendez-vous pris au téléphone"
          : `${urgent ? "Urgent : " : ""}nouveau message${who ? ` ${deMot(who)}` : ""}`,
        preview: "Un client a appelé : MENAO a répondu pour vous.",
        title: isRdv ? "Nouveau rendez-vous" : urgent ? "Message urgent" : "Nouveau message",
        paragraphs: [
          hello(ctx.firstName),
          isRdv
            ? `Un client a appelé et pris un rendez-vous${rdv ? ` le ${rdv.day} à ${rdv.time}` : ""}${who ? ` (${who})` : ""}. Il est déjà dans votre agenda.`
            : `Un client a appelé et laissé un message${who ? ` (${who})` : ""}${urgent ? ", signalé comme urgent" : ""}.`,
          "Le numéro du client est dans votre espace, avec le détail de sa demande.",
        ],
        quote: text(data, "motif"),
        cta: { label: isRdv ? "Voir le rendez-vous" : "Voir le message", url },
      };
    }
    case "assistante_rappel": {
      // Rappel demandé à l'assistante personnelle (ADR 0590) : ses propres mots, au bon moment.
      const site = text(data, "chantier_id");
      const name = text(data, "titre");
      return {
        subject: `Rappel : ${text(data, "texte") ?? "à faire"}`,
        preview: "Le rappel que vous avez demandé à votre assistante.",
        title: "Votre rappel",
        paragraphs: [
          hello(ctx.firstName),
          `Vous m'avez demandé de vous le rappeler${name ? `, pour le chantier « ${name} »` : ""}.`,
        ],
        quote: text(data, "texte"),
        cta: site
          ? { label: "Ouvrir le chantier", url: link(`/pro/chantiers/${site}`) }
          : { label: "Ouvrir mon espace", url: link("/pro/tableau-de-bord") },
      };
    }
    // « Mon solde » (F-498, ADR 0658). Parti et arrivé : application et push, sans e-mail.
    case "virement_parti": {
      const sum = amount(data, "montant") ?? "Un virement";
      const day = dateDay(text(data, "arrivee"));
      const detail = day ? `Arrivée prévue le ${day}.` : "Il arrive dans quelques jours.";
      return {
        subject: `${sum} en route vers votre banque`,
        preview: detail,
        title: "Virement parti",
        paragraphs: [hello(ctx.firstName), `Votre virement de ${sum} est parti. ${detail}`],
        quote: null,
        cta: { label: "Voir mon solde", url: link("/pro/argent/solde") },
      };
    }
    case "virement_arrive": {
      const sum = amount(data, "montant") ?? "Un virement";
      const last4 = text(data, "compte");
      const where = last4 ? `Sur votre compte •••• ${last4}.` : "Sur votre compte bancaire.";
      return {
        subject: `${sum} arrivés sur votre compte`,
        preview: where,
        title: "Virement arrivé",
        paragraphs: [hello(ctx.firstName), `Votre virement de ${sum} est arrivé. ${where}`],
        quote: null,
        cta: { label: "Voir mon solde", url: link("/pro/argent/solde") },
      };
    }
    case "virement_refuse": {
      const sum = amount(data, "montant") ?? "votre argent";
      const last4 = text(data, "compte");
      const account = last4 ? `le compte •••• ${last4}` : "votre compte bancaire";
      return {
        subject: `Virement de ${sum} refusé par votre banque`,
        preview: "Votre argent est en sécurité chez Stripe. Vérifiez votre IBAN.",
        title: "Virement refusé",
        paragraphs: [
          hello(ctx.firstName),
          `Votre banque a refusé le virement de ${sum} vers ${account}.`,
          "Votre argent n'est pas perdu : il est revenu sur votre solde Stripe.",
          "Vérifiez votre IBAN dans « Mon solde ». Les virements reprennent ensuite.",
        ],
        quote: null,
        cta: { label: "Vérifier mon IBAN", url: link("/pro/argent/solde") },
      };
    }
    case "assistante_message": {
      // L'assistante écrit la première (F-472) : son message, et la discussion au toucher.
      const moment = text(data, "moment");
      // Ce qu'elle va envoyer seule, ou ce qui n'est pas parti (F-483) : son journal s'ouvre.
      const journal = moment === "seule" || moment === "depart";
      // Consigne reçue, mot laissé par l'équipe (F-487) : la journée ou le chantier s'ouvre.
      const team = moment === "consigne" || moment === "equipe";
      const from = text(data, "de");
      const site = text(data, "chantier_id");
      // Elle appelle pour le point (F-510) ; après l'appel, ce qui est prêt s'ouvre d'un toucher.
      if (moment === "appel" || moment === "appel_fini") {
        const ringing = moment === "appel";
        const title = ringing
          ? `${assistantOf(text(data, "nom")).name} vous appelle`
          : "C'est prêt";
        const words = text(data, "texte");
        return {
          subject: title,
          preview: words ?? (ringing ? "Votre point du jour." : "Une minute suffit."),
          title,
          paragraphs: [hello(ctx.firstName)],
          quote: words,
          cta: ringing
            ? { label: "Répondre", url: link(CALL_LINK) }
            : { label: "Voir ce qui est prêt", url: link("/pro/tableau-de-bord?assistante=pret") },
        };
      }
      // Le bilan d'une habitude suit « Vendredi dernier : » ailleurs ; ici, il ouvre la phrase.
      const said = text(data, "texte");
      const words =
        said && moment === "habitude" ? said.charAt(0).toUpperCase() + said.slice(1) : said;
      const title =
        moment === "matin"
          ? "Votre journée"
          : moment === "soir"
            ? "Votre point du soir"
            : moment === "seule"
              ? "Je m'en occupe"
              : moment === "depart"
                ? "Message non envoyé"
                : moment === "consigne"
                  ? `${(count(data, "nombre") ?? 1) > 1 ? "Consignes" : "Consigne"}${from ? ` ${deMot(from)}` : ""}`
                  : moment === "equipe"
                    ? "Un mot de votre équipe"
                    : moment === "habitude"
                      ? (text(data, "titre") ?? "Votre habitude")
                      : "C'est terminé";
      return {
        subject: title,
        preview:
          words ?? (team ? "Du nouveau dans votre équipe." : "Votre assistante vous a écrit."),
        title,
        paragraphs: [hello(ctx.firstName)],
        quote: words,
        cta: journal
          ? { label: "Voir ou arrêter", url: link("/pro/tableau-de-bord?assistante=journal") }
          : team
            ? site && moment === "equipe"
              ? { label: "Ouvrir le chantier", url: link(`/pro/chantiers/${site}`) }
              : { label: "Voir ma journée", url: link("/pro/tableau-de-bord") }
            : { label: "Ouvrir la discussion", url: link("/pro/tableau-de-bord?assistante=1") },
      };
    }
    case "synthese_mois": {
      // Agent comptable avancé (ADR 0237) : chiffres du mois écoulé, sans conseil.
      // TODO(legal) : présentation des montants à faire relire par l'expert-comptable.
      const code = text(data, "mois");
      const month = code && /^\d{4}-\d{2}$/.test(code) ? monthLabel(code) : null;
      const signed = count(data, "devis_signes");
      const open = count(data, "a_encaisser");
      const invoices = count(data, "factures");
      const lines = [
        `Encaissé : ${amount(data, "encaisse_cents") ?? euros.format(0)}.`,
        signed
          ? `Devis signés : ${signed}, pour ${amount(data, "devis_signes_cents") ?? euros.format(0)}.`
          : "Devis signés : aucun.",
        open
          ? `À encaisser aujourd'hui : ${open} paiement${open > 1 ? "s" : ""}, pour ${amount(data, "a_encaisser_cents") ?? euros.format(0)}.`
          : "À encaisser aujourd'hui : rien.",
        `Dépenses enregistrées : ${amount(data, "depenses_cents") ?? euros.format(0)}.`,
        `Factures émises : ${invoices || "aucune"}.`,
      ];
      return {
        subject: month ? `Votre mois ${deMot(month)} en bref` : "Votre mois en bref",
        preview: "Encaissé, à encaisser, devis signés et dépenses du mois.",
        title: month
          ? `${month.charAt(0).toUpperCase()}${month.slice(1)} en bref`
          : "Votre mois en bref",
        paragraphs: [
          hello(ctx.firstName),
          ...lines,
          "Montants TTC, tirés de votre espace MENAO : ils ne remplacent pas votre comptabilité.",
        ],
        quote: null,
        cta: { label: "Voir la vue d'ensemble", url: link("/pro/argent") },
      };
    }
    case "recap_demain": {
      // Récapitulatif du soir (ADR 0432) : le lendemain, puis ce qui attend. Calculé en base.
      const jour = text(data, "jour");
      const valid = jour && /^\d{4}-\d{2}-\d{2}$/.test(jour) ? jour : null;
      const events = recapEvents(data).filter((e) => !valid || e.jour === valid);
      const counts = recapCounts(events);
      const pending = recapPending(data);
      const calls = count(data, "appels");
      const first = events[0];
      // Échéances fournisseurs (F-303, ADR 0496) : pour le patron seul, la base n'en transmet
      // qu'à lui. Elles font le corps de la notification ; sans elles, rien ne change.
      const dues = readRecapDues(data);
      const duesLong = recapDuesSentence(dues, RECAP_DUES_LONG);
      return {
        subject: counts ? `Demain : ${counts}` : "Votre journée de demain",
        preview:
          recapDuesSentence(dues) ??
          (first
            ? `${first.line}${events.length > 1 ? `, puis ${events.length - 1} autre${events.length > 2 ? "s" : ""}` : ""}.`
            : "Rien de prévu demain."),
        title: valid ? `Demain, ${recapDay(valid)}` : "Votre journée de demain",
        paragraphs: [
          hello(ctx.firstName),
          ...(events.length ? events.map((e) => e.line) : ["Rien de prévu demain."]),
          ...(duesLong ? [duesLong] : []),
          ...(pending ? [pending] : []),
          ...(calls
            ? [
                calls > 1
                  ? `Aujourd'hui, ${calls} appels ont été pris pour vous.`
                  : "Aujourd'hui, 1 appel a été pris pour vous.",
              ]
            : []),
        ],
        quote: null,
        cta: { label: "Voir mon agenda", url: link("/pro/agenda") },
      };
    }
    case "recap_semaine": {
      // Récapitulatif du dimanche (ADR 0432) : la semaine jour par jour, les jours sans rien de
      // prévu du lundi au vendredi, ce qui attend.
      const jour = text(data, "jour");
      const monday = jour && /^\d{4}-\d{2}-\d{2}$/.test(jour) ? jour : null;
      const events = recapEvents(data);
      const counts = recapCounts(events);
      const pending = recapPending(data);
      const calls = count(data, "appels");
      // Échéances fournisseurs (F-303, ADR 0496) : le dimanche, ce récapitulatif remplace celui
      // du soir ; le patron y retrouve la même phrase, à la suite.
      const dues = readRecapDues(data);
      const duesShort = recapDuesSentence(dues);
      const duesLong = recapDuesSentence(dues, RECAP_DUES_LONG);
      const days = monday ? Array.from({ length: 7 }, (_, i) => shiftDay(monday, i)) : [];
      const byDay = days
        .map((day) => ({ day, list: events.filter((e) => e.jour === day) }))
        .filter((d) => d.list.length);
      const free = days
        .slice(0, 5)
        .filter((day) => !events.some((e) => e.jour === day))
        .map((day) => recapDay(day).split(" ")[0] ?? "");
      const capital = (value: string) => `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
      const range = monday
        ? `du ${recapDay(monday).split(" ").slice(1).join(" ")} au ${recapDay(shiftDay(monday, 6)).split(" ").slice(1).join(" ")}`
        : null;
      return {
        subject: range ? `Votre semaine ${range}` : "Votre semaine",
        preview: `${
          counts ? `Cette semaine : ${counts}.` : (pending ?? "Rien de prévu pour l'instant.")
        }${duesShort ? ` ${duesShort}` : ""}`,
        title: "Votre semaine",
        paragraphs: [
          hello(ctx.firstName),
          ...(byDay.length
            ? byDay.map(
                (d) => `${capital(recapDay(d.day))} : ${d.list.map((e) => e.line).join(" ; ")}.`,
              )
            : ["Rien de prévu cette semaine pour l'instant."]),
          ...(byDay.length && free.length ? [`Rien de prévu ${listing(free)}.`] : []),
          ...(duesLong ? [duesLong] : []),
          ...(pending ? [pending] : []),
          ...(calls
            ? [
                calls > 1
                  ? `Ces sept derniers jours, ${calls} appels ont été pris pour vous.`
                  : "Ces sept derniers jours, 1 appel a été pris pour vous.",
              ]
            : []),
        ],
        quote: null,
        cta: { label: "Voir mon agenda", url: link("/pro/agenda") },
      };
    }
    case "agents_minutes_80":
    case "agents_minutes_epuisees": {
      // Minutes de voix incluses dans la formule (ADR 0231) : alerte à 80 %, puis épuisement.
      const included = count(data, "minutes_incluses");
      const left = count(data, "minutes_restantes");
      const empty = type === "agents_minutes_epuisees";
      return {
        subject: empty
          ? "Vos minutes de voix sont épuisées"
          : left
            ? `Il vous reste ${left} minute${left > 1 ? "s" : ""} de voix ce mois-ci`
            : "Vos minutes de voix arrivent à leur fin",
        preview: "Les minutes de voix incluses dans votre formule MENAO.",
        title: empty ? "Minutes épuisées" : "Minutes bientôt épuisées",
        paragraphs: [
          hello(ctx.firstName),
          empty
            ? "Les minutes de voix incluses dans votre formule sont toutes utilisées pour ce mois-ci."
            : `Vous avez utilisé 80 % des minutes de voix${included ? ` (${included} minutes)` : ""} incluses dans votre formule ce mois-ci.`,
          empty
            ? "Jusqu'au 1er du mois prochain, seuls le nom et le numéro de vos clients sont notés au téléphone."
            : "Les minutes repartent à zéro le 1er du mois prochain.",
          "Besoin de plus ? Vous pouvez recharger des minutes depuis votre espace, sur le site : elles restent valables 12 mois.",
        ],
        quote: null,
        cta: { label: "Voir mes agents IA", url: link("/pro/onboarding/formule#agents") },
      };
    }
    case "equipe_recap_camille": {
      // Récapitulatif du matin (ADR 0230) : ce que Manon a fait depuis le précédent, sans
      // coordonnées (elles sont dans chaque ticket ou rendez-vous).
      const n = (key: string) => count(data, key);
      const many = (value: number, one: string, several: string) =>
        `${value} ${value > 1 ? several : one}`;
      const motifs = Array.isArray(data.motifs)
        ? data.motifs
            .filter((m): m is string => typeof m === "string" && m.trim() !== "")
            .slice(0, 5)
        : [];
      const afterHours = n("hors_horaires");
      const validated = n("demandes_validees");
      const lines = [
        n("appels") > 0
          ? `${many(n("appels"), "appel", "appels")} (${many(n("minutes"), "minute", "minutes")})${afterHours ? `, dont ${afterHours} hors des horaires d'accueil` : ""}.`
          : null,
        n("rappels") > 0
          ? `${many(n("rappels"), "demande de rappel à traiter", "demandes de rappel à traiter")} dans les tickets.`
          : null,
        n("rendez_vous") > 0
          ? `${many(n("rendez_vous"), "rendez-vous pris", "rendez-vous pris")} avec un commercial.`
          : null,
        n("demandes_preparees") > 0
          ? `${many(n("demandes_preparees"), "demande de travaux préparée", "demandes de travaux préparées")}${validated ? `, dont ${validated} déjà ${validated > 1 ? "envoyées" : "envoyée"} par le particulier` : ""}.`
          : null,
      ].filter((line): line is string => line !== null);
      return {
        subject: n("appels")
          ? `Manon : ${many(n("appels"), "appel", "appels")} depuis hier`
          : "Le récapitulatif de Manon",
        preview: "Ce que Manon, l'assistante vocale de MENAO, a fait depuis hier matin.",
        title: "Ce que Manon a fait",
        paragraphs: [
          hello(ctx.firstName),
          ...(lines.length ? lines : ["Aucune activité depuis le dernier récapitulatif."]),
        ],
        quote: motifs.length ? `Motifs des rappels : ${motifs.join(" ; ")}` : null,
        postscript: "Les coordonnées sont dans chaque ticket et sur l'Accueil des commerciaux.",
        cta: { label: "Voir les tickets", url: link("/admin/tickets") },
      };
    }
    case "niveau_atteint": {
      // F-24 : notification push seulement ; au niveau 5, la tenue MENAO est à réclamer.
      const niveau = count(data, "niveau");
      const recompense = text(data, "recompense");
      return {
        subject: niveau
          ? `Vous avez atteint le niveau ${niveau} !`
          : "Vous avez atteint un nouveau niveau !",
        preview: recompense
          ? `Votre récompense vous attend : ${recompense}.`
          : "Découvrez vos prochains objectifs dans « Mon niveau ».",
        title: niveau ? `Niveau ${niveau} atteint !` : "Nouveau niveau atteint !",
        paragraphs: [
          hello(ctx.firstName),
          niveau
            ? `Bravo : vous avez atteint le niveau ${niveau} sur MENAO.`
            : "Bravo : vous avez atteint un nouveau niveau sur MENAO.",
          recompense
            ? `Votre récompense vous attend : ${recompense}. Réclamez-la depuis « Mon niveau ».`
            : "Continuez vos objectifs pour débloquer les prochaines récompenses.",
        ],
        quote: null,
        cta: {
          label: recompense ? "Réclamer ma récompense" : "Voir mon niveau",
          url: link("/pro/grade"),
        },
      };
    }
    case "paiement_relance": {
      // Agent comptable avancé (ADR 0238) : rappel d'un acompte ou d'un solde dû, envoyé au nom de
      // l'artisan (d'un toucher ou à J+7, J+15, J+30). Ton neutre, sans pénalité ; le paiement
      // va directement à l'artisan (règle 12).
      // TODO(legal) : contenu et fréquence des relances à un particulier, à faire valider.
      const tranche = text(data, "tranche");
      const solde = tranche === "solde";
      const demarrage = tranche === "demarrage";
      // Acompte d'un avenant signé (lot 112 F2) : relancé comme un acompte.
      const avenant = tranche === "acompte_avenant";
      const avenantNumber = integer(data, "avenant");
      // Retenue de garantie (lot 114, ADR 0492) : réclamée par l'artisan à l'échéance.
      const retenue = tranche === "retenue";
      const what = retenue
        ? "la retenue de garantie"
        : solde
          ? "le solde"
          : demarrage
            ? "le paiement prévu au démarrage"
            : avenant
              ? `l'acompte de l'avenant${avenantNumber ? ` n°\u00a0${avenantNumber}` : ""}`
              : "l'acompte";
      const montant = amount(data, "montant");
      return {
        subject: retenue
          ? `Retenue de garantie de votre chantier ${quoted(titre)} à régler`
          : `Rappel : ${what} de votre chantier ${quoted(titre)}`,
        preview: `${artisan} vous rappelle ${what}${montant ? ` ${deMot(montant)}` : ""} à régler.`,
        title: retenue
          ? "Retenue de garantie à régler"
          : solde
            ? "Solde à régler"
            : demarrage
              ? "Paiement au démarrage à régler"
              : avenant
                ? "Acompte de l'avenant à régler"
                : "Acompte à régler",
        paragraphs: [
          hello(ctx.firstName),
          `${artisan} vous rappelle ${queMot(what)}${montant ? ` ${deMot(montant)}` : ""} pour ${quoted(titre)} reste à régler.`,
          retenue
            ? `Un an après la réception des travaux, elle est libérable. Le paiement est versé directement à ${artisan}.`
            : `Le paiement se fait en ligne, de façon sécurisée, directement sur le compte ${deMot(artisan)}.`,
          "Si vous avez déjà réglé, merci de ne pas tenir compte de ce message.",
        ],
        quote: null,
        cta: myChantier(
          retenue
            ? "Voir mon chantier"
            : solde
              ? "Régler le solde"
              : demarrage
                ? "Régler le paiement"
                : "Régler l'acompte",
        ),
      };
    }
    case "demarrage_du": {
      // F-146 : les travaux ont commencé, le devis prévoit un paiement au démarrage. Il va
      // directement à l'artisan (règle 12).
      const montant = amount(data, "montant");
      return {
        subject: "Travaux commencés : paiement prévu au démarrage",
        preview: `${artisan} a commencé les travaux ${deMot(quoted(titre))}.`,
        title: "Paiement au démarrage",
        paragraphs: [
          hello(ctx.firstName),
          `${artisan} a commencé les travaux ${deMot(quoted(titre))}. Comme prévu dans votre devis, ${montant ? `${montant} sont` : "une partie du montant est"} à régler au démarrage.`,
          `Le paiement se fait en ligne, de façon sécurisée, directement sur le compte ${deMot(artisan)}.`,
        ],
        quote: null,
        cta: myChantier("Payer maintenant"),
      };
    }
    case "demarrage_paye": {
      // F-146 : paiement au démarrage reçu (artisan et client) ; le chantier continue.
      const montant = amount(data, "montant");
      if (text(data, "destinataire") === "artisan") {
        const client = text(data, "client") ?? "Votre client";
        return {
          subject: `Paiement au démarrage reçu pour ${quoted(titre)}`,
          preview: `${client} a payé${montant ? ` ${montant}` : ""} au démarrage des travaux.`,
          title: "Paiement au démarrage reçu",
          paragraphs: [
            hello(ctx.firstName),
            `${client} a payé${montant ? ` ${montant}` : " le paiement prévu"} au démarrage des travaux ${deMot(quoted(titre))}, directement sur votre compte Stripe.`,
            "La facture d'acompte est disponible dans le dossier du chantier.",
          ],
          quote: null,
          cta: {
            label: "Voir le chantier",
            url: link(chantierId ? `/pro/chantiers/${chantierId}` : "/pro/chantiers"),
          },
        };
      }
      return {
        subject: "Votre paiement au démarrage est bien reçu",
        preview: `Paiement reçu pour ${quoted(titre)}.`,
        title: "Paiement reçu",
        paragraphs: [
          hello(ctx.firstName),
          `Votre paiement${montant ? ` ${deMot(montant)}` : ""} au démarrage des travaux ${deMot(quoted(titre))} a bien été payé à ${artisan}.`,
          "La facture d'acompte est disponible dans le dossier du chantier. Le reste se règle à la réception des travaux.",
        ],
        quote: null,
        cta: myChantier("Voir mon chantier"),
      };
    }
    case "chantier_attribue": {
      // Comptes d'équipe (ADR 0243) : le patron ou le chef d'équipe attribue un chantier à un membre.
      const entreprise = text(data, "entreprise");
      const chantierId = uuid(data, "chantier_id");
      return {
        subject: titre ? `Chantier attribué : ${titre}` : "Un chantier vous est attribué",
        preview: `${entreprise ?? "Votre entreprise"} vous a attribué un chantier sur MENAO.`,
        title: "Un chantier vous est attribué",
        paragraphs: [
          hello(ctx.firstName),
          `${entreprise ?? "Votre entreprise"} vous a attribué ${titre ? `le chantier ${quoted(titre)}` : "un chantier"} : vous y retrouvez le journal, les photos, les messages avec le client et les rendez-vous.`,
        ],
        quote: null,
        cta: {
          label: "Voir le chantier",
          url: link(chantierId ? `/pro/chantiers/${chantierId}` : "/pro/chantiers"),
        },
      };
    }
    case "acompte_relance":
      // Maquette « Paiement en attente » : relance unique, acompte non réglé 2 jours après la
      // signature. Le paiement va directement à l'artisan (règle 12).
      return {
        subject: "Paiement en attente",
        preview: `L'acompte de votre chantier ${quoted(titre)} reste à régler.`,
        title: "Paiement en attente",
        paragraphs: [
          hello(ctx.firstName),
          `Vous avez signé le devis ${deMot(artisan)} pour ${quoted(titre)} : il reste à régler l'acompte pour ${queMot(artisan)} puisse confirmer la date de démarrage.`,
          "Le paiement se fait en ligne, de façon sécurisée, directement sur le compte de l'artisan.",
        ],
        quote: null,
        cta: myChantier("Payer l'acompte"),
      };
    case "acompte_paye": {
      const montant = amount(data, "montant");
      if (text(data, "destinataire") === "artisan") {
        const client = text(data, "client") ?? "Le client";
        // F-22 : « Chantier validé ! Confirmez la date de démarrage ».
        return {
          subject: "Chantier validé ! Confirmez la date de démarrage",
          preview: `${client} a payé l'acompte${montant ? ` ${deMot(montant)}` : ""} pour ${quoted(titre)}.`,
          title: "Chantier validé !",
          paragraphs: [
            hello(ctx.firstName),
            `${client} a payé l'acompte${montant ? ` ${deMot(montant)}` : ""} pour ${quoted(titre)}, directement sur votre compte Stripe.`,
            "Confirmez maintenant la date et l'heure de démarrage des travaux : votre client en sera informé.",
          ],
          quote: null,
          cta: {
            label: "Confirmer la date de démarrage",
            url: link(chantierId ? `/pro/chantiers/${chantierId}` : "/pro/chantiers"),
          },
        };
      }
      return {
        subject: "Votre acompte est bien payé",
        preview: `Paiement reçu pour ${quoted(titre)}.`,
        title: "Acompte payé",
        paragraphs: [
          hello(ctx.firstName),
          `Votre acompte${montant ? ` ${deMot(montant)}` : ""} pour ${quoted(titre)} a bien été payé à ${text(data, "artisan") ?? "l'artisan"}.`,
          "L'artisan va vous confirmer la date de démarrage des travaux.",
        ],
        quote: null,
        cta: myChantier("Voir mon chantier"),
      };
    }
    case "chantier_planifie": {
      const start = moment(text(data, "demarrage"));
      return {
        subject: start
          ? `Démarrage des travaux le ${start.day} à ${start.time}`
          : "Votre chantier est planifié",
        preview: `${artisan} a confirmé la date de démarrage ${deMot(quoted(titre))}.`,
        title: "Chantier planifié",
        paragraphs: [
          hello(ctx.firstName),
          start
            ? `${artisan} a confirmé le démarrage des travaux pour ${quoted(titre)} : le ${start.day} à ${start.time}.`
            : `${artisan} a confirmé la date de démarrage des travaux pour ${quoted(titre)}.`,
          "Vous pourrez suivre l'avancement du chantier depuis votre espace.",
        ],
        quote: null,
        cta: myChantier("Voir mon chantier"),
      };
    }
    case "demarrage_modifie": {
      const start = moment(text(data, "demarrage"));
      return {
        subject: start
          ? `Démarrage des travaux déplacé au ${start.day} à ${start.time}`
          : "La date de démarrage des travaux a changé",
        preview: `${artisan} a modifié la date de démarrage ${deMot(quoted(titre))}.`,
        title: "Date de démarrage modifiée",
        paragraphs: [
          hello(ctx.firstName),
          start
            ? `${artisan} a déplacé le démarrage des travaux pour ${quoted(titre)} au ${start.day} à ${start.time}.`
            : `${artisan} a modifié la date de démarrage des travaux pour ${quoted(titre)}.`,
        ],
        quote: null,
        cta: myChantier("Voir mon chantier"),
      };
    }
    case "artisan_en_route": {
      const arrival = moment(text(data, "arrivee"));
      return {
        subject: arrival
          ? `Votre artisan arrive vers ${arrival.time}`
          : "Votre artisan est en route",
        preview: `${artisan} est en route pour ${quoted(titre)}.`,
        title: "Votre artisan est en route",
        paragraphs: [
          hello(ctx.firstName),
          arrival
            ? `${artisan} est en route pour ${quoted(titre)} : arrivée prévue vers ${arrival.time}.`
            : `${artisan} est en route pour ${quoted(titre)}.`,
        ],
        quote: null,
        cta: myChantier("Voir mon chantier"),
      };
    }
    case "travaux_modifies": {
      const days = workDays(data);
      const first = days[0]?.split(",")[0];
      return {
        subject: first
          ? `Jours de travaux mis à jour : à partir du ${first}`
          : "Les jours de vos travaux ont changé",
        preview: `${artisan} a mis à jour les jours de travaux ${deMot(quoted(titre))}.`,
        title: "Jours de travaux mis à jour",
        paragraphs: [
          hello(ctx.firstName),
          days.length > 0
            ? `${artisan} a mis à jour les jours de travaux pour ${quoted(titre)} :`
            : `${artisan} a retiré les jours de travaux prévus pour ${quoted(titre)} : de nouvelles dates vous seront proposées.`,
          ...days.map((d) => d.charAt(0).toUpperCase() + d.slice(1)),
        ],
        quote: null,
        cta: myChantier("Voir mon chantier"),
      };
    }
    case "travaux_termines":
      return {
        subject: `Travaux terminés pour ${quoted(titre)}`,
        preview: `${artisan} a déclaré les travaux terminés : validez la réception.`,
        title: "Travaux terminés !",
        paragraphs: [
          hello(ctx.firstName),
          `${artisan} a déclaré terminés les travaux de votre chantier ${quoted(titre)}.`,
          "Consultez le suivi du chantier, puis validez la réception des travaux en signant le procès-verbal, avec ou sans réserves.",
        ],
        quote: null,
        cta: myChantier("Valider la réception"),
      };
    case "chantier_nouveautes": {
      // Nouveautés du journal regroupées (F-12) : « Jean a ajouté 6 nouvelles photos ».
      const photos = count(data, "photos");
      const messages = count(data, "messages");
      const parts = [
        photos ? (photos === 1 ? "1 nouvelle photo" : `${photos} nouvelles photos`) : null,
        messages ? (messages === 1 ? "1 nouveau message" : `${messages} nouveaux messages`) : null,
      ].filter((part): part is string => part !== null);
      const added = parts.length ? `a ajouté ${parts.join(" et ")}` : "a publié des nouveautés";
      return {
        subject: `Du nouveau sur votre chantier ${quoted(titre)}`,
        preview: `${artisan} ${added}.`,
        title: "Du nouveau sur votre chantier !",
        paragraphs: [
          hello(ctx.firstName),
          `${artisan} ${added} dans le suivi de votre chantier ${quoted(titre)}.`,
        ],
        quote: null,
        cta: myChantier("Voir le suivi du chantier"),
      };
    }
    case "pv_signe": {
      // F-25 : PV signé sans réserves, à l'artisan.
      const client = text(data, "client") ?? "Votre client";
      return {
        subject: `Réception validée pour ${quoted(titre)}`,
        preview: `${client} a signé le procès-verbal de réception sans réserves.`,
        title: "Réception validée",
        paragraphs: [
          hello(ctx.firstName),
          `${client} a signé le procès-verbal de réception ${deMot(quoted(titre))}, sans réserves.`,
          "Prochaine étape : le paiement du solde par votre client.",
        ],
        quote: null,
        cta: {
          label: "Voir le chantier",
          url: link(chantierId ? `/pro/chantiers/${chantierId}` : "/pro/chantiers"),
        },
      };
    }
    case "reserves_emises": {
      // F-26 : PV signé avec réserves, à l'artisan.
      const client = text(data, "client") ?? "Votre client";
      return {
        subject: `Réserves émises par ${client}`,
        preview: `${client} a signé le procès-verbal de réception avec des réserves.`,
        title: "Réserves émises",
        paragraphs: [
          hello(ctx.firstName),
          `${client} a signé le procès-verbal de réception ${deMot(quoted(titre))} avec les réserves suivantes :`,
          "Intervenez rapidement pour les lever : votre client confirmera ensuite leur levée, puis réglera le solde.",
        ],
        quote: text(data, "reserves"),
        cta: {
          label: "Voir les réserves",
          url: link(chantierId ? `/pro/chantiers/${chantierId}` : "/pro/chantiers"),
        },
      };
    }
    case "levee_signalee":
      // F-26 : l'artisan signale la levée des réserves, au client.
      return {
        subject: `${artisan} a levé les réserves : confirmez`,
        preview: `Vérifiez les reprises ${deMot(quoted(titre))}, puis confirmez la levée des réserves.`,
        title: "Réserves levées",
        paragraphs: [
          hello(ctx.firstName),
          `${artisan} indique avoir levé les réserves de votre chantier ${quoted(titre)}.`,
          "Vérifiez les reprises, puis confirmez la levée des réserves depuis votre espace : le solde vous sera ensuite demandé.",
        ],
        quote: text(data, "message"),
        cta: myChantier("Confirmer la levée"),
      };
    case "levee_confirmee": {
      // F-26 : le client confirme la levée des réserves, à l'artisan.
      const client = text(data, "client") ?? "Votre client";
      return {
        subject: `Levée des réserves confirmée pour ${quoted(titre)}`,
        preview: `${client} a confirmé la levée des réserves : chantier réceptionné.`,
        title: "Réserves levées",
        paragraphs: [
          hello(ctx.firstName),
          `${client} a confirmé la levée des réserves ${deMot(quoted(titre))} : le chantier est réceptionné.`,
          "Prochaine étape : le paiement du solde par votre client.",
        ],
        quote: null,
        cta: {
          label: "Voir le chantier",
          url: link(chantierId ? `/pro/chantiers/${chantierId}` : "/pro/chantiers"),
        },
      };
    }
    case "levee_relance":
      // F-26 : relance du client 7 jours après le signalement, sans confirmation.
      return {
        subject: "Rappel : confirmez la levée des réserves",
        preview: `${artisan} a signalé la levée des réserves ${deMot(quoted(titre))}.`,
        title: "Confirmez la levée des réserves",
        paragraphs: [
          hello(ctx.firstName),
          `${artisan} a signalé il y a une semaine la levée des réserves de votre chantier ${quoted(titre)}.`,
          "Si les reprises vous conviennent, confirmez la levée depuis votre espace. Un problème ? Signalez-le depuis la page du chantier.",
        ],
        quote: null,
        cta: myChantier("Voir mon chantier"),
      };
    case "solde_paye": {
      // F-32 : solde payé, chantier clôturé (artisan et client).
      const montant = amount(data, "montant");
      if (text(data, "destinataire") === "artisan") {
        const client = text(data, "client") ?? "Votre client";
        return {
          subject: `Solde reçu pour ${quoted(titre)}`,
          preview: `${client} a payé le solde${montant ? ` ${deMot(montant)}` : ""} : chantier clôturé.`,
          title: "Chantier clôturé",
          paragraphs: [
            hello(ctx.firstName),
            `${client} a payé le solde${montant ? ` ${deMot(montant)}` : ""} pour ${quoted(titre)}, directement sur votre compte Stripe.`,
            "Le chantier est clôturé : la facture de solde est disponible dans le dossier du chantier.",
          ],
          quote: null,
          cta: {
            label: "Voir le chantier",
            url: link(chantierId ? `/pro/chantiers/${chantierId}` : "/pro/chantiers"),
          },
        };
      }
      return {
        subject: "Votre chantier est terminé",
        preview: `Solde payé pour ${quoted(titre)}.`,
        title: "Solde payé",
        paragraphs: [
          hello(ctx.firstName),
          `Votre solde${montant ? ` ${deMot(montant)}` : ""} pour ${quoted(titre)} a bien été payé à ${artisan}.`,
          "Le chantier est clôturé : la facture de solde est disponible dans le dossier du chantier. Merci de votre confiance !",
          "Votre avis est précieux : prenez un court instant pour noter l'intervention et aider la communauté MENAO à choisir les meilleurs artisans.",
        ],
        quote: null,
        cta: reviewCta,
      };
    }
    case "avis_recu": {
      // F-28 : avis publié sur la fiche de l'artisan.
      const client = text(data, "client") ?? "Votre client";
      return {
        subject: `Nouvel avis ${deMot(client)}`,
        preview: `${client} a laissé un avis sur ${quoted(titre)}.`,
        title: "Nouvel avis client",
        paragraphs: [
          hello(ctx.firstName),
          `${client} a laissé un avis sur le chantier ${quoted(titre)}. Il est publié sur votre fiche MENAO, avec la mention ${quoted("Avis vérifié")}.`,
          "Vous pouvez y répondre publiquement, une seule fois, depuis la page du chantier.",
        ],
        quote: null,
        cta: {
          label: "Voir l'avis",
          url: link(chantierId ? `/pro/chantiers/${chantierId}` : "/pro/chantiers"),
        },
      };
    }
    case "avis_relance":
      // F-28 : relance unique du client, 3 jours après la clôture, sans avis (maquette « Rappel de
      // laisser un avis »).
      return {
        subject: "MENAO a besoin de vous !",
        preview: `En partageant votre expérience avec ${artisan}, vous aidez à mettre en avant les meilleurs artisans.`,
        title: "MENAO a besoin de vous !",
        paragraphs: [
          hello(ctx.firstName),
          `${artisan} a terminé votre chantier ${quoted(titre)}. Partagez votre expérience pour aider la communauté MENAO à faire le bon choix pour leurs chantiers.`,
          "Cela ne prend qu'une minute : trois curseurs, le rapport qualité/prix et quelques mots.",
        ],
        quote: null,
        cta: reviewCta,
      };
    case "nouveaux_messages": {
      // F-40 : messages non lus, regroupés par fenêtre de 10 minutes ; le contenu n'est pas repris.
      const forArtisan = text(data, "destinataire") === "artisan";
      const auteur = text(data, "auteur") ?? (forArtisan ? "Votre client" : "L'artisan");
      const n = count(data, "messages") || 1;
      const base = forArtisan ? "/pro/messages" : "/mon-espace/messages";
      return {
        subject:
          n > 1 ? `${n} nouveaux messages ${deMot(auteur)}` : `Nouveau message ${deMot(auteur)}`,
        preview: `À propos ${deMot(quoted(titre))}.`,
        title: n > 1 ? `${n} nouveaux messages` : "Nouveau message",
        paragraphs: [
          hello(ctx.firstName),
          n > 1
            ? `${auteur} vous a envoyé ${n} messages à propos du chantier ${quoted(titre)}.`
            : `${auteur} vous a envoyé un message à propos du chantier ${quoted(titre)}.`,
          "Lisez-le et répondez depuis la messagerie de votre espace MENAO.",
        ],
        quote: null,
        cta: { label: "Lire les messages", url: link(chantierId ? `${base}/${chantierId}` : base) },
      };
    }
    case "litige_ouvert": {
      // F-42 : l'autre partie est informée du signalement (sans sa description).
      const forArtisan = text(data, "destinataire") === "artisan";
      const categorie = DISPUTE_CATEGORIES[text(data, "categorie") ?? ""] ?? null;
      const who = forArtisan ? "Votre client" : artisan;
      return {
        subject: `Problème signalé sur ${quoted(titre)}`,
        preview: `${who} a signalé un problème${categorie ? ` (${categorie})` : ""}.`,
        title: "Un problème a été signalé",
        paragraphs: [
          hello(ctx.firstName),
          `${who} a signalé un problème${categorie ? ` (${categorie})` : ""} sur le chantier ${quoted(titre)}.`,
          "L'équipe MENAO examine la situation et vous contactera si nécessaire. Les étapes d'un chantier en cours sont suspendues jusqu'à sa décision.",
        ],
        quote: null,
        cta: forArtisan
          ? {
              label: "Voir le chantier",
              url: link(chantierId ? `/pro/chantiers/${chantierId}` : "/pro/chantiers"),
            }
          : myChantier("Voir mon chantier"),
      };
    }
    case "litige_clos": {
      // F-42 : décision de l'équipe, aux deux parties ; lien vers le ticket pour le déclarant.
      const forArtisan = text(data, "destinataire") === "artisan";
      const ticketId = uuid(data, "ticket_id");
      const cancelled = text(data, "decision") === "annulation";
      return {
        subject: `Litige clos : ${quoted(titre)}`,
        preview: cancelled ? "Le chantier est annulé." : "Le chantier reprend.",
        title: "Litige clos",
        paragraphs: [
          hello(ctx.firstName),
          cancelled
            ? `L'équipe MENAO a clos le litige du chantier ${quoted(titre)} : le chantier est annulé.`
            : `L'équipe MENAO a clos le litige du chantier ${quoted(titre)} : le chantier reprend là où il en était.`,
          "Le détail de la décision est disponible dans votre espace MENAO.",
        ],
        quote: null,
        cta: ticketId
          ? { label: "Voir la décision", url: link(`/signalements/${ticketId}`) }
          : forArtisan
            ? {
                label: "Voir le chantier",
                url: link(chantierId ? `/pro/chantiers/${chantierId}` : "/pro/chantiers"),
              }
            : myChantier("Voir mon chantier"),
      };
    }
    case "reponse_support": {
      // Réponse de l'équipe dans un ticket : litige (F-42) ou autre échange (contact, dossier de
      // recherche, suppression du compte), suivi dans « Mes échanges avec MENAO » (ADR 0041).
      const ticketId = uuid(data, "ticket_id");
      const type = text(data, "type") ?? "litige";
      const dispute = type === "litige";
      const what = dispute ? "signalement" : "message";
      // Texte de la réponse dans l'e-mail (F-261) : une demande de suppression va souvent avec un
      // accès bloqué, l'espace ne s'ouvre plus ; on répond alors par la page Contact.
      const reply = text(data, "message");
      const deletion = type === "suppression_compte";
      return {
        subject: `Réponse de l'équipe MENAO à votre ${what}`,
        preview: `À propos ${deMot(quoted(titre))}.`,
        title: "L'équipe MENAO vous a répondu",
        paragraphs: [
          hello(ctx.firstName),
          reply
            ? `Voici la réponse de l'équipe MENAO à votre ${what} ${quoted(titre)} :`
            : `L'équipe MENAO a répondu à votre ${what} ${quoted(titre)}.`,
          ...(reply ? [] : [replyWhere(dispute)]),
        ],
        quote: reply,
        ...(reply
          ? {
              postscript: deletion
                ? "Pour nous répondre, écrivez-nous depuis la page Contact, en reprenant l'objet de ce message."
                : replyWhere(dispute),
            }
          : {}),
        cta: deletion
          ? { label: "Nous écrire", url: link("/contact") }
          : {
              label: "Lire la réponse",
              url: link(
                ticketId ? `/${dispute ? "signalements" : "echanges"}/${ticketId}` : "/mon-espace",
              ),
            },
      };
    }
    // Abonnement impayé (ADR 0158) : J+3, J+7, puis profil retiré des recherches à J+15. E-mail
    // seulement : jamais dans l'application (règle 10).
    case "abonnement_impaye": {
      const step = data.etape === 3 ? 3 : data.etape === 2 ? 2 : 1;
      return {
        subject:
          step === 3
            ? "Votre profil MENAO n'apparaît plus dans les recherches"
            : step === 2
              ? "Rappel : le paiement de votre abonnement MENAO a échoué"
              : "Le paiement de votre abonnement MENAO a échoué",
        preview:
          step === 3
            ? "Mettez à jour votre moyen de paiement pour être de nouveau visible."
            : "Mettez à jour votre moyen de paiement pour continuer à recevoir des demandes.",
        title: step === 3 ? "Votre profil est retiré des recherches" : "Paiement refusé",
        paragraphs: [
          hello(ctx.firstName),
          step === 3
            ? "Le paiement de votre abonnement est en échec depuis 15 jours : votre profil n'apparaît plus dans les recherches des particuliers. Vos chantiers en cours ne changent pas."
            : "Le dernier paiement de votre abonnement MENAO n'a pas pu être effectué, par exemple à cause d'une carte expirée ou d'un plafond atteint.",
          step === 3
            ? "Dès que le paiement passe, votre profil redevient visible automatiquement."
            : "Mettez à jour votre moyen de paiement : sans paiement 15 jours après l'échec, votre profil n'apparaîtra plus dans les recherches.",
        ],
        quote: null,
        cta: { label: "Mettre à jour mon paiement", url: link("/pro/onboarding/formule") },
      };
    }
    // Engagement d'un an (F-184, ADR 0383) : personne n'est surpris par un prélèvement. E-mail
    // seulement, jamais en push (règle 10).
    case "essai_fin_proche": {
      const tomorrow = data.etape === 1;
      const plan = text(data, "formule");
      const price = amount(data, "montant_centimes");
      const first = dateFull(text(data, "premier_paiement"));
      const end = dateFull(text(data, "fin_engagement"));
      const yearly = data.periodicite === "annuel";
      return {
        subject: tomorrow
          ? "Votre essai gratuit MENAO se termine demain"
          : "Votre essai gratuit MENAO se termine dans 7 jours",
        preview: first ? `Premier prélèvement le ${first}.` : "Votre premier prélèvement approche.",
        title: tomorrow ? "Votre essai se termine demain" : "Votre essai se termine dans 7 jours",
        paragraphs: [
          hello(ctx.firstName),
          [
            plan && price
              ? `Formule ${plan}, ${price} HT ${yearly ? "pour l'année, payés d'avance" : "par mois"}.`
              : null,
            first ? `Premier prélèvement le ${first}.` : null,
            end ? `Votre abonnement d'un an court ensuite jusqu'au ${end}.` : null,
          ]
            .filter(Boolean)
            .join(" "),
          "Vous pouvez encore renoncer sans frais, en ligne, jusqu'à la veille du premier prélèvement.",
        ],
        quote: null,
        cta: { label: "Renoncer sans frais", url: link("/pro/onboarding/formule/arreter") },
      };
    }
    case "abonnement_reconduction": {
      const renewal = dateFull(text(data, "echeance"));
      const limit = dateFull(text(data, "date_limite"));
      return {
        subject: renewal
          ? `Votre abonnement MENAO se renouvelle le ${renewal}`
          : "Votre abonnement MENAO va se renouveler",
        preview: limit
          ? `Pour l'arrêter, faites-le en ligne au plus tard le ${limit}.`
          : "Il repart pour un an, au tarif prévu par votre contrat.",
        title: "Votre abonnement se renouvelle",
        paragraphs: [
          hello(ctx.firstName),
          `Sans action de votre part, votre abonnement repart pour un an${renewal ? `, le ${renewal},` : ""} au tarif prévu par votre contrat.`,
          limit
            ? `Pour l'arrêter, faites-le en ligne depuis « Ma formule », ou par lettre recommandée, au plus tard le ${limit}.`
            : "Pour l'arrêter, faites-le en ligne depuis « Ma formule », ou par lettre recommandée.",
        ],
        quote: null,
        cta: { label: "Gérer mon abonnement", url: link("/pro/onboarding/formule") },
      };
    }
    case "abonnement_arret": {
      const end = dateFull(text(data, "fin"));
      const trial = data.essai === true;
      return {
        subject: "Votre arrêt est enregistré",
        preview: end
          ? `Votre abonnement MENAO prend fin le ${end}.`
          : "Votre demande d'arrêt est bien enregistrée.",
        title: "Votre arrêt est enregistré",
        paragraphs: [
          hello(ctx.firstName),
          trial
            ? `Vous avez renoncé à votre essai gratuit${end ? `, qui s'arrête le ${end}` : ""} : rien ne vous sera prélevé.`
            : `Votre abonnement prend fin${end ? ` le ${end}` : " à son échéance"}. Votre fiche reste en ligne jusqu'à cette date.`,
          "Vos devis et factures restent accessibles depuis votre espace pro.",
        ],
        quote: null,
        cta: { label: "Voir ma formule", url: link("/pro/onboarding/formule") },
      };
    }
    // Mois offert de démarrage (ADR 0160, ADR 0166) : e-mail et espace web seulement, jamais dans
    // l'application ni en push (règle 10).
    case "mois_offert": {
      return {
        subject: "Votre prochain mois d'abonnement MENAO est offert",
        preview: "Pas encore de chantier signé : nous vous offrons un mois pour bien démarrer.",
        title: "Un mois offert pour bien démarrer",
        paragraphs: [
          hello(ctx.firstName),
          "Vous n'avez pas encore signé de chantier grâce à MENAO pendant vos deux premiers mois payants : nous vous offrons le mois suivant de votre abonnement.",
          "Il s'applique automatiquement à votre prochaine facture : vous n'avez rien à faire.",
          "Pour décrocher vos premiers chantiers : complétez votre fiche (photos, présentation, diplômes), répondez vite aux demandes et envoyez vos devis sous 72 heures. Besoin d'un coup de main ? Écrivez-nous depuis la page Contact.",
        ],
        quote: null,
        cta: { label: "Compléter ma fiche", url: link("/pro/profil") },
      };
    }
    // Partenaire recommandé par un artisan du chantier (ADR 0174) : le particulier décide de le
    // contacter ; le partenaire ne voit rien de la demande avant.
    case "recommandation_partenaire": {
      const from = text(data, "artisan") ?? "Un artisan de votre chantier";
      const partner = text(data, "partenaire") ?? "un de ses partenaires";
      const trade = text(data, "metier");
      const projectId = uuid(data, "project_id");
      return {
        subject: `${from} vous recommande un artisan`,
        preview: `${partner}${trade ? ` (${trade.toLowerCase()})` : ""}, son partenaire sur MENAO.`,
        title: "Un artisan recommandé pour votre chantier",
        paragraphs: [
          hello(ctx.firstName),
          `${from} vous recommande ${partner}${trade ? `, ${trade.toLowerCase()}` : ""}, son partenaire sur MENAO.`,
          `${partner} ne voit rien de votre demande tant que vous ne la contactez pas. Chaque artisan établit son propre devis.`,
        ],
        quote: null,
        cta: {
          label: "Voir l'artisan recommandé",
          url: link(projectId ? `/recherche/${projectId}/artisans` : "/mon-espace"),
        },
      };
    }
    // Proposition de parrainer un confrère (ADR 0161) : premier chantier signé, début du 3e mois,
    // avis 5 étoiles. L'objet et l'aperçu, repris par l'application, ne parlent pas de
    // l'abonnement (règle 10) ; l'e-mail, si.
    case "parrainage_suggestion": {
      const moment = text(data, "moment");
      return {
        subject:
          moment === "premier_chantier"
            ? "Bravo pour ce chantier !"
            : moment === "avis_5_etoiles"
              ? "Un nouvel avis 5 étoiles, bravo !"
              : "Un confrère mérite aussi des clients ?",
        preview:
          "Vous connaissez un artisan qui mérite aussi des clients ? Parrainez-le sur MENAO.",
        title: "Parrainez un confrère",
        paragraphs: [
          hello(ctx.firstName),
          moment === "premier_chantier"
            ? "Bravo pour ce chantier signé grâce à MENAO !"
            : moment === "avis_5_etoiles"
              ? "Un client vient de vous laisser un avis 5 étoiles : bravo pour ce travail !"
              : "Merci de votre confiance depuis votre arrivée sur MENAO.",
          "Vous connaissez un artisan qui mérite aussi des clients ? Envoyez-lui votre lien ou votre code de parrainage : il reçoit un cadeau de bienvenue à la validation de son dossier.",
          "Pour vous, 1 mois d'abonnement offert dès son premier paiement, jusqu'à 10 par an.",
        ],
        quote: null,
        cta: { label: "Parrainer un confrère", url: link("/pro/partager?onglet=parrainage") },
      };
    }
    // Aucune demande sans réponse (ADR 0156) : relances de l'artisan à 24 h et 48 h.
    case "demande_relance": {
      const client = text(data, "client") ?? "Un particulier";
      const ville = text(data, "ville");
      const expiry = moment(text(data, "expire_le"));
      const requestId = uuid(data, "request_id");
      const last = data.etape === 2;
      return {
        subject: last
          ? "Dernier rappel : une demande attend votre réponse"
          : "Une demande attend votre réponse",
        preview: expiry
          ? `Répondez avant le ${expiry.day} à ${expiry.time}.`
          : "Fixez un rendez-vous ou refusez la demande.",
        title: last ? "Dernier rappel avant l'expiration" : "Une demande attend votre réponse",
        paragraphs: [
          hello(ctx.firstName),
          `${client} attend votre réponse pour son projet ${quoted(titre)}${ville ? ` ${aLieu(ville)}` : ""}.`,
          expiry
            ? `Sans réponse avant le ${expiry.day} à ${expiry.time}, la demande expirera et le client se tournera vers d'autres artisans.`
            : "Sans réponse, la demande expirera et le client se tournera vers d'autres artisans.",
          "Fixez un rendez-vous ou refusez la demande : une réponse rapide compte dans votre score MENAO.",
        ],
        quote: null,
        cta: {
          label: "Répondre à la demande",
          url: link(requestId ? `/pro/demandes/${requestId}` : "/pro/demandes"),
        },
      };
    }
    // Plus aucun artisan n'attend de répondre (ADR 0156) : d'autres artisans peuvent recevoir la demande.
    case "demande_sans_reponse": {
      const projectId = uuid(data, "project_id");
      const ville = text(data, "ville");
      const allRefused = data.tous_refus === true;
      // Demande directe (ADR 0198) : un seul artisan contacté.
      const one = integer(data, "artisans") === 1;
      const who = one ? "L'artisan contacté" : "Les artisans contactés";
      const refused = one ? "n'a pas pu donner suite" : "n'ont pas pu donner suite";
      const late = one ? "n'a pas répondu" : "n'ont pas répondu";
      return {
        subject: "Votre demande : d'autres artisans peuvent vous répondre",
        preview: allRefused ? `${who} ${refused}.` : `${who} ${late} à temps.`,
        title: "Trouvons un autre artisan",
        paragraphs: [
          hello(ctx.firstName),
          allRefused
            ? `${who} pour votre projet ${quoted(titre)} ${refused}.`
            : `${who} pour votre projet ${quoted(titre)} ${late} dans les 72 heures.`,
          `D'autres artisans vérifiés${ville ? ` du secteur ${deLieu(ville)}` : ""} peuvent recevoir votre demande : choisissez-les en un clic, sans tout ressaisir.`,
          "L'équipe MENAO est prévenue et peut aussi vous aider à trouver le bon artisan.",
        ],
        quote: null,
        cta: {
          label: "Choisir d'autres artisans",
          url: link(projectId ? `/recherche/${projectId}/artisans` : "/mon-espace"),
        },
      };
    }
    case "reponse_contact": {
      // Réponse de l'équipe à un déclarant sans compte (page Contact, candidature partenaire,
      // ADR 0140) : pas d'espace où la lire, donc son texte est dans l'e-mail.
      return {
        subject: "Réponse de l'équipe MENAO à votre message",
        preview: `À propos ${deMot(quoted(text(data, "titre") ?? "votre message"))}.`,
        title: "L'équipe MENAO vous a répondu",
        paragraphs: [
          hello(ctx.firstName),
          `Voici la réponse de l'équipe MENAO à votre message ${quoted(text(data, "titre") ?? "votre message")} :`,
        ],
        quote: text(data, "message"),
        postscript:
          "Pour poursuivre l'échange, écrivez-nous depuis la page Contact, en reprenant l'objet de ce message.",
        cta: { label: "Nous écrire", url: link("/contact") },
      };
    }
    case "dossier_valide": {
      // F-50 : dossier validé ; visible seulement avec un abonnement et des paiements actifs (F-14).
      const missing = [
        data.abonnement === false && "choisir votre formule d'abonnement",
        data.paiements === false && "activer vos paiements",
      ].filter((step): step is string => typeof step === "string");
      return {
        subject: "Votre dossier MENAO est validé",
        preview:
          missing.length > 0
            ? "Plus qu'une étape pour apparaître dans les recherches."
            : "Votre profil est visible des particuliers de votre zone.",
        title: "Bienvenue chez MENAO, votre dossier est validé !",
        paragraphs: [
          hello(ctx.firstName),
          "Bonne nouvelle : l'équipe MENAO a vérifié votre dossier et l'a validé.",
          missing.length > 0
            ? `Pour apparaître dans les recherches des particuliers, il vous reste à ${missing.join(" et à ")}.`
            : "Votre profil est maintenant visible : les particuliers de votre zone peuvent vous envoyer leurs demandes de chantier.",
        ],
        quote: text(data, "motif"),
        cta:
          missing.length > 0
            ? { label: "Terminer mon inscription", url: link("/pro/onboarding") }
            : { label: "Accéder à mon espace pro", url: link("/pro/tableau-de-bord") },
      };
    }
    case "dossier_refuse": {
      const motif = text(data, "motif");
      return {
        subject: "Votre dossier MENAO n'a pas été validé",
        preview: "Le motif et les étapes pour le corriger sont dans votre espace.",
        title: "Votre dossier n'a pas été validé",
        paragraphs: [
          hello(ctx.firstName),
          motif
            ? "L'équipe MENAO a examiné votre dossier et ne peut pas le valider en l'état. Voici son message :"
            : "L'équipe MENAO a examiné votre dossier et ne peut pas le valider en l'état. Le motif est indiqué dans votre espace.",
          "Vous pouvez corriger votre dossier et le renvoyer en vérification.",
        ],
        quote: motif,
        cta: { label: "Modifier mon dossier", url: link("/pro/onboarding") },
      };
    }
    case "dossier_complement": {
      const motif = text(data, "motif");
      return {
        subject: "Complément demandé pour votre dossier MENAO",
        preview: "Quelques éléments à compléter avant la validation.",
        title: "Votre dossier est presque complet",
        paragraphs: [
          hello(ctx.firstName),
          motif
            ? "L'équipe MENAO a besoin d'un complément pour valider votre dossier :"
            : "L'équipe MENAO a besoin d'un complément pour valider votre dossier. Le détail est indiqué dans votre espace.",
          "Complétez votre dossier, puis renvoyez-le en vérification.",
        ],
        quote: motif,
        cta: { label: "Compléter mon dossier", url: link("/pro/onboarding") },
      };
    }
    case "document_refuse": {
      // F-51 : document déposé pour un renouvellement, refusé par l'équipe.
      const doc = DOCUMENTS[text(data, "document") ?? ""] ?? "document";
      const motif = text(data, "motif");
      return {
        subject: `Document refusé : ${doc}`,
        preview: "Déposez un nouveau document depuis votre espace.",
        title: "Document refusé",
        paragraphs: [
          hello(ctx.firstName),
          motif
            ? `L'équipe MENAO n'a pas pu accepter le document déposé (${doc}). Voici son message :`
            : `L'équipe MENAO n'a pas pu accepter le document déposé (${doc}).`,
          "Déposez un nouveau document depuis votre espace pro : l'équipe le vérifiera rapidement.",
        ],
        quote: motif,
        cta: { label: "Déposer un nouveau document", url: link("/pro/onboarding/documents") },
      };
    }
    case "document_a_renouveler": {
      // F-51 : relances à J-30, J-15 puis J-7 (ADR 0122) ; « urgent » à 7 jours ou moins.
      const type = text(data, "document") ?? "";
      const doc = DOCUMENTS[type] ?? "document";
      const insurance = SUSPENDING.includes(type);
      const days = integer(data, "jours");
      const urgent = days !== null && days <= 7;
      return {
        subject: `${urgent ? "Urgent : votre" : "Votre"} ${doc} expire ${deadline(data)}`,
        preview: insurance
          ? "Déposez la nouvelle attestation pour rester visible des particuliers."
          : "Déposez un document en cours de validité.",
        title: urgent
          ? "Plus que quelques jours pour renouveler votre document"
          : "Pensez à renouveler votre document",
        paragraphs: [
          hello(ctx.firstName),
          `Votre ${doc} expire ${deadline(data)}.`,
          insurance
            ? "Déposez dès maintenant votre nouvelle attestation : sans document à jour à l'échéance, votre profil sera suspendu automatiquement et vous n'apparaîtrez plus dans les recherches des particuliers."
            : "Déposez dès maintenant un document en cours de validité pour que votre dossier reste à jour.",
          "L'équipe MENAO vérifie le nouveau document, qui remplace ensuite l'ancien.",
        ],
        quote: null,
        cta: { label: "Déposer le nouveau document", url: link("/pro/onboarding/documents") },
      };
    }
    case "document_a_renouveler_equipe": {
      // F-51 : copie à l'équipe (documents dont l'expiration suspend l'artisan : assurances,
      // attestation URSSAF), pour le suivi des échéances.
      const doc = DOCUMENTS[text(data, "document") ?? ""] ?? "document";
      const entreprise = text(data, "entreprise") ?? "Un artisan";
      return {
        subject: `Document à renouveler : ${entreprise}`,
        preview: `${entreprise} : ${doc}, échéance ${deadline(data)}.`,
        title: "Document à renouveler",
        paragraphs: [
          hello(ctx.firstName),
          `${entreprise} doit renouveler son ${doc}, qui expire ${deadline(data)}.`,
          "L'artisan a été relancé par e-mail. Sans nouveau document validé à l'échéance, son profil sera suspendu automatiquement.",
        ],
        quote: null,
        cta: { label: "Voir les échéances", url: link("/admin/conformite/echeances") },
      };
    }
    case "compte_radie": {
      // Radiation (ADR 0114) : exclusion définitive décidée par l'équipe, motif cité, contact.
      return {
        subject: "Votre compte MENAO a été radié",
        preview: "L'équipe MENAO a décidé de vous retirer du réseau.",
        title: "Votre compte a été radié",
        paragraphs: [
          hello(ctx.firstName),
          "L'équipe MENAO a décidé de vous retirer définitivement du réseau, pour ce motif :",
          "Votre profil n'apparaît plus auprès des particuliers. Vous gardez l'accès à vos chantiers en cours et à vos factures.",
          "Pour toute question, écrivez à l'équipe MENAO.",
        ],
        quote: text(data, "motif"),
        cta: { label: "Écrire à l'équipe MENAO", url: link("/contact") },
      };
    }
    case "compte_suspendu": {
      // Deux plaintes de clients en 12 mois (ADR 0158) : suspension le temps de l'enquête.
      if (text(data, "par") === "plaintes") {
        return {
          subject: "Votre profil MENAO est suspendu le temps d'une vérification",
          preview: "Deux clients ont signalé un problème : l'équipe qualité examine la situation.",
          title: "Votre profil est suspendu",
          paragraphs: [
            hello(ctx.firstName),
            "Deux de vos clients ont signalé un problème sur un chantier ces derniers mois. Comme le prévoit la charte qualité, votre profil est suspendu le temps que l'équipe qualité examine la situation.",
            "Vous n'apparaissez plus dans les recherches des particuliers. Vos chantiers en cours ne changent pas.",
            "L'équipe MENAO vous contacte pour recueillir votre version. Vous pouvez aussi lui écrire dès maintenant.",
          ],
          quote: null,
          cta: { label: "Écrire à l'équipe MENAO", url: link("/contact") },
        };
      }
      // Suspension décidée par l'équipe (ADR 0047) : motif cité, contact.
      if (text(data, "par") === "equipe") {
        return {
          subject: "Votre profil MENAO est suspendu",
          preview: "L'équipe MENAO a suspendu votre profil.",
          title: "Votre profil est suspendu",
          paragraphs: [
            hello(ctx.firstName),
            "L'équipe MENAO a suspendu votre profil, pour ce motif :",
            "Vous n'apparaissez plus dans les recherches des particuliers. Vos chantiers en cours ne changent pas.",
            "Pour en parler ou contester cette décision, écrivez à l'équipe MENAO.",
          ],
          quote: text(data, "motif"),
          cta: { label: "Écrire à l'équipe MENAO", url: link("/contact") },
        };
      }
      // F-51 : suspension automatique, document obligatoire expiré (assurance ou attestation
      // URSSAF) sans renouvellement validé.
      const documents = Array.isArray(data.documents)
        ? data.documents.flatMap((d) =>
            typeof d === "string" && DOCUMENTS[d] ? [DOCUMENTS[d]] : [],
          )
        : [];
      return {
        subject: "Votre profil MENAO est suspendu",
        preview: "Document expiré : déposez votre attestation à jour pour être de nouveau visible.",
        title: "Votre profil est suspendu",
        paragraphs: [
          hello(ctx.firstName),
          documents.length > 0
            ? `Votre profil est suspendu car un document obligatoire n'est plus à jour : ${documents.join(", ")}.`
            : "Votre profil est suspendu car un document obligatoire n'est plus à jour.",
          "Vous n'apparaissez plus dans les recherches des particuliers. Vos chantiers en cours ne changent pas.",
          "Déposez votre attestation à jour : dès que l'équipe MENAO l'a validée, la suspension est levée automatiquement.",
        ],
        quote: null,
        cta: { label: "Déposer mon attestation à jour", url: link("/pro/onboarding/documents") },
      };
    }
    case "equipe_nouveau_ticket":
    case "equipe_ticket_en_retard": {
      // Alertes de l'équipe (ADR 0050) : objet du ticket cité, lien vers sa page du back-office.
      const ticketId = text(data, "ticket_id");
      const label = TICKET_TYPES[text(data, "type") ?? ""] ?? "ticket";
      const late = type === "equipe_ticket_en_retard";
      return {
        subject: `${late ? "Ticket en retard" : "Nouveau ticket"} : ${label}`,
        preview: late ? "Le délai de réponse est dépassé." : "Un nouveau ticket attend l'équipe.",
        title: late ? "Ticket en retard" : "Nouveau ticket",
        paragraphs: [
          hello(ctx.firstName),
          late
            ? `Le délai de réponse de ce ticket est dépassé : ${label}.`
            : `Un nouveau ticket attend l'équipe MENAO : ${label}.`,
        ],
        quote: text(data, "objet"),
        cta: {
          label: "Ouvrir le ticket",
          url: link(ticketId ? `/admin/tickets/${ticketId}` : "/admin/tickets"),
        },
      };
    }
    case "equipe_cout_assistante": {
      const rows = (Array.isArray(data.artisans) ? data.artisans : []).flatMap((row) => {
        const { entreprise, cout_centimes: cents } = (row ?? {}) as Record<string, unknown>;
        return typeof entreprise === "string" && typeof cents === "number"
          ? [`${entreprise} : ${euros.format(cents / 100)}`]
          : [];
      });
      const several = rows.length > 1;
      return {
        subject: several
          ? `L'assistante coûte cher chez ${rows.length} artisans`
          : "L'assistante coûte cher chez un artisan",
        preview: "Plus de 30 € dans le mois, ou plus de 100 € en Ultimate.",
        title: "Une assistante très sollicitée",
        paragraphs: [
          hello(ctx.firstName),
          `${several ? "Ces artisans dépassent" : "Cet artisan dépasse"} le coût prévu dans le mois : 30 € en Base et en Premium, 100 € en Ultimate. C'est une estimation, et rien n'est bloqué.`,
          ...rows.slice(0, 10),
          ...(rows.length > 10 ? [`Et ${rows.length - 10} de plus.`] : []),
        ],
        quote: null,
        cta: { label: "Voir l'utilisation", url: link("/admin/abonnements/recharges") },
      };
    }
    case "equipe_dossier_a_verifier": {
      const artisanId = text(data, "artisan_id");
      const entreprise = text(data, "entreprise") ?? "Un artisan";
      return {
        subject: `Dossier artisan à vérifier : ${entreprise}`,
        preview: `${entreprise} a envoyé son dossier en vérification.`,
        title: "Dossier artisan à vérifier",
        paragraphs: [
          hello(ctx.firstName),
          `${entreprise} a envoyé son dossier : documents, SIRET et assurances sont à vérifier.`,
        ],
        quote: null,
        cta: {
          label: "Vérifier le dossier",
          url: link(artisanId ? `/admin/artisans/${artisanId}` : "/admin/artisans"),
        },
      };
    }
    case "equipe_nouvelle_candidature": {
      // Nouvelle candidature « Devenir commercial MENAO » (F-188, ADR 0389) : e-mail et cloche.
      const candidateId = text(data, "candidate_id");
      const name =
        [text(data, "prenom"), text(data, "nom")].filter(Boolean).join(" ") || "Un candidat";
      const sector = text(data, "secteur");
      const withCv = data.cv === true;
      return {
        subject: `Nouvelle candidature de commercial : ${name}`,
        preview: `${name}${sector ? ` (${sector})` : ""} veut devenir commercial MENAO.`,
        title: "Nouvelle candidature de commercial",
        paragraphs: [
          hello(ctx.firstName),
          `${name}${sector ? `, secteur ${sector},` : ""} vient de postuler sur la page « Devenir commercial MENAO »${withCv ? ", avec son CV" : ", sans CV"}.`,
          "Sa candidature vous attend dans le back-office, rubrique Apporteurs, onglet Candidats.",
        ],
        quote: null,
        cta: {
          label: "Voir la candidature",
          url: link(candidateId ? `/admin/candidats/${candidateId}` : "/admin/candidats"),
        },
      };
    }
    case "conseiller_prime": {
      // Prime d'un conseiller créée (ADR 0396) : dossier validé ou premier paiement de l'abonnement.
      const name = text(data, "entreprise") ?? "Un de vos artisans";
      const subscribed = data.kind === "abonnement";
      // Conseiller salarié (ADR 0645) : la nouvelle, sans prime ni gains.
      const employee = data.salarie === true;
      const plus = amount(data, "montant_centimes")?.replace(/,00\s/, "\u00a0");
      const title = `${name} ${subscribed ? "devient abonné" : "est validé"}${plus ? ` : +${plus}` : ""}`;
      return {
        subject: title,
        preview: subscribed
          ? employee
            ? "Sa formule a commencé."
            : "Sa formule a commencé : votre prime d'abonnement est comptée."
          : "Son dossier est accepté par l'équipe MENAO.",
        title,
        paragraphs: [
          hello(ctx.firstName),
          subscribed
            ? `${name}, inscrit avec votre code, vient de payer son abonnement pour la première fois.${plus ? ` Votre prime d'abonnement ${deMot(plus)} est comptée.` : ""}`
            : `Bonne nouvelle : le dossier ${deMot(name)}, inscrit avec votre code, vient d'être validé par l'équipe MENAO.${plus ? ` Votre prime de validation ${deMot(plus)} est comptée.` : ""}`,
          subscribed
            ? "Merci pour votre accompagnement."
            : employee
              ? "Appelez-le pour l'aider à bien démarrer."
              : "S'il devient abonné à la fin de ses 2 mois d'essai, une prime d'abonnement s'ajoutera selon sa formule.",
        ],
        quote: null,
        cta: employee
          ? { label: "Voir mes artisans", url: link("/commercial/artisans") }
          : { label: "Voir mes gains", url: link("/commercial/gains") },
      };
    }
    case "conseiller_relance": {
      // Artisan d'un conseiller bloqué depuis quelques jours (ADR 0396).
      const name = text(data, "entreprise") ?? "Un de vos artisans";
      const days = integer(data, "jours");
      const steps = Array.isArray(data.etapes)
        ? data.etapes
            .filter((x): x is string => typeof x === "string")
            .map((x) => STEP_LABELS[x] ?? x)
        : [];
      const since = days && days > 1 ? ` depuis ${days}\u00a0jours` : "";
      return {
        subject: `${name} bloqué${since}`,
        preview: steps.length
          ? `Il manque : ${steps.join(", ")}. Un message est prêt pour le relancer.`
          : "Un message est prêt pour le relancer.",
        title: `${name} bloqué${since}`,
        paragraphs: [
          hello(ctx.firstName),
          `Le dossier ${deMot(name)}, inscrit avec votre code, n'avance plus${since}.${steps.length ? ` Il manque : ${steps.join(", ")}.` : ""}`,
          "Sur votre Accueil, un message est prêt pour le relancer depuis votre téléphone.",
        ],
        quote: null,
        cta: { label: "Le relancer", url: link("/commercial/journee#vos-artisans") },
      };
    }
    case "equipe_aide_demandee":
    case "conseiller_aide": {
      // « Besoin d'aide ? » (ADR 0521) : le bureau rappelle, le commercial est prévenu aussi.
      const team = type === "equipe_aide_demandee";
      const name = text(data, "entreprise") ?? text(data, "nom") ?? "Un artisan";
      const step = GUIDE_STEP_LABELS[text(data, "etape") ?? ""];
      const visio = text(data, "moyen") === "visio";
      const at = moment(text(data, "heure"));
      const when = at ? `${visio ? "Visio" : "Appel"} ${at.day} à ${at.time}.` : null;
      // Demande faite sans compte, depuis les pages Pro.
      const callback = uuid(data, "ticket_id") !== null;
      const need = callback
        ? `${name} attend un appel.`
        : `${name} a besoin d'aide${step ? ` à l'étape ${step}` : " dans son inscription"}.`;
      const changed = data.changee === true;
      return {
        subject: !team
          ? "Un de vos artisans demande de l'aide"
          : changed
            ? "Heure changée"
            : visio
              ? "Visio demandée"
              : "Artisan à appeler",
        preview: [need, when].filter(Boolean).join(" "),
        title: !team
          ? "Un de vos artisans demande de l'aide"
          : changed
            ? "Heure changée"
            : visio
              ? "Visio demandée"
              : "Artisan à appeler",
        paragraphs: [
          hello(ctx.firstName),
          need,
          ...(when ? [when] : []),
          team
            ? "Son numéro, son étape et quoi lui dire sont dans « À appeler »."
            : "L'équipe s'en occupe. Si vous êtes à côté de lui, vous pouvez l'aider tout de suite.",
        ],
        quote: null,
        cta: team
          ? { label: "Voir qui appeler", url: link("/admin/appels") }
          : { label: "Voir mes artisans", url: link("/commercial/journee#vos-artisans") },
      };
    }
    case "aide_visio": {
      // Lien de la visio : direct dans l'e-mail ; dans l'application, la page où l'attend le bouton.
      const at = moment(text(data, "heure"));
      const meet = text(data, "lien");
      const now = data.maintenant === true;
      const title = now || !at ? "Votre visio commence" : `Votre visio, ${at.day} à ${at.time}`;
      return {
        subject: title,
        preview: now
          ? "L'équipe MENAO vous attend."
          : "Une personne de l'équipe fait l'étape avec vous.",
        title,
        paragraphs: [
          hello(ctx.firstName),
          now
            ? "L'équipe MENAO vous attend en visio."
            : "Une personne de l'équipe MENAO vous attend en visio pour faire l'étape avec vous.",
          "Le lien s'ouvre dans votre navigateur. Vous le retrouvez aussi dans votre inscription, où vous pouvez changer l'heure ou annuler.",
        ],
        quote: null,
        cta: {
          label: "Rejoindre la visio",
          url:
            ctx.siteUrl && meet && MEET_LINK.test(meet)
              ? meet
              : link("/pro/onboarding?aide=ouvrir"),
        },
      };
    }
    case "aide_injoignable":
      return {
        subject: "Nous avons essayé de vous appeler",
        preview: "Choisissez une autre heure en un geste.",
        title: "Nous avons essayé de vous appeler",
        paragraphs: [
          hello(ctx.firstName),
          "Une personne de l'équipe MENAO vient de vous appeler pour vous aider dans votre inscription, sans réussir à vous joindre.",
          "Choisissez l'heure qui vous arrange. Sinon, nous vous rappelons au prochain jour ouvré.",
        ],
        quote: null,
        cta: { label: "Choisir une heure", url: link("/pro/onboarding?aide=ouvrir") },
      };
    case "aide_lien": {
      const step = text(data, "etape");
      const label = GUIDE_STEP_LABELS[step ?? ""];
      const video = text(data, "quoi") === "video";
      return {
        subject: video ? "La vidéo de votre étape" : "Reprenez votre inscription ici",
        preview: label ? `Étape ${label}.` : "Tout ce que vous avez rempli est enregistré.",
        title: video ? "La vidéo de votre étape" : "Reprenez votre inscription ici",
        paragraphs: [
          hello(ctx.firstName),
          video
            ? `La vidéo est sur la page de l'étape${label ? ` ${label}` : ""}.`
            : `Ce lien ouvre votre inscription${label ? ` à l'étape ${label}` : ""}. Tout ce que vous avez rempli est enregistré.`,
        ],
        quote: null,
        cta: {
          label: video ? "Voir la vidéo" : "Reprendre mon inscription",
          url: link(guideStepUrl(step)),
        },
      };
    }
    case "conseiller_fin_essai": {
      // Fin d'essai proche d'un artisan du conseiller (ADR 0396).
      const name = text(data, "entreprise") ?? "Un de vos artisans";
      const days = integer(data, "jours");
      const when = days === null ? "bientôt" : days <= 1 ? "demain" : `dans ${days}\u00a0jours`;
      return {
        subject: `Fin d'essai ${when} : ${name}`,
        preview: "Un appel pour l'aider à bien continuer.",
        title: `Fin d'essai ${when} : ${name}`,
        paragraphs: [
          hello(ctx.firstName),
          `L'essai ${deMot(name)}, inscrit avec votre code, se termine ${when}. Un appel pour prendre de ses nouvelles et l'aider à régler sa fiche et ses disponibilités.`,
        ],
        quote: null,
        cta: { label: "L'appeler", url: link("/commercial/journee#vos-artisans") },
      };
    }
    case "conseiller_lien": {
      // Lien d'inscription préparé pas encore ouvert (ADR 0396).
      const name = text(data, "entreprise") ?? "Un artisan";
      return {
        subject: `${name} n'a pas ouvert son lien`,
        preview: "Renvoyez-lui le lien depuis votre téléphone.",
        title: `${name} n'a pas ouvert son lien`,
        paragraphs: [
          hello(ctx.firstName),
          `Le lien d'inscription que vous avez préparé pour ${name} n'est pas encore ouvert. Il expire au bout de 7 jours : vous pouvez le lui renvoyer depuis « Inscrire un artisan ».`,
        ],
        quote: null,
        cta: { label: "Renvoyer le lien", url: link("/commercial/inscriptions") },
      };
    }
    case "conseiller_releve": {
      // Relevé des primes du mois, émis le 25 (contrat, article 11 ; ADR 0397).
      const total = amount(data, "total_centimes");
      const count = integer(data, "primes");
      const id = text(data, "statement_id");
      const title = total ? `Votre relevé est prêt : ${total}` : "Votre relevé est prêt";
      return {
        subject: title,
        preview: "Émettez votre facture avant le 28 pour être payé à la fin du mois.",
        title,
        paragraphs: [
          hello(ctx.firstName),
          `Votre relevé des primes du mois est disponible${count ? ` (${count} prime${count > 1 ? "s" : ""})` : ""}.`,
          "Votre facture est préparée à partir du relevé : vérifiez-la et émettez-la en un toucher, ou déposez la vôtre. Reçue avant le 28, elle est payée par virement le dernier jour du mois.",
        ],
        quote: null,
        cta: {
          label: "Voir mon relevé",
          url: link(id ? `/commercial/resultats/releve/${id}` : "/commercial/gains"),
        },
      };
    }
    case "conseiller_contact": {
      // Contact chaud dans le secteur du conseiller (ADR 0399) : réservé 48 h à son secteur.
      const name = text(data, "entreprise") ?? "Un artisan";
      const pub = data.source === "pub";
      const title = `Contact chaud : ${name}`;
      return {
        subject: title,
        preview: pub
          ? data.salarie === true
            ? "Venu de nos publicités. Réservé 48 h à votre secteur."
            : "Venu de nos publicités : prime publicité à la validation s'il s'inscrit avec vous."
          : "Il a commencé son inscription sans la finir. Réservé 48 h à votre secteur.",
        title,
        paragraphs: [
          hello(ctx.firstName),
          pub
            ? `${name}, dans votre secteur, est venu de nos publicités. Il vous est réservé pendant 48 heures : appelez-le dans la journée.`
            : `${name}, dans votre secteur, a commencé son inscription sans la finir. Il vous est réservé pendant 48 heures : appelez-le dans la journée.`,
          "Touchez « Je m'en occupe » pour voir son numéro et ce qui lui manque.",
        ],
        quote: null,
        cta: { label: "Voir le contact", url: link("/commercial/contacts-chauds") },
      };
    }
    case "conseiller_annonce": {
      // Annonce MENAO importante (ADR 0399).
      const title = text(data, "titre") ?? "Une annonce de MENAO";
      return {
        subject: `Annonce MENAO : ${title}`,
        preview: "À lire dans votre espace.",
        title,
        paragraphs: [
          hello(ctx.firstName),
          "L'équipe MENAO a publié une annonce importante dans votre espace.",
        ],
        quote: null,
        cta: { label: "Lire l'annonce", url: link("/commercial/annonces") },
      };
    }
    case "conseiller_livret": {
      // L'artisan a ouvert la présentation envoyée par son conseiller (ADR 0673).
      const name = text(data, "entreprise") ?? "Un artisan";
      const title = `${name} a ouvert votre présentation`;
      const artisan = text(data, "artisan_id");
      const prospect = text(data, "prospect_id");
      return {
        subject: title,
        preview: "C'est le bon moment pour l'appeler.",
        title,
        paragraphs: [
          hello(ctx.firstName),
          `${name} vient d'ouvrir la présentation que vous lui avez envoyée.`,
          "C'est le bon moment pour l'appeler et répondre à ses questions.",
        ],
        quote: null,
        cta: {
          label: "Voir sa fiche",
          url: link(
            artisan
              ? `/commercial/artisans/${artisan}`
              : prospect
                ? `/commercial/prospects/${prospect}`
                : "/commercial/presentation",
          ),
        },
      };
    }
    case "conseiller_mot": {
      // Mot d'un artisan, ou bravo du responsable, dans le livre d'or (ADR 0673).
      const author = text(data, "auteur") ?? "Un artisan";
      const company = text(data, "entreprise");
      const bravo = data.bravo === true;
      const title = bravo ? `Un bravo de ${author}` : `Un mot ${deMot(author)} pour vous`;
      return {
        subject: title,
        preview: "À lire dans votre livre d'or.",
        title,
        paragraphs: [
          hello(ctx.firstName),
          bravo
            ? `${author} vous a laissé un bravo dans votre livre d'or.`
            : `${author}${company ? ` (${company})` : ""} vous a écrit un mot dans votre livre d'or.`,
        ],
        quote: null,
        cta: { label: "Lire le mot", url: link("/commercial/livre-dor") },
      };
    }
    case "conseiller_urssaf": {
      // Attestation de vigilance Urssaf d'un conseiller, à renouveler tous les 6 mois (ADR 0394).
      const until = dateDay(text(data, "expire_le"));
      return {
        subject: "Votre attestation Urssaf est à renouveler",
        preview: until
          ? `Elle n'est plus valable après le ${until}.`
          : "Elle arrive au bout de ses 6 mois.",
        title: "Votre attestation Urssaf est à renouveler",
        paragraphs: [
          hello(ctx.firstName),
          until
            ? `Votre attestation de vigilance Urssaf arrive au bout de ses 6 mois : elle n'est plus valable après le ${until}.`
            : "Votre attestation de vigilance Urssaf arrive au bout de ses 6 mois.",
          "Téléchargez la nouvelle sur votre espace Urssaf, puis déposez-la dans « Bien démarrer » : une photo suffit.",
        ],
        quote: null,
        cta: { label: "Déposer mon attestation", url: link("/commercial/demarrer") },
      };
    }
    case "acces_suspendu":
      // Accès au compte suspendu par l'équipe (ADR 0048) : motif cité, contact.
      return {
        subject: "L'accès à votre compte MENAO est suspendu",
        preview: "L'équipe MENAO a suspendu l'accès à votre compte.",
        title: "Accès à votre compte suspendu",
        paragraphs: [
          hello(ctx.firstName),
          "L'équipe MENAO a suspendu l'accès à votre compte, pour ce motif :",
          "Vous ne pouvez plus vous connecter pour le moment. Vos données sont conservées.",
          "Pour en parler ou contester cette décision, écrivez à l'équipe MENAO.",
        ],
        quote: text(data, "motif"),
        cta: { label: "Écrire à l'équipe MENAO", url: link("/contact") },
      };
    case "acces_retabli":
      return {
        subject: "L'accès à votre compte MENAO est rétabli",
        preview: "Vous pouvez de nouveau vous connecter.",
        title: "Accès à votre compte rétabli",
        paragraphs: [
          hello(ctx.firstName),
          "L'équipe MENAO a rétabli l'accès à votre compte : vous pouvez de nouveau vous connecter.",
        ],
        quote: null,
        cta: { label: "Me connecter", url: link("/connexion") },
      };
    case "compte_reactive": {
      const visible = data.visible === true;
      return {
        subject: "Votre profil MENAO est de nouveau actif",
        preview: visible
          ? "Vous apparaissez de nouveau dans les recherches."
          : "Assurances à jour : la suspension de votre profil est levée.",
        title: "La suspension de votre profil est levée",
        paragraphs: [
          hello(ctx.firstName),
          text(data, "par") === "equipe"
            ? "L'équipe MENAO a levé la suspension de votre profil."
            : "Votre nouvelle attestation a été validée : vos assurances sont à jour et la suspension de votre profil est levée.",
          visible
            ? "Vous apparaissez de nouveau dans les recherches des particuliers de votre zone."
            : "Pour apparaître de nouveau dans les recherches, vérifiez votre formule et vos paiements dans votre espace pro.",
        ],
        quote: null,
        cta: { label: "Accéder à mon espace pro", url: link("/pro/tableau-de-bord") },
      };
    }
    // Recrutement des conseillers MENAO (ADR 0380) : réunion d'information en visio.
    case "recrutement_reunion":
    case "recrutement_rappel": {
      const when = moment(text(data, "debut"));
      const duree = integer(data, "duree") ?? 30;
      const visio = text(data, "lien");
      const jeton = uuid(data, "jeton");
      const at = when ? `le ${when.day} à ${when.time}` : "à la date prévue";
      const change = jeton
        ? `Un empêchement ? Choisissez une autre réunion : ${link(`/devenir-conseiller/reunion?t=${jeton}`)}`
        : "Un empêchement ? Écrivez-nous depuis la page Contact.";
      const join = { label: "Rejoindre la réunion", url: visio ?? link("/devenir-conseiller") };
      if (type === "recrutement_reunion") {
        return {
          subject: when
            ? `Votre réunion d'information MENAO : ${when.day} à ${when.time}`
            : "Votre réunion d'information MENAO",
          preview: `${duree}\u00a0minutes en visio avec l'équipe MENAO.`,
          title: "Votre réunion d'information est réservée",
          paragraphs: [
            hello(ctx.firstName),
            `Merci pour votre candidature. Votre réunion d'information en visio a lieu ${at}, pendant ${duree}\u00a0minutes.`,
            "Au programme : MENAO, l'outil du conseiller et vos gains, puis vos questions. Caméra facultative. Le lien de la visio est ci-dessous ; un rappel vous arrive la veille et une heure avant.",
            change,
          ],
          quote: null,
          cta: join,
        };
      }
      const heure = text(data, "moment") === "heure";
      return {
        subject: heure
          ? "Dans une heure : votre réunion d'information MENAO"
          : when
            ? `Demain à ${when.time} : votre réunion d'information MENAO`
            : "Demain : votre réunion d'information MENAO",
        preview: `${duree}\u00a0minutes en visio avec l'équipe MENAO.`,
        title: heure ? "Votre réunion commence dans une heure" : "Votre réunion, c'est demain",
        paragraphs: [
          hello(ctx.firstName),
          `Petit rappel : votre réunion d'information MENAO a lieu ${at}, en visio, pendant ${duree}\u00a0minutes.`,
          change,
        ],
        quote: null,
        cta: join,
      };
    }
    case "recrutement_annulation": {
      const when = moment(text(data, "debut"));
      const jeton = uuid(data, "jeton");
      return {
        subject: "Votre réunion d'information MENAO est annulée",
        preview: "Choisissez une autre réunion en un clic.",
        title: "Réunion annulée : choisissez-en une autre",
        paragraphs: [
          hello(ctx.firstName),
          when
            ? `Nous sommes désolés : la réunion d'information du ${when.day} à ${when.time} est annulée.`
            : "Nous sommes désolés : votre réunion d'information est annulée.",
          "Votre candidature reste enregistrée. Choisissez une autre réunion, ou demandez à être rappelé.",
        ],
        quote: null,
        cta: {
          label: "Choisir une autre réunion",
          url: link(jeton ? `/devenir-conseiller/reunion?t=${jeton}` : "/devenir-conseiller"),
        },
      };
    }
    case "recrutement_reponse":
      return {
        subject: "Votre candidature chez MENAO",
        preview: "Merci pour l'intérêt que vous portez à MENAO.",
        title: "Merci pour votre candidature",
        paragraphs: [
          hello(ctx.firstName),
          "Merci pour l'intérêt que vous portez à MENAO et pour le temps que vous avez consacré à votre candidature.",
          "Nous ne pouvons pas y donner suite pour le moment. Nous vous souhaitons pleine réussite dans vos projets.",
        ],
        quote: null,
        cta: { label: "Découvrir MENAO", url: link("/") },
      };
    case "recrutement_demo": {
      const cle = text(data, "cle");
      return {
        subject: "Découvrez l'espace conseiller MENAO",
        preview: "La démonstration de l'outil du conseiller, avec des exemples.",
        title: "L'espace conseiller, en démonstration",
        paragraphs: [
          hello(ctx.firstName),
          "Comme promis, voici l'accès à la démonstration de l'espace conseiller MENAO : votre code, vos artisans, vos gains et le guide terrain, avec des exemples.",
          "Le lien reste valable quelques jours. Aucune donnée réelle n'y est visible.",
        ],
        quote: null,
        cta: {
          label: "Ouvrir la démonstration",
          url: link(
            cle && /^[a-f0-9]{32}$/.test(cle) ? `/commercial/demo/${cle}` : "/devenir-conseiller",
          ),
        },
      };
    }
    case "recrutement_recue":
      return {
        subject: "Nous avons bien reçu votre candidature",
        preview: "Nous lisons votre CV et revenons vers vous pour un entretien.",
        title: "Candidature bien reçue",
        paragraphs: [
          hello(ctx.firstName),
          "Merci pour votre candidature pour devenir commercial MENAO. Nous l'avons bien reçue, avec votre CV.",
          "Nous lisons chaque candidature avec attention et revenons vers vous pour vous proposer un entretien, au téléphone ou en visio.",
        ],
        quote: null,
        cta: { label: "Revoir le métier de commercial MENAO", url: link("/devenir-conseiller") },
      };
    case "conseiller_semaine": {
      // E-mail du lundi aux conseillers (ADR 0381) : leur semaine passée, l'objectif de la nouvelle.
      const week = dateDay(text(data, "semaine"));
      const done = integer(data, "valides") ?? 0;
      const goal = integer(data, "objectif");
      const next = integer(data, "nouvel_objectif");
      const team = integer(data, "equipe");
      const target = integer(data, "cible");
      const targetDay = dateDay(text(data, "date_cible"));
      const tips = Array.isArray(data.conseils)
        ? data.conseils
            .filter(
              (x): x is { title: string; text: string } =>
                !!x &&
                typeof x === "object" &&
                typeof (x as { title?: unknown }).title === "string" &&
                typeof (x as { text?: unknown }).text === "string",
            )
            .slice(0, 3)
        : [];
      const validated = (n: number) =>
        `${n}\u00a0artisan${n > 1 ? "s" : ""} validé${n > 1 ? "s" : ""}`;
      const result =
        goal === null || goal === 0
          ? null
          : done >= goal
            ? "Objectif atteint : bravo !"
            : `Il en manquait ${goal - done} pour atteindre l'objectif.`;
      return {
        subject: `Votre semaine : ${validated(done)}`,
        preview:
          next === null
            ? "Votre semaine passée chez MENAO."
            : `Objectif de cette semaine : ${next}.`,
        title: "Votre semaine",
        paragraphs: [
          hello(ctx.firstName),
          `${week ? `Semaine du ${week}` : "La semaine dernière"} : ${validated(done)}${goal ? ` sur ${goal}` : ""}.${result ? ` ${result}` : ""}`,
          ...(next === null ? [] : [`Objectif de cette semaine : ${validated(next)}.`]),
          ...(team === null || target === null
            ? []
            : [
                `L'équipe en est à ${team} sur ${target}${targetDay ? ` d'ici le ${targetDay}` : ""}. Chaque artisan validé compte.`,
              ]),
          // Conseils du coach tirés des comptes rendus (ADR 0398), s'ils sont prêts.
          ...(tips.length
            ? [
                `${tips.length > 1 ? `${tips.length} conseils` : "Un conseil"} pour cette semaine :`,
                ...tips.map((tip, i) => `${i + 1}. ${tip.title} : ${tip.text}`),
              ]
            : []),
        ],
        quote: null,
        cta: tips.length
          ? { label: "Voir mon bilan", url: link("/commercial/semaine") }
          : data.salarie === true
            ? { label: "Voir ma semaine", url: link("/commercial/semaine") }
            : { label: "Voir mes gains", url: link("/commercial/gains") },
      };
    }
  }
}

export type MessagePushInput = {
  chantierId: string;
  auteur: string | null;
  /** Côté du destinataire : « artisan » ouvre l'espace pro, sinon l'espace du client. */
  destinataire: string;
  kind: string;
  apercu: string | null;
};

/**
 * Push d'un message de la messagerie (F-41, ADR 0201) : l'auteur en titre, le début du texte (ou
 * « Photo », « Fichier ») en corps, la conversation au toucher.
 */
export function messagePushContent(input: MessagePushInput): {
  title: string;
  body: string;
  link: string;
} {
  const forArtisan = input.destinataire === "artisan";
  const title = input.auteur || (forArtisan ? "Votre client" : "Votre artisan");
  const text = input.apercu?.replace(/\s+/g, " ").trim() ?? "";
  const body =
    input.kind === "photo"
      ? "Photo"
      : input.kind === "fichier"
        ? "Fichier joint"
        : input.kind === "vocal"
          ? "Message vocal"
          : input.kind === "creneaux"
            ? "Propose des créneaux de visite"
            : input.kind === "demande_photos"
              ? "Demande des photos"
              : text.length > 140
                ? `${text.slice(0, 139).trimEnd()}…`
                : text || "Nouveau message";
  const base = forArtisan ? "/pro/messages" : "/mon-espace/messages";
  return { title, body, link: `${base}/${input.chantierId}` };
}

/** Version texte de l'e-mail (messageries sans HTML). */
export function plainText(content: EmailContent, footer: string = EMAIL_FOOTER): string {
  return [
    content.title,
    "",
    ...content.paragraphs.flatMap((p) => [p, ""]),
    ...(content.quote ? [quoted(content.quote), ""] : []),
    ...(content.postscript ? [content.postscript, ""] : []),
    `${content.cta.label} : ${content.cta.url}`,
    "",
    "—",
    footer,
  ].join("\n");
}
