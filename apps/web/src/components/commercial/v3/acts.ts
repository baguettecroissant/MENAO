"use client";

import {
  addDays,
  outcomeNextAction,
  parisDayMinutes,
  parisToday,
  slotToIso,
  suggestedDay,
  type TourOutcome,
} from "@menao/core";
import { fr } from "@/i18n/fr";
import {
  addTask,
  cancelEntry,
  contactOutcome,
  moveEntry,
  planTour,
  saveEvent,
  sendBooklet,
  todoDone,
  visitOutcome,
} from "@/lib/commercial/agenda-actions";
import type { AgendaEntry, TodoItem } from "@/lib/commercial/agenda-data";
import type { Visit } from "@/lib/commercial/views/planning";
import { setTicked, useChange } from "./changes";
import { toast } from "./kit";
import { dayName, entryName, samePerson, whenText, type Person } from "./people";

const t = fr.advisor;
let drafts = 0;
/** Identifiant provisoire d'une ligne pas encore enregistrée. */
const draftId = () => `nouveau-${++drafts}`;

const task = (
  title: string,
  dueOn: string,
  person: Person | null,
  more: Partial<TodoItem> = {},
): TodoItem => ({
  subject: `tache:${draftId()}`,
  kind: "tache",
  due_on: dueOn,
  at: null,
  name: person?.name ?? null,
  contact: person?.contact ?? null,
  phone: person?.phone ?? null,
  title,
  detail: null,
  action: null,
  steps: [],
  prospect_id: person?.prospectId ?? null,
  artisan_id: person?.artisanId ?? null,
  source: "perso",
  ...more,
});

/** Relance à venir d'un prospect, à la place de celles d'avant. */
const withRelance = (person: Person, at: string | null) => (list: TodoItem[]) => {
  const rest = list.filter(
    (x) => !(["relance", "suite"].includes(x.kind) && samePerson(x, person)),
  );
  if (!at) return rest;
  return [
    ...rest,
    task("", parisDayMinutes(at).day, person, {
      subject: `relance:${person.prospectId ?? draftId()}`,
      kind: "relance",
      title: null,
      at,
      source: null,
    }),
  ];
};

/** Jour ouvré suivant, à 18 h : un artisan se rappelle après son chantier. */
export const nextEvening = () => slotToIso(suggestedDay(addDays(parisToday(), 1), 0), 18 * 60);
/** Deux jours ouvrés plus tard, à 10 h. */
export const afterInterest = () => outcomeNextAction("interesse")?.toISOString() ?? nextEvening();

