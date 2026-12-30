import {
  activityKinds,
  addDays,
  parisToday,
  parseActivityCategory,
  teamAllows,
  type TeamAccess,
  type TeamRightKey,
} from "@menao/core";
import { fr } from "@/i18n/fr";
import { AI_PERIODS, parseAiPeriod } from "../ai";
import { AUDIT_FILTERS, parseAuditFilter } from "../audit";
import { parsePage } from "../follow-up";
import { WEBHOOK_FILTERS, parseWebhookFilter } from "../money";
import { ACTIVITY_MAX_PAGES, ACTIVITY_PAGE_SIZE, type ActivityItem } from "../overview";
import { PAGE_SIZE } from "../page-size";
import { demoHome } from "./home";
import { demoMatches, demoStaffName } from "./pilotage-monde";
import { DEMO_PROJECT_COUNT, demoSuivi } from "./suivi-monde";
import type { AdminDemoViews } from "./types";
import {
  demoArtisans,
  demoAt,
  demoClients,
  demoId,
  demoToday,
  seeded,
  type DemoArtisan,
} from "./world";

/**
 * Suivi technique, activité et journal d'audit de démonstration (ADR 0423). L'activité et le
 * journal racontent le même monde que les autres écrans : demandes, chantiers, tickets et avis du
 * groupe « suivi » (`demoSuivi()`), artisans et particuliers du monde commun ; chaque ligne ouvre
 * donc la fiche dont elle parle. Les appels à l'IA et les notifications des services sont tirés de
 * graines fixes. Les heures sont relatives à l'instant de la lecture.
 */

const HOUR = 60;
const DAY = 24 * HOUR;

/** Une page de 50 lignes, comme les listes du back-office. */
const pageOf = <T>(rows: readonly T[], page: number): T[] =>
  rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

const pick = <T>(items: readonly T[], random: () => number): T | undefined =>
  items[Math.floor(random() * items.length)];

/** Une demande fictive au hasard (fiche du groupe « suivi »). */
const projectId = (random: () => number) =>
  demoId("b1", 1 + Math.floor(random() * DEMO_PROJECT_COUNT));

// ---------------------------------------------------------------------------------------------
// Suivi de l'IA
// ---------------------------------------------------------------------------------------------

type AiFunction = {
  fonction: string;
  /** Appels par jour ouvré, modèle principal et modèle de repli éventuel. */
  perDay: number;
  model: string;
  fallback: string | null;
  /** Parts des réponses peu sûres, illisibles, refusées et en erreur. */
  unsure: number;
  invalid: number;
  refused: number;
  errors: number;
  /** Latence médiane et 95e centile (ms), jetons par appel, secondes d'audio par appel. */
  median: number;
  p95: number;
  tokensIn: number;
  tokensOut: number;
  audio: number;
};

/** Fonctions suivies, dans l'ordre de la base (nom de la fonction). */
const AI_FUNCTIONS: readonly AiFunction[] = [
  {
    fonction: "analyze-need",
    perDay: 46,
    model: "claude-haiku-5-5",
    fallback: "claude-sonnet-5-6",
    unsure: 0.08,
    invalid: 0.015,
    refused: 0.004,
    errors: 0.008,
    median: 1850,
    p95: 4700,
    tokensIn: 2150,
    tokensOut: 380,
    audio: 0,
  },
  {
    fonction: "describe-photo",
    perDay: 11,
    model: "claude-haiku-5-5",
    fallback: null,
    unsure: 0.03,
    invalid: 0.01,
    refused: 0.012,
    errors: 0.006,
    median: 2300,
    p95: 5200,
    tokensIn: 1900,
    tokensOut: 160,
    audio: 0,
  },
  {
    fonction: "pro-assistant",
    perDay: 14,
    model: "claude-sonnet-5-6",
    fallback: null,
    unsure: 0,
    invalid: 0,
    refused: 0.01,
    errors: 0.01,
    median: 2900,
    p95: 7400,
    tokensIn: 5200,
    tokensOut: 420,
    audio: 0,
  },
  {
    fonction: "quote-from-voice",
    perDay: 9,
    model: "claude-sonnet-5-6",
    fallback: null,
    unsure: 0.06,
    invalid: 0.02,
    refused: 0,
    errors: 0.012,
    median: 5400,
    p95: 11800,
    tokensIn: 3400,
    tokensOut: 1250,
    audio: 0,
  },
  {
    fonction: "read-document",
    perDay: 6,
    model: "claude-sonnet-5-6",
    fallback: null,
    unsure: 0.1,
    invalid: 0.02,
    refused: 0.005,
    errors: 0.01,
    median: 6100,
    p95: 13500,
    tokensIn: 7800,
    tokensOut: 310,
    audio: 0,
  },
  {
    fonction: "read-expense",
    perDay: 4,
    model: "claude-haiku-5-5",
    fallback: null,
    unsure: 0.07,
    invalid: 0.02,
    refused: 0,
    errors: 0.01,
    median: 3200,
    p95: 6900,
    tokensIn: 4100,
    tokensOut: 240,
    audio: 0,
  },
  {
    fonction: "suggest-need",
    perDay: 120,
    model: "claude-haiku-5-5",
    fallback: null,
    unsure: 0,
    invalid: 0.004,
    refused: 0.001,
    errors: 0.004,
    median: 430,
    p95: 980,
    tokensIn: 640,
    tokensOut: 45,
    audio: 0,
  },
  {
    fonction: "transcribe",
    perDay: 18,
    model: "mistralai/voxtral-mini-transcribe",
    fallback: null,
    unsure: 0,
    invalid: 0,
    refused: 0,
    errors: 0.015,
    median: 1500,
    p95: 3900,
    tokensIn: 0,
    tokensOut: 0,
    audio: 38,
  },
];

