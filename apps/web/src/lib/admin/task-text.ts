import { taskUrgency, type TaskFamily, type TaskKind, type TaskUrgency } from "@menao/core";
import type { ObjectName } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";
import { formatDay, formatEuros } from "@/lib/format";

/**
 * Textes de « À traiter » (F-479, ADR 0640), partagés par la file, l'accueil et la fiche : titre,
 * précision, délai et geste attendu de chaque élément.
 */

const t = fr.admin.tasks;

export type TeamTask = {
  kind: TaskKind;
  id: string;
  family: TaskFamily;
  who: string | null;
  place: string | null;
  amountCents: number | null;
  receivedAt: string;
  dueAt: string | null;
  /** Prénom de qui s'en occupe. */
  owner: string | null;
  mine: boolean;
  data: {
    type?: string | null;
    objet?: string | null;
    chantier?: string | null;
    chantier_id?: string | null;
    metier?: string | null;
    artisan_id?: string | null;
    partenaire_id?: string | null;
    etape?: string | null;
    document?: string | null;
    date_fin?: string | null;
    formule?: string | null;
    motif?: string | null;
    artisans?: number | null;
    score?: number | null;
    nombre?: number | null;
  };
};

export const FAMILY_OBJECT: Record<TaskFamily, ObjectName> = {
  messages: "lettre",
  appels: "combine",
  dossiers: "chemise",
  demandes: "sablier",
  litiges: "balance",
  argent: "terminal",
  candidats: "cartes",
  technique: "prise",
};

export const taskKey = (task: Pick<TeamTask, "kind" | "id">) => `${task.kind}:${task.id}`;
export const taskHref = (task: Pick<TeamTask, "kind" | "id">) =>
  `/admin/a-traiter?t=${taskKey(task)}`;

const documentName = (type: string | null | undefined) =>
  t.documents[type as keyof typeof t.documents] ?? t.documents.autre;

const named = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(", ");

/** Titre et précision d'un élément, sans jargon. */
export function taskText(task: TeamTask): { title: string; detail: string } {
  const { data, who, place } = task;
  const amount = task.amountCents === null ? null : formatEuros(task.amountCents);
  switch (task.kind) {
    case "ticket": {
      const title =
        data.type === "rappel_pro"
          ? t.titles.rappel
          : (data.objet ?? t.types[data.type as keyof typeof t.types] ?? t.titles.message);
      return { title, detail: named(who, data.metier, data.chantier, place) };
    }
    case "aide": {
      const step = fr.admin.calls.steps[data.etape as keyof typeof fr.admin.calls.steps];
      return {
        title: step ? t.titles.aide(step) : t.titles.aideAny,
        detail: named(who, data.metier, place),
      };
    }
    case "dossier":
      return { title: who ?? t.titles.dossier, detail: named(data.metier, place) };
    case "document":
      return { title: t.titles.document(documentName(data.document)), detail: named(who, place) };
    case "assurance":
      return {
        title: t.titles.assurance(documentName(data.document)),
        detail: named(who, data.date_fin ? t.until(formatDay(data.date_fin)) : null),
      };
    case "controle":
      return { title: t.titles.controle, detail: named(who, place) };
    case "demande":
      return { title: data.metier ?? t.titles.demande, detail: named(who, place) };
    case "abonnement":
      return { title: t.titles.abonnement, detail: named(who, amount) };
    case "paiement":
      return { title: t.titles.paiement, detail: named(who, amount) };
    case "commission":
      return { title: t.titles.commission, detail: named(who, amount) };
    case "candidat":
      return { title: t.titles.candidat, detail: named(who, place) };
    case "notification":
      return { title: t.titles.notification, detail: t.blocked(data.nombre ?? 0) };
  }
}

/** Geste proposé sur la première chose à faire de l'accueil. */
export const taskAction = (task: TeamTask) => t.actions[task.family];

const HOUR = 3_600_000;
const day = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" });

/** « En retard de 2 h », « Avant 3 h », « Aujourd'hui », « Demain », « Cette semaine ». */
export function taskDelay(
  dueAt: string | null,
  now: Date,
): { text: string; urgency: TaskUrgency } | null {
  if (!dueAt) return null;
  const urgency = taskUrgency(dueAt, now);
  const left = Date.parse(dueAt) - now.getTime();
  const hours = Math.max(1, Math.round(Math.abs(left) / HOUR));
  if (urgency === "retard") {
    return { urgency, text: hours < 24 ? t.late(hours) : t.lateDays(Math.round(hours / 24)) };
  }
  if (urgency === "bientot") return { urgency, text: t.within(hours) };
  const days = Math.round(
    (Date.parse(day.format(new Date(dueAt))) - Date.parse(day.format(now))) / (24 * HOUR),
  );
  const text =
    days <= 0 ? t.today : days === 1 ? t.tomorrow : days < 7 ? t.thisWeek : formatDay(dueAt);
  return { urgency, text };
}

export const isLate = (task: Pick<TeamTask, "dueAt">, now: Date) =>
  taskUrgency(task.dueAt, now) === "retard";
