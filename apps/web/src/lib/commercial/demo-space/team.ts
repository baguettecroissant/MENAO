import "server-only";
import { addDays, mondayOf, parisLocalToDate } from "@menao/core";
import { DEMO_PACE, demoId, demoPortfolio, workday } from "./portfolio";

/**
 * Équipe et organisation de la démo (F-373, ADR 0544) : rythme, bilan du lundi, défi, annonces,
 * planning, rendez-vous pris par Manon et entraînements. Les chiffres de Sarah viennent du
 * portefeuille ; ses trois collègues sont fictifs.
 */

/** Artisans validés par le reste de l'équipe depuis le début. */
const TEAM_VALIDATED = 262;
/** L'objectif du lancement : 500 artisans validés à cette date. */
const LAUNCH_GOAL = "2027-03-31";

/** « Ma semaine » (ADR 0381) : huit lundis, la semaine en cours en dernier. */
export function demoPace() {
  const { artisans, start, today, weeks } = demoPortfolio();
  const own = weeks.reduce((sum, w) => sum + w.validated, 0);
  const lastFour = weeks.slice(-5, -1).reduce((sum, w) => sum + w.validated, 0);
  const week = weeks.at(-1)?.validated ?? 0;
  // Semaine des collègues, à l'avancement de celle de Sarah.
  const done = (usual: number) => Math.round((usual * week) / DEMO_PACE.rythme_semaine);
  return {
    today,
    settings: {
      ...DEMO_PACE,
      objectif_valides: 500,
      debut: start,
      fin: null,
      classement_visible: true,
    },
    me: {
      debut: start,
      rythme_semaine: null,
      weeks: weeks.slice(-8).map((w) => ({
        semaine: w.monday,
        valides: w.validated,
        objectif: DEMO_PACE.rythme_semaine,
      })),
      en_verification: artisans.filter((a) => a.status === "en_verification").length,
    },
    equipe: { valides: own + TEAM_VALIDATED },
    classement: [
      { nom: "Inès M.", moi: false, valides: 29, semaines: 4 },
      { nom: "Léa F.", moi: false, valides: 15, semaines: 4 },
      { nom: "Sarah K.", moi: true, valides: lastFour, semaines: 4 },
      { nom: "Thomas R.", moi: false, valides: 21, semaines: 4 },
    ],
    equipe_semaine: [
      { nom: "Inès M.", moi: false, valides: done(7), objectif: DEMO_PACE.rythme_semaine },
      { nom: "Léa F.", moi: false, valides: done(4), objectif: DEMO_PACE.rythme_semaine },
      { nom: "Sarah K.", moi: true, valides: week, objectif: DEMO_PACE.rythme_semaine },
      { nom: "Thomas R.", moi: false, valides: done(5), objectif: DEMO_PACE.rythme_semaine },
    ],
  };
}

/** Bilan du lundi (ADR 0398) : la semaine passée et trois conseils tirés de ses comptes rendus. */
export function demoWeekReview() {
  const { artisans, today, weeks } = demoPortfolio();
  const monday = mondayOf(today);
  const from = parisLocalToDate(addDays(monday, -7), "00:00").toISOString();
  const to = parisLocalToDate(monday, "00:00").toISOString();
  return {
    week_start: monday,
    stats: {
      visites: 38,
      inscrits: artisans.filter((a) => a.signedAt >= from && a.signedAt < to).length,
      valides: weeks.at(-2)?.validated ?? 0,
    },
    feedback: null,
    tips: [
      {
        title: "Gardez vos matins pour les plombiers",
        text: "La plupart de vos inscriptions de la semaine ont été faites avant 10 h. L'après-midi, presque tous étaient sur un chantier.",
        source: "D'après vos comptes rendus du mardi au jeudi",
      },
      {
        title: "Demandez la pièce d'identité la veille",
        text: "Deux dossiers attendent encore ce papier. Un message la veille suffit : on finit ensemble en dix minutes.",
        source: "Vos dossiers à compléter",
      },
      {
        title: "« C'est cher » revient cinq fois",
        text: "Prenez l'exemple du guide : une commission de 15 % sur un chantier de 8 000 €, c'est 1 200 €. Ici, 150 € HT par mois, sans commission.",
        source: "Vos comptes rendus de la semaine",
      },
    ],
  };
}

