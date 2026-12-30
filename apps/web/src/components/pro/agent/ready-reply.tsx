"use client";

import { agentDay, departureSaid, type Preparation } from "@menao/core";
import { useState, type ReactNode } from "react";
import { AssistantFace } from "@/components/pro/assistant";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { dropPreparation, goPreparation } from "@/lib/artisan/preparations-client";
import { frenchSpacing } from "@/lib/site/typography";
import { Box, LeavingPreparation, MessageField, Plan } from "./board-parts";
import { useBoardRefresh, useNow, useReady } from "./use-board";

const t = fr.pro.agent.board;

function ReplyCard({ p }: { p: Preparation }) {
  const refresh = useBoardRefresh();
  const [text, setText] = useState(p.texte ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (act: () => Promise<string | null>) => {
    setBusy(true);
    setError(await act());
    await refresh();
    setBusy(false);
  };
  const { plan, client, dit } = p.view;
  return (
    <section aria-label={t.reply.title} className="mn-reponse">
      <div className="h">
        <AssistantFace className="size-10" />
        <span className="min-w-0">
          {p.geste === "relance" ? t.rowReady.relance : t.reply.title}
          <small>{plan ? t.reply.checked : frenchSpacing(dit)}</small>
        </span>
      </div>
      <div className={`cote ${plan ? "deux" : ""}`}>
        {plan && (
          <Box title={frenchSpacing(t.changeEnd(agentDay(plan.fin)))}>
            <Plan plan={plan} />
          </Box>
        )}
        <MessageField
          aria-label={t.yourReply}
          value={text}
          maxLength={p.view.max ?? 2000}
          onChange={(event) => setText(event.target.value)}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <div className="r">
        <Button
          type="button"
          block={false}
          disabled={busy || !text.trim()}
          onClick={() =>
            void run(async () => {
              const result = await goPreparation(p.id, text);
              return "error" in result ? result.error : null;
            })
          }
        >
          {plan ? t.shift : t.send[p.geste]?.(client ?? fr.pro.followUp.yourClientFallback)}
        </Button>
        <Button
          type="button"
          variant="ghost"
          block={false}
          disabled={busy}
          onClick={() => void run(() => dropPreparation(p.id))}
        >
          {t.reply.no}
        </Button>
      </div>
    </section>
  );
}

/**
 * Réponse prête dans une conversation (F-483) : la carte au-dessus de la saisie, puis, une fois
 * accordée, la bulle qui attend son départ et « Annuler ».
 */
export function useReadyReply(chantierId: string): {
  card: ReactNode;
  strip: ReactNode;
  bubble: { body: string; when: string } | null;
} {
  const { ready, leaving } = useReady({ chantier: chantierId }, [
    "reponse",
    "relance",
    "nouvelles",
  ]);
  const now = useNow();
  return {
    // Client du carnet : pas de conversation, son SMS part de la pile.
    card: ready && !ready.view.sms ? <ReplyCard key={ready.id} p={ready} /> : null,
    strip: leaving ? (
      <LeavingPreparation
        p={leaving}
        text={
          leaving.view.plan
            ? t.reply.shifted
            : t.leaves(leaving.le ? departureSaid(leaving.le, now) : "")
        }
        detail={leaving.view.plan ? () => t.reply.shiftedText : () => ""}
      />
    ) : null,
    bubble:
      leaving?.texte && leaving.le
        ? { body: leaving.texte, when: t.leaves(departureSaid(leaving.le, now)) }
        : null,
  };
}
