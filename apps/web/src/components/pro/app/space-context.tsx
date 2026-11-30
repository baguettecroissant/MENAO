"use client";

import type { TeamPosition } from "@menao/core";
import { createContext, use, useMemo, type ReactNode } from "react";

/** Ce que les écrans du navigateur savent du compte, sans redemander au serveur (ADR 0413). */
export type ProSpace = { artisanId: string; teamPosition: TeamPosition };

const ProSpaceContext = createContext<ProSpace | null>(null);

export function ProSpaceProvider({
  artisanId,
  teamPosition,
  children,
}: ProSpace & { children: ReactNode }) {
  // Même objet tant que le compte ne change pas : les écrans ne se relancent pas à chaque page.
  const space = useMemo(() => ({ artisanId, teamPosition }), [artisanId, teamPosition]);
  return <ProSpaceContext value={space}>{children}</ProSpaceContext>;
}

export function useProSpace(): ProSpace {
  const space = use(ProSpaceContext);
  if (!space) throw new Error("useProSpace hors de l'espace pro");
  return space;
}
