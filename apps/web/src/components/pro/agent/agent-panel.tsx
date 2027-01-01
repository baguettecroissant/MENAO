"use client";

import {
  AGENT_QUESTION_MAX_LENGTH,
  agentCardLink,
  agentConfirmable,
  agentDay,
  agentDayBreak,
  agentFilesSentence,
  agentOutgoing,
  agentQuestionWith,
  agentWaitingFiles,
  agentOpening,
  agentQuestionsLeft,
  agentTextParts,
  agentTime,
  minutesToTime,
  parisDateTime,
  parisToday,
  type AgentFile,
  type AgentLink,
  type AgentMessage,
  type AgentStep,
  spaceButton,
} from "@menao/core";
import {
  ArrowLeft,
  ArrowUp,
  AudioLines,
  ListChecks,
  Mic,
  Phone,
  Plus,
  Repeat,
  Settings,
  X,
} from "lucide-react";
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
import { AssistantFace, useAssistant } from "@/components/pro/assistant";
import { DictationButton, type DictationState } from "@/components/project/dictation-button";
import { Button, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { agentHref } from "@/lib/artisan/agent-client";
import { attachFiles } from "@/lib/artisan/agent-files";
import { wakeVoice } from "@/lib/artisan/assistant-voice";
import { appTheme } from "@/lib/fonts";
import { frenchSpacing } from "@/lib/site/typography";
import { discardRaw } from "@/lib/upload/client";
import { AgentBrief } from "./agent-brief";
import { ActionCard, OpenLink } from "./agent-card";
import { ANY_FILE, FileMenu, PendingFiles, SentFiles } from "./agent-files";
import { MissionSteps, Sources } from "./agent-mission";
import { AgentSettings } from "./agent-settings";
import type { BriefProps } from "./brief-view";
import { Habits } from "./habits";
import { TalkDock } from "./talk-dock";
import type { Agent } from "./use-agent";
import type { TalkCall } from "./use-talk";
import { VisitStory } from "./visit-story";

const t = fr.pro.agent;

/** Mois épuisé, session fermée : redemander ne change rien. */
const NO_RETRY: ReadonlySet<string> = new Set([
  "quota",
  "forbidden",
  // La demande est revenue dans la saisie, avec ses pièces.
  "fichier",
  "fichier_lourd",
]);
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
  const { name } = useAssistant();
  return (
    <p className="max-w-[92%] self-start rounded-[1.125rem] rounded-bl-md border border-border bg-surface px-4 py-2.5 text-[0.9375rem] whitespace-pre-line">
      <span className="sr-only">{name} : </span>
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

/** Son portrait s'anime pendant qu'elle travaille, avec ce qu'elle est en train de faire. */
function Working({ step }: { step: AgentStep | null }) {
  const text = stepText(step);
  return (
    <p role="status" className="flex items-center gap-2.5 self-start py-1 text-[0.9375rem]">
      <span className="agent-ringing" aria-hidden="true">
        <AssistantFace className="size-7" />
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
  // Un écran déjà ouvert depuis une carte ne se propose pas deux fois.
  const onCards = message.actions.map((card) => {
    const link = agentCardLink(card);
    return link && hrefOf(link);
  });
  const links = (message.result?.ouvrir ?? []).flatMap((link) => {
    const href = hrefOf(link);
    return href && !onCards.includes(href) ? [{ ...link, href }] : [];
  });
  return (
    <div className="flex flex-col gap-2.5">
      <MissionSteps steps={message.mission ?? []} />
      {message.actions.map((card) => (
        // Une carte changée de texte ou d'état ailleurs repart de zéro.
        <ActionCard
          key={`${card.id}-${card.status}`}
          card={card}
          agent={agent}
          hrefOf={hrefOf}
          onNavigate={onNavigate}
        />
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
      <Sources list={message.result?.sources ?? []} />
      {links.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {links.map(({ ecran, href, titre }) => (
            <OpenLink
              key={href}
              href={href}
              label={t.open[ecran] ?? spaceButton(ecran) ?? ""}
              title={titre}
              onNavigate={onNavigate}
            />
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

/** D'où vient ce qu'elle dit sans qu'on lui ait rien demandé : un appel, ou une habitude (F-510). */
function Origin({ message, before }: { message: AgentMessage; before?: AgentMessage }) {
  if (message.habitude)
    return (
      <p className="ag-d">
        <Repeat aria-hidden="true" />
        {frenchSpacing(t.habits.from(message.habitude))}
      </p>
    );
  if (!message.appel || message.appel === before?.appel) return null;
  const time = minutesToTime(parisDateTime(new Date(message.created_at)).minutes);
  return (
    <p className="ag-d">
      <Phone aria-hidden="true" />
      {frenchSpacing(t.call.spoken(agentTime(time)))}
    </p>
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
        <Origin message={m} before={list[at - 1]} />
        {m.role === "artisan" ? (
          <Asked text={m.content} files={m.fichiers} />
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

/**
 * Saisie : dicter tant que rien n'est écrit, envoyer ensuite. Une dictée part aussitôt, avec les
 * photos, vidéos et documents déjà ajoutés par le « + » (F-466).
 */
function AgentComposer({
  agent,
  error,
  setError,
  onFiles,
  onTalk,
}: {
  agent: Agent;
  error: string | null;
  setError: (message: string | null) => void;
  onFiles: (files: File[]) => void;
  /** Lui parler (F-485). */
  onTalk: () => void;
}) {
  const { name } = useAssistant();
  const { draft: text, setDraft: setText, attached, setAttached } = agent;
  const [mic, setMic] = useState<DictationState>("idle");
  const [menu, setMenu] = useState(false);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const pickRef = useRef<HTMLInputElement>(null);
  // Sur ordinateur, on écrit tout de suite ; sur téléphone, le clavier cacherait le point du jour.
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) fieldRef.current?.focus();
  }, []);
  const joins = agent.thread?.joindre === true;
  const sending = attached.some((a) => a.status === "envoi");
  const ready = attached.some((a) => a.status === "prete");
  const written = !!text.trim() || attached.length > 0;
  const blocked = agent.resuming || sending || !(text.trim() || ready);
  const trouble = error ?? attached.find((a) => a.error)?.error;
  const send = (words: string) => {
    void agent.ask(agentQuestionWith(words, attached), undefined, agentOutgoing(attached));
    setText("");
    setAttached(() => []);
    setMenu(false);
    setError(null);
  };
  const pick = (files: File[]) => {
    setMenu(false);
    if (files.length > 0) onFiles(files);
  };
  const onKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (!blocked) send(text);
  };
  return (
    <div className="flex flex-col gap-2 border-t border-border bg-surface px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] in-data-typing:pb-3 sm:px-4">
      {trouble && (
        <p role="alert" className="px-1 text-sm font-medium text-danger">
          {trouble}
        </p>
      )}
      <PendingFiles
        list={attached}
        onRemove={(id) => {
          setError(null);
          for (const f of attached.find((a) => a.id === id)?.files ?? []) void discardRaw(f.path);
          setAttached((list) => list.filter((a) => a.id !== id));
        }}
      />
      {menu && <FileMenu onPick={pick} />}
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          if (!blocked) send(text);
        }}
        className="flex items-end justify-end gap-2"
      >
        {joins && mic === "idle" && (
          <>
            <button
              type="button"
              onClick={() => {
                if (window.matchMedia("(pointer: fine)").matches) pickRef.current?.click();
                else setMenu((now) => !now);
              }}
              aria-label={menu ? t.files.close : t.files.add}
              title={t.files.add}
              aria-expanded={menu}
              className={`inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-background text-foreground transition hover:bg-primary-soft active:scale-95 ${focusRing}`}
            >
              <Plus
                aria-hidden="true"
                className={`size-5.5 transition-transform ${menu ? "rotate-45" : ""}`}
              />
            </button>
            <input
              ref={pickRef}
              type="file"
              accept={ANY_FILE}
              multiple
              hidden
              onChange={(event) => {
                pick([...(event.target.files ?? [])]);
                event.target.value = "";
              }}
            />
          </>
        )}
        <textarea
          ref={fieldRef}
          id="agent-question"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => setMenu(false)}
          onPaste={(event) => {
            const files = [...event.clipboardData.files];
            if (!joins || files.length === 0) return;
            event.preventDefault();
            pick(files);
          }}
          maxLength={AGENT_QUESTION_MAX_LENGTH}
          rows={1}
          placeholder={attached.length > 0 ? t.files.placeholder : t.placeholder}
          aria-label={t.label(name)}
          enterKeyHint="send"
          hidden={mic !== "idle"}
          className={`field-sizing-content max-h-36 min-h-12 min-w-0 flex-1 resize-none rounded-[1.5rem] border border-border bg-input px-4 py-[0.6875rem] text-base placeholder:text-subtle-foreground ${focusRing}`}
        />
        <span hidden={!!text.trim() && mic === "idle"} className="flex min-h-12 items-center">
          <DictationButton
            look="soft"
            labels={t.dictation}
            onError={setError}
            onStateChange={setMic}
            onText={(said) => {
              if (agent.resuming || sending) setText(said);
              else send(said);
            }}
          />
        </span>
        {!written && mic === "idle" && (
          <button
            type="button"
            onClick={onTalk}
            aria-label={t.talk.start(name)}
            title={t.talk.start(name)}
            className={`inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-white transition hover:bg-primary-strong active:scale-95 ${focusRing}`}
          >
            <AudioLines aria-hidden="true" className="size-5.5" />
          </button>
        )}
        {written && mic === "idle" && (
          <button
            type="submit"
            disabled={blocked}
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

/** Ce que l'artisan demande : ses pièces, puis ses mots. */
function Asked({ text, files }: { text: string; files: readonly AgentFile[] | undefined }) {
  return (
    <>
      {!!files?.length && <SentFiles files={files} />}
      {/* Rien d'écrit : les vignettes parlent d'elles-mêmes. */}
      {!(files?.length && text === agentFilesSentence(files)) && (
        <Bubble role="user" speaker={t.you}>
          {text}
        </Bubble>
      )}
    </>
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
  start = null,
  call,
  visit,
  onJournal,
}: {
  agent: Agent;
  onClose: () => void;
  /** Ouverte pour lui parler, raconter une visite (F-485), ou sur ses réglages. */
  start?: "parler" | "visite" | "reglages" | "habitudes" | null;
  /** C'est elle qui appelle (F-510) ; `onWrite` : il préfère écrire. */
  call?: TalkCall & { onWrite: () => void };
  /** Récit de visite commencé, gardé fenêtre fermée. */
  visit?: { told: string; keep: (told: string) => void };
  /** Sa journée (F-483) ; absent : pas en service. */
  onJournal?: () => void;
  example?: AgentExample;
}) {
  const who = useAssistant();
  const windowRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { closing, close } = usePhoneWindow(windowRef, onClose);
  const [phone] = useState(() => window.matchMedia(PHONE).matches);
  const [talking, setTalking] = useState(start === "parler");
  // À la place de la discussion ; « Ses habitudes » s'ouvre depuis ses réglages et y revient.
  const [aside, setAside] = useState(start === "parler" ? null : start);
  const left = agentQuestionsLeft(agent.thread);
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
  }, [aside]);
  // L'appel est fini : la discussion reste, la saisie revient.
  const [calling, setCalling] = useState(!!call);
  if (calling !== !!call) {
    setCalling(!!call);
    setTalking(!!call);
  }

  const onNavigate = () => {
    if (phone) onClose();
  };
  const { failure } = agent;
  const [trouble, setTrouble] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const joins = !example && !aside && agent.thread?.joindre === true;
  const addFiles = (files: File[]) =>
    setTrouble(attachFiles(files, agent.attached, agent.setAttached));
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
        aria-label={t.conversation(who.name)}
        data-closing={closing || undefined}
        onDragOver={(event) => {
          if (!joins || !event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
        }}
        onDrop={(event) => {
          setOver(false);
          if (!joins || event.dataTransfer.files.length === 0) return;
          event.preventDefault();
          addFiles([...event.dataTransfer.files]);
        }}
        className="animate-menao-assistant fixed inset-0 z-50 flex h-dvh flex-col overflow-hidden bg-background text-left text-foreground max-sm:data-closing:top-0! max-sm:data-closing:h-dvh! sm:inset-auto sm:right-5 sm:bottom-5 sm:h-[min(46rem,calc(100dvh-2.5rem))] sm:w-[26rem] sm:rounded-[1.5rem] sm:border sm:border-border sm:shadow-[0_30px_70px_-20px_rgb(17_23_40/0.4)] 3xl:w-[30rem] print:hidden"
      >
        {over && (
          <p className="pointer-events-none absolute inset-2 z-10 grid place-items-center rounded-[1.25rem] border-2 border-dashed border-primary bg-surface/95 px-8 text-center font-semibold text-primary-strong">
            {t.files.drop}
          </p>
        )}
        <header className="flex items-center gap-2.5 border-b border-border bg-surface pt-[max(0.625rem,env(safe-area-inset-top))] pr-2 pb-2.5 pl-4">
          {aside ? (
            <>
              <span className="-ml-2">
                <HeaderButton
                  label={aside === "habitudes" ? t.habits.back : t.memory.back}
                  onClick={() => setAside(aside === "habitudes" ? "reglages" : null)}
                >
                  <ArrowLeft aria-hidden="true" className="size-5" />
                </HeaderButton>
              </span>
              <h2 className="min-w-0 flex-1 truncate font-sans text-base font-bold">
                {aside === "visite"
                  ? t.visit.action
                  : aside === "habitudes"
                    ? t.habits.title
                    : t.memory.open(who.name)}
              </h2>
            </>
          ) : (
            <>
              {/* Son portrait et son prénom ouvrent ses réglages, comme la roue. */}
              <button
                type="button"
                onClick={() => setAside("reglages")}
                disabled={!!call}
                title={t.memory.open(who.name)}
                className={`-my-1 -ml-2 flex min-w-0 flex-1 items-center gap-2.5 rounded-pill py-1 pl-2 text-left hover:bg-background ${focusRing}`}
              >
                <AssistantFace className="size-10" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-base leading-tight font-bold">{who.name}</span>
                  <span className="text-[0.8125rem] text-muted-foreground">{who.Votre}</span>
                </span>
                <span className="sr-only">{t.memory.open(who.name)}</span>
              </button>
              {onJournal && !call && (
                <HeaderButton label={t.board.journal(who.name)} onClick={onJournal}>
                  <ListChecks aria-hidden="true" className="size-5" />
                </HeaderButton>
              )}
              {!call && (
                <HeaderButton label={t.memory.open(who.name)} onClick={() => setAside("reglages")}>
                  <Settings aria-hidden="true" className="size-5" />
                </HeaderButton>
              )}
            </>
          )}
          <HeaderButton label={call ? t.call.hangUp : t.close} onClick={close}>
            <X aria-hidden="true" className="size-5" />
          </HeaderButton>
        </header>
        {aside === "habitudes" ? (
          <Habits onNone={() => setAside("reglages")} />
        ) : aside === "reglages" ? (
          <AgentSettings
            agent={agent}
            hrefOf={list.hrefOf}
            onNavigate={onClose}
            onCleared={() => setAside(null)}
            onHabits={example ? undefined : () => setAside("habitudes")}
          />
        ) : aside === "visite" && visit ? (
          <VisitStory
            draft={visit.told}
            onDraft={visit.keep}
            onGive={(request) => {
              setAside(null);
              void agent.ask(request);
            }}
          />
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
                {agent.saying ? (
                  <Said text={agent.saying} />
                ) : (
                  agent.working && <Working step={agent.step} />
                )}
                {agent.waiting && (
                  <Asked text={agent.waiting} files={agentWaitingFiles(agent.waitingFiles)} />
                )}
                {failure && failure.messageId === null && (
                  <>
                    <Asked text={failure.question} files={agentWaitingFiles(failure.files)} />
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
                    onClick={() => void agent.ask(failure.question, undefined, failure.files)}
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
            ) : talking ? (
              <TalkDock
                agent={agent}
                call={call}
                stepText={stepText(agent.step)}
                onWrite={() => {
                  if (call) call.onWrite();
                  else setTalking(false);
                }}
                onEnd={() => {
                  if (phone || call) onClose();
                  else setTalking(false);
                }}
              />
            ) : (
              <>
                {visit && messages.length === before.length && !agent.working && (
                  <button
                    type="button"
                    onClick={() => setAside("visite")}
                    className={`flex min-h-14 items-center gap-3 border-t border-border bg-surface px-4 py-2 text-left hover:bg-background ${focusRing}`}
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-primary-strong"
                    >
                      <Mic className="size-4.5" />
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="text-[0.9375rem] font-semibold">{t.visit.action}</span>
                      <span className="truncate text-sm text-muted-foreground">
                        {t.visit.actionDetail}
                      </span>
                    </span>
                  </button>
                )}
                {left && (
                  <p
                    role="status"
                    className="border-t border-border bg-surface px-4 py-2 text-sm text-muted-foreground"
                  >
                    {t.questionsLeft(left.remaining)}
                  </p>
                )}
                <AgentComposer
                  agent={agent}
                  error={trouble}
                  setError={setTrouble}
                  onFiles={addFiles}
                  onTalk={() => {
                    wakeVoice();
                    setTalking(true);
                  }}
                />
              </>
            )}
          </>
        )}
      </section>
    </div>,
    document.body,
  );
}
