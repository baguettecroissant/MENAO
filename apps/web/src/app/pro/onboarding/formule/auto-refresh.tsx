"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Relit la page toutes les 3 secondes, une minute au plus : la signature ou l'abonnement arrivent
 * par un événement du prestataire, quelques secondes après le retour de l'artisan.
 */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    let count = 0;
    const timer = window.setInterval(() => {
      count += 1;
      if (count > 20) window.clearInterval(timer);
      else router.refresh();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [router]);
  return null;
}
