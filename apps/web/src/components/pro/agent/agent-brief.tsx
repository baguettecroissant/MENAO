"use client";

import { type TeamPosition, type TodoItem } from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useProSpace } from "@/components/pro/app/space-context";
import { fr } from "@/i18n/fr";
import { dashboardModel } from "@/lib/artisan/dashboard-data";
import { dashboardQuery } from "@/lib/artisan/menu-queries";
import { createClient } from "@/lib/supabase/client";
import { BriefView, type BriefProps } from "./brief-view";

const s = fr.pro.agent.starters;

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
export function AgentBrief(props: BriefProps) {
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
  return (
    <BriefView
      {...props}
      firstName={space.firstName}
      todo={todo}
      base="/pro"
      ideas={starters(space.teamPosition, todo ?? [])}
    />
  );
}