type AiDay = {
  calls: number;
  unsure: number;
  invalid: number;
  refused: number;
  errors: number;
};

/**
 * Appels de chaque fonction, jour par jour sur 30 jours (0 : aujourd'hui) : moins le week-end,
 * une journée en cours aux deux tiers, un tirage à graine fixe pour le reste.
 */
function aiDays(today: string): AiDay[][] {
  const random = seeded(41);
  const chance = (calls: number, rate: number) => Math.floor(calls * rate + random());
  return Array.from({ length: 30 }, (_, ago) => {
    const weekday = new Date(`${addDays(today, -ago)}T12:00:00Z`).getUTCDay();
    const factor = (weekday === 0 ? 0.35 : weekday === 6 ? 0.55 : 1) * (ago === 0 ? 0.66 : 1);
    return AI_FUNCTIONS.map((fn) => {
      const calls = Math.round(fn.perDay * factor * (0.8 + random() * 0.4));
      const invalid = Math.min(calls, chance(calls, fn.invalid));
      const refused = Math.min(calls - invalid, chance(calls, fn.refused));
      const errors = Math.min(calls - invalid - refused, chance(calls, fn.errors));
      const unsure = Math.min(calls - invalid - refused - errors, Math.round(calls * fn.unsure));
      return { calls, unsure, invalid, refused, errors };
    });
  });
}

