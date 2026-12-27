"use client";

import { Chips } from "@/components/assistant/assistant-ui";
import { RealObject } from "@/components/objects/objects";
import { sheetCard } from "@/components/pro/sheet";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { callAgent } from "./agent";

const t = fr.pro.agent;

/** Page « Aide et support » : la discussion s'ouvre au même endroit que partout ailleurs. */
export function AgentInvite() {
  return (
    <section aria-labelledby="demander-manon" className={`${sheetCard} !gap-5 sm:!p-7`}>
      <div className="flex items-center gap-4">
        <RealObject name="sonnette" className="size-16" />
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="demander-manon" className="text-xl">
            {t.help.title}
          </h2>
          <p className="text-[0.9375rem] text-muted-foreground">{t.help.text}</p>
        </div>
      </div>
      <Chips items={fr.pro.helpCenter.quick} onPick={callAgent} />
      <Button type="button" block={false} onClick={() => callAgent()} className="self-start">
        {t.bell}
      </Button>
    </section>
  );
}
