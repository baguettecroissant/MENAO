"use client";

import { ArrowLeft, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { QUICK_EVENT } from "@/components/app-shell/quick-event";
import { AssistantFace, useAssistant } from "@/components/pro/assistant";
import { FoldRow } from "@/components/pro/fold";
import { callAgent } from "@/components/pro/agent/agent";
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
  /** Toucher une ligne de la liste ferme le menu. */
  step?: { title: string; content: ReactNode };
};

/**
 * « Que voulez-vous faire ? » (F-454, ADR 0616) : tout ce qui s'ajoute, au même endroit. Une feuille
 * qui monte du bas sur téléphone, un menu sous le bouton « Nouveau » sur ordinateur.
 */
export function QuickMenu({
  actions,
  onOpen,
}: {
  actions: readonly QuickAction[];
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
      // Elle n'est là que pour qui y a droit : son portrait est dans la page, ou pas.
      setReachable(document.querySelector(".agent-bell, .wk-manon") !== null);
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
            <h2 className="quick-title">{t.title}</h2>
            <div className="quick-list" data-lead>
              {actions.map((action) => (
                <FoldRow
                  key={action.key}
                  icon={action.icon}
                  title={action.title}
                  detail={action.detail}
                  href={action.href}
                  onClick={action.step ? () => setStep(action.key) : close}
                />
              ))}
            </div>
            {reachable && (
              <button
                type="button"
                onClick={() => {
                  close();
                  callAgent();
                }}
                className={`quick-manon ${focusRing}`}
              >
                <AssistantFace className="agent-bell-object" />
                {t.assistant(name)}
              </button>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