/** Défi d'équipe (ADR 0399) : quatre semaines, commencées il y a deux lundis. */
export function demoChallenge() {
  const { today, weeks } = demoPortfolio();
  const starts = addDays(mondayOf(today), -14);
  const members = [
    { nom: "Inès M.", me: false, valides: 16 },
    { nom: "Léa F.", me: false, valides: 8 },
    {
      nom: "Sarah K.",
      me: true,
      valides: weeks.slice(-3).reduce((sum, w) => sum + w.validated, 0),
    },
    { nom: "Thomas R.", me: false, valides: 12 },
  ];
  return {
    id: demoId(7_900),
    title: "100 artisans validés ensemble",
    target: 100,
    starts_on: starts,
    ends_on: addDays(starts, 27),
    reward: "un dîner d'équipe à Nice",
    ended: false,
    done: members.reduce((sum, m) => sum + m.valides, 0),
    members,
  };
}

/** Annonces MENAO (ADR 0399), déjà lues. */
export function demoAnnouncements() {
  const { today } = demoPortfolio();
  return [
    {
      title: "Les cartes et les autocollants sont prêts",
      body: "Vos cartes de visite et vos autocollants portent votre QR code. Prenez-en pour deux semaines de tournée.",
      link_url: "/commercial/cartes",
      link_label: "Voir mes cartes",
      important: false,
      days: 2,
    },
    {
      title: "400 artisans validés ensemble",
      body: "Merci à tous les quatre. Le prochain palier : 500.",
      link_url: "/commercial/resultats",
      link_label: "Voir mes résultats",
      important: false,
      days: 6,
    },
    {
      title: "Trois réponses à relire avant vos rendez-vous",
      body: "L'engagement, les clients qu'il a déjà, le temps que prend l'inscription : ce sont les objections les plus entendues ce mois-ci.",
      link_url: "/commercial/guide/objections",
      link_label: "Ouvrir la fiche",
      important: false,
      days: 11,
    },
    {
      title: "Les prix des formules",
      body: "Base 150 €, Premium 350 €, Ultimate 950 € par mois. Les primes d'abonnement restent de 30, 100 et 200 €.",
      link_url: "/commercial/guide/offre",
      link_label: "Voir l'offre",
      important: true,
      days: 24,
    },
    {
      title: "Point d'équipe du vendredi",
      body: "Chaque vendredi à 8 h 30, un quart d'heure : une réussite, une difficulté, une question.",
      link_url: null,
      link_label: null,
      important: false,
      days: 38,
    },
  ].map(({ days, ...a }, i) => ({
    ...a,
    id: demoId(7_800 + i),
    author_name: "Mickaël",
    published_at: parisLocalToDate(workday(today, -days), "08:30").toISOString(),
    read: true,
  }));
}

