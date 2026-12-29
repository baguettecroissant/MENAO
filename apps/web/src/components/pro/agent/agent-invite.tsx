"use client";

import { Chips } from "@/components/assistant/assistant-ui";
import { AssistantFace, useAssistant } from "@/components/pro/assistant";
import { sheetCard } from "@/components/pro/sheet";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { callAgent } from "./agent";

const t = fr.pro.agent;

/** Page « Aide et support » : la discussion s'ouvre au même endroit que partout ailleurs. */
export function AgentInvite() {
  const who = useAssistant();
  return (
    <section aria-labelledby="demander-assistant" className={`${sheetCard} !gap-5 sm:!p-7`}>
      <div className="flex items-center gap-4">
        <AssistantFace className="size-16" />
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="demander-assistant" className="text-xl">
            {t.help.title(who.name)}
          </h2>
          <p className="text-[0.9375rem] text-muted-foreground">{t.help.text(who.Il)}</p>
        </div>
      </div>
      <Chips items={fr.pro.helpCenter.quick} onPick={callAgent} />
      <Button type="button" block={false} onClick={() => callAgent()} className="self-start">
        {t.bell(who.name)}
      </Button>
    </section>
  );
}
