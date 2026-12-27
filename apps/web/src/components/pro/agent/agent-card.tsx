"use client";

import { Check, Copy, MessageSquareText, Undo2 } from "lucide-react";
import { useState } from "react";
import { Button, buttonClasses, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AgentCard } from "@/lib/artisan/agent-client";
import { formatPhone } from "@/lib/format";
import { frenchSpacing } from "@/lib/site/typography";
import type { Agent } from "./use-agent";

const t = fr.pro.agent.card;

type Act = (work: () => Promise<string | null>) => Promise<void>;

/** Fait, annulé ou laissé de côté : une ligne, avec de quoi revenir en arrière. */
function SettledCard({ card, undo, busy }: { card: AgentCard; undo: () => void; busy: boolean }) {
  const { view, status } = card;
  if (status !== "faite") {
    return (
      <p className="flex items-baseline gap-2 px-1 text-sm text-muted-foreground">
        <span className="shrink-0 font-semibold">
          {status === "annulee" ? t.undone : t.dropped}
        </span>
        <span className="min-w-0 line-through decoration-border-strong">
          {frenchSpacing(view.titre)}
        </span>
      </p>
    );
  }
  return (
    <div className="flex items-start gap-3 rounded-[1.125rem] border border-border bg-surface px-3.5 py-3">
      <span className="animate-menao-pop mt-px grid size-6 shrink-0 place-items-center rounded-full bg-success-soft text-success">
        <Check aria-hidden="true" className="size-4" strokeWidth={3} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
        <p className="text-[0.9375rem] font-semibold">{frenchSpacing(view.fait)}</p>
        {view.details.map((line) => (
          <p key={line} className="text-muted-foreground first-letter:uppercase">
            {frenchSpacing(line)}
          </p>
        ))}
        {view.texte && (
          <p className="line-clamp-4 whitespace-pre-line text-muted-foreground">
            {frenchSpacing(`« ${view.texte} »`)}
          </p>
        )}
      </div>
      {card.reversible && (
        <button
          type="button"
          onClick={undo}
          disabled={busy}
          className={`-my-1 -mr-1.5 inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-pill px-2.5 text-sm font-semibold text-muted-foreground hover:bg-background hover:text-foreground disabled:opacity-50 ${focusRing}`}
        >
          <Undo2 aria-hidden="true" className="size-4" />
          {t.undo}
        </button>
      )}
    </div>
  );
}

/** SMS : il part du téléphone de l'artisan. Sur ordinateur, le message se copie. */
function SmsButtons({ card, text, done }: { card: AgentCard; text: string; done: () => void }) {
  const phone = card.view.telephone ?? "";
  const [copied, setCopied] = useState(false);
  return (
    <>
      <a
        href={`sms:${phone}?&body=${encodeURIComponent(text)}`}
        onClick={done}
        className={`${buttonClasses({ block: false })} flex-1 pointer-fine:hidden`}
      >
        <MessageSquareText aria-hidden="true" className="size-4" />
        {t.sms}
      </a>
      <Button
        type="button"
        block={false}
        className="flex-1 pointer-coarse:hidden"
        onClick={() => {
          void navigator.clipboard.writeText(text).then(
            () => {
              setCopied(true);
              window.setTimeout(done, 1200);
            },
            () => undefined,
          );
        }}
      >
        <Copy aria-hidden="true" className="size-4" />
        {copied ? t.copied : t.copy}
      </Button>
    </>
  );
}

/**
 * Geste de l'assistante (F-422, ADR 0590) : ce qui se défait est déjà fait, avec « Annuler » ; ce
 * qui part chez un client attend ici, texte modifiable, qu'on le confirme.
 */
export function ActionCard({ card, agent }: { card: AgentCard; agent: Agent }) {
  const { view } = card;
  const [text, setText] = useState(view.texte ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act: Act = async (work) => {
    setBusy(true);
    setError(await work());
    setBusy(false);
  };
  const edited = view.texte !== undefined && text.trim() !== view.texte ? text.trim() : undefined;
  const failed = error && (
    <p role="alert" className="text-sm font-medium text-danger">
      {frenchSpacing(error)}
    </p>
  );
  if (card.status !== "a_confirmer") {
    return (
      <div className="flex flex-col gap-1.5">
        <SettledCard card={card} busy={busy} undo={() => void act(() => agent.undo(card))} />
        {failed}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-[1.125rem] border border-primary/35 bg-surface p-3.5 shadow-card">
      <div className="flex flex-col gap-0.5">
        <p className="text-[0.9375rem] font-bold">{frenchSpacing(view.titre)}</p>
        {view.details.map((line) => (
          <p key={line} className="text-sm text-muted-foreground first-letter:uppercase">
            {frenchSpacing(line)}
          </p>
        ))}
        {view.telephone && (
          <p className="text-sm text-muted-foreground">{formatPhone(view.telephone)}</p>
        )}
      </div>
      {view.texte !== undefined && (
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={view.max}
          rows={3}
          aria-label={`${t.text} : ${view.titre}`}
          className={`field-sizing-content max-h-60 min-h-20 w-full resize-none rounded-input border border-border bg-background px-3 py-2.5 text-base sm:text-[0.9375rem] ${focusRing}`}
        />
      )}
      {failed}
      <div className="flex flex-wrap items-center gap-2">
        {card.kind === "sms" ? (
          <SmsButtons
            card={card}
            text={text.trim()}
            done={() => void act(() => agent.run(card, edited))}
          />
        ) : (
          <Button
            type="button"
            block={false}
            disabled={busy || (view.texte !== undefined && !text.trim())}
            onClick={() => void act(() => agent.run(card, edited))}
            className="flex-1"
          >
            {view.bouton}
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          block={false}
          disabled={busy}
          onClick={() => void act(() => agent.drop(card))}
          className="!px-3"
        >
          {t.drop}
        </Button>
      </div>
    </div>
  );
}
