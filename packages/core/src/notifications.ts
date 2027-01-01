/**
 * Centre de notifications et préférences (F-41). Seules les notifications facultatives se
 * désactivent par e-mail (activité du chantier, rappels) ; les notifications transactionnelles
 * (devis, paiements, réception, litiges, avis reçus…) sont toujours envoyées. Mêmes règles en base
 * (app.notification_category, app.email_wanted). ADR 0033.
 */

export const OPTIONAL_NOTIFICATIONS = {
  activite: [
    "chantier_nouveautes",
    "nouveaux_messages",
    // Partenaire recommandé par un artisan du chantier (ADR 0174).
    "recommandation_partenaire",
    // Réponse de l'artisan à un avis, filleul validé (ADR 0183).
    "avis_reponse",
    "filleul_valide",
    // Prime d'un conseiller (ADR 0396).
    "conseiller_prime",
    // Contact chaud du secteur, annonce MENAO (ADR 0399).
    "conseiller_contact",
    "conseiller_annonce",
    // Livret ouvert par un artisan, mot reçu dans le livre d'or (ADR 0673).
    "conseiller_livret",
    "conseiller_mot",
  ],
  rappels: [
    "rdv_rappel",
    "avis_relance",
    "levee_relance",
    "acompte_relance",
    "planning_relance",
    "inscription_relance",
    // Proposition de parrainer un confrère (ADR 0161).
    "parrainage_suggestion",
    // Devis sans réponse, démarrage des travaux demain (ADR 0183).
    "devis_relance",
    "demarrage_rappel",
    // Relances de l'inscription : validé pas encore visible, compte non finalisé (ADR 0219).
    "activation_relance",
    "finalisation_relance",
    // E-mail du lundi aux conseillers : leur semaine (ADR 0381).
    "conseiller_semaine",
    // Artisans à relancer par les conseillers (ADR 0396).
    "conseiller_relance",
    "conseiller_fin_essai",
    "conseiller_lien",
    // Récapitulatif du soir et du dimanche de l'artisan (ADR 0432).
    "recap_demain",
    "recap_semaine",
  ],
} as const;
export type EmailPreferenceKey = keyof typeof OPTIONAL_NOTIFICATIONS;

/**
 * Notifications envoyées par e-mail seulement, jamais affichées dans l'application ni en push :
 * le paiement de l'abonnement artisan (CLAUDE.md règle 10, ADR 0158), le mois offert de
 * démarrage (ADR 0166), la relance d'activation, qui renvoie vers le choix de la formule
 * (ADR 0219), et les rappels de l'engagement d'un an (fin d'essai, reconduction, arrêt, ADR 0383).
 */
export const WEB_ONLY_NOTIFICATIONS: readonly string[] = [
  "abonnement_impaye",
  "mois_offert",
  "activation_relance",
  "essai_fin_proche",
  "abonnement_reconduction",
  "abonnement_arret",
];
export type EmailPreferences = Record<EmailPreferenceKey, boolean>;

/** Catégorie d'une notification : facultative (activité, rappels) ou transactionnelle. */
export function notificationCategory(type: string): EmailPreferenceKey | "transactionnel" {
  for (const key of Object.keys(OPTIONAL_NOTIFICATIONS) as EmailPreferenceKey[]) {
    if ((OPTIONAL_NOTIFICATIONS[key] as readonly string[]).includes(type)) return key;
  }
  return "transactionnel";
}

/** Préférences d'e-mail lues dans profiles.notification_preferences (tout activé par défaut). */
export function emailPreferences(value: unknown): EmailPreferences {
  const email =
    value && typeof value === "object" && "email" in value
      ? (value as { email: unknown }).email
      : null;
  const read = (key: EmailPreferenceKey) =>
    email &&
    typeof email === "object" &&
    typeof (email as Record<string, unknown>)[key] === "boolean"
      ? ((email as Record<string, unknown>)[key] as boolean)
      : true;
  return { activite: read("activite"), rappels: read("rappels") };
}

/**
 * Récapitulatifs de l'artisan (F-234, ADR 0432) : le lendemain chaque soir, la semaine le
 * dimanche. Réglages par personne (patron, chef d'équipe), activés par défaut. Mêmes règles en
 * base (app.recap_preferences).
 */
export const RECAP_HOURS = [17, 18, 19, 20, 21] as const;
export const RECAP_DEFAULT_HOUR = 18;
export type RecapPreferences = { soir: boolean; semaine: boolean; heure: number };

/** Réglages lus dans la réponse de `my_recap_preferences` ; rien pour un compte non concerné. */
export function recapPreferences(value: unknown): RecapPreferences | null {
  if (!value || typeof value !== "object") return null;
  const recap = value as Record<string, unknown>;
  const flag = (key: string) => (typeof recap[key] === "boolean" ? (recap[key] as boolean) : true);
  const hour = recap["heure"];
  return {
    soir: flag("soir"),
    semaine: flag("semaine"),
    heure:
      typeof hour === "number" && (RECAP_HOURS as readonly number[]).includes(hour)
        ? hour
        : RECAP_DEFAULT_HOUR,
  };
}
