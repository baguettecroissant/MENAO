"use client";

import { type TeamPosition, type TodoItem } from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { Chips } from "@/components/assistant/assistant-ui";
import { useProSpace } from "@/components/pro/app/space-context";
import { TodoObject, todoLine } from "@/components/pro/todo-list";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { dashboardModel } from "@/lib/artisan/dashboard-data";
import { dashboardQuery } from "@/lib/artisan/menu-queries";
import { createClient } from "@/lib/supabase/client";

const t = fr.pro.agent.brief;
const s = fr.pro.agent.starters;

/** Ce qui est montré avant « Et 3 autres ». */
const SHOWN = 3;

/** Demandes à toucher, d'abord celles que la journée appelle. */
function starters(position: TeamPosition, todo: readonly TodoItem[]): string[] {
  if (position === "ouvrier") return [s.next, s.tomorrow, s.note, s.remind];
  const has = (kind: TodoItem["kind"]) => todo.some((item) => item.kind === kind);
  return [
    ...(has("rdv") ? [s.late] : []),
    ...(has("demande") ? [s.request] : []),
    ...(position === "patron" && has("avis") ? [s.review] : []),
    s.tomorrow,
    ...(position === "patron" ? [s.unpaid, s.quotes] : [s.week]),
    s.block,
    s.remind,
  ].slice(0, 4);
}

/** Le point du jour : les lignes « À faire » de l'accueil, sans attendre ni compter une question. */
export function AgentBrief({
  onAsk,
  onNavigate,
}: {
  /** `null` une fois la discussion reprise : les demandes toutes prêtes s'effacent. */
  onAsk: ((text: string) => void) | null;
  onNavigate: () => void;
}) {
  const space = useProSpace();
  const queryClient = useQueryClient();
  const [supabase] = useState(createClient);
  const [now] = useState(() => new Date());
  const office = space.teamPosition !== "ouvrier";
  const { data, isError } = useQuery({
    ...dashboardQuery(queryClient, supabase, space),
    enabled: office,
  });
  const todo = data ? dashboardModel(data, space, now, null).todo : null;
  // Accueil illisible : elle dit bonjour quand même.
  if (office && !todo && !isError) return null;
  const rest = (todo?.length ?? 0) - SHOWN;
  return (
    <div className="animate-menao-fade-up flex flex-col gap-4">
      <div className="flex flex-col gap-0.5">
        <p className="font-display text-xl font-bold tracking-tight">{t.hello(space.firstName)}</p>
        <p className="text-[0.9375rem] text-muted-foreground">
          {todo ? (todo.length > 0 ? t.waiting(todo.length) : t.clear) : t.ask}
        </p>
      </div>
      {todo && todo.length > 0 && (
        <ul className="overflow-hidden rounded-[1.125rem] border border-border bg-surface">
          {todo.slice(0, SHOWN).map((item) => {
            const line = todoLine(item, "/pro");
            return (
              <li key={line.key} className="border-b border-border last:border-b-0">
                <Link
                  href={line.href as Route}
                  onClick={onNavigate}
                  className={`group flex min-h-14 items-center gap-3 px-3.5 py-2.5 hover:bg-background ${focusRing}`}
                >
                  <TodoObject line={line} className="size-8" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[0.9375rem] font-semibold">{line.title}</span>
                    <span className="truncate text-sm text-muted-foreground">{line.detail}</span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-subtle-foreground"
                  />
                </Link>
              </li>
            );
          })}
          {rest > 0 && (
            <li>
              <Link
                href="/pro/tableau-de-bord"
                onClick={onNavigate}
                className={`flex min-h-11 items-center px-3.5 text-sm font-semibold text-primary-strong hover:bg-background ${focusRing}`}
              >
                {t.more(rest)}
              </Link>
            </li>
          )}
        </ul>
      )}
      {onAsk && <Chips items={starters(space.teamPosition, todo ?? [])} onPick={onAsk} />}
    </div>
  );
}
