"use client";

import {
  AGENT_QUESTION_MAX_LENGTH,
  agentConfirmable,
  agentDay,
  agentDayBreak,
  agentOpening,
  agentTextParts,
  parisToday,
  type AgentLink,
  type AgentMessage,
  type AgentStep,
} from "@menao/core";
import { ArrowLeft, ArrowRight, ArrowUp, BookmarkCheck, X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Bubble, Chips } from "@/components/assistant/assistant-ui";
import { PHONE, usePhoneWindow } from "@/components/assistant/use-phone-window";
import { RealObject } from "@/components/objects/objects";
import { DictationButton, type DictationState } from "@/components/project/dictation-button";
import { Button, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { agentHref } from "@/lib/artisan/agent-client";
import { appTheme } from "@/lib/fonts";
import { frenchSpacing } from "@/lib/site/typography";
import { AgentBrief } from "./agent-brief";
import { ActionCard } from "./agent-card";
import { AgentMemory } from "./agent-memory";
import type { BriefProps } from "./brief-view";
import type { Agent } from "./use-agent";

const t = fr.pro.agent;

/** Mois épuisé, session fermée : redemander ne change rien. */
const NO_RETRY: ReadonlySet<string> = new Set(["quota", "forbidden"]);
/** La connexion, puis retour à la page où la discussion était ouverte. */
const signInHref = () =>
  `/connexion?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;

/** Espace d'exemples (ADR 0594) : son point du jour, ses écrans, et des demandes prêtes à toucher. */
export type AgentExample = {
  brief: (props: BriefProps) => ReactNode;
  href: (link: AgentLink) => string | null;
  /** À la place de la saisie. */
  note: string;
};

/** Texte d'une réponse, numéros de téléphone à toucher. */
function Answer({ text }: { text: string }) {
  return agentTextParts(text).map((part, at) =>
    part.phone ? (
      <a
        key={at}
        href={`tel:${part.phone}`}
        className="font-semibold whitespace-nowrap text-primary-strong underline-offset-2 hover:underline"
      >
        {part.text}
      </a>
    ) : (
      <Fragment key={at}>{part.text}</Fragment>
    ),
  );
}

/** Ce que dit l'assistante : bulle claire sur le fond de la discussion. */
function Said({ text }: { text: string }) {
  return (
    <p className="max-w-[92%] self-start rounded-[1.125rem] rounded-bl-md border border-border bg-surface px-4 py-2.5 text-[0.9375rem] whitespace-pre-line">
      <span className="sr-only">{t.name} : </span>
      <Answer text={text} />
    </p>
  );
}

function stepText(step: AgentStep | null): string {
  if (!step) return t.steps.start as string;
  const label = t.steps[step.outil];
  if (typeof label === "function") return label(step.sujet);
  return label ?? step.sujet ?? (t.steps.start as string);
}

/** La sonnette vibre pendant qu'elle travaille, avec ce qu'elle est en train de faire. */
function Working({ step }: { step: AgentStep | null }) {
  const text = stepText(step);
  return (
    <p role="status" className="flex items-center gap-2.5 self-start py-1 text-[0.9375rem]">
      <span className="agent-ringing" aria-hidden="true">
        <RealObject name="sonnette" className="size-7" />
      </span>
      <span key={text} className="animate-menao-fade-up text-muted-foreground">
        {frenchSpacing(text)}
      </span>
    </p>
  );
}

function Reply({
  message,
  agent,
  last,
  hrefOf,
  onNavigate,
}: {
  message: AgentMessage;
  agent: Agent;
  last: boolean;
  hrefOf: AgentExample["href"];
  onNavigate: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const failed = message.status === "echec";
  const text = failed
    ? t.failures[agent.failure?.messageId === message.id ? agent.failure.kind : "error"]
    : message.content;
  const waiting = agentConfirmable(message, agent.textOf);
  const links = (message.result?.ouvrir ?? []).flatMap((link) => {
    const href = hrefOf(link);
    return href ? [{ ...link, href }] : [];
  });
  return (
    <div className="flex flex-col gap-2.5">
      {message.actions.map((card) => (
        // Une carte changée de texte ou d'état ailleurs repart de zéro.
        <ActionCard key={`${card.id}-${card.status}`} card={card} agent={agent} />
      ))}
      {waiting.length > 1 && (
        <Button
          type="button"
          variant="dark"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            for (const card of waiting) await agent.run(card);
            setBusy(false);
          }}
        >
          {t.card.all(waiting.length)}
        </Button>
      )}
      {text && <Said text={text} />}
      {links.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {links.map(({ ecran, href, titre }) => (
            <Link
              key={href}
              href={href as Route}
              // La carte s'ouvre à côté : la conversation reste là.
              {...(href.startsWith("https:")
                ? { target: "_blank", rel: "noreferrer" }
                : { onClick: onNavigate })}
              title={titre}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-pill border border-border-strong bg-surface px-4 text-sm font-semibold hover:bg-background ${focusRing}`}
            >
              {t.open[ecran]}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          ))}
        </div>
      )}
      {last && !agent.working && !failed && (
        <Chips
          items={message.result?.suggestions ?? []}
          onPick={(question) => void agent.ask(question)}
        />
      )}
    </div>
  );
}