function demoAiSummary(days: number) {
  const today = parisToday();
  const all = aiDays(today);
  const period = all.slice(0, days);
  const sum = (index: number, key: keyof AiDay) =>
    period.reduce((total, day) => total + (day[index]?.[key] ?? 0), 0);
  const fonctions = AI_FUNCTIONS.map((fn, index) => {
    const appels = sum(index, "calls");
    const peu_sur = sum(index, "unsure");
    const invalide = sum(index, "invalid");
    const refus = sum(index, "refused");
    const erreur = sum(index, "errors");
    return {
      fonction: fn.fonction,
      appels,
      ok: appels - peu_sur - invalide - refus - erreur,
      peu_sur,
      invalide,
      refus,
      erreur,
      latence_mediane: appels > 0 ? fn.median : null,
      latence_p95: appels > 0 ? fn.p95 : null,
      jetons_entree: appels * fn.tokensIn,
      jetons_sortie: appels * fn.tokensOut,
      secondes_audio: appels * fn.audio,
    };
  });
  // Par modèle : le modèle de repli reprend les réponses peu sûres (un second appel).
  const modeles = AI_FUNCTIONS.flatMap((fn, index) => {
    const row = fonctions[index];
    if (!row || row.appels === 0) return [];
    const echecs = row.invalide + row.refus + row.erreur;
    const retried = fn.fallback ? Math.min(row.peu_sur, row.appels - 1) : 0;
    const retriedFailures = Math.min(retried, Math.floor(echecs / 4));
    const main = {
      fonction: fn.fonction,
      modele: fn.model,
      appels: row.appels - retried,
      echecs: echecs - retriedFailures,
      latence_mediane: fn.median,
    };
    return fn.fallback && retried > 0
      ? [
          main,
          {
            fonction: fn.fonction,
            modele: fn.fallback,
            appels: retried,
            echecs: retriedFailures,
            latence_mediane: Math.round(fn.median * 2.4),
          },
        ]
      : [main];
  });
  const par_jour = period
    .map((day, ago) => ({
      jour: addDays(today, -ago),
      appels: day.reduce((total, fn) => total + fn.calls, 0),
      echecs: day.reduce((total, fn) => total + fn.invalid + fn.refused + fn.errors, 0),
    }))
    .reverse();

  // Les 20 derniers échecs, toutes périodes confondues : ceux d'aujourd'hui, puis des jours d'avant.
  const random = seeded(43);
  const echecs_recents: {
    cree_le: string;
    fonction: string;
    modele: string;
    resultat: string;
    latence: number;
    project_id: string | null;
  }[] = [];
  for (const [ago, day] of all.entries()) {
    const failures = AI_FUNCTIONS.flatMap((fn, index) => {
      const counts = day[index];
      if (!counts) return [];
      return [
        ...Array.from({ length: counts.errors }, () => ({ fn, resultat: "erreur" })),
        ...Array.from({ length: counts.invalid }, () => ({ fn, resultat: "invalide" })),
        ...Array.from({ length: counts.refused }, () => ({ fn, resultat: "refus" })),
      ];
    });
    // Mélange stable, pour ne pas ranger les échecs par fonction.
    const ordered = failures
      .map((failure) => ({ failure, order: random() }))
      .sort((a, b) => a.order - b.order);
    for (const [index, { failure }] of ordered.entries()) {
      if (echecs_recents.length >= 20) break;
      const { fn, resultat } = failure;
      echecs_recents.push({
        cree_le: demoAt(-(ago * DAY + 25 + index * 67 + Math.floor(random() * 30))),
        fonction: fn.fonction,
        modele: fn.model,
        resultat,
        // Une erreur d'appel est souvent un délai dépassé.
        latence: resultat === "erreur" ? fn.p95 * 2 : Math.round(fn.median * (0.8 + random())),
        // La demande concernée s'ouvre depuis le suivi (analyse d'une demande, photo).
        project_id:
          fn.fonction === "analyze-need" || fn.fonction === "describe-photo"
            ? projectId(random)
            : null,
      });
    }
    if (echecs_recents.length >= 20) break;
  }
  return { jours: days, fonctions, modeles, par_jour, echecs_recents };
}

// ---------------------------------------------------------------------------------------------
// Notifications des services (Stripe, DocuSeal)
// ---------------------------------------------------------------------------------------------

const WEBHOOK_TYPES = [
  ["stripe", "checkout.session.completed"],
  ["stripe", "customer.subscription.updated"],
  ["docuseal", "form.completed"],
  ["stripe", "account.updated"],
  ["stripe", "checkout.session.completed"],
  ["stripe", "customer.subscription.created"],
  ["docuseal", "form.completed"],
  ["stripe", "checkout.session.expired"],
  ["stripe", "account.updated"],
  ["docuseal", "form.declined"],
  ["stripe", "customer.subscription.deleted"],
  ["stripe", "checkout.session.async_payment_succeeded"],
] as const;

/** Codes techniques d'un échec, sans donnée personnelle (comme `webhookErrorCode`). */
const WEBHOOK_ERRORS = ["57014", "PGRST002", "40001", "fetch_failed"] as const;

type WebhookRow = {
  event_id: string;
  type: string;
  source: string;
  received_at: string;
  etat: string;
  failed_at: string;
  failures: number;
  last_error: string;
  /** Rang dans la liste : dernier échec, sinon réception (minutes avant maintenant). */
  order: number;
};

/**
 * Notifications fictives : une en échec, une bloquée, une en cours, cinq rétablies et les
 * notifications traitées des derniers jours. Sans échec, la date et le code d'erreur sont vides
 * (la forme de la vue n'admet pas l'absence de valeur).
 */
