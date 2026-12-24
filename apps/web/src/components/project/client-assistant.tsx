"use client";

import type { ClientDraft } from "@menao/core";
import { MessageCircle } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";

const t = fr.search.assistant;

// Fenêtre chargée au premier clic : rien de plus à télécharger pour les autres visiteurs.
const ClientAssistantPanel = lazy(() =>
  import("./client-assistant-panel").then((m) => ({ default: m.ClientAssistantPanel })),
);

/**
 * Accès à l'assistant des particuliers (F-71, ADR 0220), sous la saisie du besoin : pour qui ne
 * sait pas comment décrire son problème ou a une question avant de se lancer. La demande préparée
 * remplit le champ de saisie.
 */
export function ClientAssistant({
  trades,
  onUseDraft,
  onImage = false,
}: {
  trades: { code: string; label: string }[];
  /** Posé sur une image (« Démarrer un chantier », F-353) : à gauche, en blanc. */
  onImage?: boolean;
  onUseDraft: (draft: ClientDraft) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <p
        className={`max-w-xl text-sm ${onImage ? "mt-4 max-sm:text-muted-foreground sm:text-white sm:[text-shadow:0_1px_2px_rgb(8_24_72/0.6),0_0_18px_rgb(8_24_72/0.5)]" : "text-center text-muted-foreground"}`}
      >
        {t.open}{" "}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`inline-flex items-center gap-1 rounded-sm underline-offset-2 hover:underline ${onImage ? "font-bold underline max-sm:text-primary-strong" : "font-medium text-primary-strong"} ${focusRing}`}
        >
          <MessageCircle aria-hidden="true" className="size-4" />
          {t.openAction}
        </button>
      </p>
      {open && (
        <Suspense fallback={null}>
          <ClientAssistantPanel
            trades={trades}
            onClose={() => setOpen(false)}
            onUseDraft={(draft) => {
              setOpen(false);
              onUseDraft(draft);
            }}
          />
        </Suspense>
      )}
    </>
  );
}