/** Messages, avec le jour quand il change. */
function Messages({
  list,
  agent,
  lastId,
  hrefOf,
  onNavigate,
}: {
  list: readonly AgentMessage[];
  agent: Agent;
  lastId: string | undefined;
  hrefOf: AgentExample["href"];
  onNavigate: () => void;
}) {
  const today = parisToday();
  return list.map((m, at) => {
    const day = agentDayBreak(list, at);
    return (
      <Fragment key={m.id}>
        {day && (
          <p className="self-center pt-1 text-xs font-semibold text-subtle-foreground first-letter:uppercase">
            {day === today ? t.today : agentDay(day, today)}
          </p>
        )}
        {m.role === "artisan" ? (
          <Bubble role="user" speaker={t.you}>
            {m.content}
          </Bubble>
        ) : (
          <Reply
            message={m}
            agent={agent}
            last={m.id === lastId}
            hrefOf={hrefOf}
            onNavigate={onNavigate}
          />
        )}
      </Fragment>
    );
  });
}

/** Saisie : dicter tant que rien n'est écrit, envoyer ensuite. Une dictée part aussitôt. */
function AgentComposer({ agent }: { agent: Agent }) {
  const { draft: text, setDraft: setText } = agent;
  const [mic, setMic] = useState<DictationState>("idle");
  const [error, setError] = useState<string | null>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  // Sur ordinateur, on écrit tout de suite ; sur téléphone, le clavier cacherait le point du jour.
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) fieldRef.current?.focus();
  }, []);
  const send = () => {
    if (!text.trim() || agent.resuming) return;
    void agent.ask(text);
    setText("");
  };
  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  };
  return (
    <div className="flex flex-col gap-2 border-t border-border bg-surface px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] in-data-typing:pb-3 sm:px-4">
      {error && (
        <p role="alert" className="px-1 text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          send();
        }}
        className="flex items-end justify-end gap-2"
      >
        <textarea
          ref={fieldRef}
          id="agent-question"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          maxLength={AGENT_QUESTION_MAX_LENGTH}
          rows={1}
          placeholder={t.placeholder}
          aria-label={t.label}
          enterKeyHint="send"
          hidden={mic !== "idle"}
          className={`field-sizing-content max-h-36 min-h-12 min-w-0 flex-1 resize-none rounded-[1.5rem] border border-border bg-input px-4 py-[0.6875rem] text-base placeholder:text-subtle-foreground ${focusRing}`}
        />
        <span hidden={!!text.trim() && mic === "idle"} className="flex min-h-12 items-center">
          <DictationButton
            look="search"
            labels={t.dictation}
            onError={setError}
            onStateChange={setMic}
            onText={(said) => {
              if (agent.resuming) setText(said);
              else void agent.ask(said);
            }}
          />
        </span>
        {text.trim() && mic === "idle" && (
          <button
            type="submit"
            disabled={agent.resuming}
            aria-label={t.send}
            className={`inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-white transition hover:bg-primary-strong active:scale-95 disabled:opacity-50 ${focusRing}`}
          >
            <ArrowUp aria-hidden="true" className="size-5" />
          </button>
        )}
      </form>
    </div>
  );
}

function HeaderButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground ${focusRing}`}
    >
      {children}
    </button>
  );
}

/**
 * Discussion avec l'assistante (F-422, ADR 0590) : plein écran sur téléphone ; sur ordinateur, posée
 * en bas à droite sans bloquer la page, qui se met à jour derrière à chaque geste.
 */
export function AgentPanel({
  agent,
  onClose,
  example,
}: {
  agent: Agent;
  onClose: () => void;
  example?: AgentExample;
}) {
  const windowRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { closing, close } = usePhoneWindow(windowRef, onClose);
  const [phone] = useState(() => window.matchMedia(PHONE).matches);
  const [memory, setMemory] = useState(false);
  const messages = agent.thread?.messages ?? [];
  const last = messages.at(-1);
  // Messages déjà là à l'ouverture : le point du jour vient après eux, avant la suite.
  const [opened] = useState(() => agentOpening(agent));
  const before = opened.brief ? messages.filter((m) => opened.known.has(m.id)) : [];
  const after = opened.brief ? messages.filter((m) => !opened.known.has(m.id)) : messages;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Toujours le bas de la discussion : à l'ouverture, puis à chaque message, geste ou étape.
  useEffect(() => {
    const box = scrollRef.current;
    const content = box?.firstElementChild;
    if (!box || !content) return;
    const down = () => box.scrollTo({ top: box.scrollHeight });
    const seen = new ResizeObserver(down);
    seen.observe(content);
    return () => seen.disconnect();
  }, [memory]);

  const onNavigate = () => {
    if (phone) onClose();
  };
  const { failure } = agent;
  const brief: BriefProps = {
    onAsk: after.length > 0 ? null : (question) => void agent.ask(question),
    onNavigate,
  };
  const list = { agent, hrefOf: example?.href ?? agentHref, onNavigate };
  return createPortal(
    <div className={appTheme} data-agent>
      <section
        ref={windowRef}
        role="dialog"
        aria-modal={phone || undefined}
        aria-label={t.conversation}
        data-closing={closing || undefined}
        className="animate-menao-assistant fixed inset-0 z-50 flex h-dvh flex-col overflow-hidden bg-background text-left text-foreground max-sm:data-closing:top-0! max-sm:data-closing:h-dvh! sm:inset-auto sm:right-5 sm:bottom-5 sm:h-[min(46rem,calc(100dvh-2.5rem))] sm:w-[26rem] sm:rounded-[1.5rem] sm:border sm:border-border sm:shadow-[0_30px_70px_-20px_rgb(17_23_40/0.4)] 3xl:w-[30rem] print:hidden"
      >
        <header className="flex items-center gap-2.5 border-b border-border bg-surface pt-[max(0.625rem,env(safe-area-inset-top))] pr-2 pb-2.5 pl-4">
          {memory ? (
            <>
              <span className="-ml-2">
                <HeaderButton label={t.memory.back} onClick={() => setMemory(false)}>
                  <ArrowLeft aria-hidden="true" className="size-5" />
                </HeaderButton>
              </span>
              <h2 className="min-w-0 flex-1 truncate font-sans text-base font-bold">
                {t.memory.open}
              </h2>
            </>
          ) : (
            <>
              <RealObject name="sonnette" className="size-10" />
              <div className="flex min-w-0 flex-1 flex-col">
                <h2 className="font-sans text-base leading-tight font-bold">{t.name}</h2>
                <p className="text-[0.8125rem] text-muted-foreground">{t.role}</p>
              </div>
              <HeaderButton label={t.memory.open} onClick={() => setMemory(true)}>
                <BookmarkCheck aria-hidden="true" className="size-5" />
              </HeaderButton>
            </>
          )}
          <HeaderButton label={t.close} onClick={close}>
            <X aria-hidden="true" className="size-5" />
          </HeaderButton>
        </header>
        {memory ? (
          <AgentMemory agent={agent} onCleared={() => setMemory(false)} />
        ) : (
          <>
            <div
              ref={scrollRef}
              data-conversation
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
            >
              <div
                aria-live="polite"
                className="flex min-h-full flex-col justify-end gap-3 px-4 py-5 sm:px-5"
              >
                <Messages list={before} lastId={undefined} {...list} />
                {opened.brief && (
                  <div className={before.length > 0 ? "border-t border-border pt-5" : ""}>
                    {example ? example.brief(brief) : <AgentBrief {...brief} />}
                  </div>
                )}
                <Messages list={after} lastId={last?.id} {...list} />
                {agent.working && <Working step={agent.step} />}
                {agent.waiting && (
                  <Bubble role="user" speaker={t.you}>
                    {agent.waiting}
                  </Bubble>
                )}
                {failure && failure.messageId === null && (
                  <>
                    <Bubble role="user" speaker={t.you}>
                      {failure.question}
                    </Bubble>
                    <Said text={t.failures[failure.kind] ?? ""} />
                  </>
                )}
                {failure?.kind === "forbidden" && !agent.working && (
                  <Button
                    type="button"
                    size="sm"
                    block={false}
                    // Page entière : la connexion ramène ici, la session rouverte.
                    onClick={() => window.location.assign(signInHref())}
                    className="self-start"
                  >
                    {t.signIn}
                  </Button>
                )}
                {failure && !agent.working && !NO_RETRY.has(failure.kind) && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    block={false}
                    onClick={() => void agent.ask(failure.question)}
                    className="self-start"
                  >
                    {t.retry}
                  </Button>
                )}
              </div>
            </div>
            {example ? (
              <p className="border-t border-border bg-surface px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-sm text-muted-foreground">
                {frenchSpacing(example.note)}
              </p>
            ) : (
              <AgentComposer agent={agent} />
            )}
          </>
        )}
      </section>
    </div>,
    document.body,
  );
}