function demoWebhooks(): WebhookRow[] {
  const random = seeded(47);
  const rows: WebhookRow[] = [];
  let received = 0;
  for (let n = 1; n <= 66; n += 1) {
    const [source, type] = WEBHOOK_TYPES[n % WEBHOOK_TYPES.length] ?? WEBHOOK_TYPES[0];
    // Écart depuis la notification précédente : de quelques minutes à quelques heures.
    received += n === 1 ? 2 : 6 + Math.floor(random() * (n < 6 ? 14 : 150));
    const etat =
      n === 1
        ? "en_cours"
        : n === 4
          ? "bloquee"
          : n === 5
            ? "en_echec"
            : n % 13 === 0
              ? "retablie"
              : "traitee";
    const failed = etat === "en_echec" || etat === "retablie";
    const failures = etat === "en_echec" ? 3 : etat === "retablie" ? 1 + (n % 2) : 0;
    // Dernier échec : quelques minutes après la réception (nouvelles tentatives du service).
    const failedAgo = failed ? Math.max(1, received - 4 - Math.floor(random() * 20)) : null;
    rows.push({
      event_id:
        source === "stripe"
          ? `evt_demo_${String(n).padStart(6, "0")}`
          : `demo-signature-${String(n).padStart(4, "0")}`,
      type,
      source,
      received_at: demoAt(-received),
      etat,
      failed_at: failedAgo === null ? "" : demoAt(-failedAgo),
      failures,
      last_error: failed ? (WEBHOOK_ERRORS[n % WEBHOOK_ERRORS.length] ?? "57014") : "",
      order: failedAgo ?? received,
    });
  }
  return rows.sort((a, b) => a.order - b.order);
}

// ---------------------------------------------------------------------------------------------
// Dossiers et abonnements récents (monde commun)
// ---------------------------------------------------------------------------------------------

type DemoDossier = {
  artisan: DemoArtisan;
  /** Envoi du dossier et validation, en minutes avant maintenant. */
  sentAgo: number;
  decidedAgo: number;
  /** Complément demandé entre les deux (minutes avant maintenant), sinon null. */
  complementAgo: number | null;
  /** Numéro du membre de l'équipe qui a validé le dossier. */
  reviewer: number;
};

/**
 * Dossiers examinés ces derniers jours : ceux des artisans validés ce mois-ci, un toutes les huit
 * heures environ ; un sur quatre a d'abord reçu une demande de complément.
 */
function demoDossiers(): DemoDossier[] {
  const random = seeded(59);
  const month = demoToday().slice(0, 8);
  return demoArtisans()
    .filter((artisan) => artisan.validatedOn.startsWith(month))
    .map((artisan, index) => {
      const decidedAgo = 35 + index * 8 * HOUR + Math.floor(random() * 5 * HOUR);
      const sentAgo = decidedAgo + 3 * HOUR + Math.floor(random() * 30 * HOUR);
      return {
        artisan,
        sentAgo,
        decidedAgo,
        complementAgo: index % 4 === 2 ? Math.round((sentAgo + decidedAgo) / 2) : null,
        // La vérification (admin, vérification) traite les dossiers.
        reviewer: pick([2, 5, 5, 2], random) ?? 2,
      };
    });
}

const PLAN_NAMES = { base: "Base", premium: "Premium", entreprise: "Ultimate" } as const;

/** Abonnements souscrits : les artisans qui ne sont plus en essai, un tous les trois jours. */
const demoSubscriptions = () =>
  demoArtisans()
    .filter((artisan) => !artisan.trial)
    .map((artisan, index) => ({ artisan, ago: (2 + index * 3) * DAY + (index % 5) * 97 }));

// ---------------------------------------------------------------------------------------------
// Toute l'activité
// ---------------------------------------------------------------------------------------------

/**
 * Fil de l'activité, du plus récent au plus ancien : recherches, envois et réponses des demandes,
 * événements des chantiers, tickets et avis du groupe « suivi », dossiers et abonnements du monde
 * commun. Comme la base, 5 000 événements au plus.
 */
