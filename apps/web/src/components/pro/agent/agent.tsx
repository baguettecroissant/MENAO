"use client";

import {
  agentToConfirm,
  type AssistantCall,
  parseAgentTrust,
  readyLeaving,
  type ReadyPile,
  readyWaiting,
  teamCan,
  type AgentMessage,
} from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { lazy, Suspense, use, useEffect, useEffectEvent, useState } from "react";
import { createPortal } from "react-dom";
import { AGENT_MENU_ID, AGENT_BAR_ID } from "@/components/app-shell/agent-slots";
import { ProSpaceContext } from "@/components/pro/app/space-context";
import { AssistantFace, useAssistant } from "@/components/pro/assistant";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import { voiceIncluded, wakeVoice } from "@/lib/artisan/assistant-voice";
import { endCall, loadReady, READY_KEY } from "@/lib/artisan/calls-client";
import type { AnyRoute } from "@/lib/route";
import type { AgentExample } from "./agent-panel";
import { BoardJournal } from "./board-journal";
import { BoardPile } from "./board-pile";
import { CallNotice, CallWatch } from "./call-watch";
import { useSpaceAgent, type Agent } from "./use-agent";
import { useBoard, useReadyPile } from "./use-board";
import "./agent.css";
import "./board.css";

const t = fr.pro.agent;
const AgentPanel = lazy(() => import("./agent-panel").then((m) => ({ default: m.AgentPanel })));

/** Durée d'affichage de la réponse arrivée panneau fermé ; un geste à confirmer reste. */
const TOAST_MS = 9000;

const CALL = "menao:assistante";

/** Ouvre la discussion depuis un écran de l'espace, et pose la question si elle est donnée. */
export const callAgent = (question?: string) =>
  window.dispatchEvent(new CustomEvent(CALL, { detail: { question } }));

/** Ouvre ses réglages depuis un écran de l'espace. */
export const callAgentSettings = () =>
  window.dispatchEvent(new CustomEvent(CALL, { detail: { view: "reglages" } }));

/** Lui parler tout de suite, dans un toucher (F-485) : la voix de l'iPhone l'exige. */
export const callAgentTalk = () => {
  wakeVoice();
  window.dispatchEvent(new CustomEvent(CALL, { detail: { view: "parler" } }));
};

/** Raconter une visite (F-485). */
export const callAgentVisit = () =>
  window.dispatchEvent(new CustomEvent(CALL, { detail: { view: "visite" } }));

/** Ouvre ce qui est prêt (F-483), sur une préparation si elle est donnée. */
export const callAgentReady = (first?: string) =>
  window.dispatchEvent(new CustomEvent(CALL, { detail: { view: "pile", first } }));

const LINKS = ["journal", "reglages", "habitudes", "appel", "pret"] as const;
/** `appel` : elle a appelé ; `pret` : ce que cet appel laisse à valider (F-510). */
type OpenView = "discussion" | "parler" | "visite" | "pile" | (typeof LINKS)[number];
const ASIDES = ["parler", "visite", "reglages", "habitudes"] as const;
const TALKS: ReadonlySet<OpenView | null> = new Set(["discussion", "appel", ...ASIDES]);
type Call = { question?: string; view?: OpenView; first?: string };

/**
 * Venu d'une notification ou d'un bouton : la discussion (`?assistante=1`), sa journée (`journal`),
 * ses réglages (`reglages`), ses habitudes, son appel ou ce qui est prêt s'ouvrent, l'adresse redevient
 * simple.
 */
function OpenFromLink({ onOpen }: { onOpen: (view: OpenView) => void }) {
  const asked = useSearchParams().get("assistante");
  const router = useRouter();
  const pathname = usePathname();
  const open = useEffectEvent((view: OpenView) => {
    onOpen(view);
    // Par le routeur : une adresse changée à côté de lui rechargerait la page au geste suivant.
    router.replace(pathname as AnyRoute, { scroll: false });
  });
  useEffect(() => {
    if (asked === "1") open("discussion");
    const view = LINKS.find((link) => link === asked);
    if (view) open(view);
  }, [asked]);
  return null;
}

const stamp = (m: AgentMessage | undefined) => (m ? `${m.id}:${m.status}` : null);

/**
 * L'assistante de l'artisan (F-422, ADR 0590), à portée de main sur chaque page de l'espace. Posée à
 * côté des pages, jamais autour : un contexte qui changerait à l'arrivée de la conversation ferait
 * redessiner en entier une page encore en chargement.
 */
export function SpaceAgent() {
  return <AgentCorner agent={useSpaceAgent()} />;
}

/**
 * Son portrait ouvre la discussion (⌘K au clavier), dans le menu sur ordinateur (ADR 0614) ; sur
 * téléphone, il est au milieu de la barre du bas et ouvre « Que voulez-vous faire ? » (ADR 0619). Panneau fermé, l'assistante continue et vient dire quand
 * c'est fait.
 */
