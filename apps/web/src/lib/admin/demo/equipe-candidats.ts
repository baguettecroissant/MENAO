import {
  RECRUITMENT_FILTERS,
  RECRUITMENT_MEETING_DEFAULTS,
  RECRUITMENT_SOURCES,
  addDays,
  interviewAverage,
  parisToday,
  recruitmentFilter,
  type InterviewGrid,
  type RecruitmentAvailability,
  type RecruitmentExperience,
  type RecruitmentFilter,
  type RecruitmentLegalStatus,
  type RecruitmentSource,
  type RecruitmentStage,
  type TrainingCriterion,
} from "@menao/core";
import { demoMorning } from "./equipe-monde";
import type { AdminDemoViews } from "./types";
import { demoId, demoNumber } from "./world";

/**
 * Candidats conseillers du mode démonstration (ADR 0423) : une douzaine de candidatures à tous les
 * stades (reçue, à appeler, réunion prévue, entretien, retenue, non retenue) et les réunions
 * d'information, passées et à venir. Dates comptées depuis le jour réel. Personnes inventées,
 * adresses en example.test, aucun CV ni lien de profil.
 */

type DemoMeeting = {
  n: number;
  id: string;
  starts_at: string;
  duration_minutes: number;
  capacity: number;
  meet_url: string;
  active: boolean;
};

/** Réunions d'information : trois à venir (dont une annulée) et trois passées. */
function demoMeetings(today: string): DemoMeeting[] {
  const meeting = (n: number, days: number, time: string, active = true): DemoMeeting => ({
    n,
    id: demoId("85", n),
    starts_at: demoMorning(addDays(today, days), time),
    duration_minutes: RECRUITMENT_MEETING_DEFAULTS.durationMinutes,
    capacity: RECRUITMENT_MEETING_DEFAULTS.capacity,
    // Lien de visio fictif (domaine réservé aux exemples) : il ne mène nulle part.
    meet_url: `https://visio.example.test/menao-reunion-${n}`,
    active,
  });
  return [
    meeting(1, 2, "17:30"),
    meeting(2, 9, "11:30"),
    meeting(3, 16, "17:30", false),
    meeting(4, -5, "17:30"),
    meeting(5, -12, "17:30"),
    meeting(6, -19, "11:30"),
  ];
}

type Review = { scores: Record<TrainingCriterion, number>; tips: string[] };

type DemoCandidate = {
  n: number;
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  sector: string;
  source: RecruitmentSource;
  legal_status: RecruitmentLegalStatus;
  experience: RecruitmentExperience;
  availability: RecruitmentAvailability;
  sees_artisans: boolean;
  stage: RecruitmentStage;
  /** Candidature reçue (jours avant aujourd'hui) et heure. */
  created_at: string;
  /** Réunion d'information réservée, et présence une fois la réunion passée. */
  meeting: number | null;
  attendance: "present" | "absent" | null;
  callback_requested: boolean;
  motivation: string | null;
  grid: InterviewGrid;
  interview_notes: string | null;
  interviewed_at: string | null;
  test_score: number | null;
  tested_at: string | null;
  review: Review | null;
};

type Profile = Pick<
  DemoCandidate,
  "sector" | "source" | "legal_status" | "experience" | "availability" | "sees_artisans"
>;
type Progress = Partial<
  Pick<
    DemoCandidate,
    | "meeting"
    | "attendance"
    | "callback_requested"
    | "motivation"
    | "grid"
    | "interview_notes"
    | "test_score"
    | "review"
  >
> & { interviewedDaysAgo?: number; testedDaysAgo?: number };

const review = (
  accroche: number,
  ecoute: number,
  objections: number,
  regles: number,
  conclusion: number,
  tips: string[],
): Review => ({ scores: { accroche, ecoute, objections, regles, conclusion }, tips });

