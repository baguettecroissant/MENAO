import type { ReactNode } from "react";
import { FirstErrorContext, RevealContext } from "./reveal";

const none = () => {};

/** Contenu d'une feuille : la page restée derrière ne défile pas à sa place. */
export function OffPage({ children }: { children: ReactNode }) {
  return (
    <RevealContext value={none}>
      <FirstErrorContext value={none}>{children}</FirstErrorContext>
    </RevealContext>
  );
}
