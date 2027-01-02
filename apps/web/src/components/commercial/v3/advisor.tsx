"use client";

import { createContext, useContext, type ReactNode } from "react";

/** Le conseiller connecté, connu de tous les écrans sans attendre leur vue (F-514). */
export type Advisor = {
  name: string;
  firstName: string;
  avatarUrl: string | null;
  phone: string | null;
  employee: boolean;
  /** Responsable d'une équipe (ADR 0673). */
  lead: boolean;
  /** Membre de la direction sur le terrain (F-516, ADR 0675). */
  direction: boolean;
  demo: boolean;
};

const AdvisorContext = createContext<Advisor>({
  name: "",
  firstName: "",
  avatarUrl: null,
  phone: null,
  employee: false,
  lead: false,
  direction: false,
  demo: false,
});

export function AdvisorProvider({ advisor, children }: { advisor: Advisor; children: ReactNode }) {
  return <AdvisorContext value={advisor}>{children}</AdvisorContext>;
}

export const useAdvisor = () => useContext(AdvisorContext);
