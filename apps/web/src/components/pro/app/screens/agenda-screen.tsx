"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { AgendaApp } from "@/components/agenda/board/agenda-app";
import { PageLoading } from "@/components/page-loading";
import { agendaFrameQuery } from "@/lib/artisan/menu-queries";
import { useProSpace } from "../space-context";

/**
 * Agenda de l'artisan (F-44, F-201), affiché par le navigateur (navigation sans serveur,
 * ADR 0414) : le cadre (horaires, chantiers, équipe) vient du cache, les éléments de chaque
 * période sont lus par l'agenda lui-même (ADR 0405).
 */
export function AgendaScreen() {
  const { artisanId } = useProSpace();
  const [now] = useState(() => new Date());
  const { data: frame } = useQuery(agendaFrameQuery);
  if (!frame) return <PageLoading />;
  return <AgendaApp artisanId={artisanId} now={now} {...frame} />;
}
