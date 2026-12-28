"use client";

import { agentToConfirm, type AgentMessage } from "@menao/core";
import { X } from "lucide-react";
import { usePathname } from "next/navigation";
import { lazy, Suspense, useEffect, useEffectEvent, useState } from "react";
import { createPortal } from "react-dom";
import { AGENT_MENU_ID } from "@/components/app-shell/workbench-menu";
import { RealObject } from "@/components/objects/objects";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import type { AgentExample } from "./agent-panel";
import { useSpaceAgent, type Agent } from "./use-agent";
import { useDock } from "./use-dock";
import "./agent.css";

const t = fr.pro.agent;
const AgentPanel = lazy(() => import("./agent-panel").then((m) => ({ default: m.AgentPanel })));

/** Durée d'affichage de la réponse arrivée panneau fermé ; un geste à confirmer reste. */
const TOAST_MS = 9000;

const CALL = "menao:assistante";

/** Ouvre la discussion depuis un écran de l'espace, et pose la question si elle est donnée. */
export const callAgent = (question?: string) =>
  window.dispatchEvent(new CustomEvent(CALL, { detail: { question } }));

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
 * Son portrait ouvre la discussion (⌘K au clavier) : dans le menu sur ordinateur (ADR 0614), en bas à
 * droite sur téléphone. Panneau fermé, l'assistante continue et vient dire quand c'est fait.
 */
export function AgentCorner({ agent, example }: { agent: Agent; example?: AgentExample }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // Dernière réponse vue ; `undefined` tant que rien n'a été demandé depuis cette page.
  const [seen, setSeen] = useState<string | null | undefined>(undefined);
  const lift = useDock(pathname);
  const available = !!agent.thread;
  const last = agent.thread?.messages.at(-1);
  const confirms = agentToConfirm(last);

  const show = () => setOpen(true);
  const hide = () => {
    setSeen(stamp(last));
    setOpen(false);
    // Le curseur revient sur son portrait, celui du menu ou celui du coin.
    requestAnimationFrame(() => {
      const faces = document.querySelectorAll<HTMLElement>(".wk-manon, .agent-bell");
      [...faces].find((face) => face.offsetWidth > 0)?.focus({ preventScroll: true });
    });
  };
  // Ouverte par un écran de l'espace (page Aide), avec ou sans question.
  const onCall = useEffectEvent((question?: string) => {
    show();
    if (question) void agent.ask(question);
  });
  useEffect(() => {
    const listen = (event: Event) =>
      onCall((event as CustomEvent<{ question?: string }>).detail.question);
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

  // Dans une conversation sur téléphone, le portrait couvrirait les messages : il monte en en-tête.
  const inConversation = /^\/pro\/(?:decouvrir\/)?messages\/./.test(pathname);
  const top = available && inConversation ? document.getElementById("agent-entete") : null;
  const menu = available ? document.getElementById(AGENT_MENU_ID) : null;
  const bell = {
    type: "button",
    onClick: show,
    "aria-label": agent.working ? `${t.bell} (${t.working})` : t.bell,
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
      {menu &&
        createPortal(
          <button
            {...bell}
            aria-expanded={open}
            aria-keyshortcuts="Meta+K Control+K"
            title={t.bell}
            className={`wk-manon animate-menao-fade-up ${focusRing}`}
          >
            <RealObject name="manon" className="agent-bell-object wk-manon-face" />
            <span aria-hidden="true" className="flex min-w-0 flex-col in-data-collapsed:hidden">
              <span className="font-bold">{t.name}</span>
              <span className="truncate text-sm text-muted-foreground">
                {agent.working ? t.working : t.role}
              </span>
            </span>
            {waiting}
          </button>,
          menu,
        )}
      {top &&
        createPortal(
          <button {...bell} className={`agent-bell-top ${focusRing}`}>
            <RealObject name="manon" className="agent-bell-object" />
          </button>,
          top,
        )}
      {available && !open && (
        <div
          data-agent
          style={{ "--agent-lift": `${lift}px` } as React.CSSProperties}
          data-top={top ? "" : undefined}
          data-menu={menu ? "" : undefined}
          className="agent-corner"
        >
          {news && (
            <div role="status" className="agent-news animate-menao-rise">
              <button type="button" onClick={show} className={`agent-news-text ${focusRing}`}>
                <span className="font-bold">
                  {confirms > 0 ? t.toast.waiting(confirms) : t.name}
                </span>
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
          <button
            {...bell}
            aria-keyshortcuts="Meta+K Control+K"
            className={`agent-bell animate-menao-bubble-in ${focusRing}`}
          >
            <span aria-hidden="true" className="agent-bell-name">
              {t.name}
            </span>
            <RealObject name="manon" className="agent-bell-object" />
            {waiting}
          </button>
        </div>
      )}
      {available && open && (
        <Suspense>
          <AgentPanel agent={agent} onClose={hide} example={example} />
        </Suspense>
      )}
    </>
  );
}
