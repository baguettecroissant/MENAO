"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { ShowcaseImage } from "@/components/objects/before-after";
import { sheetCard } from "@/components/pro/sheet";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  answerShowcase,
  fetchShowcase,
  showcaseKey,
  withdrawShowcase,
  type ShowcaseFailure,
} from "@/lib/chantier/showcase";
import { createClient } from "@/lib/supabase/client";

const t = fr.showcase.client;

/**
 * L'artisan aimerait montrer l'avant et l'après (F-490, ADR 0651) : le client voit exactement ce qui
 * paraîtra, dit oui ou non, et retire les photos quand il veut. Rien tant qu'on ne lui demande pas.
 */
export function ShowcaseAsk({ chantierId, artisan }: { chantierId: string; artisan: string }) {
  const [supabase] = useState(createClient);
  const queryClient = useQueryClient();
  const queryKey = showcaseKey(chantierId);
  const { data } = useQuery({ queryKey, queryFn: () => fetchShowcase(supabase, chantierId) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answered, setAnswered] = useState(false);
  if (!data) return null;
  const asked = data.status === "demandee";
  const visible = data.status === "publiee" || data.status === "accordee";
  if (!asked && !visible && !answered) return null;

  async function act(run: Promise<ShowcaseFailure>) {
    setBusy(true);
    setError(null);
    const failure = await run.catch(() => ({ message: null }));
    if (failure) setError(failure.message ?? fr.errors.generic);
    else setAnswered(true);
    await queryClient.invalidateQueries({ queryKey });
    setBusy(false);
  }

  return (
    <section aria-labelledby="avant-apres" className={sheetCard}>
      <h2 id="avant-apres" className="text-lg text-balance">
        {asked ? t.title(artisan) : visible ? t.visibleTitle(artisan) : t.hiddenTitle}
      </h2>
      {(asked || visible) && (
        <>
          {data.afterUrl && (
            <ShowcaseImage
              before={data.beforeUrl}
              after={data.afterUrl}
              title={data.title}
              className="w-full max-w-xl"
            />
          )}
          <div className="flex max-w-xl flex-col gap-1">
            <p className="font-semibold">{data.title}</p>
            {data.body && <p className="text-label">{data.body}</p>}
          </div>
        </>
      )}
      <p className="max-w-xl text-label">
        {asked ? t.intro : visible ? t.visible : t.hidden(artisan)}
      </p>
      {asked && (
        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            block={false}
            disabled={busy}
            onClick={() => void act(answerShowcase(supabase, data.id, true))}
          >
            {busy ? t.sending : t.yes}
          </Button>
          <Button
            type="button"
            variant="secondary"
            block={false}
            disabled={busy}
            onClick={() => void act(answerShowcase(supabase, data.id, false))}
          >
            {t.no}
          </Button>
        </div>
      )}
      {visible && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {answered && (
            <p role="status" className="flex items-center gap-2 font-semibold text-success">
              <CircleCheck aria-hidden="true" className="size-5" />
              {t.thanks}
            </p>
          )}
          <Button
            type="button"
            variant="secondary"
            block={false}
            disabled={busy}
            onClick={() => void act(withdrawShowcase(supabase, data.id))}
          >
            {t.withdraw}
          </Button>
        </div>
      )}
      {error && <Alert tone="error">{error}</Alert>}
    </section>
  );
}
