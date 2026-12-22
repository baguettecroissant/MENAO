import { parisMidnight, parisToday, type GuideStepKey } from "@menao/core";
import type { CallList, HelpLine, StalledLine } from "@menao/validation";
import { demoAt, demoDay, demoId } from "./world";

/**
 * « À appeler » en démonstration (F-338, ADR 0521) : les lignes de la maquette du lot 126.
 * Entreprises, personnes et numéros fictifs (06 39 98 : tranche réservée à la fiction).
 */
const STEPS: readonly GuideStepKey[] = [
  "charte",
  "identite",
  "profil",
  "formule",
  "attestations",
  "paiements",
];

function facts(step: GuideStepKey, more: Partial<HelpLine["facts"]> = {}): HelpLine["facts"] {
  const at = STEPS.indexOf(step);
  return {
    steps: STEPS.map((key, i) => ({ key, done: i < at })),
    contract: at > 3 ? "signe" : null,
    attestations: ["decennale", "rc_pro"],
    stripeStarted: false,
    refused: [],
    ...more,
  };
}

const asked = (n: number, line: Partial<HelpLine> & Pick<HelpLine, "name" | "step">): HelpLine => ({
  kind: "demande",
  id: demoId("fa", n),
  artisanId: demoId("a1", 940 + n),
  person: null,
  trade: null,
  city: null,
  phone: `+3363998${String(1200 + n)}`,
  commercial: null,
  notes: [],
  facts: facts(line.step ?? "charte"),
  channel: "telephone",
  at: null,
  dueAt: demoAt(-4),
  askedAt: demoAt(-4),
  byTeam: false,
  attempts: 0,
  handled: false,
  handler: null,
  mine: false,
  ...line,
});

const stalled = (
  n: number,
  step: GuideStepKey,
  line: Pick<StalledLine, "name" | "person" | "trade" | "city" | "since" | "reminders">,
): StalledLine => ({
  kind: "bloque",
  id: demoId("a1", 950 + n),
  artisanId: demoId("a1", 950 + n),
  phone: `+3363998${String(1300 + n)}`,
  commercial: null,
  notes: [],
  facts: facts(step),
  ...line,
});

/** Heure fixe, aujourd'hui ou demain (heure de Paris). */
function hour(days: number, h: number, minutes = 0) {
  const start = parisMidnight(demoDay(days, parisToday())).getTime();
  return new Date(start + (h * 60 + minutes) * 60_000).toISOString();
}

export function demoCalls(): CallList {
  const slots = [1, 2, 3].flatMap((day) => [9, 10, 11, 14, 15, 16, 17].map((h) => hour(day, h)));
  const visio = hour(1, 14, 30);
  const later = hour(1, 17);
  return {
    meetUrl: "https://meet.google.com/abc-defg-hij",
    calendar: { todayUntil: null, nextOpening: hour(1, 9), slots, visioSlots: slots },
    requests: [
      asked(1, {
        name: "Lenoir Plomberie",
        person: "Paul Lenoir",
        trade: "Plombier",
        city: "Antibes",
        step: "formule",
        facts: facts("formule", { contract: "brouillon" }),
      }),
      asked(2, {
        name: "Élec Saint-Roch",
        person: "Karim Benali",
        trade: "Électricien",
        city: "Nice",
        step: "attestations",
        channel: "visio",
        at: visio,
        dueAt: visio,
        askedAt: demoAt(-95),
        handled: true,
        handler: "Julie M.",
      }),
      asked(3, {
        name: "Carrelage Biot",
        person: "Sofia Moreau",
        trade: "Carreleur",
        city: "Biot",
        step: "identite",
        at: later,
        dueAt: later,
        askedAt: demoAt(-150),
        handled: true,
        handler: "Julie M.",
        notes: [
          {
            at: demoAt(-140),
            text: "Sur un chantier la journée, rappeler le soir.",
            author: "Julie",
          },
        ],
      }),
    ],
    callbacks: [
      {
        kind: "rappel",
        id: demoId("fb", 1),
        name: "Façades du Cannet",
        trade: "Façadier",
        city: "Le Cannet",
        reason: null,
        byPhone: false,
        phone: "+33639981401",
        email: "facades.cannet@example.test",
        askedAt: demoAt(-22),
        dueAt: demoAt(-22),
        notes: [],
        handled: false,
        handler: null,
        mine: false,
      },
    ],
    stalled: [
      stalled(1, "attestations", {
        name: "Chauffage Mougins",
        person: "Marc Fabre",
        trade: "Chauffagiste",
        city: "Mougins",
        since: demoAt(-4 * 1440 - 60),
        reminders: 1,
      }),
      stalled(2, "formule", {
        name: "Peinture Garavan",
        person: "Léa Rossi",
        trade: "Peintre",
        city: "Menton",
        since: demoAt(-2 * 1440 - 60),
        reminders: 0,
      }),
    ],
    solvedToday: 5,
  };
}
