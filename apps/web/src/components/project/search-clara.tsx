"use client";

import { lazy, Suspense, useState } from "react";
import { AssistantAvatar } from "@/components/assistant/assistant-avatar";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import { useSearchBridge } from "./search-bridge";

const t = fr.search.page.clara;

// Fenêtre chargée au premier clic, comme sous la saisie (ADR 0220).
const ClientAssistantPanel = lazy(() =>
  import("./client-assistant-panel").then((m) => ({ default: m.ClientAssistantPanel })),
);

/**
 * Aide de MENAO sur la page de recherche (F-271, ADR 0467) : ouvre l'assistant des particuliers
 * (ADR 0220) ; la demande qu'il prépare remplit la saisie, en haut de la page.
 */
export function SearchClara({ trades }: { trades: { code: string; label: string }[] }) {
  const bridge = useSearchBridge();
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby="clara-recherche" className="sd-wrap pb-20 lg:pb-32">
      <div className="flex flex-col items-start gap-6 border-t border-foreground/15 pt-10 lg:flex-row lg:items-end lg:justify-between lg:gap-12 lg:pt-14">
        <div className="flex flex-col gap-3">
          <h2
            id="clara-recherche"
            className="max-w-[17em] text-[1.875rem] leading-[1.06] font-bold tracking-[-0.035em] text-balance lg:text-[2.75rem]"
          >
            {frenchSpacing(t.title)}
          </h2>
          <p className="max-w-[36rem] text-[1.0625rem] leading-relaxed text-pretty text-label lg:text-lg">
            {frenchSpacing(t.body)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-[3.25rem] shrink-0 items-center gap-2.5 rounded-full bg-foreground pr-6 pl-2 text-base font-bold text-white transition-colors hover:bg-foreground/90 focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none"
        >
          <AssistantAvatar className="size-9 shrink-0" />
          {t.action}
        </button>
      </div>
      {open && (
        <Suspense fallback={null}>
          <ClientAssistantPanel
            trades={trades}
            onClose={() => setOpen(false)}
            onUseDraft={(draft) => {
              setOpen(false);
              bridge?.fill({ text: draft.description, trade: draft.trade });
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        </Suspense>
      )}
    </section>
  );
}