/** Tous les gestes de l'espace : ce qui se voit d'abord, ce qui s'enregistre ensuite. */
export function useActs() {
  const change = useChange();

  return {
    tick(item: TodoItem, done: boolean) {
      setTicked(item, done);
      void change({
        patch: {},
        save: () => todoDone(item.subject, done),
        ...(done
          ? {
              message: t.todo.ticked,
              onUndo: () => setTicked(item, false),
              undo: () => ({ patch: {}, save: () => todoDone(item.subject, false) }),
            }
          : {}),
      }).then((ok) => {
        if (!ok) setTicked(item, !done);
      });
    },

    addTask(title: string, dueOn: string) {
      const row = task(title, dueOn, null);
      void change({
        patch: { todo: (list) => [...list, row] },
        save: () => addTask({ title, dueOn }),
        message: t.todo.new.added,
      });
    },

    /**
     * Après un appel : intéressé ou pas de réponse, avec sa relance. Un rendez-vous à venir reste :
     * la relance prévue avant lui devient une tâche, les autres ne servent plus.
     */
    afterCall(
      person: Person,
      outcome: "interested" | "noAnswer",
      from: TodoItem | null,
      meeting: AgendaEntry | null,
    ) {
      const at = outcome === "interested" ? afterInterest() : nextEvening();
      const day = parisDayMinutes(at).day;
      const doneTask = from && !["relance", "suite"].includes(from.kind) ? from.subject : null;
      const without = (list: TodoItem[]) => list.filter((x) => x.subject !== doneTask);
      const { prospectId } = person;
      const title = t.call.recall(person.name).slice(0, 140);
      const detail = t.call.recallDetail[outcome];
      const row = task(title, day, person, { action: "appeler", detail });
      const kept = prospectId ? meeting : null;
      const recall = !kept || (outcome === "noAnswer" && at < kept.starts_at);
      void change({
        patch: {
          todo: kept
            ? (list) => (recall ? [...without(list), row] : without(list))
            : prospectId
              ? (list) => withRelance(person, at)(without(list))
              : (list) => [...without(list), row],
        },
        save: async () => {
          const saved = prospectId
            ? await contactOutcome(
                prospectId,
                outcome === "interested" ? "interesse" : "a_rappeler",
                at,
              )
            : await addTask({
                title,
                dueOn: day,
                action: "appeler",
                detail,
                artisanId: person.artisanId,
                source: "visite",
              });
          if (saved.ok && doneTask) await todoDone(doneTask, true);
          return saved;
        },
        message:
          kept && !recall
            ? t.call.meetingKept(whenText(kept.starts_at))
            : t.call.noted[outcome](dayName(day)),
      });
    },

    addEntry(input: {
      kind: "rdv" | "appel" | "perso";
      startsAt: string;
      minutes: number;
      person: Person | null;
      title: string;
      place: string;
      note: string;
    }) {
      const { person } = input;
      const name = person?.name ?? input.title;
      const id = draftId();
      const entry: AgendaEntry = {
        source: "agenda",
        id,
        kind: input.kind,
        starts_at: input.startsAt,
        minutes: input.minutes,
        name,
        contact: person?.contact ?? null,
        // Métier et ville déjà réunis.
        trade: null,
        ape_code: null,
        city: person?.about ?? null,
        address: input.place || null,
        phone: person?.phone ?? null,
        email: null,
        note: input.note || (person?.note ?? null),
        lat: null,
        lng: null,
        status: "prevu",
        outcome: null,
        prospect_id: person?.prospectId ?? null,
        artisan_id: person?.artisanId ?? null,
        stops: null,
      };
      const prospect = person?.prospectId ?? null;
      const now = new Date().toISOString();
      void change({
        patch: {
          agenda: (list) => [
            ...list.filter(
              (e) =>
                !(
                  prospect &&
                  e.source === "agenda" &&
                  e.prospect_id === prospect &&
                  e.status === "prevu" &&
                  e.starts_at > now
                ),
            ),
            entry,
          ],
          todo: person && prospect ? withRelance(person, null) : undefined,
        },
        save: () =>
          saveEvent({
            kind: input.kind,
            startsAt: input.startsAt,
            minutes: input.minutes,
            prospectId: prospect,
            artisanId: person?.artisanId,
            title: name,
            place: input.place,
            note: input.note,
          }),
        message: t.meeting.added(name, whenText(input.startsAt)),
        undo: (saved) => ({
          patch: { agenda: (list) => list.filter((e) => e.id !== (saved ?? id)) },
          save: async () =>
            saved ? cancelEntry("agenda", saved) : { ok: false, error: t.errors.unavailable },
        }),
      });
    },

    move(entry: AgendaEntry, startsAt: string) {
      const to = (at: string) => (list: AgendaEntry[]) =>
        list.map((e) => (e.id === entry.id ? { ...e, starts_at: at } : e));
      void change({
        patch: { agenda: to(startsAt) },
        save: () => moveEntry(entry.source, entry.id, startsAt),
        message: t.planning.moved(entryName(entry), whenText(startsAt)),
        undo: () => ({
          patch: { agenda: to(entry.starts_at) },
          save: () => moveEntry(entry.source, entry.id, entry.starts_at),
        }),
      });
    },

    cancel(entry: AgendaEntry) {
      void change({
        patch: { agenda: (list) => list.filter((e) => e.id !== entry.id) },
        save: () => cancelEntry(entry.source, entry.id),
        message: entry.kind === "tournee" ? t.planning.tourCancelled : t.planning.cancelled,
        undo: () => ({
          patch: {
            agenda: (list) => (list.some((e) => e.id === entry.id) ? list : [...list, entry]),
          },
          save: () => cancelEntry(entry.source, entry.id, false),
        }),
      });
    },

    /** Suite d'une visite, notée depuis la tournée ou depuis l'agenda. */
    outcome(
      visit: Pick<Visit, "key" | "source" | "id" | "tourId"> | null,
      person: Person,
      outcome: TourOutcome,
      at: string | null,
      before?: () => ReturnType<typeof visitOutcome>,
    ) {
      const next = at ?? outcomeNextAction(outcome)?.toISOString() ?? null;
      return change({
        patch: {
          visits: (list) =>
            list.map((v) => (v.key === visit?.key ? { ...v, outcome, nextAt: next } : v)),
          agenda: (list) =>
            list.map((e) => (e.id === visit?.id ? { ...e, outcome, status: "fait" as const } : e)),
          todo: withRelance(person, next),
          won: outcome === "inscrit" ? 1 : 0,
        },
        save: async () => {
          const ready = before ? await before() : null;
          if (ready && !ready.ok) return ready;
          if (!visit) {
            return person.prospectId
              ? contactOutcome(person.prospectId, outcome, next)
              : { ok: false, error: t.errors.unavailable };
          }
          return visitOutcome({
            source: visit.source,
            id: visit.id,
            tourId: visit.tourId ?? undefined,
            outcome,
            nextActionAt: next,
          });
        },
      });
    },

    /** Tournée rangée dans la semaine : ses arrêts sont déjà dans l'ordre. */
    planTour(input: {
      stops: { id: string; commune: string | null }[];
      trades: string[];
      duration: string;
      minutes: number;
      meters: number;
      startsAt: string;
      place: string | null;
    }) {
      const id = draftId();
      const day = dayName(parisDayMinutes(input.startsAt).day);
      const row: AgendaEntry = {
        source: "tournee",
        id,
        kind: "tournee",
        starts_at: input.startsAt,
        minutes: input.minutes,
        name: input.place,
        contact: null,
        trade: null,
        ape_code: null,
        city: null,
        address: null,
        phone: null,
        email: null,
        note: null,
        lat: null,
        lng: null,
        status: "prevu",
        outcome: null,
        prospect_id: null,
        artisan_id: null,
        stops: input.stops.length,
      };
      void change({
        patch: { agenda: (list) => [...list, row] },
        save: () =>
          planTour({
            ids: input.stops.map((s) => s.id),
            trades: input.trades,
            duration: input.duration,
            meters: input.meters,
            startsAt: input.startsAt,
          }),
        message: t.tour.saved(day, input.stops.length),
        undo: (saved) => ({
          patch: { agenda: (list) => list.filter((e) => e.id !== (saved ?? id)) },
          save: async () =>
            saved ? cancelEntry("tournee", saved) : { ok: false, error: t.errors.unavailable },
        }),
      });
    },

    /** Présentation envoyée : son lien, et la relance deux jours ouvrés plus tard. */
    async booklet(input: {
      person: Person;
      trade: string | null;
      channel: "sms" | "whatsapp" | "email" | "lien";
    }): Promise<string | null> {
      const { person } = input;
      const day = suggestedDay(addDays(parisToday(), 2), 0);
      const who = person.contact || person.name;
      let url: string | null = "menao.fr/presentation/exemple";
      const ok = await change({
        patch: {
          todo: (list) => [
            ...list.filter((x) => !(x.action === "presentation" && samePerson(x, person))),
            task(t.booklet.ask(who), day, person, {
              action: "appeler",
              source: "presentation",
            }),
          ],
        },
        save: async () => {
          const done = await sendBooklet({
            company: person.name,
            contact: person.contact,
            trade: input.trade,
            channel: input.channel,
            prospectId: person.prospectId,
            artisanId: person.artisanId,
            remindOn: day,
          });
          if (!done.ok) return done;
          url = done.url;
          return { ok: true };
        },
        message: t.booklet.sent(dayName(day)),
      });
      return ok ? url : null;
    },

    say: (text: string) => toast(text),
  };
}
