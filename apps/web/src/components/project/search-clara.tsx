"use client";

import { lazy, Suspense, useState } from "react";
import { AssistantAvatar } from "@/components/assistant/assistant-avatar";
import { fr } from "@/i18n/fr";
import { useSearchBridge } from "./search-bridge";

const t = fr.search.page.clara;

// Fenêtre chargée au premier clic, comme sous la saisie (ADR 0220).
const ClientAssistantPanel = lazy(() =>
  import("./client-assistant-panel").then((m) => ({ default: m.ClientAssistantPanel })),
);

/**
 * Bloc Clara de la page de saisie (F-271, ADR 0467) : ouvre l'assistante des particuliers
 * (ADR 0220) ; la demande qu'elle prépare remplit la saisie, en haut de la page.
 */
export function SearchClara({ trades }: { trades: { code: string; label: string }[] }) {
  const bridge = useSearchBridge();
  const [open, setOpen] = useState(false);
  return (
    <section
      aria-labelledby="clara-recherche"
      className="mx-4 mt-5 mb-8 flex flex-col gap-3 rounded-[1.375rem] bg-primary-soft p-5 sm:mx-6 lg:mx-auto lg:mt-12 lg:mb-[4.5rem] lg:w-full lg:max-w-[73.75rem] lg:flex-row lg:flex-wrap lg:items-center lg:gap-5 lg:rounded-[1.75rem] lg:px-8 lg:py-7"
    >
      <AssistantAvatar className="hidden size-[3.25rem] shrink-0 lg:block" />
      <div className="flex min-w-0 flex-col gap-1 lg:min-w-[17.5rem] lg:flex-1">
        <h2
          id="clara-recherche"
          className="font-sans text-[1.0625rem] font-bold tracking-normal lg:text-lg"
        >
          {t.title}
        </h2>
        <p className="text-sm text-label lg:text-[0.9375rem]">
          <span className="lg:hidden">{t.short}</span>
          <span className="hidden lg:inline">{t.body}</span>
        </p>
      </div>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center self-start rounded-full bg-foreground px-[1.125rem] text-[0.9375rem] font-bold text-white transition-colors hover:bg-foreground/90 focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none lg:self-center lg:px-5"
      >
        {t.action}
      </button>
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
