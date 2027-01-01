"use client";

import type { Preparation, PreparationBoard, ReadyPile } from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import { loadReady, READY_KEY } from "@/lib/artisan/calls-client";
import { BOARD_KEY, loadBoard } from "@/lib/artisan/preparations-client";
import { EXAMPLES_BASE } from "@/lib/artisan/examples-base";
import { useCallable } from "./use-agent";

/** Ce qui part se relit souvent : l'heure du départ approche. */
const LEAVING_MS = 20_000;
const QUIET_MS = 120_000;

/** Pile et journal de l'assistante ; `null` : pas en service ici, ou pas encore lus. */
export function useBoard(): PreparationBoard | null {
  const client = useQueryClient();
  const example = usePathname().startsWith(EXAMPLES_BASE);
  const { data } = useQuery({
    queryKey: BOARD_KEY,
    queryFn: loadBoard,
    enabled: !example,
    staleTime: 10_000,
    refetchOnWindowFocus: "always",
    refetchInterval: ({ state }) => (state.data?.partent.length ? LEAVING_MS : QUIET_MS),
  });
  // Un message vient de partir : la conversation, la demande et l'agenda se relisent.
  const leaving = data?.partent.length ?? 0;
  const before = useRef(leaving);
  useEffect(() => {
    if (leaving < before.current) void client.invalidateQueries({ queryKey: PRO_KEY });
    before.current = leaving;
  }, [leaving, client]);
  return example ? null : (data ?? null);
}

/**
 * Ce que ses derniers appels ont laissé à valider (F-510) ; `null` : rien, ou pas de conversation dans
 * la formule.
 */
export function useReadyPile(): ReadyPile | null {
  const { data } = useQuery({
    queryKey: READY_KEY,
    queryFn: loadReady,
    enabled: useCallable(),
    staleTime: 10_000,
    refetchOnWindowFocus: "always",
  });
  return data ?? null;
}

/** Une chose prête est décidée : elle, et les écrans qu'elle change. */
export function useReadyRefresh(): () => Promise<void> {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: PRO_KEY });
}

/** À relire après une décision. */
export function useBoardRefresh(): () => Promise<void> {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: BOARD_KEY });
}

/** L'heure, relue toutes les quinze secondes : « dans 7 min » descend tout seul. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

/** Préparation prête, ou en train de partir, pour une demande ou un chantier. */
export function useReady(
  about: { demande: string } | { chantier: string },
  kinds: readonly Preparation["geste"][],
): { ready: Preparation | null; leaving: Preparation | null } {
  const board = useBoard();
  const mine = (p: Preparation) =>
    kinds.includes(p.geste) &&
    ("demande" in about ? p.demande === about.demande : p.chantier === about.chantier);
  return {
    ready: board?.pretes.find(mine) ?? null,
    leaving: board?.partent.find(mine) ?? null,
  };
}