function demoActivity(): ActivityItem[] {
  const { projects, chantiers, tickets, reviews } = demoSuivi();
  const events: { ago: number; kind: string; details: Record<string, unknown> }[] = [];
  const add = (ago: number | null, kind: string, details: Record<string, unknown>) => {
    if (ago !== null && ago >= 0) events.push({ ago, kind, details });
  };

  for (const project of projects) {
    const place = { ville: project.city, project_id: project.id };
    add(project.createdAgo, "recherche", { metier: project.trade, ...place });
    for (const request of project.requests) {
      const sent = { artisan: request.artisan.name, artisan_id: request.artisan.id, ...place };
      add(request.sentAgo, "demande_envoyee", { ...sent, metier: project.trade });
      if (request.status === "acceptee") add(request.respondedAgo, "demande_acceptee", sent);
      if (request.status === "refusee") add(request.respondedAgo, "demande_refusee", sent);
      // Expirée : à la fin du délai de réponse.
      if (request.status === "expiree") add(-request.expiresIn, "demande_expiree", sent);
      if (request.status === "annulee") add(request.cancelledAgo, "demande_annulee", sent);
    }
  }
  for (const chantier of chantiers) {
    for (const event of chantier.events) {
      add(event.ago, "chantier", {
        evenement: event.event,
        artisan: chantier.artisan.name,
        artisan_id: chantier.artisan.id,
        titre: chantier.title,
        ville: chantier.project.city,
        chantier_id: chantier.id,
      });
    }
  }
  for (const ticket of tickets) {
    add(ticket.createdAgo, "ticket", { type: ticket.type, ticket_id: ticket.id });
  }
  for (const review of reviews) {
    if (review.status !== "publie") continue;
    add(review.ago, "avis", {
      artisan: review.chantier.artisan.name,
      artisan_id: review.chantier.artisan.id,
      note: review.score,
    });
  }
  for (const dossier of demoDossiers()) {
    const company = { entreprise: dossier.artisan.name, artisan_id: dossier.artisan.id };
    add(dossier.sentAgo, "dossier_envoye", company);
    add(dossier.complementAgo, "dossier_decision", { decision: "complement", ...company });
    add(dossier.decidedAgo, "dossier_decision", { decision: "valide", ...company });
  }
  for (const { artisan, ago } of demoSubscriptions()) {
    add(ago, "abonnement", {
      entreprise: artisan.name,
      artisan_id: artisan.id,
      formule: PLAN_NAMES[artisan.plan],
    });
  }

  return events
    .sort((a, b) => a.ago - b.ago)
    .slice(0, ACTIVITY_MAX_PAGES * ACTIVITY_PAGE_SIZE)
    .map(({ ago, kind, details }) => ({ occurredAt: demoAt(-ago), kind, details }));
}

// ---------------------------------------------------------------------------------------------
// Journal d'audit
// ---------------------------------------------------------------------------------------------

const jr = fr.admin.journal;
const documentTypes = fr.pro.onboarding.documents.types;
const disputeOutcomes = fr.admin.tickets.dispute.outcomes;

type AuditCategory = "artisans" | "comptes" | "moderation" | "litiges" | "listes";

type AuditRow = {
  log_id: string;
  created_at: string;
  action: string;
  note: string | null;
  link: string | null;
  cible: string;
  automatique: boolean;
  acteur: string;
  categorie: AuditCategory;
};

/** Entrée avant sa mise en forme : minutes avant maintenant, auteur (null : automatique). */
type AuditEntry = Pick<AuditRow, "action" | "note" | "link" | "cible" | "categorie"> & {
  ago: number;
  actor: number | null;
};

const DOCUMENT_TYPES = ["kbis", "decennale", "rc_pro", "identite", "urssaf"] as const;

/** Modifications des listes (action, liste, code, libellé, précision), de la plus récente. */
const REFERENCE_CHANGES = [
  ["referentiel.ajoute", "travail", "dalle-beton", "Dalle béton", null],
  [
    "referentiel.renomme",
    "metier",
    "climaticien",
    "Climaticien",
    jr.details.before("Climatisation"),
  ],
  ["referentiel.deplace", "piece", "piscine", "Piscine", jr.details.up],
  ["referentiel.desactive", "travail", "borne-recharge", "Borne de recharge", null],
  ["referentiel.deplace", "travail", "chauffe-eau", "Chauffe-eau", jr.details.down],
  ["referentiel.desactive", "piece", "local-pro", "Local professionnel", null],
] as const;

/**
 * Journal fictif, de l'entrée la plus récente à la plus ancienne : décisions sur les dossiers
 * récents (mêmes heures que le fil de l'activité), litiges clos, avis et messages masqués du
 * groupe « suivi », puis contrôles, comptes et listes tirés d'une graine fixe.
 */