/** Les candidats fictifs, de la candidature d'hier à la décision. */
function demoCandidates(today: string = parisToday()): DemoCandidate[] {
  const candidate = (
    n: number,
    first_name: string,
    initial: string,
    stage: RecruitmentStage,
    daysAgo: number,
    time: string,
    profile: Profile,
    { interviewedDaysAgo, testedDaysAgo, ...progress }: Progress = {},
  ): DemoCandidate => ({
    n,
    id: demoId("81", n),
    first_name,
    last_name: `${initial}.`,
    email: `candidat${n}@example.test`,
    phone: `+3360000${String(3000 + n)}`,
    stage,
    created_at: demoMorning(addDays(today, -daysAgo), time),
    meeting: null,
    attendance: null,
    callback_requested: false,
    motivation: null,
    grid: {},
    interview_notes: null,
    interviewed_at:
      interviewedDaysAgo === undefined
        ? null
        : demoMorning(addDays(today, -interviewedDaysAgo), "14:10"),
    test_score: null,
    tested_at:
      testedDaysAgo === undefined ? null : demoMorning(addDays(today, -testedDaysAgo), "14:40"),
    review: null,
    ...profile,
    ...progress,
  });
  const profile = (
    sector: string,
    source: RecruitmentSource,
    legal_status: RecruitmentLegalStatus,
    experience: RecruitmentExperience,
    availability: RecruitmentAvailability,
    sees_artisans = false,
  ): Profile => ({ sector, source, legal_status, experience, availability, sees_artisans });

  return [
    candidate(
      1,
      "Lucas",
      "B",
      "nouveau",
      1,
      "16:05",
      profile("Nice", "linkedin", "auto_entrepreneur", "plus_2_ans", "temps_plein"),
      {
        motivation:
          "Huit ans de vente en porte-à-porte dans l'énergie. Je cherche une activité indépendante avec un produit utile aux artisans de mon secteur.",
      },
    ),
    candidate(
      2,
      "Emma",
      "G",
      "nouveau",
      1,
      "09:20",
      profile("Menton", "facebook", "aucun", "aucune", "temps_partiel"),
      { callback_requested: true },
    ),
    candidate(
      3,
      "Nathan",
      "P",
      "a_appeler",
      8,
      "11:45",
      profile("Antibes", "indeed", "societe", "moins_2_ans", "temps_plein"),
      // Inscrit à la dernière réunion, pas venu : à rappeler.
      { meeting: 4, attendance: "absent" },
    ),
    candidate(
      4,
      "Chloé",
      "M",
      "a_appeler",
      4,
      "18:30",
      profile(
        "Cagnes-sur-Mer",
        "leboncoin",
        "auto_entrepreneur",
        "plus_2_ans",
        "temps_partiel",
        true,
      ),
      {
        callback_requested: true,
        motivation:
          "Je livre déjà des artisans pour un négoce de matériaux : je les vois tous les jours et je connais leurs soucis de devis.",
      },
    ),
    candidate(
      5,
      "Maxime",
      "R",
      "reunion_prevue",
      3,
      "10:15",
      profile("Cannes", "linkedin", "auto_entrepreneur", "plus_2_ans", "temps_plein"),
      { meeting: 1 },
    ),
    candidate(
      6,
      "Jade",
      "L",
      "reunion_prevue",
      2,
      "13:50",
      profile("Grasse", "bouche_a_oreille", "aucun", "moins_2_ans", "temps_plein"),
      { meeting: 1 },
    ),
    candidate(
      7,
      "Théo",
      "D",
      "reunion_prevue",
      5,
      "20:40",
      profile("Nice", "facebook", "societe", "aucune", "temps_partiel"),
      { meeting: 1 },
    ),
    candidate(
      8,
      "Léna",
      "T",
      "entretien",
      11,
      "08:55",
      profile("Vence", "linkedin", "auto_entrepreneur", "moins_2_ans", "temps_plein"),
      {
        meeting: 4,
        attendance: "present",
        // Entretien commencé : trois critères notés, test de vente à faire.
        grid: { presentation: 4, ecoute: 4, motivation: 5 },
        interview_notes:
          "Bon contact, à l'aise au téléphone. Test de vente prévu au second échange.",
        interviewedDaysAgo: 2,
        motivation:
          "Ancienne conseillère en assurance, je veux travailler à mon compte près de chez moi.",
      },
    ),
    candidate(
      9,
      "Enzo",
      "B",
      "entretien",
      13,
      "17:25",
      profile("Mandelieu-la-Napoule", "indeed", "aucun", "moins_2_ans", "temps_plein"),
      {
        meeting: 4,
        attendance: "present",
        grid: {
          presentation: 4,
          ecoute: 3,
          connaissance: 3,
          telephone: 4,
          motivation: 4,
          disponibilite: 4,
        },
        interview_notes:
          "Motivé, statut à créer. Doit mieux écouter avant de présenter l'offre : second test conseillé.",
        interviewedDaysAgo: 1,
        test_score: 13,
        testedDaysAgo: 1,
        review: review(3, 3, 2, 3, 2, [
          "Laissez l'artisan finir sa phrase avant de répondre à l'objection sur le prix.",
          "Proposez une date précise pour le prochain passage au lieu de « je repasserai ».",
        ]),
      },
    ),
    candidate(
      10,
      "Marie",
      "G",
      "retenu",
      20,
      "12:10",
      profile(
        "Antibes",
        "bouche_a_oreille",
        "auto_entrepreneur",
        "plus_2_ans",
        "temps_plein",
        true,
      ),
      {
        meeting: 5,
        attendance: "present",
        grid: {
          presentation: 5,
          ecoute: 4,
          connaissance: 4,
          telephone: 5,
          motivation: 5,
          disponibilite: 4,
        },
        interview_notes:
          "Dix ans de vente aux professionnels du bâtiment, réseau d'artisans à Antibes et Biot. Retenue : invitation à envoyer.",
        interviewedDaysAgo: 6,
        test_score: 17,
        testedDaysAgo: 6,
        review: review(4, 4, 3, 3, 3, [
          "Très bonne accroche. Citez un exemple chiffré quand l'artisan doute des demandes reçues.",
        ]),
        motivation:
          "Je vends aux artisans depuis dix ans et je veux leur apporter des chantiers plutôt que du matériel.",
      },
    ),
    candidate(
      11,
      "Antoine",
      "P",
      "non_retenu",
      18,
      "15:35",
      profile("Menton", "autre", "aucun", "aucune", "temps_partiel"),
      { meeting: 5, attendance: "absent" },
    ),
    candidate(
      12,
      "Julie",
      "M",
      "non_retenu",
      26,
      "10:00",
      profile("Nice", "facebook", "aucun", "aucune", "temps_partiel"),
      {
        meeting: 6,
        attendance: "present",
        grid: {
          presentation: 3,
          ecoute: 2,
          connaissance: 2,
          telephone: 2,
          motivation: 3,
          disponibilite: 2,
        },
        interview_notes: "Disponible deux demi-journées par semaine seulement. Non retenue.",
        interviewedDaysAgo: 12,
        test_score: 8,
        testedDaysAgo: 12,
        review: review(2, 2, 1, 2, 1, [
          "Présentez-vous et dites en une phrase ce que MENAO apporte à l'artisan.",
          "Ne promettez jamais un nombre de chantiers : parlez de demandes qualifiées.",
          "Terminez par une proposition claire : une démonstration de dix minutes.",
        ]),
      },
    ),
  ];
}

