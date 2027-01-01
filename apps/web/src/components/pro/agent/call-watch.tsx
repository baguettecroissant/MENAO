"use client";

import type { AssistantCall } from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Phone, X } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useProSpace } from "@/components/pro/app/space-context";
import { AssistantFace, useAssistant } from "@/components/pro/assistant";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { wakeVoice } from "@/lib/artisan/assistant-voice";
import { answerCall, CALL_KEY, declineCall, loadCall } from "@/lib/artisan/calls-client";
import { appTheme } from "@/lib/fonts";
import { useLiveRefresh } from "@/lib/query/use-live-refresh";
import { frenchSpacing } from "@/lib/site/typography";
import "./call.css";

const t = fr.pro.agent.call;
const TABLES = [{ table: "assistant_calls", byArtisan: true }] as const;
/** Pendant la sonnerie, la réponse donnée sur un autre appareil se voit vite. */
const RINGING_MS = 4_000;
const QUIET_MS = 15_000;
const BUZZ = [400, 200, 400];

/** Sonnerie, vibration et titre de l'onglet, le temps qu'elle appelle. */
function useRing(title: string) {
  useEffect(() => {
    const ring = new Audio("/audio/assistant/appel.m4a");
    ring.loop = true;
    // Aucun toucher sur cette page : le navigateur se tait, l'écran d'appel se voit.
    void ring.play().catch(() => undefined);
    const buzz = () => void navigator.vibrate?.(BUZZ);
    buzz();
    const timer = window.setInterval(buzz, 3_000);
    const before = document.title;
    document.title = title;
    return () => {
      ring.pause();
      window.clearInterval(timer);
      navigator.vibrate?.(0);
      if (document.title === title) document.title = before;
    };
  }, [title]);
}

/** L'écran d'appel : refuser ou répondre, rien d'autre. */
export function CallScreen({
  call,
  busy,
  onAnswer,
  onDecline,
}: {
  call: Pick<AssistantCall, "moment">;
  busy: boolean;
  onAnswer: () => void;
  onDecline: () => void;
}) {
  const { name } = useAssistant();
  const ref = useRef<HTMLElement>(null);
  useRing(t.label(name));
  useEffect(() => {
    const before = document.activeElement;
    ref.current?.focus({ preventScroll: true });
    return () => {
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <div className={appTheme} data-agent>
      <section
        ref={ref}
        role="alertdialog"
        aria-modal="true"
        aria-label={t.label(name)}
        aria-describedby="appel-moment"
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key === "Escape") onDecline();
        }}
        className="ap"
      >
        <p className="ap-q">{t.from}</p>
        <AssistantFace className="" />
        <h2 className="font-sans">{name}</h2>
        <p id="appel-moment" className="ap-q mt-1.5">
          {t.moments[call.moment]}
        </p>
        <div className="ap-b">
          <button type="button" disabled={busy} onClick={onDecline}>
            <i aria-hidden="true">
              <Phone className="rotate-[135deg]" fill="currentColor" strokeWidth={0} />
            </i>
            {t.decline}
          </button>
          <button type="button" disabled={busy} onClick={onAnswer} className="oui">
            <i aria-hidden="true">
              <Phone fill="currentColor" strokeWidth={0} />
            </i>
            {t.answer}
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}

/**
 * Guette son appel (F-510, ADR 0669) : elle sonne une fois, une minute au plus, sur tous les écrans
 * ouverts ; répondu ou refusé sur l'un, les autres se taisent. La base décide de tout.
 */
export function CallWatch({
  linked,
  onTalk,
  onDeclined,
  onMissed,
  onOver,
}: {
  /** Ouvert par la notification : la conversation commencée ailleurs reprend ici. */
  linked: boolean;
  onTalk: (call: AssistantCall) => void;
  onDeclined: () => void;
  /** Trop tard : elle ne sonne plus, le point est écrit. */
  onMissed: () => void;
  /** La sonnerie s'est arrêtée sans qu'il touche cet écran. */
  onOver: () => void;
}) {
  const { artisanId } = useProSpace();
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [settled, setSettled] = useState<string | null>(null);
  useLiveRefresh("assistant-appel", artisanId, TABLES, CALL_KEY);
  const { data: call, isSuccess } = useQuery({
    queryKey: CALL_KEY,
    queryFn: loadCall,
    staleTime: 0,
    refetchOnWindowFocus: "always",
    refetchInterval: ({ state }) => (state.data?.statut === "sonne" ? RINGING_MS : QUIET_MS),
  });
  const ringing = call?.statut === "sonne" && call.id !== settled ? call : null;
  const over = useEffectEvent(onOver);
  const rings = ringing?.id ?? null;
  const before = useRef<string | null>(null);
  useEffect(() => {
    if (before.current && !rings && before.current !== settled) over();
    before.current = rings;
  }, [rings, settled]);
  const resume = useEffectEvent(() => {
    if (call?.statut === "repondu") onTalk({ ...call, ouverture: "" });
    else if (!call) onMissed();
  });
  useEffect(() => {
    if (linked && isSuccess) resume();
  }, [linked, isSuccess]);
  if (!ringing) return null;
  return (
    <CallScreen
      call={ringing}
      busy={busy}
      onAnswer={async () => {
        // Dans son toucher : l'iPhone ne laisse parler que là.
        wakeVoice();
        setBusy(true);
        const got = await answerCall(ringing.id).catch(() => null);
        setSettled(ringing.id);
        setBusy(false);
        void client.invalidateQueries({ queryKey: CALL_KEY });
        if (got?.statut === "repondu") onTalk(got);
        else onMissed();
      }}
      onDecline={async () => {
        setSettled(ringing.id);
        await declineCall(ringing.id).catch(() => null);
        onDeclined();
      }}
    />
  );
}

/** « 3 choses sont prêtes. Une minute suffit. » : en haut de l'écran, comme une notification. */
export function CallNotice({
  text,
  onOpen,
  onDismiss,
  stay,
}: {
  text: string;
  onOpen: () => void;
  onDismiss: () => void;
  /** Quelque chose attend : elle reste plus longtemps. */
  stay: boolean;
}) {
  const { name } = useAssistant();
  const dismiss = useEffectEvent(onDismiss);
  useEffect(() => {
    const timer = window.setTimeout(dismiss, stay ? 30_000 : 8_000);
    return () => window.clearTimeout(timer);
  }, [text, stay]);
  return createPortal(
    <div className={appTheme} data-agent>
      <div role="status" className="notif text-foreground">
        <button type="button" onClick={onOpen} className={focusRing}>
          <AssistantFace className="" />
          <span className="min-w-0">
            <b>{name}</b>
            <span>{frenchSpacing(text)}</span>
          </span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={fr.pro.agent.toast.dismiss}
          className={`grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground ${focusRing}`}
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
    </div>,
    document.body,
  );
}