function demoJournal(): AuditRow[] {
  const random = seeded(53);
  const artisans = demoArtisans();
  const clients = demoClients();
  const { tickets, reviews } = demoSuivi();
  const entries: AuditEntry[] = [];
  const motif = jr.details.motif;
  const onArtisan = (
    ago: number,
    action: string,
    target: DemoArtisan,
    actor: number | null,
    note: string | null = null,
    categorie: AuditCategory = "artisans",
  ) => {
    entries.push({
      ago,
      action,
      categorie,
      actor,
      note,
      cible: target.name,
      link: `/admin/artisans/${target.id}`,
    });
  };

  // Dossiers récents : un document vérifié, parfois un complément demandé, puis la validation.
  for (const dossier of demoDossiers()) {
    const docType = pick(DOCUMENT_TYPES, random) ?? "kbis";
    const { artisan, reviewer } = dossier;
    if (dossier.complementAgo !== null) {
      onArtisan(
        dossier.complementAgo + 3,
        "document.refuse",
        artisan,
        reviewer,
        [documentTypes.decennale, motif("Attestation expirée")].join(" · "),
      );
      onArtisan(
        dossier.complementAgo,
        "artisan.complement",
        artisan,
        reviewer,
        jr.details.message("Merci de déposer une attestation décennale en cours de validité."),
      );
    }
    onArtisan(dossier.decidedAgo + 4, "document.valide", artisan, reviewer, documentTypes[docType]);
    onArtisan(dossier.decidedAgo, "artisan.valide", artisan, reviewer);
  }

  // Litiges clos, avis et messages masqués : ceux des tickets et des avis de la démonstration.
  for (const ticket of tickets) {
    const closedAgo = ticket.resolvedAgo;
    if (closedAgo === null) continue;
    const actor = ticket.handler?.n ?? 3;
    if (ticket.type === "litige") {
      entries.push({
        ago: closedAgo,
        action: "litige.clos",
        categorie: "litiges",
        actor,
        note: disputeOutcomes[ticket.chantier?.status === "annule" ? "annulation" : "reprise"],
        cible: ticket.subject,
        link: `/admin/tickets/${ticket.id}`,
      });
    }
    if (ticket.reported?.hiddenReason && ticket.chantier) {
      entries.push({
        ago: closedAgo,
        action: "message.masque",
        categorie: "moderation",
        actor,
        note: motif(ticket.reported.hiddenReason),
        cible: ticket.chantier.title,
        link: `/admin/chantiers/${ticket.chantier.id}`,
      });
    }
  }
  for (const review of reviews) {
    if (review.status !== "masque") continue;
    onArtisan(
      // Masqué dans les heures qui ont suivi sa publication.
      Math.max(20, review.ago - 3 * HOUR),
      "avis.masque",
      review.chantier.artisan,
      3,
      review.moderationReason ? motif(review.moderationReason) : null,
      "moderation",
    );
  }

  // Contrôles, certifications, comptes : un tirage à graine fixe sur une dizaine de jours.
  let ago = 50;
  for (let index = 0; index < 30; index += 1) {
    ago += 2 * HOUR + Math.floor(random() * 12 * HOUR);
    const artisan = pick(artisans, random);
    const client = pick(clients, random);
    if (!artisan || !client) continue;
    const reviewer = pick([2, 5, 5, 2, 1], random) ?? 2;
    const support = pick([3, 4, 3, 1], random) ?? 3;
    const onClient = (action: string) => {
      entries.push({
        ago,
        action,
        categorie: "comptes",
        actor: support,
        note: null,
        cible: client.name,
        link: `/admin/personnes/${client.id}`,
      });
    };
    const draw = random();
    if (draw < 0.2) onArtisan(ago, "artisan.controle_tire", artisan, null);
    else if (draw < 0.36) onArtisan(ago, "artisan.controle_conforme", artisan, reviewer);
    else if (draw < 0.5) onArtisan(ago, "certification.verifiee", artisan, reviewer);
    else if (draw < 0.64) {
      // Document obligatoire expiré puis remplacé : suspension, puis réactivation, automatiques.
      onArtisan(
        ago + 5 * HOUR + Math.floor(random() * DAY),
        "artisan.suspendu_auto",
        artisan,
        null,
      );
      onArtisan(ago, "artisan.reactive_auto", artisan, null);
    } else if (draw < 0.86) onClient("compte.lien_mot_de_passe");
    else onClient("compte.export");
  }
  REFERENCE_CHANGES.forEach(([action, kind, code, label, precision], index) => {
    entries.push({
      ago: Math.round((0.6 + index * 1.4) * DAY) + index * 37,
      action,
      categorie: "listes",
      actor: 1,
      note: [jr.kinds[kind] ?? kind, code, precision].filter(Boolean).join(" · "),
      cible: label,
      link: "/admin/referentiels",
    });
  });

  return entries
    .filter((entry) => entry.ago >= 0)
    .sort((a, b) => a.ago - b.ago)
    .map(({ ago: minutes, actor, ...row }, index) => ({
      log_id: demoId("96", index + 1),
      created_at: demoAt(-minutes),
      ...row,
      automatique: actor === null,
      acteur: actor === null ? "" : demoStaffName(actor),
    }));
}

