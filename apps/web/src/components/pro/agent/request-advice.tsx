"use client";

import { departureSaid, type Preparation } from "@menao/core";
import { createContext, use, useState, type ReactNode } from "react";
import { AssistantFace } from "@/components/pro/assistant";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { goPreparation } from "@/lib/artisan/preparations-client";
import { LeavingPreparation, MessageField, Reasons, Slots } from "./board-parts";
import { useBoardRefresh, useNow, useReady } from "./use-board";

const t = fr.pro.agent.board;

type Advice = {
  ready: Preparation | null;
  leaving: Preparation | null;
  chosen: string[];
  setChosen: (next: string[]) => void;
  text: string;
  setText: (text: string) => void;
  busy: boolean;
  error: string | null;
  send: () => Promise<void>;
  /** « Choisir d'autres créneaux » : ouvre le choix habituel. */
  picking: boolean;
  setPicking: (on: boolean) => void;
};

const AdviceContext = createContext<Advice | null>(null);

/** Avis de l'assistante sur cette demande ; `null` hors de la fiche d'une demande. */
export const useAdvice = () => use(AdviceContext);

/** Bouton du bandeau quand un avis attend : `null` s'il n'y a rien à envoyer. */
export function useAdviceButton(): { label: string; send?: () => void } | null {
  const advice = useAdvice();
  const now = useNow();
  if (!advice) return null;
  const { ready, leaving, chosen, busy, send, text } = advice;
  if (leaving?.le) return { label: t.leaves(departureSaid(leaving.le, now)) };
  if (!ready?.view.creneaux?.length) return null;
  if (chosen.length === 0) return { label: t.advice.pick };
  const label = t.advice.sendSlots(chosen.length);
  return busy || !text.trim() ? { label } : { label, send: () => void send() };
}

/** Partage l'avis entre sa carte, en haut de la fiche, et le bouton du bandeau. */
export function RequestAdvice({ requestId, children }: { requestId: string; children: ReactNode }) {
  const { ready, leaving } = useReady({ demande: requestId }, ["creneaux"]);
  const refresh = useBoardRefresh();
  const [edit, setEdit] = useState<{ id: string; chosen?: string[]; text?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  // Corrections de l'artisan, gardées pour cette préparation seulement.
  const mine = edit?.id === ready?.id ? edit : null;
  const chosen = mine?.chosen ?? ready?.view.creneaux?.map((s) => s.debut) ?? [];
  const text = mine?.text ?? ready?.texte ?? "";
  const change = (next: { chosen?: string[]; text?: string }) => {
    if (ready) setEdit({ ...mine, id: ready.id, ...next });
  };
  const send = async () => {
    if (!ready) return;
    setBusy(true);
    const result = await goPreparation(ready.id, text, chosen);
    setError("error" in result ? result.error : null);
    await refresh();
    setBusy(false);
  };
  return (
    <AdviceContext
      value={{
        ready,
        leaving,
        chosen,
        setChosen: (next) => change({ chosen: next }),
        text,
        setText: (next) => change({ text: next }),
        busy,
        error,
        send,
        picking,
        setPicking,
      }}
    >
      {children}
    </AdviceContext>
  );
}

/** « Je vous conseille de la prendre » (F-483) : ses raisons, trois créneaux et le message. */
export function RequestAdviceCard({ client }: { client: string }) {
  const advice = useAdvice();
  if (!advice) return null;
  const { ready, leaving } = advice;
  if (leaving) {
    return (
      <LeavingPreparation
        big
        p={leaving}
        text={t.advice.sent(leaving.view.creneaux?.length ?? 3, client)}
        detail={t.advice.then}
      />
    );
  }
  if (!ready) return null;
  const { conseil, raisons = [], creneaux = [], max } = ready.view;
  return (
    <section aria-labelledby="avis-assistante" className="mn-avis">
      <header>
        <AssistantFace className="size-12" />
        <span className="min-w-0">
          <h2 id="avis-assistante">
            {conseil === "regarder" ? t.advice.regarder : t.advice.prendre}
          </h2>
          <span className="mn-gris">{t.advice.lead}</span>
        </span>
      </header>
      <div>
        {raisons.length > 0 && <Reasons list={raisons} />}
        {creneaux.length > 0 && (
          <div className="mn-deux">
            <div>
              <h3>{t.slotsTitle(creneaux.length)}</h3>
              <Slots list={creneaux} chosen={advice.chosen} onChange={advice.setChosen} />
              <button
                type="button"
                onClick={() => advice.setPicking(true)}
                className={`mt-2 min-h-10 rounded-md text-[0.9375rem] font-semibold text-ink hover:underline ${focusRing}`}
              >
                {t.advice.own}
              </button>
            </div>
            <div>
              <h3>{t.yourMessage}</h3>
              <MessageField
                aria-label={t.yourMessage}
                value={advice.text}
                maxLength={max ?? 600}
                onChange={(event) => advice.setText(event.target.value)}
              />
            </div>
          </div>
        )}
        {advice.error && (
          <p role="alert" className="text-sm font-medium text-danger">
            {advice.error}
          </p>
        )}
      </div>
    </section>
  );
}
