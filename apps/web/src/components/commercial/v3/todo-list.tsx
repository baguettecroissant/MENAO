"use client";

import {
  alertDaysLeft,
  daysBetween,
  parisDayMinutes,
  relanceMessage,
  sortTodo,
  todoCounts,
  todoState,
  trialEndMessage,
  type TodoState,
} from "@menao/core";
import {
  CalendarPlus,
  ChevronRight,
  Map as MapIcon,
  MessageSquare,
  Pencil,
  Phone,
  Send,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { fr } from "@/i18n/fr";
import type { TodoItem } from "@/lib/commercial/agenda-data";
import { useActs } from "./acts";
import { useAdvisor } from "./advisor";
import { useTodo, type ShownTodo } from "./changes";
import { Chip, H2 } from "./kit";
import { capital, dayName, fileOf, personOfTodo } from "./people";
import { bookletOf, type Opened } from "./sheets";
import { useOpen } from "./use-open";

const t = fr.advisor.todo;
const STEPS = fr.admin.stalled.steps as Record<string, string>;
const TONE: Record<TodoState, string> = { retard: "r", jour: "o", avenir: "g" };
const FILTERS = ["tout", "retard", "jour", "avenir"] as const;
type Filter = (typeof FILTERS)[number];
/** Lignes montrées avant « Voir n de plus ». */
const SHOWN = 8;

type Act = { label: string; icon: LucideIcon; run: () => void };

export const todoTitle = (item: TodoItem) =>
  item.title ?? t.titles[item.kind](personOfTodo(item).name);

function detailOf(item: TodoItem, today: string): string | null {
  const day = item.at ? dayName(parisDayMinutes(item.at).day, today) : "";
  switch (item.kind) {
    case "tache":
      return item.detail;
    case "relance":
      return item.detail ?? t.details.relance;
    case "suite":
      return t.details.suite(day);
    case "fin_essai":
      return t.details.fin_essai(day);
    case "bloque": {
      const missing = item.steps.map((s) => STEPS[s] ?? s).slice(0, 2);
      return missing.length
        ? t.details.bloque(missing.join(fr.commercialProspects.day.todo.and))
        : t.details.bloqueNone;
    }
    case "lien":
      return t.details.lien;
  }
}

/** « À faire » (F-514) : en retard, aujourd'hui, à venir ; on coche d'un trait de crayon. */
export function TodoList({
  base,
  today,
  open,
}: {
  base: TodoItem[] | undefined;
  today: string;
  open: (next: Opened) => void;
}) {
  const acts = useActs();
  const go = useOpen();
  const me = useAdvisor();
  const list = useTodo(base);
  const [filter, setFilter] = useState<Filter>("tout");
  const [all, setAll] = useState(false);
  const counts = todoCounts(
    list.filter((x) => !x.done),
    today,
  );
  const rows = sortTodo(list).filter(
    (x) => filter === "tout" || todoState(x.due_on, today) === filter,
  );
  const shown = all ? rows : rows.slice(0, SHOWN);

  function actOf(item: ShownTodo): Act | null {
    const person = personOfTodo(item);
    const call = { label: t.actions.appeler, icon: Phone };
    const callNow: Act = { ...call, run: () => open({ kind: "call", person, from: item }) };
    const file = fileOf(person);
    switch (item.kind) {
      case "relance":
        return callNow;
      case "fin_essai":
        return item.phone
          ? {
              ...call,
              run: () =>
                open({
                  kind: "call",
                  person: { ...person, note: detailOf(item, today) },
                  from: item,
                }),
            }
          : {
              label: t.actions.message,
              icon: MessageSquare,
              run: () =>
                open({
                  kind: "message",
                  person,
                  body: trialEndMessage({
                    artisanFirstName: item.contact,
                    advisor: me.firstName,
                    days: item.at ? alertDaysLeft(item.at) : 0,
                  }),
                }),
            };
      case "suite":
        return {
          label: t.actions.noter,
          icon: Pencil,
          run: () => open({ kind: "outcome", person, entry: null }),
        };
      case "bloque":
        return {
          label: t.actions.message,
          icon: MessageSquare,
          run: () =>
            open({
              kind: "message",
              person,
              body: relanceMessage({
                steps: item.steps,
                artisanFirstName: item.contact,
                advisor: me.firstName,
              }),
            }),
        };
      case "lien":
        return {
          label: t.actions.presentation,
          icon: Send,
          run: () => go("/commercial/inscriptions"),
        };
      case "tache":
        switch (item.action) {
          case "appeler":
            return callNow;
          case "fiche":
            return file
              ? { label: t.actions.fiche, icon: ChevronRight, run: () => go(file) }
              : null;
          case "presentation":
            return {
              label: t.actions.presentation,
              icon: Send,
              run: () => go(bookletOf(person)),
            };
          case "tournee":
            return {
              label: t.actions.tournee,
              icon: MapIcon,
              run: () => open({ kind: "tour" }),
            };
          case "rdv":
            return {
              label: t.actions.rdv,
              icon: CalendarPlus,
              run: () => open({ kind: "meeting", draft: { person: file ? person : null } }),
            };
          default:
            return file
              ? { label: t.actions.fiche, icon: ChevronRight, run: () => go(file) }
              : null;
        }
    }
  }

  return (
    <section className="grp" aria-labelledby="a-faire">
      <H2
        id="a-faire"
        right={
          <button type="button" onClick={() => open({ kind: "task" })}>
            {t.add}
          </button>
        }
      >
        {t.title}
      </H2>
      <div className="chips">
        {FILTERS.map((f) => (
          <Chip
            key={f}
            on={filter === f}
            onClick={() => {
              setFilter(f);
              setAll(false);
            }}
          >
            {f !== "tout" && <span className={`dot ${TONE[f]}`} />}
            {t.filters[f](counts[f])}
          </Chip>
        ))}
      </div>
      <ul className="card">
        {shown.map((item) => {
          const state = todoState(item.due_on, today);
          const late = state === "retard";
          const act = item.done ? null : actOf(item);
          const title = todoTitle(item);
          const note = detailOf(item, today);
          // « Rappeler » sous « Rappeler Dupont » n'apprend rien.
          const detail = note && title.startsWith(note) ? null : note;
          const Icon = act?.icon;
          return (
            <li key={item.subject} className={`task ${item.done ? "done" : ""}`}>
              <button
                type="button"
                className="tick"
                aria-pressed={item.done}
                aria-label={item.done ? t.untick(title) : t.tick(title)}
                onClick={() => acts.tick(item, !item.done)}
              >
                <i>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="m4 13 6 6L21 4" />
                  </svg>
                </i>
              </button>
              <div className="tx">
                <span className={`when ${TONE[state]}`}>
                  <span className={`dot ${TONE[state]}`} />
                  {late
                    ? t.when.late(daysBetween(item.due_on, today))
                    : capital(dayName(item.due_on, today))}
                </span>
                <b>{title}</b>
                {detail && <span>{detail}</span>}
              </div>
              {act && Icon && (
                <>
                  <div className={`more ${late ? "" : "only-d"}`}>
                    <button type="button" className={`btn ${late ? "p" : ""}`} onClick={act.run}>
                      <Icon aria-hidden="true" className="i" />
                      {act.label}
                    </button>
                  </div>
                  {!late && (
                    <button
                      type="button"
                      className="round only-p"
                      aria-label={`${act.label} : ${title}`}
                      onClick={act.run}
                    >
                      <Icon aria-hidden="true" className="i" />
                    </button>
                  )}
                </>
              )}
            </li>
          );
        })}
        {rows.length === 0 && <li className="pad muted">{t.empty}</li>}
        {rows.length > shown.length && (
          <li>
            <button type="button" className="rest" onClick={() => setAll(true)}>
              {t.more(rows.length - shown.length)}
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}
