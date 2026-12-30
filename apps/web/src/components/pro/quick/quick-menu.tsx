"use client";

import { ArrowLeft, AudioLines, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { QUICK_EVENT } from "@/components/app-shell/quick-event";
import { AssistantFace, useAssistant } from "@/components/pro/assistant";
import { FoldRow } from "@/components/pro/fold";
import { callAgent, callAgentTalk } from "@/components/pro/agent/agent";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import "./quick-menu.css";

const t = fr.pro.quick;

/** Une ligne du menu : une page, ou `step`, une seconde liste (« Pour quel chantier ? »). */
export type QuickAction = {
  key: string;
  icon: LucideIcon;
  title: string;
  detail?: string;
  href?: string;
  onClick?: () => void;
  /** Toucher une ligne de la liste ferme le menu. */
  step?: { title: string; content: ReactNode };
};

/**
 * « Que voulez-vous faire ? » (F-454, F-456) : l'assistant d'abord, puis tout ce qui s'ajoute. Une feuille
 * qui monte du bas sur téléphone, un menu sous le bouton « Nouveau » sur ordinateur.
 */
export function QuickMenu({
  actions,
  onOpen,
  talks = false,
}: {
  actions: readonly QuickAction[];
  /** On peut aussi lui parler (F-485) ; pas dans l'espace d'exemples. */
  talks?: boolean;
  /** Le menu s'ouvre : lire ce que ses listes montrent. */
  onOpen?: () => void;
}) {
  const { name } = useAssistant();
  const ref = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<string | null>(null);
  const [reachable, setReachable] = useState(false);
  const opened = useRef(onOpen);
  useEffect(() => {
    opened.current = onOpen;
  });
  const close = () => ref.current?.close();

  useEffect(() => {
    const show = (event: Event) => {
      const dialog = ref.current;
      if (!dialog || dialog.open) return;
      const from = (event as CustomEvent<DOMRect>).detail;
      dialog.style.setProperty("--quick-top", `${from.bottom + 10}px`);
      dialog.style.setProperty("--quick-right", `${window.innerWidth - from.right}px`);
      // L'assistant n'est là que pour qui y a droit : son portrait est dans la page, ou pas.
      setReachable(document.querySelector(".wk-plus-face, .wk-manon") !== null);
      setStep(null);
      opened.current?.();
      dialog.showModal();
    };
    window.addEventListener(QUICK_EVENT, show);
    return () => window.removeEventListener(QUICK_EVENT, show);
  }, []);

  const current = actions.find((a) => a.key === step)?.step;
  return (
    <dialog
      ref={ref}
      aria-label={current?.title ?? t.title}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      className="quick-menu"
    >
      <div className="quick-body">
        {current ? (
          <div key={step} className="animate-menao-fade-up">
            <button
              type="button"
              onClick={() => setStep(null)}
              className={`quick-back ${focusRing}`}
            >
              <ArrowLeft aria-hidden="true" className="size-5" />
              {t.back}
            </button>
            <h2 className="quick-title">{current.title}</h2>
            <div
              className="quick-list"
              onClick={(event) => {
                if ((event.target as Element).closest("a, button")) close();
              }}
            >
              {current.content}
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-baseline gap-3 pr-5">
              <h2 className="quick-title flex-1">{t.title}</h2>
              <button
                type="button"
                onClick={close}
                className={`min-h-11 rounded-md px-1 text-[0.9375rem] font-medium text-muted-foreground lg:hidden ${focusRing}`}
              >
                {fr.appShell.close}
              </button>
            </div>
            {reachable && (
              <div className="quick-assistant">
                <button
                  type="button"
                  onClick={() => {
                    close();
                    callAgent();
                  }}
                  className={`flex min-w-0 flex-1 items-center gap-3.5 rounded-2xl text-left ${focusRing}`}
                >
                  <AssistantFace className="size-[3.25rem] rounded-full" />
                  {t.assistant(name)}
                </button>
                {talks ? (
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      callAgentTalk();
                    }}
                    aria-label={fr.pro.agent.talk.start(name)}
                    title={fr.pro.agent.talk.start(name)}
                    className={`quick-mic ${focusRing}`}
                  >
                    <AudioLines aria-hidden="true" className="size-6" />
                  </button>
                ) : null}
              </div>
            )}
            <div className="quick-list">
              {actions.map((action) => (
                <FoldRow
                  key={action.key}
                  icon={action.icon}
                  title={action.title}
                  detail={action.detail}
                  href={action.href}
                  onClick={
                    action.step
                      ? () => setStep(action.key)
                      : () => {
                          close();
                          action.onClick?.();
                        }
                  }
                />
              ))}
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
