"use client";

import { Check, LoaderCircle } from "lucide-react";
import { useState, useTransition } from "react";
import { Alert, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { processUpload } from "@/lib/artisan/actions";
import { tradeChoiceSrc } from "@/lib/site/images";
import { uploadRaw } from "@/lib/upload/client";

const i = fr.pro.onboarding.profile.image;

/**
 * « Une image de mon métier » (F-471) : cinq images prêtes, un toucher suffit. L'image choisie est
 * copiée dans l'espace de l'artisan comme une photo déposée, et reste marquée « Image
 * d'illustration » partout où elle s'affiche.
 */
export function TradeImagePicker({
  userId,
  choices,
  chosen,
}: {
  userId: string;
  choices: readonly string[];
  chosen: string | null;
}) {
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function pick(choice: string) {
    if (pending || choice === chosen) return;
    setError(null);
    setSending(choice);
    startTransition(async () => {
      const failed = fr.pro.onboarding.upload.uploadFailed;
      try {
        const response = await fetch(tradeChoiceSrc(choice));
        const path = response.ok ? await uploadRaw(userId, await response.blob()) : null;
        if (!path) return setError(failed);
        const data = new FormData();
        data.set("purpose", "trade_image");
        data.set("path", path);
        data.set("tradeImage", choice);
        const result = await processUpload({}, data);
        if (result.error) setError(result.error);
      } catch {
        setError(failed);
      }
    });
  }

  return (
    <>
      {error && <Alert tone="error">{error}</Alert>}
      <div role="radiogroup" aria-label={i.tradePick} className="grid grid-cols-6 gap-2.5">
        {choices.map((choice, index) => {
          const busy = pending && sending === choice;
          const selected = pending ? busy : choice === chosen;
          return (
            <button
              key={choice}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={i.tradeAlt(index + 1)}
              aria-busy={busy || undefined}
              disabled={pending}
              data-signup-demo="free"
              onClick={() => pick(choice)}
              className={`relative overflow-hidden rounded-input ${index < 2 ? "col-span-3" : "col-span-2"} ${focusRing} ${
                selected ? "ring-[3px] ring-primary" : "ring-1 ring-border hover:ring-primary/60"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- image statique (spec §4.4) */}
              <img
                src={tradeChoiceSrc(choice)}
                alt=""
                width={800}
                height={500}
                loading="lazy"
                className="aspect-[16/10] w-full object-cover"
              />
              {selected && (
                <span className="absolute top-2 right-2 flex size-7 items-center justify-center rounded-full bg-primary text-white">
                  {busy ? (
                    <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  ) : (
                    <Check aria-hidden="true" className="size-4" />
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="flex gap-2 text-sm text-label">
        <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
        {i.tradeWhere}
      </p>
    </>
  );
}
