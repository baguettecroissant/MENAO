"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { PageLoading } from "@/components/page-loading";
import { LettersView } from "@/components/pro/letters/letters-view";
import { fetchLetters, LETTERS_STALE_MS, lettersKey } from "@/lib/artisan/letters-data";
import { createClient } from "@/lib/supabase/client";
import { useProSpace } from "../space-context";

/** « Mes courriers » (F-489), affichés par le navigateur (navigation sans serveur, ADR 0413). */
export function LettersScreen() {
  const { artisanId } = useProSpace();
  const [supabase] = useState(createClient);
  const { data } = useQuery({
    queryKey: lettersKey(artisanId),
    queryFn: () => fetchLetters(supabase),
    staleTime: LETTERS_STALE_MS,
    // Un courrier que l'assistante vient d'écrire est là en ouvrant la page.
    refetchOnMount: "always",
  });
  if (!data) return <PageLoading />;
  return <LettersView box={data} />;
}
