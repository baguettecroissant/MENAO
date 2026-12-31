"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { WAITING_INTERVAL_MS, useWaiting } from "@/lib/use-waiting";

/**
 * Page du serveur en attente d'une signature ou d'un paiement (F-491) : relue toute seule, une
 * minute au plus. `children` : ce qui reste caché pendant l'attente (signer, refuser…).
 */
export function RefreshWhileWaiting({ children = null }: { children?: ReactNode }) {
  const router = useRouter();
  const waiting = useWaiting(true);
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => router.refresh(), WAITING_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [waiting, router]);
  return waiting ? null : children;
}
