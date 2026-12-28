"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent } from "react";

/**
 * Page ouverte pour faire quelque chose tout de suite (`?ajouter=creneau` depuis le bouton « + ») :
 * `onArrive` reçoit la valeur une fois, puis le paramètre quitte l'adresse, pour qu'un retour en
 * arrière ne rouvre pas le formulaire.
 */
export function useArrival(param: string, onArrive: (value: string) => void) {
  const value = useSearchParams().get(param);
  const arrive = useEffectEvent(onArrive);
  useEffect(() => {
    if (value === null) return;
    const url = new URL(window.location.href);
    url.searchParams.delete(param);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    arrive(value);
  }, [param, value]);
}
