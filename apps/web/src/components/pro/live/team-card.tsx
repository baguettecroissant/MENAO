"use client";

import {
  memberName,
  openInstructions,
  type TeamDay,
  type TeamMemberDay,
  workTime,
} from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { fetchTeamDays, teamDaysKey } from "@/lib/artisan/team-day-data";
import { createClient } from "@/lib/supabase/client";
import { InstructionForm, type InstructionPerson } from "./instruction-form";
import { InstructionList } from "./instruction-list";

const t = fr.proLive.team;

/** Journées de l'équipe, relues en direct par l'écran qui les montre. */
export function useTeamDays(): TeamDay[] | null | undefined {
  const [supabase] = useState(createClient);
  return useQuery({ queryKey: teamDaysKey, queryFn: () => fetchTeamDays(supabase) }).data;
}

/** Personnes à qui donner une consigne, avec leurs chantiers d'aujourd'hui et de demain. */
export const instructionPeople = (days: readonly TeamDay[]): InstructionPerson[] =>
  (days[0]?.members ?? [])
    .filter((m) => !m.me)
    .map((m) => ({
      userId: m.userId,
      name: m.firstName ?? memberName(m),
      sites: [
        ...new Map(
          days
            .flatMap((d) => d.members.filter((x) => x.userId === m.userId))
            .flatMap((x) => x.works.map((w) => [w.chantierId, w.title] as const)),
        ),
      ].map(([id, title]) => ({ id, title })),
    }));

const initialsOf = (m: TeamMemberDay) =>
  [m.firstName, m.lastName].map((x) => x?.charAt(0) ?? "").join("") || "?";

/**
 * « Votre équipe » (F-487, ADR 0648) : qui est où aujourd'hui et demain, ce qui est coché, et une
 * consigne en trois touchers. Absente sans équipe.
 */
export function TeamCard() {
  const days = useTeamDays();
  const [tab, setTab] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [giving, setGiving] = useState<string | true | null>(null);
  const day = days?.[tab];
  // Un chef d'équipe y retrouve aussi les consignes qu'il a reçues.
  const members = day?.members.filter((m) => !m.me || m.instructions.length > 0) ?? [];
  if (!days || !day || !members.some((m) => !m.me)) return null;
  return (
    <section
      aria-labelledby="equipe-jour"
      className="min-w-0 overflow-hidden rounded-card border border-border bg-surface shadow-card"
    >
      <div className="flex items-center justify-between gap-3 px-4 pt-4.5 pb-3 sm:px-5 sm:pt-5">
        <h2 id="equipe-jour" className="text-[1.3125rem] leading-tight">
          {t.title}
        </h2>
        <div role="group" aria-label={t.day} className="flex rounded-pill bg-background p-1">
          {[t.today, t.tomorrow].map((label, i) => (
            <button
              key={label}
              type="button"
              aria-pressed={tab === i}
              onClick={() => setTab(i)}
              className={`min-h-9 rounded-pill px-3.5 text-sm font-semibold ${tab === i ? "bg-surface shadow-sm" : "text-muted-foreground"} ${focusRing}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <ul>
        {members.map((m) => {
          const todo = openInstructions(m).length;
          const shown = open === m.userId;
          const [first, ...others] = m.works;
          return (
            <li key={m.userId} className="border-t border-border">
              <button
                type="button"
                aria-expanded={shown}
                onClick={() => setOpen(shown ? null : m.userId)}
                className="flex w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-background focus-visible:bg-background focus-visible:outline-none sm:px-5"
              >
                <span
                  aria-hidden="true"
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-sm font-bold text-ink"
                >
                  {initialsOf(m)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="leading-snug font-semibold">{m.me ? t.you : memberName(m)}</span>
                  <span className="line-clamp-2 text-sm text-muted-foreground">
                    {first
                      ? `${workTime(first.start)}, ${first.title}${others.length ? t.more(others.length) : ""}`
                      : t.free}
                  </span>
                </span>
                {m.instructions.length > 0 && (
                  <span
                    className={`shrink-0 rounded-pill px-2.5 py-1 text-[0.8125rem] font-bold ${todo ? "bg-primary-soft text-ink" : "bg-success-soft text-success"}`}
                  >
                    {todo ? t.todo(todo) : t.allDone}
                  </span>
                )}
                <ChevronDown
                  aria-hidden="true"
                  className={`size-5 shrink-0 text-subtle-foreground transition-transform ${shown ? "rotate-180" : ""}`}
                />
              </button>
              {shown && (
                <div className="flex flex-col gap-2 px-4 pb-4 sm:px-5">
                  {m.works.map((w) => (
                    <Link
                      key={`${w.chantierId}-${w.start}`}
                      href={`/pro/chantiers/${w.chantierId}`}
                      className={`rounded-xl bg-background px-3.5 py-2.5 text-[0.9375rem] hover:bg-primary-soft ${focusRing}`}
                    >
                      <b className="font-semibold tabular-nums">{workTime(w.start)}</b> {w.title}
                      {w.town && <span className="text-muted-foreground">, {w.town}</span>}
                    </Link>
                  ))}
                  <InstructionList items={m.instructions} onRemove={!m.me} day={day.date} />
                  {!m.me && (
                    <button
                      type="button"
                      onClick={() => setGiving(m.userId)}
                      className={`inline-flex min-h-10 items-center gap-1.5 self-start rounded-pill border border-border-strong px-4 text-[0.9375rem] font-semibold hover:bg-background ${focusRing}`}
                    >
                      <Plus aria-hidden="true" className="size-4" />
                      {t.giveTo(m.firstName ?? memberName(m))}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {open === null && (
        <div className="border-t border-border px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={() => setGiving(true)}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-md text-[0.9375rem] font-semibold text-ink hover:underline ${focusRing}`}
          >
            <Plus aria-hidden="true" className="size-4.5" />
            {t.give}
          </button>
        </div>
      )}
      {giving && (
        <InstructionForm
          people={instructionPeople(days)}
          person={giving === true ? undefined : giving}
          dueOn={tab === 1 ? day.date : undefined}
          onClose={() => setGiving(null)}
        />
      )}
    </section>
  );
}
