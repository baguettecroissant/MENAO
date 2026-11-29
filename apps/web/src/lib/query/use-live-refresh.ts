"use client";

import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** Table suivie en direct ; `artisanId` filtre sur la colonne du même nom quand elle existe. */
export type LiveTable = { table: string; byArtisan?: boolean };

/**
 * Mises à jour en direct (mode appli, ADR 0405) : un changement sur l'une des tables relit les
 * données en cache sous `queryKey` (regroupé sur 300 ms). Les règles d'accès (RLS) filtrent ce
 * que chacun reçoit.
 */
export function useLiveRefresh(
  name: string,
  artisanId: string,
  tables: readonly LiveTable[],
  queryKey: QueryKey,
) {
  const [supabase] = useState(createClient);
  const queryClient = useQueryClient();
  const signature = tables.map((t) => `${t.table}:${t.byArtisan ? 1 : 0}`).join(",");
  const keyText = JSON.stringify(queryKey);
  useEffect(() => {
    let timer: number | undefined;
    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(
        () => void queryClient.invalidateQueries({ queryKey: JSON.parse(keyText) as QueryKey }),
        300,
      );
    };
    const channel = supabase.channel(`${name}:${artisanId}`);
    for (const entry of signature.split(",")) {
      const [table = "", byArtisan] = entry.split(":");
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table,
          ...(byArtisan === "1" ? { filter: `artisan_id=eq.${artisanId}` } : {}),
        },
        refresh,
      );
    }
    channel.subscribe();
    return () => {
      window.clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [supabase, queryClient, name, artisanId, signature, keyText]);
}
