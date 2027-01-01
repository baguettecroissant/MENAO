import {
  SEND_DOCUMENT_TYPES,
  attestationsProgress,
  documentIsValid,
  onboardingProgress,
  type ArtisanOnboardingSnapshot,
} from "./onboarding";

/**
 * Parcours guidé de l'inscription (ADR 0373, 0376) : une étape par écran, dans un ordre fixe, et
 * après chacune la suivante qui reste à faire. D'abord les tarifs (F-503, ADR 0662), avant de lui
 * demander le moindre document ; puis ce que l'artisan a toujours sous la main
 * (charte, pièce d'identité, fiche) : le dossier part alors à l'équipe. Puis la formule, les trois
 * attestations, et les paiements. Tout est obligatoire pour être en ligne, rien ne bloque la suite.
 */
export type GuideStepKey =
  | "entreprise"
  | "metiers"
  | "zone"
  | "tarifs"
  | "charte"
  | "kbis"
  | "identite"
  | "profil"
  | "formule"
  | "attestations"
  | "paiements";

export type GuideStep = { key: GuideStepKey; done: boolean; seconds: number };

export const GUIDE_ORDER: readonly GuideStepKey[] = [
  "entreprise",
  "metiers",
  "zone",
  "tarifs",
  "charte",
  "kbis",
  "identite",
  "profil",
  "formule",
  "attestations",
  "paiements",
];

const PROFILE_KEYS = ["entreprise", "metiers", "zone"] as const;
/** Étapes qui suffisent à envoyer le dossier ; les suivantes mènent à la mise en ligne. */
const SEND_KEYS: readonly GuideStepKey[] = [
  ...PROFILE_KEYS,
  "charte",
  ...SEND_DOCUMENT_TYPES,
  "profil",
];

/** Durées indicatives, en secondes. */
export const GUIDE_SECONDS = {
  profileStep: 60,
  tarifs: 60,
  charte: 120,
  document: 60,
  profil: 90,
  formule: 120,
  attestation: 90,
  paiements: 300,
} as const;

export function isGuideStepKey(value: unknown): value is GuideStepKey {
  return typeof value === "string" && (GUIDE_ORDER as readonly string[]).includes(value);
}

export type GuideOptions = {
  /** Kbis vérifié au registre (ADR 0217) : il sort du parcours. */
  kbisFromRegistry: boolean;
  /** Compte Stripe déjà transmis, en cours de vérification : l'étape « paiements » est faite. */
  paymentsStarted?: boolean;
  /**
   * `false` dans l'application : pas d'achat d'abonnement (règle 10), les étapes « tarifs » et
   * « formule » sautent.
   */
  withPlan?: boolean;
  /** Formule déjà choisie à l'étape « tarifs » (`artisans.plan_choisi`), sans paiement. */
  planChosen?: boolean;
  /**
   * `false` tant que les paiements sont fermés (`PAYMENTS_OPEN`, ADR 0387) : les étapes « tarifs »,
   * « formule » et « paiements » sortent du parcours ; elles s'ouvriront au lancement.
   */
  withPayments?: boolean;
  /**
   * Inscription de démonstration (ADR 0522) : l'entreprise, les métiers et la zone restent dans le
   * parcours une fois remplis, pour montrer les 11 étapes du début à la fin.
   */
  withProfile?: boolean;
};

/**
 * Étapes du parcours pour cet artisan. L'entreprise, les métiers et la zone, faits à
 * l'inscription, n'y figurent que s'ils restent à terminer.
 */
export function guideSteps(
  a: ArtisanOnboardingSnapshot,
  options: GuideOptions,
  today: Date = new Date(),
): GuideStep[] {
  const p = onboardingProgress(a, today);
  const attestations = attestationsProgress(a, today);
  const withPlan = options.withPlan !== false && options.withPayments !== false;
  return [
    ...PROFILE_KEYS.filter((key) => options.withProfile || !p[key]).map((key) => ({
      key,
      done: p[key],
      seconds: GUIDE_SECONDS.profileStep,
    })),
    ...(withPlan
      ? [
          {
            key: "tarifs" as const,
            // Remis à plus tard, ou inscription commencée avant cette étape : une fois la charte
            // signée, elle ne ramène plus l'artisan en arrière.
            done: options.planChosen === true || p.formule || p.charte,
            seconds: GUIDE_SECONDS.tarifs,
          },
        ]
      : []),
    { key: "charte" as const, done: p.charte, seconds: GUIDE_SECONDS.charte },
    ...SEND_DOCUMENT_TYPES.filter((type) => type !== "kbis" || !options.kbisFromRegistry).map(
      (type) => ({
        key: type,
        done: documentIsValid(type, a.documents[type], today),
        seconds: GUIDE_SECONDS.document,
      }),
    ),
    { key: "profil" as const, done: p.profil, seconds: GUIDE_SECONDS.profil },
    ...(withPlan
      ? [{ key: "formule" as const, done: p.formule, seconds: GUIDE_SECONDS.formule }]
      : []),
    {
      key: "attestations" as const,
      done: attestations.done === attestations.total,
      seconds: GUIDE_SECONDS.attestation * (attestations.total - attestations.done || 1),
    },
    ...(options.withPayments === false
      ? []
      : [
          {
            key: "paiements" as const,
            done: p.paiements || options.paymentsStarted === true,
            seconds: GUIDE_SECONDS.paiements,
          },
        ]),
  ];
}

