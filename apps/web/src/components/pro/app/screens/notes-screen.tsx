"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { PageLoading } from "@/components/page-loading";
import { NotesView } from "@/components/pro/notes/notes-view";
import { fetchNotes, NOTES_STALE_MS, notesKey } from "@/lib/artisan/notes-data";
import { createClient } from "@/lib/supabase/client";
import { useProSpace } from "../space-context";

/** « Mes notes » (F-481), affichées par le navigateur (navigation sans serveur, ADR 0413). */
export function NotesScreen() {
  const { artisanId } = useProSpace();
  const [supabase] = useState(createClient);
  const [now] = useState(() => new Date());
  const { data } = useQuery({
    queryKey: notesKey(artisanId),
    queryFn: () => fetchNotes(supabase),
    staleTime: NOTES_STALE_MS,
    // Une note gardée par l'assistante, ou écrite dans l'appli, arrive en rouvrant la page.
    refetchOnMount: "always",
  });
  if (!data) return <PageLoading />;
  return <NotesView notebook={data} now={now} />;
}