/** « Mon planning » (ADR 0208) : ses tâches, puis celles de toute l'équipe. */
export function demoLaunchPlan() {
  const { today } = demoPortfolio();
  const friday = addDays(mondayOf(today), 4);
  type Task = {
    titre: string;
    detail?: string;
    categorie: string;
    /** Jours travaillés à partir d'aujourd'hui, ou le jour lui-même. */
    due: number | string;
    statut?: "en_cours" | "fait";
    recurrence?: string;
    jalon?: true;
    team?: true;
  };
  const tasks: Task[] = [
    {
      titre: "Préparer ma liste de plombiers de Nice ouest",
      detail: "Trente entreprises, les plus proches de mes rendez-vous de la semaine.",
      categorie: "terrain",
      due: 0,
      statut: "en_cours",
    },
    { titre: "Relancer les dossiers à compléter", categorie: "terrain", due: 1 },
    {
      titre: "Rappeler les essais qui se terminent",
      detail: "Demander combien de demandes ils ont reçues, puis écouter.",
      categorie: "terrain",
      due: 2,
    },
    {
      titre: "Déposer des cartes chez les grossistes de Saint-Laurent",
      categorie: "terrain",
      due: 3,
    },
    {
      titre: "M'entraîner sur « Je ne veux pas m'engager »",
      categorie: "equipe",
      due: 4,
      recurrence: "Chaque semaine",
    },
    {
      titre: "Petit-déjeuner au comptoir : inviter dix artisans",
      categorie: "evenement",
      due: 6,
    },
    { titre: "Préparer la tournée de Menton", categorie: "terrain", due: 8 },
    {
      titre: "Commander mes cartes avec mon QR code",
      categorie: "contenus",
      due: -9,
      statut: "fait",
    },
    {
      titre: "Suivre les cinq modules de la formation",
      categorie: "equipe",
      due: -30,
      statut: "fait",
    },
    { titre: "Installer MENAO sur mon téléphone", categorie: "digital", due: -31, statut: "fait" },
    { titre: "Déposer mon contrat signé", categorie: "juridique", due: -32, statut: "fait" },
    {
      titre: "Point d'équipe",
      detail: "Une réussite, une difficulté, une question.",
      categorie: "equipe",
      due: friday < today ? addDays(friday, 7) : friday,
      recurrence: "Chaque vendredi",
      team: true,
    },
    {
      titre: "Salon de l'habitat de Nice",
      detail: "Deux conseillers sur le stand, deux dans les allées.",
      categorie: "evenement",
      due: 11,
      jalon: true,
      team: true,
    },
    {
      titre: "500 artisans validés",
      categorie: "pilotage",
      due: today < LAUNCH_GOAL ? LAUNCH_GOAL : 45,
      jalon: true,
      team: true,
    },
  ];
  return {
    member: {
      id: demoId(400),
      nom: "Sarah K.",
      mission: "Inscrire et suivre les artisans des Alpes-Maritimes.",
      kind: "commercial",
    },
    tasks: tasks.map((task, i) => {
      const day = typeof task.due === "string" ? task.due : workday(today, task.due);
      return {
        id: demoId(7_700 + i),
        titre: task.titre,
        detail: task.detail ?? null,
        phase: "lancement",
        categorie: task.categorie,
        debut: null,
        echeance: day,
        recurrence: task.recurrence ?? null,
        jalon: task.jalon ?? false,
        partage: task.team ?? false,
        statut: task.statut ?? "a_faire",
        fait_le: task.statut === "fait" ? day : null,
        own: !task.team,
      };
    }),
  };
}

/** Rendez-vous pris par Manon au téléphone (table `commercial_appointments`). */
export function demoAppointments() {
  const { today } = demoPortfolio();
  const at = (n: number, time: string) => parisLocalToDate(workday(today, n), time).toISOString();
  return [
    {
      id: demoId(7_600),
      starts_at: at(1, "10:00"),
      kind: "visite",
      first_name: "Julien",
      phone: "0639980012",
      email: "julien@example.com",
      address: "8 rue des Mimosas",
      city: "Nice",
      trade: "plombier",
      reason: "Veut voir comment arrivent les demandes de salle de bains.",
    },
    {
      id: demoId(7_601),
      starts_at: at(2, "18:30"),
      kind: "appel",
      first_name: "Nadia",
      phone: "0639980013",
      email: "nadia@example.com",
      address: null,
      city: "Antibes",
      trade: "peintre",
      reason: "Rappel après sa journée : questions sur l'abonnement.",
    },
    {
      id: demoId(7_602),
      starts_at: at(4, "08:15"),
      kind: "visite",
      first_name: "Stéphane",
      phone: "0639980014",
      email: "stephane@example.com",
      address: "21 chemin des Ateliers",
      city: "Grasse",
      trade: "menuisier",
      reason: "Une équipe de trois, veut remplir le début d'année.",
    },
  ];
}

/** Séances du simulateur (table `commercial_trainings`), la plus récente d'abord. */
export function demoTrainings() {
  const { today } = demoPortfolio();
  return (
    [
      ["mefiant", 18, 2],
      ["presse", 17, 8],
      ["patron", 16, 15],
      ["mefiant", 15, 27],
      ["presse", 14, 41],
      ["patron", 12, 60],
      ["mefiant", 11, 88],
      ["presse", 9, 110],
    ] as const
  ).map(([persona, score, days], i) => ({
    id: demoId(7_500 + i),
    persona,
    score,
    created_at: parisLocalToDate(workday(today, -days), i % 2 ? "12:20" : "19:10").toISOString(),
  }));
}
