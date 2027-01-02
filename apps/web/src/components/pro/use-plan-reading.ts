"use client";

import { useRouter } from "next/navigation";
import { startTransition, useState } from "react";
import type { PlanPages, ReadingOptions } from "@/lib/artisan/plan-reading-client";
import type { AnyRoute } from "@/lib/route";

/**
 * Lecture lancée depuis un écran : l'écran d'attente reste jusqu'à l'ouverture du résultat, et un
 * long dossier peut se quitter en route (`onLater`), sa suite étant proposée sur la page (F-392).
 */
export function usePlanReading() {
  const router = useRouter();
  const [current, setCurrent] = useState<AbortController | null>(null);
  const [pages, setPages] = useState<PlanPages | null>(null);

  function read(start: (options: ReadingOptions) => Promise<string>, known?: PlanPages) {
    const controller = new AbortController();
    setCurrent(controller);
    setPages(known ?? null);
    void start({ onPages: setPages, signal: controller.signal }).then((href) =>
      startTransition(() => {
        router.push(href as AnyRoute);
        // Même page rouverte : ses données viennent de changer.
        router.refresh();
        setCurrent(null);
      }),
    );
  }

  return {
    reading: current !== null,
    read,
    /** À passer à `ReadingScreen`. */
    progress: { pages, onLater: pages ? () => current?.abort() : undefined },
  };
}
