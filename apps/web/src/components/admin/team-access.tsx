"use client";

import {
  DEFAULT_TEAM_RIGHTS,
  teamAllows,
  type TeamAccess,
  type TeamNeed,
  type TeamRightKey,
} from "@menao/core";
import Link from "next/link";
import { createContext, useContext, type ComponentProps, type ReactNode } from "react";
import type { AnyRoute } from "@/lib/route";

const Access = createContext<TeamAccess>({
  role: "verification",
  rights: { ...DEFAULT_TEAM_RIGHTS.verification, artisans: 0, dossiers: 0 },
});

const FirstName = createContext<string | null>(null);

/** Rôle, droits et prénom du membre connecté, pour tous les écrans de l'administration (ADR 0640). */
export function TeamAccessProvider({
  access,
  firstName = null,
  children,
}: {
  access: TeamAccess;
  firstName?: string | null;
  children: ReactNode;
}) {
  return (
    <Access value={access}>
      <FirstName value={firstName}>{children}</FirstName>
    </Access>
  );
}

export function useTeamAccess() {
  const access = useContext(Access);
  const firstName = useContext(FirstName);
  return {
    access,
    firstName,
    /** Peut-il voir l'une de ces rubriques ? */
    sees: (...keys: TeamRightKey[]) => teamAllows(access, keys),
    /** Peut-il y agir, ou faire ce geste ? */
    acts: (...keys: TeamRightKey[]) => teamAllows(access, keys, 2),
  };
}

/** Lien vers une fiche d'une autre rubrique : simple texte pour qui n'y a pas accès. */
export function TeamLink({
  need,
  href,
  children,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { need: TeamNeed; href: string }) {
  const access = useContext(Access);
  if (!teamAllows(access, need)) return <span>{children}</span>;
  return (
    <Link href={href as AnyRoute} {...props}>
      {children}
    </Link>
  );
}
