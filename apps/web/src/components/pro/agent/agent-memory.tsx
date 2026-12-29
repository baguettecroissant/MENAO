"use client";

import { agentInstant } from "@menao/core";
import { X } from "lucide-react";
import { useState } from "react";
import { useAssistant } from "@/components/pro/assistant";
import { Button, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import type { Agent } from "./use-agent";

const t = fr.pro.agent.memory;

function Row({ text, detail, onRemove }: { text: string; detail?: string; onRemove: () => void }) {
  return (
    <li className="flex items-start gap-2 border-b border-border py-3 pr-1.5 pl-3.5 last:border-b-0">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[0.9375rem]">{frenchSpacing(text)}</span>
        {detail && (
          <span className="text-sm text-muted-foreground first-letter:uppercase">{detail}</span>
        )}
      </span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={t.remove(text)}
        className={`-my-2 inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground ${focusRing}`}
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </li>
  );
}

/** Rappels à venir et ce que l'assistante retient : tout se voit et se supprime (F-422). */
export function AgentMemory({ agent, onCleared }: { agent: Agent; onCleared: () => void }) {
  const { name } = useAssistant();
  const [sure, setSure] = useState(false);
  const { rappels = [], memoire = [], messages = [] } = agent.thread ?? {};
  const list = "rounded-[1.125rem] border border-border bg-surface";
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain px-4 py-5 sm:px-5">
      <section className="flex flex-col gap-2.5">
        <h3 className="font-sans text-base font-bold">{t.reminders}</h3>
        {rappels.length > 0 ? (
          <ul className={list}>
            {rappels.map((r) => (
              <Row
                key={r.id}
                text={r.texte}
                detail={[agentInstant(r.le), r.chantier].filter(Boolean).join(" · ")}
                onRemove={() => void agent.forget("reminder", r.id)}
              />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t.noReminders}</p>
        )}
      </section>
      <section className="flex flex-col gap-2.5">
        <h3 className="font-sans text-base font-bold">{t.notes(name)}</h3>
        {memoire.length > 0 ? (
          <ul className={list}>
            {memoire.map((m) => (
              <Row key={m.id} text={m.texte} onRemove={() => void agent.forget("note", m.id)} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t.noNotes}</p>
        )}
      </section>
      {messages.length > 0 && !agent.working && (
        <section className="mt-auto flex flex-col gap-2 border-t border-border pt-4">
          {sure ? (
            <>
              <p className="text-[0.9375rem] font-semibold">{t.clearSure}</p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="danger"
                  block={false}
                  onClick={() => void agent.clear().then(onCleared)}
                >
                  {t.clearYes}
                </Button>
                <Button type="button" variant="ghost" block={false} onClick={() => setSure(false)}>
                  {t.clearNo}
                </Button>
              </div>
            </>
          ) : (
            <Button
              type="button"
              variant="danger-text"
              block={false}
              onClick={() => setSure(true)}
              className="self-start !px-3 -ml-3"
            >
              {t.clear}
            </Button>
          )}
          <p className="text-sm text-muted-foreground">{t.clearHint(name)}</p>
        </section>
      )}
    </div>
  );
}