export function AgentCorner({ agent, example }: { agent: Agent; example?: AgentExample }) {
  const who = useAssistant();
  const [open, setOpen] = useState<OpenView | null>(null);
  const [first, setFirst] = useState<string>();
  const [told, setTold] = useState("");
  const board = useBoard();
  const pile = useReadyPile();
  const client = useQueryClient();
  // Elle appelle (F-510) : la conversation en cours, puis ce qu'elle laisse à valider.
  const [call, setCall] = useState<AssistantCall | null>(null);
  const [linked, setLinked] = useState(false);
  const [ended, setEnded] = useState(false);
  const [notice, setNotice] = useState<{ text: string; waiting: boolean } | null>(null);
  const { reglages } = agent.thread ?? {};
  const calls =
    !example &&
    !!reglages?.points &&
    ((reglages.soir && reglages.points.soir_appel) ||
      (reglages.matin && reglages.points.matin_appel));
  // Une visite racontée devient un devis : pour qui en écrit.
  const visits = !example && teamCan(use(ProSpaceContext)?.teamPosition ?? null, "money");
  // Dernière réponse vue ; `undefined` tant que rien n'a été demandé depuis cette page.
  const [seen, setSeen] = useState<string | null | undefined>(undefined);
  const available = !!agent.thread;
  const last = agent.thread?.messages.at(-1);
  const confirms = agentToConfirm(last);

  const show = () => setOpen("discussion");
  // Sa carte du menu : ce qu'elle a préparé ou va envoyer d'abord, sinon la discussion.
  const ready = (board?.pretes.length ?? 0) + readyWaiting(pile).length;
  const pending = board ? ready + board.partent.length + readyLeaving(pile).length : 0;
  /** Raccroché ; `written` : ce qu'elle n'a pas eu le temps de dire s'écrit dans la discussion. */
  const hangUp = (written: boolean) => {
    if (!call) return;
    setCall(null);
    void endCall(call.id, written)
      .catch(() => null)
      .then(() => agent.reload());
  };
  // Ses dernières notes prises, elle dit ce qui attend.
  const report = useEffectEvent((left: ReadyPile | null) => {
    const waiting = readyWaiting(left).length;
    setEnded(false);
    setNotice({ text: t.call.done(waiting), waiting: waiting > 0 });
  });
  const settledCall = ended && !agent.working;
  useEffect(() => {
    if (!settledCall) return;
    void client
      .fetchQuery({ queryKey: READY_KEY, queryFn: loadReady, staleTime: 0 })
      .catch(() => null)
      .then((left) => report(left));
  }, [settledCall, client]);
  const hide = () => {
    if (call) {
      hangUp(false);
      setEnded(true);
    }
    setSeen(stamp(last));
    setOpen(null);
    // Le curseur revient sur son portrait, celui du menu ou celui de la barre du bas.
    requestAnimationFrame(() => {
      const faces = document.querySelectorAll<HTMLElement>(".wk-manon, .wk-plus");
      [...faces].find((face) => face.offsetWidth > 0)?.focus({ preventScroll: true });
    });
  };
  const reached = !example && open !== null;
  useEffect(() => {
    if (reached) void voiceIncluded();
  }, [reached]);
  // Ouverte par un écran de l'espace (page Aide), avec ou sans question.
  const onCall = useEffectEvent(({ question, view, first: on }: Call) => {
    setFirst(on);
    setOpen(view ?? "discussion");
    if (question) void agent.ask(question);
  });
  useEffect(() => {
    const listen = (event: Event) => onCall((event as CustomEvent<Call>).detail);
    window.addEventListener(CALL, listen);
    return () => window.removeEventListener(CALL, listen);
  }, []);

  const onShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey) || event.altKey)
      return;
    if (!available || document.querySelector("dialog[open]")) return;
    event.preventDefault();
    if (open) hide();
    else show();
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onShortcut(event);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  // Réponse arrivée panneau fermé.
  const news =
    !open &&
    !agent.working &&
    seen !== undefined &&
    last?.role === "assistante" &&
    stamp(last) !== seen
      ? last
      : null;
  const newsId = news && confirms === 0 ? stamp(news) : null;
  useEffect(() => {
    if (!newsId) return;
    const timer = window.setTimeout(() => setSeen(newsId), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [newsId]);

  const slot = (id: string) => (available ? document.getElementById(id) : null);
  const menu = slot(AGENT_MENU_ID);
  const top = slot(AGENT_BAR_ID);
  const bell = {
    type: "button",
    onClick: show,
    "aria-label": agent.working ? `${t.bell(who.name)} (${t.working(who.name)})` : t.bell(who.name),
    "aria-expanded": open !== null,
    "aria-keyshortcuts": "Meta+K Control+K",
    "data-working": agent.working || undefined,
  } as const;
  const waiting = confirms > 0 && !agent.working && (
    <span className="agent-bell-count">
      <span aria-hidden="true">{confirms}</span>
      <span className="sr-only">{t.toast.waiting(confirms)}</span>
    </span>
  );
  return (
    <>
      <Suspense>
        <OpenFromLink
          onOpen={(view) => {
            if (view === "appel") setLinked(true);
            else setOpen(view);
          }}
        />
      </Suspense>
      {(calls || (linked && !!agent.thread)) && (
        <CallWatch
          linked={linked && !call}
          onTalk={(answered) => {
            setLinked(false);
            setNotice(null);
            setCall(answered);
            setOpen("appel");
            void agent.reload();
          }}
          onDeclined={() => {
            setLinked(false);
            setSeen(undefined);
            void agent.reload();
            setNotice({ text: t.call.declined, waiting: false });
          }}
          onMissed={() => {
            setLinked(false);
            void agent.reload();
            show();
          }}
          onOver={() => void agent.reload()}
        />
      )}
      {notice && !open && (
        <CallNotice
          text={notice.text}
          stay={notice.waiting}
          onDismiss={() => setNotice(null)}
          onOpen={() => {
            setNotice(null);
            setOpen(notice.waiting ? "pret" : "discussion");
          }}
        />
      )}
      {menu &&
        createPortal(
          <button
            {...bell}
            {...(pending > 0 && !agent.working
              ? {
                  onClick: () => setOpen("journal"),
                  "aria-label": [t.board.journal(who.name), ready && t.board.readyShort(ready)]
                    .filter(Boolean)
                    .join(", "),
                }
              : {})}
            title={pending > 0 ? t.board.journal(who.name) : t.bell(who.name)}
            className={`wk-manon animate-menao-fade-up ${focusRing}`}
          >
            <AssistantFace className="agent-bell-object wk-manon-face" />
            <span aria-hidden="true" className="flex min-w-0 flex-col in-data-collapsed:hidden">
              <span className="font-bold">{who.name}</span>
              <span className="truncate text-sm text-muted-foreground">
                {agent.working
                  ? t.working(who.name)
                  : ready > 0
                    ? t.board.readyShort(ready)
                    : who.Votre}
              </span>
            </span>
            {waiting}
          </button>,
          menu,
        )}
      {top &&
        createPortal(
          <span
            data-working={agent.working || undefined}
            className="wk-plus-face animate-menao-fade-up"
          >
            <AssistantFace className="agent-bell-object size-full!" />
            {agent.working && <span className="sr-only">, {t.working(who.name)}</span>}
            {waiting}
          </span>,
          top,
        )}
      {news && !notice && (
        <div role="status" className="agent-news animate-menao-rise">
          <button type="button" onClick={show} className={`agent-news-text ${focusRing}`}>
            <span className="font-bold">{confirms > 0 ? t.toast.waiting(confirms) : who.name}</span>
            <span className="line-clamp-3 text-muted-foreground">
              {frenchSpacing(news.status === "echec" ? (t.failures.error ?? "") : news.content)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSeen(stamp(news))}
            aria-label={t.toast.dismiss}
            className={`agent-news-close ${focusRing}`}
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}
      {((board && open === "pile") || (pile && open === "pret")) && (
        <BoardPile
          key={open}
          ready={board?.pretes ?? []}
          call={pile}
          after={open === "pret"}
          first={first}
          delay={pile?.delai ?? parseAgentTrust(reglages)?.delai ?? 10}
          onClose={hide}
          onJournal={() => setOpen("journal")}
        />
      )}
      {board && open === "journal" && (
        <BoardJournal
          board={board}
          call={pile}
          onClose={hide}
          onPile={() => setOpen("pile")}
          onSettings={() => setOpen("reglages")}
          onTalk={show}
          onSpeak={
            example
              ? undefined
              : () => {
                  wakeVoice();
                  setOpen("parler");
                }
          }
          onVisit={visits ? () => setOpen("visite") : undefined}
        />
      )}
      {available && TALKS.has(open) && (
        <Suspense>
          <AgentPanel
            key={open}
            agent={agent}
            onClose={hide}
            example={example}
            start={open === "appel" ? "parler" : (ASIDES.find((view) => view === open) ?? null)}
            call={
              call && open === "appel"
                ? {
                    id: call.id,
                    ouverture: call.ouverture,
                    // Il ne répond plus : le reste s'écrit, la discussion reste ouverte.
                    onBye: (quiet) => (quiet ? hangUp(true) : hide()),
                    onWrite: () => hangUp(true),
                  }
                : undefined
            }
            visit={visits ? { told, keep: setTold } : undefined}
            onJournal={board ? () => setOpen("journal") : undefined}
          />
        </Suspense>
      )}
    </>
  );
}
