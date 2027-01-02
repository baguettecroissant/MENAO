"use client";

import {
  agentCardDetails,
  agentCardLink,
  agentTypography,
  type AgentCard,
  type AgentLink,
  departureSaid,
  spaceButton,
} from "@menao/core";
import { ArrowRight, Check, Copy, MessageSquareText, Undo2 } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Button, buttonClasses, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatPhone } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { AgentQuoteTable } from "./agent-table";
import { Leaving } from "./board-parts";
import { useNow } from "./use-board";
import type { Agent } from "./use-agent";

const t = fr.pro.agent.card;

/** Adresse d'un écran, et ce qui suit son ouverture (la discussion se range au téléphone). */
export type AgentOpen = {
  hrefOf: (link: AgentLink) => string | null;
  onNavigate: () => void;
};

/** Itinéraire et document s'ouvrent à côté : la conversation reste là. */
export function OpenLink({
  href,
  label,
  title,
  onNavigate,
}: {
  href: string;
  label: string;
  title?: string;
  onNavigate: () => void;
}) {
  const className = `inline-flex min-h-10 items-center gap-1.5 rounded-pill border border-border-strong bg-surface px-4 text-sm font-semibold hover:bg-background ${focusRing}`;
  const inside = (
    <>
      {label}
      <ArrowRight aria-hidden="true" className="size-4" />
    </>
  );
  return /^https:|\/pdf$/.test(href) ? (
    <a href={href} target="_blank" rel="noreferrer" title={title} className={className}>
      {inside}
    </a>
  ) : (
    <Link href={href as AnyRoute} onClick={onNavigate} title={title} className={className}>
      {inside}
    </Link>
  );
}

/** Fait, annulé ou laissé de côté : une ligne, avec de quoi revenir en arrière. */
function SettledCard({
  card,
  undo,
  busy,
  link,
}: {
  card: AgentCard;
  undo: () => void;
  busy: boolean;
  link: ReactNode;
}) {
  const { view, status } = card;
  if (status !== "faite") {
    return (
      <p className="flex items-baseline gap-2 px-1 text-sm text-muted-foreground">
        <span className="shrink-0 font-semibold">
          {status === "annulee" ? t.undone : t.dropped}
        </span>
        <span className="min-w-0 line-through decoration-border-strong">
          {agentTypography(view.titre)}
        </span>
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-[1.125rem] border border-border bg-surface px-3.5 py-3">
      <div className="flex items-start gap-3">
        <span className="animate-menao-pop mt-px grid size-6 shrink-0 place-items-center rounded-full bg-success-soft text-success">
          <Check aria-hidden="true" className="size-4" strokeWidth={3} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
          <p className="text-[0.9375rem] font-semibold">{agentTypography(view.fait)}</p>
          {agentCardDetails(view).map((line) => (
            <p key={line} className="text-muted-foreground first-letter:uppercase">
              {agentTypography(line)}
            </p>
          ))}
          {view.texte && (
            <p className="line-clamp-4 whitespace-pre-line text-muted-foreground">
              {agentTypography(`« ${view.texte} »`)}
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
      {view.tableau && <AgentQuoteTable table={view.tableau} />}
      {link && <div className="flex">{link}</div>}
    </div>
  );
}

/** Accordé depuis « C'est prêt » (F-510) : il part dans quelques minutes, et s'arrête encore. */
function LeavingCard({ card, agent }: { card: AgentCard; agent: Agent }) {
  const now = useNow();
  return (
    <Leaving
      text={agentTypography(card.view.titre)}
      detail={
        card.part_le ? fr.pro.agent.board.leaves(departureSaid(card.part_le, now)) : undefined
      }
      onCancel={async () => {
        await agent.hold(card);
        return agent.refusalOf(card);
      }}
    />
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
export function ActionCard({
  card,
  agent,
  hrefOf,
  onNavigate,
}: { card: AgentCard; agent: Agent } & AgentOpen) {
  const { view } = card;
  const [busy, setBusy] = useState(false);
  // Envoi d'un devis (ADR 0552) : cochée à chaque envoi, jamais d'avance, pour ce devis-là.
  const shown = JSON.stringify([view.details, view.tableau]);
  const [checked, setChecked] = useState<string | null>(null);
  const agreed = checked === shown;
  const setAgreed = (yes: boolean) => setChecked(yes ? shown : null);
  const target = agentCardLink(card);
  const href = target && hrefOf(target);
  const link = href && (
    <OpenLink
      href={href}
      label={
        t.open[target.ecran] ?? fr.pro.agent.open[target.ecran] ?? spaceButton(target.ecran) ?? ""
      }
      onNavigate={onNavigate}
    />
  );
  const act = async (work: Promise<void>) => {
    setBusy(true);
    await work;
    setBusy(false);
  };
  const text = agent.textOf(card);
  const error = agent.refusalOf(card);
  const failed = error && (
    <p role="alert" className="text-sm font-medium text-danger">
      {agentTypography(error)}
    </p>
  );
  if (card.status === "programmee") return <LeavingCard card={card} agent={agent} />;
  if (card.status !== "a_confirmer") {
    return (
      <div className="flex flex-col gap-1.5">
        <SettledCard card={card} busy={busy} undo={() => void act(agent.undo(card))} link={link} />
        {failed}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-[1.125rem] border border-primary/35 bg-surface p-3.5 shadow-card">
      <div className="flex flex-col gap-0.5">
        <p className="text-[0.9375rem] font-bold">{agentTypography(view.titre)}</p>
        {agentCardDetails(view).map((line) => (
          <p key={line} className="text-sm text-muted-foreground first-letter:uppercase">
            {agentTypography(line)}
          </p>
        ))}
        {view.telephone && (
          <p className="text-sm text-muted-foreground">{formatPhone(view.telephone)}</p>
        )}
      </div>
      {view.tableau && <AgentQuoteTable table={view.tableau} />}
      {link && <div className="flex">{link}</div>}
      {view.texte !== undefined && (
        <textarea
          value={text}
          onChange={(event) => agent.setText(card, event.target.value)}
          onBlur={() => void agent.keepText(card)}
          maxLength={view.max}
          rows={3}
          aria-label={`${t.text} : ${view.titre}`}
          className={`field-sizing-content max-h-60 min-h-20 w-full resize-none rounded-input border border-border bg-background px-3 py-2.5 text-base sm:text-[0.9375rem] ${focusRing}`}
        />
      )}
      {view.accord && (
        <label className="flex cursor-pointer items-start gap-2.5 rounded-input text-sm leading-relaxed has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/20">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(event) => setAgreed(event.currentTarget.checked)}
            className="mt-0.5 size-5 shrink-0 accent-ink"
          />
          <span>{agentTypography(view.accord)}</span>
        </label>
      )}
      {failed}
      <div className="flex flex-wrap items-center gap-2">
        {card.kind === "sms" ? (
          <SmsButtons card={card} text={text.trim()} done={() => void act(agent.run(card))} />
        ) : (
          <Button
            type="button"
            block={false}
            disabled={
              busy ||
              (view.texte !== undefined && !text.trim()) ||
              (view.accord !== undefined && !agreed)
            }
            onClick={() => void act(agent.run(card, agreed))}
            className="flex-1 whitespace-nowrap"
          >
            {view.bouton}
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          block={false}
          disabled={busy}
          onClick={() => void act(agent.drop(card))}
          className="!px-3"
        >
          {t.drop}
        </Button>
      </div>
    </div>
  );
}
