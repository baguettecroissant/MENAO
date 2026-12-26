"use client";

import type { CardModel } from "@menao/core";
import { Check } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { QrData } from "@/lib/qr";
import { ArtisanCard, type ArtisanCardData, type ArtisanCardTexts } from "./artisan-card";
import type { CardFaceName } from "./card-kit";
import { CardSheet } from "./card-sheet";
import { CardStage } from "./card-stage";
import { CardThumb } from "./card-view";

export type CardModelOption = { key: CardModel; label: string; text: string };

/**
 * Choix du modèle, cartes en grand et planche d'impression (F-379). Tout se passe dans la page : le
 * modèle change aussitôt, son nom reste dans l'adresse (`?modele=`) pour un rechargement.
 */
export function CardStudio({
  card,
  qr,
  texts,
  models,
  initial,
  labels,
  children,
}: {
  card: ArtisanCardData;
  qr: QrData;
  texts: ArtisanCardTexts;
  /** Les modèles, dans l'ordre d'affichage ; le premier est celui par défaut. */
  models: CardModelOption[];
  initial: CardModel;
  labels: { model: string; preview: string; sheet: string; faces: Record<CardFaceName, string> };
  /** Impression et conseils, sous le choix du modèle. */
  children: ReactNode;
}) {
  const [model, setModel] = useState(initial);
  const choose = (next: CardModel) => {
    setModel(next);
    const url = new URL(window.location.href);
    if (next === models[0]?.key) url.searchParams.delete("modele");
    else url.searchParams.set("modele", next);
    window.history.replaceState(null, "", url);
  };
  const face = (name: CardFaceName, key = model) => (
    <ArtisanCard model={key} face={name} card={card} qr={qr} texts={texts} />
  );

  return (
    <>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem] lg:grid-rows-[auto_1fr] 3xl:grid-cols-[minmax(0,1fr)_26rem] print:hidden">
        <fieldset className="min-w-0 rounded-card border border-border bg-surface p-4 shadow-card lg:col-start-2 lg:row-start-1 lg:p-5">
          <legend className="float-left mb-3 w-full font-display text-lg font-semibold tracking-[-0.02em]">
            {labels.model}
          </legend>
          <div className="clear-both grid grid-cols-4 gap-2 sm:gap-4 lg:grid-cols-1 lg:gap-2">
            {models.map((option) => (
              <label
                key={option.key}
                className="group flex cursor-pointer flex-col items-center gap-2 rounded-2xl p-1 text-center transition-colors has-focus-visible:ring-4 has-focus-visible:ring-primary/25 lg:flex-row lg:gap-3.5 lg:border lg:border-border lg:p-2.5 lg:text-left lg:hover:border-border-strong lg:has-checked:border-foreground lg:has-checked:shadow-[inset_0_0_0_1px_var(--color-foreground)]"
              >
                <input
                  type="radio"
                  name="modele"
                  value={option.key}
                  checked={option.key === model}
                  onChange={() => choose(option.key)}
                  className="sr-only"
                />
                <CardThumb className="outline-offset-3 outline-foreground [--card-scale:0.215] group-has-checked:outline-2 min-[390px]:[--card-scale:0.235] sm:[--card-scale:0.42] lg:outline-none! lg:[--card-scale:0.31]">
                  {face("recto", option.key)}
                </CardThumb>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-[0.8125rem] font-semibold lg:text-[0.9375rem]">
                    {option.label}
                  </span>
                  <span className="text-[0.8125rem] leading-snug text-muted-foreground max-lg:sr-only">
                    {option.text}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className="hidden size-5.5 shrink-0 items-center justify-center rounded-full bg-foreground text-surface lg:group-has-checked:flex"
                >
                  <Check className="size-3.5" strokeWidth={3} />
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <CardStage
          label={labels.preview}
          faces={labels.faces}
          recto={face("recto")}
          verso={face("verso")}
          turn={model}
          className="lg:sticky lg:top-5 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:min-h-[min(100dvh-14rem,64rem)]"
        />
        <div className="flex min-w-0 flex-col gap-5 lg:col-start-2 lg:row-start-2">{children}</div>
      </div>
      <CardSheet
        label={labels.sheet}
        faces={labels.faces}
        recto={face("recto")}
        verso={face("verso")}
      />
    </>
  );
}
