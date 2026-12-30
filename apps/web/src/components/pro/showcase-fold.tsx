"use client";

import { canAskShowcase, showcasePhotos } from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Images } from "lucide-react";
import { useState } from "react";
import { ShowcaseImage } from "@/components/objects/before-after";
import { Fold } from "@/components/pro/fold";
import { Alert, Button, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  fetchChantierPhotos,
  fetchShowcase,
  publishShowcase,
  showcaseKey,
  showcasePhotosKey,
  withdrawShowcase,
  type ShowcaseFailure,
} from "@/lib/chantier/showcase";
import { createClient } from "@/lib/supabase/client";
import { ShowcaseForm } from "./showcase-form";

const t = fr.showcase;

/**
 * « Avant et après » (F-490, ADR 0651), une fois les travaux finis : l'artisan demande, son client
 * accepte, et les photos paraissent sur sa fiche. Sans photo, la ligne n'existe pas.
 */
export function ShowcaseFold({
  chantierId,
  chantierTitle,
  client,
  declares,
}: {
  chantierId: string;
  chantierTitle: string;
  client: string | null;
  declares: boolean;
}) {
  const [supabase] = useState(createClient);
  const queryClient = useQueryClient();
  const [form, setForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data: showcase, isPending } = useQuery({
    queryKey: showcaseKey(chantierId),
    queryFn: () => fetchShowcase(supabase, chantierId),
  });
  const askable = !isPending && canAskShowcase(showcase ?? null);
  const { data: photos = [] } = useQuery({
    queryKey: showcasePhotosKey(chantierId),
    queryFn: () => fetchChantierPhotos(supabase, chantierId),
    enabled: askable,
  });
  if (isPending || (askable && photos.length === 0)) return null;

  const refresh = () => queryClient.invalidateQueries({ queryKey: showcaseKey(chantierId) });
  async function act(run: Promise<ShowcaseFailure>) {
    setBusy(true);
    setError(null);
    const failure = await run.catch(() => ({ message: null }));
    if (failure) setError(failure.message ?? fr.errors.generic);
    await refresh();
    setBusy(false);
  }

  const who = client ?? t.yourClient;
  const status = askable ? "aucune" : (showcase?.status ?? "aucune");
  const ends = showcasePhotos(photos);
  const urlOf = (path: string | null) => photos.find((p) => p.path === path)?.url ?? null;
  const afterUrl = askable ? urlOf(ends.after) : (showcase?.afterUrl ?? null);
  const beforeUrl = askable ? urlOf(ends.before) : (showcase?.beforeUrl ?? null);
  const title = askable ? chantierTitle : (showcase?.title ?? chantierTitle);
  const shown = status !== "refusee" && status !== "retiree";

  return (
    <Fold icon={Images} title={t.fold} detail={t.states[status](who)} brief>
      {shown && afterUrl && (
        <ShowcaseImage
          before={beforeUrl}
          after={afterUrl}
          title={title}
          className="w-full max-w-xl"
        />
      )}
      {askable ? (
        <>
          <p className="max-w-xl text-label">{declares ? t.introDeclared : t.intro(who)}</p>
          <Button type="button" block={false} className="self-start" onClick={() => setForm(true)}>
            {t.choose}
          </Button>
        </>
      ) : (
        showcase && (
          <>
            {shown && (
              <p className="flex max-w-xl flex-col gap-1">
                <span className="font-semibold">{showcase.title}</span>
                {showcase.body && <span className="text-label">{showcase.body}</span>}
              </p>
            )}
            <p className="max-w-xl text-label">{t.explains[showcase.status](who)}</p>
            <div className="flex flex-wrap items-center gap-3">
              {showcase.status === "accordee" && (
                <Button
                  type="button"
                  block={false}
                  disabled={busy}
                  onClick={() => void act(publishShowcase(supabase, showcase.id))}
                >
                  {busy ? t.publishing : t.publish}
                </Button>
              )}
              {showcase.status === "publiee" && (
                <TextLink href="/pro/profil">{t.seeProfile}</TextLink>
              )}
              {shown && (
                <Button
                  type="button"
                  variant="secondary"
                  block={false}
                  disabled={busy}
                  onClick={() => void act(withdrawShowcase(supabase, showcase.id))}
                >
                  {showcase.status === "demandee" ? t.cancelAsk : t.withdraw}
                </Button>
              )}
            </div>
          </>
        )
      )}
      {error && <Alert tone="error">{error}</Alert>}
      {form && (
        <ShowcaseForm
          chantierId={chantierId}
          chantierTitle={chantierTitle}
          client={client}
          declares={declares}
          photos={photos}
          onClose={() => setForm(false)}
          onDone={refresh}
        />
      )}
    </Fold>
  );
}
