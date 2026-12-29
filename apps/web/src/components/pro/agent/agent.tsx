"use client";

import { agentToConfirm, type AgentMessage } from "@menao/core";
import { X } from "lucide-react";
import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { lazy, Suspense, useEffect, useEffectEvent, useState } from "react";
import { createPortal } from "react-dom";
import { AGENT_MENU_ID, AGENT_BAR_ID } from "@/components/app-shell/agent-slots";
import { AssistantFace, useAssistant } from "@/components/pro/assistant";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import type { AgentExample } from "./agent-panel";
import { useSpaceAgent, type Agent } from "./use-agent";
import "./agent.css";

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
  window.dispatchEvent(new CustomEvent(CALL, { detail: { settings: true } }));

/** Venu d'une notification (`?assistante=1`) : la discussion s'ouvre, l'adresse redevient simple. */
function OpenFromLink({ onOpen }: { onOpen: () => void }) {
  const asked = useSearchParams().get("assistante") === "1";
  const router = useRouter();
  const pathname = usePathname();
  const open = useEffectEvent(() => {
    onOpen();
    // Par le routeur : une adresse changée à côté de lui rechargerait la page au geste suivant.
    router.replace(pathname as Route, { scroll: false });
  });
  useEffect(() => {
    if (asked) open();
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
  const [open, setOpen] = useState<"discussion" | "reglages" | null>(null);
  // Dernière réponse vue ; `undefined` tant que rien n'a été demandé depuis cette page.
  const [seen, setSeen] = useState<string | null | undefined>(undefined);
  const available = !!agent.thread;
  const last = agent.thread?.messages.at(-1);
  const confirms = agentToConfirm(last);

  const show = () => setOpen("discussion");
  const hide = () => {
    setSeen(stamp(last));
    setOpen(null);
    // Le curseur revient sur son portrait, celui du menu ou celui de la barre du bas.
    requestAnimationFrame(() => {
      const faces = document.querySelectorAll<HTMLElement>(".wk-manon, .wk-plus");
      [...faces].find((face) => face.offsetWidth > 0)?.focus({ preventScroll: true });
    });
  };
  // Ouverte par un écran de l'espace (page Aide), avec ou sans question.
  const onCall = useEffectEvent((question?: string, settings = false) => {
    setOpen(settings ? "reglages" : "discussion");
    if (question) void agent.ask(question);
  });
  useEffect(() => {
    const listen = (event: Event) => {
      const { question, settings } = (
        event as CustomEvent<{ question?: string; settings?: boolean }>
      ).detail;
      onCall(question, settings);
    };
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
        <OpenFromLink onOpen={show} />
      </Suspense>
      {menu &&
        createPortal(
          <button
            {...bell}
            title={t.bell(who.name)}
            className={`wk-manon animate-menao-fade-up ${focusRing}`}
          >
            <AssistantFace className="agent-bell-object wk-manon-face" />
            <span aria-hidden="true" className="flex min-w-0 flex-col in-data-collapsed:hidden">
              <span className="font-bold">{who.name}</span>
              <span className="truncate text-sm text-muted-foreground">
                {agent.working ? t.working(who.name) : who.Votre}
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
      {news && (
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
      {available && open && (
        <Suspense>
          <AgentPanel
            key={open}
            agent={agent}
            onClose={hide}
            example={example}
            settings={open === "reglages"}
          />
        </Suspense>
      )}
    </>
  );
}
