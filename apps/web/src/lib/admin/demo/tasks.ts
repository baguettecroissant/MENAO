import { TASK_FAMILY_RIGHT, byUrgency, teamAllows, type TeamAccess } from "@menao/core";
import type { TeamTask } from "../task-text";
import { demoCalls } from "./artisans-appels";
import { demoDossiers } from "./artisans-dossiers";
import { demoCandidateTasks } from "./equipe-candidats";
import { demoStaff } from "./pilotage-monde";
import { demoSuivi } from "./suivi-monde";
import { demoAt, demoTradeLabel } from "./world";

/**
 * « À traiter » avec les données d'exemple (F-479, ADR 0640) : les mêmes messages, appels, dossiers,
 * demandes et candidats que les autres écrans d'exemple, rangés comme la base le fait
 * (`team_tasks`) et filtrés par les mêmes droits.
 */

const DAY = 24 * 60;

const task = (
  value: Pick<TeamTask, "kind" | "id" | "family" | "receivedAt"> & Partial<TeamTask>,
): TeamTask => ({
  who: null,
  place: null,
  amountCents: null,
  dueAt: null,
  owner: null,
  mine: false,
  data: {},
  ...value,
});

/** Même rangement que `app.ticket_family`. */
const TICKET_FAMILIES: Partial<Record<string, TeamTask["family"]>> = {
  litige: "litiges",
  avis: "litiges",
  message: "litiges",
  expertise: "litiges",
  reserves: "litiges",
  demande_sans_reponse: "demandes",
  demande_signalee: "demandes",
  particulier_a_verifier: "demandes",
  faux_particulier: "demandes",
  rappel_pro: "appels",
  accompagnement: "appels",
};
const familyOfTicket = (type: string): TeamTask["family"] => TICKET_FAMILIES[type] ?? "messages";

function allTasks(): TeamTask[] {
  const world = demoSuivi();
  const calls = demoCalls();
  const [first, second, third] = demoStaff().map((member) => member.prenom);
  const tickets = world.tickets
    .filter((t) => t.status !== "resolu")
    .map((t) =>
      task({
        kind: "ticket",
        id: t.id,
        family: familyOfTicket(t.type),
        who: t.declarant ?? t.email,
        place: t.project?.city ?? null,
        receivedAt: demoAt(-t.createdAgo),
        dueAt: demoAt(t.dueIn),
        owner: t.handler?.name.split(" ")[0] ?? null,
        mine: t.handler?.n === 1,
        data: { type: t.type, objet: t.subject, chantier: t.chantier?.title ?? null },
      }),
    );
  const help = [...calls.requests, ...calls.callbacks].map((line) =>
    task({
      kind: line.kind === "rappel" ? "ticket" : "aide",
      id: line.id,
      family: "appels",
      who: line.name,
      place: line.city,
      receivedAt: line.askedAt,
      dueAt: line.dueAt,
      owner: line.handler?.split(" ")[0] ?? null,
      mine: line.mine,
      data:
        line.kind === "rappel"
          ? { type: "rappel_pro", metier: line.trade }
          : { artisan_id: line.artisanId, etape: line.step, metier: line.trade },
    }),
  );
  const dossiers = demoDossiers()
    .filter((d) => d.status === "en_verification" && d.submittedAt)
    .map((d, i) =>
      task({
        kind: "dossier",
        id: d.a.id,
        family: "dossiers",
        who: d.a.name,
        place: d.a.city,
        receivedAt: demoAt(-(i * 7 + 3) * 60),
        dueAt: demoAt(2 * DAY - (i * 7 + 3) * 60),
        owner: i === 1 ? (third ?? null) : null,
        data: { artisan_id: d.a.id, metier: demoTradeLabel(d.a.tradeCodes[0] ?? "") },
      }),
    );
  const requests = world.projects.flatMap((p) => {
    const waiting = p.requests.filter((r) => r.status === "envoyee" && r.expiresIn > 0);
    const left = Math.min(...waiting.map((r) => r.expiresIn));
    if (!waiting.length || left > 12 * 60) return [];
    return task({
      kind: "demande",
      id: p.id,
      family: "demandes",
      who: p.client?.name ?? null,
      place: p.city,
      receivedAt: demoAt(-p.createdAgo),
      dueAt: demoAt(left),
      data: { metier: p.trade, artisans: waiting.length },
    });
  });
  const unpaid = demoDossiers().find((d) => d.subscription === "past_due");
  const money = unpaid
    ? [
        task({
          kind: "abonnement",
          id: unpaid.a.id,
          family: "argent",
          who: unpaid.a.name,
          amountCents: 35_000,
          receivedAt: demoAt(-2 * DAY),
          owner: second ?? null,
          data: { artisan_id: unpaid.a.id, formule: unpaid.a.plan },
        }),
      ]
    : [];
  const candidates = demoCandidateTasks().map((c, k) =>
    task({
      kind: "candidat",
      id: c.id,
      family: "candidats",
      who: `${c.first_name} ${c.last_name}`,
      place: c.sector,
      receivedAt: c.created_at,
      // Trois jours pour rappeler un candidat ; dans l'exemple, un seul attend depuis hier.
      dueAt: demoAt(k === 0 ? -DAY : k * 20 * 60),
      owner: c.stage === "entretien" ? (first ?? null) : null,
      mine: c.stage === "entretien",
      data: { etape: c.stage, score: c.test_score },
    }),
  );
  return [...tickets, ...help, ...dossiers, ...requests, ...money, ...candidates].sort(byUrgency);
}

export const demoTasks = (access: TeamAccess): TeamTask[] =>
  allTasks().filter((t) => teamAllows(access, [TASK_FAMILY_RIGHT[t.family]], 2));
