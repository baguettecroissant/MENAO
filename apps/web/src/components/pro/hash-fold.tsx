"use client";

import { useEffect, type ComponentProps } from "react";
import { Fold } from "./fold";

/**
 * Ligne qui s'ouvre d'elle-même quand l'adresse la désigne (`/pro/entreprise#tva`, depuis un
 * bandeau d'Argent) : sans cela, le lien mènerait à une ligne fermée.
 */
export function HashFold({
  id,
  ...props
}: Omit<ComponentProps<typeof Fold>, "id"> & { id: string }) {
  useEffect(() => {
    const reveal = () => {
      if (window.location.hash !== `#${id}`) return;
      const line = document.getElementById(id);
      if (!(line instanceof HTMLDetailsElement)) return;
      line.open = true;
      line.scrollIntoView({ block: "start" });
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [id]);
  return <Fold id={id} {...props} />;
}