/** Un candidat fictif par son identifiant, sinon null. */
export function demoCandidate(id: string | undefined): DemoCandidate | null {
  const n = demoNumber("81", id);
  return n === null ? null : (demoCandidates().find((c) => c.n === n) ?? null);
}

/** Candidatures qui attendent l'équipe, pour « À traiter » (mêmes étapes que `team_tasks`). */
export const demoCandidateTasks = () =>
  demoCandidates().filter((c) => ["nouveau", "a_appeler", "entretien"].includes(c.stage));

/** Vues de démonstration des candidats conseillers (liste, fiche, test de vente, réunions). */
export const candidatsDemo: AdminDemoViews = {
  candidats: ({ search }) => {
    const today = parisToday();
    const filter = recruitmentFilter(search.etape ?? null);
    const meetings = demoMeetings(today);
    const all = demoCandidates(today).sort((a, b) => b.created_at.localeCompare(a.created_at));
    const inFilter = (key: RecruitmentFilter, stage: RecruitmentStage) => {
      const stages: readonly RecruitmentStage[] = RECRUITMENT_FILTERS[key];
      return stages.includes(stage);
    };
    const count = (key: RecruitmentFilter) => all.filter((c) => inFilter(key, c.stage)).length;
    const next = meetings
      .filter((m) => m.active && m.starts_at > demoMorning(today, "00:00"))
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
    return {
      list: all
        .filter((c) => inFilter(filter, c.stage))
        .map((c) => {
          const meeting = meetings.find((m) => m.n === c.meeting);
          return {
            id: c.id,
            first_name: c.first_name,
            last_name: c.last_name,
            sector: c.sector,
            created_at: c.created_at,
            source: c.source,
            legal_status: c.legal_status,
            sees_artisans: c.sees_artisans,
            experience: c.experience,
            availability: c.availability,
            stage: c.stage,
            attendance: c.attendance,
            callback_requested: c.callback_requested,
            test_score: c.test_score,
            meeting: meeting ? { starts_at: meeting.starts_at } : null,
          };
        }),
      counts: {
        a_traiter: count("a_traiter"),
        reunion: count("reunion"),
        retenus: count("retenus"),
        non_retenus: count("non_retenus"),
        tous: count("tous"),
      },
      // Toutes les candidatures fictives ont moins de 30 jours.
      sources: RECRUITMENT_SOURCES.map((key) => ({
        key,
        count: all.filter((c) => c.source === key).length,
      }))
        .filter((s) => s.count > 0)
        .sort((a, b) => b.count - a.count),
      next: next
        ? {
            starts_at: next.starts_at,
            capacity: next.capacity,
            meet_url: next.meet_url,
            booked: all.filter((c) => c.meeting === next.n && c.stage === "reunion_prevue").length,
          }
        : null,
    };
  },

  "candidats-fiche": ({ id }) => {
    const today = parisToday();
    const c = demoCandidate(id);
    if (!c) return null;
    const meeting = demoMeetings(today).find((m) => m.n === c.meeting);
    return {
      id: c.id,
      first_name: c.first_name,
      last_name: c.last_name,
      email: c.email,
      phone: c.phone,
      sector: c.sector,
      legal_status: c.legal_status,
      experience: c.experience,
      availability: c.availability,
      sees_artisans: c.sees_artisans,
      source: c.source,
      stage: c.stage,
      attendance: c.attendance,
      callback_requested: c.callback_requested,
      created_at: c.created_at,
      // Ni CV ni profil en ligne dans la démonstration.
      linkedin_url: null,
      cvUrl: null,
      motivation: c.motivation,
      interview_notes: c.interview_notes,
      interviewed_at: c.interviewed_at,
      test_score: c.test_score,
      tested_at: c.tested_at,
      meeting: meeting ? { starts_at: meeting.starts_at } : null,
      grid: c.grid,
      average: interviewAverage(c.grid),
      review: c.review,
    };
  },

  // Test de vente : candidat encore en lice, sinon introuvable.
  "candidats-fiche-test": ({ id }) => {
    const c = demoCandidate(id);
    if (!c || c.stage === "non_retenu") return null;
    return { id: c.id, first_name: c.first_name, last_name: c.last_name };
  },

  "candidats-reunions": () => {
    const today = parisToday();
    const candidates = demoCandidates(today);
    const now = demoMorning(today, "00:00");
    const meetings = demoMeetings(today).map(({ n, ...meeting }) => ({
      ...meeting,
      candidates: candidates
        .filter((c) => c.meeting === n)
        .map((c) => ({
          id: c.id,
          first_name: c.first_name,
          last_name: c.last_name,
          stage: c.stage,
          attendance: c.attendance,
        })),
    }));
    return {
      upcoming: meetings
        .filter((m) => m.starts_at >= now)
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
      past: meetings
        .filter((m) => m.starts_at < now)
        .sort((a, b) => b.starts_at.localeCompare(a.starts_at)),
    };
  },
};
