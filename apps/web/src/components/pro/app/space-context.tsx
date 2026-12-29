"use client";

import { createContext, use, useMemo, type ReactNode } from "react";
import type { ProSpaceInfo } from "@/lib/artisan/space";

/** Ce que les écrans du navigateur savent du compte, sans redemander au serveur (ADR 0413). */
export type ProSpace = ProSpaceInfo;

export const ProSpaceContext = createContext<ProSpace | null>(null);

export function ProSpaceProvider({ space, children }: { space: ProSpace; children: ReactNode }) {
  // Même objet tant que le compte ne change pas : les écrans ne se relancent pas à chaque page.
  const signature = JSON.stringify(space);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stable = useMemo(() => space, [signature]);
  return <ProSpaceContext value={stable}>{children}</ProSpaceContext>;
}

export function useProSpace(): ProSpace {
  const space = use(ProSpaceContext);
  if (!space) throw new Error("useProSpace hors de l'espace pro");
  return space;
}
