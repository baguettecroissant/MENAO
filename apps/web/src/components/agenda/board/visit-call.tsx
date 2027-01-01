"use client";

import { VISIT_CALL, VISIT_CALL_TEXTS as t, canCallAgain, visitCallResult } from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, PhoneOutgoing } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAssistant } from "@/components/pro/assistant";
import { Alert, Button } from "@/components/ui";
import { loadVisitCall, startVisitCall, visitCallKey } from "@/lib/artisan/visit-call-client";
import { formatTime } from "@/lib/format";

/**
 * « Faire appeler par Manon » dans la fiche d'une visite à venir (F-508, ADR 0667), formule Ultimate :
 * l'appel part sur ce geste, l'écran suit l'appel et montre la réponse. Rien ne s'affiche sans le
 * droit de la formule.
 */
export function VisitCallBox({
  appointmentId,
  onAnswered,
}: {
  appointmentId: string;
  /** Appel terminé : l'agenda relit la réponse du client. */
  onAnswered?: () => void;
}) {
  const { name } = useAssistant();
  const client = useQueryClient();
  const key = visitCallKey(appointmentId);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const { data } = useQuery({
    queryKey: key,
    queryFn: () => loadVisitCall(appointmentId),
    staleTime: 0,
    refetchInterval: (query) =>
      query.state.data?.call?.status === "lance" ? VISIT_CALL.pollMs : false,
  });
  const call = data?.call ?? null;
  const live = call?.status === "lance";

  // L'agenda relit une seule fois, quand l'appel suivi ici se termine.
  const followed = useRef(false);
  useEffect(() => {
    if (live) followed.current = true;
    else if (followed.current) {
      followed.current = false;
      onAnswered?.();
    }
  }, [live, onAnswered]);

  if (!data?.included) return null;

  async function start() {
    setError(null);
    setStarting(true);
    try {
      setError(await startVisitCall(appointmentId));
      await client.invalidateQueries({ queryKey: key });
    } catch {
      setError(t.refusals.indisponible);
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="flex flex-col gap-2.5 rounded-card border border-border p-3.5">
      <div role="status" className="flex flex-col gap-1 empty:hidden">
        {live && (
          <>
            <p className="flex items-center gap-2 text-sm font-semibold">
              <LoaderCircle
                aria-hidden="true"
                className="size-4 shrink-0 animate-spin text-primary motion-reduce:animate-none"
              />
              {t.live(name)}
            </p>
            <p className="text-sm text-muted-foreground">{t.liveHint}</p>
          </>
        )}
        {call && !live && (
          <p className="text-sm font-semibold">
            {visitCallResult(call, name, formatTime(call.at))}
          </p>
        )}
        {call?.note && <p className="text-sm text-label">{t.told(call.note)}</p>}
      </div>
      {(!call || canCallAgain(call)) && (
        <>
          <Button type="button" variant="secondary" onClick={start} disabled={starting}>
            <PhoneOutgoing aria-hidden="true" className="size-4" />
            {starting ? t.starting : call ? t.again(name) : t.start(name)}
          </Button>
          {!call && <p className="text-sm text-muted-foreground">{t.hint(name)}</p>}
        </>
      )}
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}
