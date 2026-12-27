"use client";

import { agentStarters } from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useProSpace } from "@/components/pro/app/space-context";
import { fr } from "@/i18n/fr";
import { dashboardModel } from "@/lib/artisan/dashboard-data";
import { dashboardQuery } from "@/lib/artisan/menu-queries";
import { createClient } from "@/lib/supabase/client";
import { BriefView, type BriefProps } from "./brief-view";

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
      ideas={agentStarters(space.teamPosition, todo ?? []).map((key) => fr.pro.agent.starters[key])}
    />
  );
}
