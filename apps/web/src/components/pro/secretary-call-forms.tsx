"use client";

import { QueryClientContext } from "@tanstack/react-query";
import { Check, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useContext, useState, useTransition } from "react";
import { fr } from "@/i18n/fr";
import { markSecretaryCall } from "@/lib/artisan/secretary-call-actions";
import { HOME_KEY, SECRETARY_KEY } from "@/lib/artisan/menu-queries";
import { reachServer } from "@/lib/reach-server";

/**
 * « Traité » d'un appel de la secrétaire (F-276, ADR 0472), sur sa carte ou sur sa fiche : la liste
 * en cache est relue, la fiche aussi.
 */
export function SecretaryCallToggle({
  id,
  done,
  labels,
  className,
}: {
  id: string;
  done: boolean;
  labels: { done: string; todo: string };
  className: string;
}) {
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  // Pas de cache hors de l'espace (page d'exemple, fiche rendue par le serveur) : on relit la page.
  const queryClient = useContext(QueryClientContext);
  const router = useRouter();

  function toggle() {
    setFailed(false);
    start(async () => {
      const ok = await reachServer(markSecretaryCall(id, !done));
      if (!ok) return setFailed(true);
      await queryClient?.invalidateQueries({ queryKey: SECRETARY_KEY });
      // « À faire maintenant » compte aussi ces appels.
      void queryClient?.invalidateQueries({ queryKey: HOME_KEY });
      router.refresh();
    });
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button type="button" onClick={toggle} disabled={pending} className={className}>
        {done ? (
          <RotateCcw aria-hidden="true" className="size-4" />
        ) : (
          <Check aria-hidden="true" className="size-4" />
        )}
        {done ? labels.todo : labels.done}
      </button>
      {failed && (
        <span role="alert" className="text-xs text-danger">
          {fr.errors.generic}
        </span>
      )}
    </span>
  );
}