/**
 * Étape suivante : la première qui reste à faire après `after` (ou la première tout court sans
 * `after`). `null` à la fin du parcours : retour à « Mon inscription », qui liste ce qui a été
 * passé.
 */
export function nextGuideStep(
  steps: readonly GuideStep[],
  after: GuideStepKey | null = null,
): GuideStepKey | null {
  const from = after ? GUIDE_ORDER.indexOf(after) : -1;
  return steps.find((step) => !step.done && GUIDE_ORDER.indexOf(step.key) > from)?.key ?? null;
}

/** Étape précédente du parcours, faite ou non (bouton « Retour ») ; `null` sur la première. */
export function previousGuideStep(
  steps: readonly GuideStep[],
  key: GuideStepKey,
): GuideStepKey | null {
  const index = steps.findIndex((step) => step.key === key);
  return index > 0 ? (steps[index - 1]?.key ?? null) : null;
}

/**
 * Avancement affiché (F-507, ADR 0666). L'entreprise, faite à l'inscription, sort des étapes mais
 * garde sa ligne dans « Mon inscription » : elle compte comme une étape faite, partout pareil.
 */
export function guideProgress(steps: readonly GuideStep[]): {
  companyDone: boolean;
  done: number;
  total: number;
} {
  const companyDone = !steps.some((step) => step.key === "entreprise");
  const extra = companyDone ? 1 : 0;
  return {
    companyDone,
    done: steps.filter((step) => step.done).length + extra,
    total: steps.length + extra,
  };
}

/** « Étape 2 sur 8 » ; `null` pour une étape hors du parcours (Kbis vérifié au registre…). */
export function guidePosition(
  steps: readonly GuideStep[],
  key: GuideStepKey,
): { index: number; total: number } | null {
  const index = steps.findIndex((step) => step.key === key);
  if (index < 0) return null;
  const { companyDone, total } = guideProgress(steps);
  return { index: index + (companyDone ? 2 : 1), total };
}

/** Minutes à prévoir pour ces étapes, arrondies à la minute supérieure. */
export function guideMinutes(steps: readonly GuideStep[]): number {
  return Math.ceil(steps.reduce((sum, step) => sum + step.seconds, 0) / 60);
}

/** « Encore 8 min » : ce qui reste à faire. */
export function guideMinutesLeft(steps: readonly GuideStep[]): number {
  return guideMinutes(steps.filter((step) => !step.done));
}

/** Les étapes qui suffisent à envoyer le dossier (les autres mènent à la mise en ligne). */
export function guideSendSteps(steps: readonly GuideStep[]): GuideStep[] {
  return steps.filter((step) => SEND_KEYS.includes(step.key));
}

/** Page d'une étape du parcours, sur le site. */
export function guideStepPath(key: GuideStepKey): string {
  if (key === "kbis" || key === "identite") return `/pro/onboarding/documents?type=${key}`;
  return `/pro/onboarding/${key}`;
}

/**
 * Les blocs annoncés sur « Votre profil est créé » : les tarifs (0 : hors du parcours), la charte,
 * les documents de l'envoi (pièce d'identité, et Kbis si le registre ne l'a pas vérifié), la fiche.
 */
export function guideBlocks(steps: readonly GuideStep[]): {
  tarifs: number;
  charte: number;
  documents: { count: number; minutes: number };
  profil: number;
} {
  const documents = steps.filter((step) =>
    (SEND_DOCUMENT_TYPES as readonly GuideStepKey[]).includes(step.key),
  );
  return {
    tarifs: guideMinutes(steps.filter((step) => step.key === "tarifs")),
    charte: guideMinutes(steps.filter((step) => step.key === "charte")),
    documents: { count: documents.length, minutes: guideMinutes(documents) },
    profil: guideMinutes(steps.filter((step) => step.key === "profil")),
  };
}