/** Catégorie d'une entrée pour un filtre du journal (« automatique » : sans auteur). */
const inAuditFilter = (row: AuditRow, filter: (typeof AUDIT_FILTERS)[number]) =>
  filter === "tous" || (filter === "automatique" ? row.automatique : row.categorie === filter);

// ---------------------------------------------------------------------------------------------
// Vues
// ---------------------------------------------------------------------------------------------

/** Vues de démonstration du suivi technique, de l'activité et du journal d'audit. */
/** Fil de l'accueil : ce que les droits du membre lui laissent voir, comme `admin_activity`. */
export function demoFeed(access: TeamAccess): ActivityItem[] {
  const need = (kind: string): TeamRightKey[] => {
    if (kind === "dossier_envoye" || kind === "dossier_decision") return ["artisans"];
    if (kind === "abonnement") return ["artisans", "argent"];
    if (kind === "recherche" || kind === "demande_envoyee") return ["clients", "croissance"];
    return ["clients"];
  };
  return demoActivity()
    .filter((item) => teamAllows(access, need(item.kind)))
    .slice(0, 10);
}

export const suiviTechniqueDemo: AdminDemoViews = {
  technique: ({ search }) => {
    const period = parseAiPeriod(search.periode);
    return { period, periods: AI_PERIODS, summary: demoAiSummary(Number(period)) };
  },

  "technique-notifications": ({ search }) => {
    const filter = parseWebhookFilter(search.file);
    const page = parsePage(search.page);
    const all = demoWebhooks();
    const failing = all.filter((row) => row.etat === "en_echec" || row.etat === "bloquee");
    const restored = all.filter((row) => row.etat === "retablie");
    const rows = filter === "echecs" ? failing : filter === "retablies" ? restored : all;
    return {
      filter,
      filters: WEBHOOK_FILTERS,
      page,
      total: rows.length,
      counts: { echecs: failing.length, retablies: restored.length, toutes: all.length },
      rows: pageOf(rows, page).map((row) => ({
        event_id: row.event_id,
        type: row.type,
        source: row.source,
        received_at: row.received_at,
        etat: row.etat,
        failed_at: row.failed_at,
        failures: row.failures,
        last_error: row.last_error,
      })),
    };
  },

  activite: ({ search }, access) => {
    const category = parseActivityCategory(search.categorie);
    const page = Math.min(parsePage(search.page), ACTIVITY_MAX_PAGES);
    const kinds = activityKinds(category);
    const all = demoActivity().filter((item) => !kinds || kinds.includes(item.kind));
    return {
      category,
      page,
      maxPages: ACTIVITY_MAX_PAGES,
      items: all.slice((page - 1) * ACTIVITY_PAGE_SIZE, page * ACTIVITY_PAGE_SIZE),
      hasNext: all.length > page * ACTIVITY_PAGE_SIZE,
      figures:
        access.role === "admin"
          ? { overview: demoHome().overview, newArtisans: demoHome().newArtisans }
          : null,
    };
  },

  journal: ({ search }) => {
    const filter = parseAuditFilter(search.file);
    const query = search.q?.trim() || null;
    const page = parsePage(search.page);
    // Même recherche que la base : auteur, fiche concernée, action et précision.
    const found = demoJournal().filter((row) =>
      demoMatches(query, [row.acteur, row.cible, row.action, row.note]),
    );
    const rows = found.filter((row) => inAuditFilter(row, filter));
    return {
      filter,
      filters: AUDIT_FILTERS,
      query,
      page,
      total: rows.length,
      counts: Object.fromEntries(
        AUDIT_FILTERS.map((key) => [key, found.filter((row) => inAuditFilter(row, key)).length]),
      ),
      rows: pageOf(rows, page).map((row) => ({
        log_id: row.log_id,
        created_at: row.created_at,
        action: row.action,
        note: row.note,
        link: row.link,
        cible: row.cible,
        automatique: row.automatique,
        acteur: row.acteur,
      })),
    };
  },
};
