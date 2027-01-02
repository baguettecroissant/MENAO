"use client";

import Link from "next/link";
import { createContext, useContext, type ComponentProps, type MouseEvent } from "react";
import type { AnyRoute } from "@/lib/route";

/**
 * Navigation de l'agenda en mode appli (ADR 0405) : changer de vue ou de période ne redemande
 * pas la page au serveur, l'adresse change dans le navigateur et les données viennent du cache.
 * Sans fournisseur (pages d'exemple), les liens restent des liens Next ordinaires.
 */
export const AgendaNavigateContext = createContext<((href: string) => void) | null>(null);

export function useAgendaNavigate() {
  return useContext(AgendaNavigateContext);
}

/** Lien de l'agenda : instantané en mode appli, ouvrable dans un nouvel onglet comme tout lien. */
export function NavLink({
  href,
  onClick,
  ...rest
}: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const navigate = useAgendaNavigate();
  return (
    <Link
      {...rest}
      href={href as AnyRoute}
      // En mode appli, rien à précharger côté serveur : les données viennent du cache.
      prefetch={navigate ? false : rest.prefetch}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (
          !navigate ||
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          href.startsWith("#")
        )
          return;
        event.preventDefault();
        navigate(href);
      }}
    />
  );
}
