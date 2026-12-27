"use client";

import { ChevronRight } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { tenderLinesForQuote } from "@/lib/artisan/tender-actions";
import { reachServer } from "@/lib/reach-server";

const t = fr.pro.quote.fromTender;

export type QuoteTender = { id: string; name: string; client: string | null };
export type TenderLines = Extract<Awaited<ReturnType<typeof tenderLinesForQuote>>, { ok: true }>;

/**
 * « Reprendre un DPGF » (F-138, ADR 0289 ; F-390) : un toucher sur l'appel d'offres, et ses postes
 * chiffrés arrivent dans le devis, un lot par partie.
 */
export function QuoteTenderPanel({
  tenders,
  lineCount,
  start = null,
  onLines,
}: {
  tenders: readonly QuoteTender[];
  /** Lignes déjà au devis : la limite d'un devis en tient compte. */
  lineCount: number;
  /** Venu de l'appel d'offres (F-415) : ses postes arrivent sans autre geste. */
  start?: string | null;
  onLines: (result: TenderLines) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [reading, startReading] = useTransition();
  const [chosen, setChosen] = useState<string | null>(null);

  function take(id: string) {
    setError(null);
    setChosen(id);
    startReading(async () => {
      const result = await reachServer(tenderLinesForQuote(id, lineCount));
      if (!result.ok) setError(result.error);
      else if (result.lines.length === 0) setError(t.none);
      else onLines(result);
    });
  }

  const started = useRef(false);
  const begin = useEffectEvent(() => {
    if (!start || started.current) return;
    started.current = true;
    take(start);
  });
  useEffect(() => begin(), []);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[0.9375rem] text-label">{t.hint}</p>
      {error && <Alert tone="error">{error}</Alert>}
      <ul className="flex flex-col overflow-hidden rounded-card border border-border">
        {tenders.map((tender) => (
          <li key={tender.id} className="border-border not-first:border-t">
            <button
              type="button"
              disabled={reading}
              onClick={() => take(tender.id)}
              className="flex min-h-15 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-primary-softer focus-visible:bg-primary-softer focus-visible:outline-none disabled:opacity-60"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">{tender.name}</span>
                {(reading && chosen === tender.id ? t.reading : tender.client) && (
                  <span className="text-[0.8125rem] text-muted-foreground">
                    {reading && chosen === tender.id ? t.reading : tender.client}
                  </span>
                )}
              </span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
