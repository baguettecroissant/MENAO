"use client";

import {
  PRO_ASSISTANT_MAX_QUESTIONS,
  PRO_ASSISTANT_QUESTION_MAX_LENGTH,
  type ProAssistantMessage,
} from "@menao/core";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { useEffect, useRef, useState } from "react";
import {
  AssistantDialog,
  Bubble,
  Chips,
  Composer,
  Typing,
} from "@/components/assistant/assistant-ui";
import { VoiceCall } from "@/components/assistant/voice-call";
import { Button, ButtonLink, TextLink, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { createClient } from "@/lib/supabase/client";
import { CallbackForm } from "./callback-form";

const t = fr.pro.assistant;
// Réponses immédiates : celles de la FAQ de la page Pro.
const faq = fr.pro.landing.faq;

type Message = ProAssistantMessage & { suggestHuman?: boolean; suggestions?: readonly string[] };

const quickLabels: readonly string[] = t.quick.map((item) => item.label);

/**
 * Conversation et demande de rappel (ADR 0218). L'historique reste dans la page. Plein écran sur
 * téléphone, fenêtre en bas à droite sur grand écran ; questions de relance sous la dernière
 * réponse.
 */
export function ProAssistantPanel({
  onClose,
  initialView = "chat",
}: {
  onClose: () => void;
  /** « callback » : le formulaire « Être rappelé » s'ouvre directement (ADR 0265). */
  initialView?: "chat" | "callback";
}) {
  const [view, setView] = useState<"chat" | "callback">(initialView);
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState(false);
  const [stopped, setStopped] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, pending]);

  const asked = messages.filter((m) => m.role === "user").length;
  const limitReached = stopped || asked >= PRO_ASSISTANT_MAX_QUESTIONS;
  const askedLabels = new Set(messages.filter((m) => m.role === "user").map((m) => m.text));

  async function ask(text: string) {
    const clean = text.trim();
    if (!clean || pending || limitReached) return;
    const history = messages.map(({ role, text: content }) => ({ role, text: content }));
    setMessages((current) => [...current, { role: "user", text: clean }]);
    setQuestion("");
    setPending(true);
    const { data, error } = await createClient().functions.invoke<{
      status: string;
      answer?: string;
      suggestHuman?: boolean;
      suggestions?: string[];
    }>("pro-assistant", { method: "POST", body: { question: clean, history } });
    setPending(false);
    if (!error && data?.status === "ok" && data.answer) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          text: data.answer ?? "",
          suggestHuman: data.suggestHuman ?? false,
          suggestions: data.suggestions ?? [],
        },
      ]);
      return;
    }
    const limited = error instanceof FunctionsHttpError && error.context.status === 429;
    if (limited) setStopped(true);
    setMessages((current) => [
      ...current,
      { role: "assistant", text: limited ? t.limit : t.unavailable, suggestHuman: true },
    ]);
  }

  function quick(label: string) {
    const item = t.quick.find((q) => q.label === label);
    const answer = item ? faq[item.faq]?.a : undefined;
    if (!item || !answer || pending || limitReached) return;
    // Après une réponse immédiate : les autres questions fréquentes pas encore posées.
    const remaining = quickLabels.filter((l) => l !== label && !askedLabels.has(l));
    setMessages((current) => [
      ...current,
      { role: "user", text: label },
      { role: "assistant", text: answer, suggestions: remaining.slice(0, 3) },
    ]);
  }

  function pick(text: string) {
    if (quickLabels.includes(text)) quick(text);
    else void ask(text);
  }

  const last = messages[messages.length - 1];

  return (
    <AssistantDialog
      id="pro-assistant"
      title={t.title}
      subtitle={t.subtitle}
      closeLabel={t.close}
      onClose={onClose}
    >
      {view === "callback" ? (
        <CallbackForm onBack={() => setView("chat")} />
      ) : (
        <>
          <div
            ref={listRef}
            data-conversation={messages.length > 0 || undefined}
            className="flex flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-4"
          >
            <Bubble role="assistant" speaker={t.title} avatar>
              {t.greeting}
            </Bubble>
            {messages.length === 0 && <Chips items={quickLabels} onPick={pick} />}
            {messages.map((message, index) => (
              <div key={index} className="animate-menao-fade-up flex flex-col gap-2">
                <Bubble
                  role={message.role}
                  speaker={message.role === "user" ? t.you : t.title}
                  avatar
                >
                  {message.text}
                </Bubble>
                {message.suggestHuman && (
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" block={false} onClick={() => setView("callback")}>
                      {t.callback}
                    </Button>
                    <ButtonLink href="/contact" size="sm" variant="secondary">
                      {t.write}
                    </ButtonLink>
                  </div>
                )}
                {message === last &&
                  !pending &&
                  !limitReached &&
                  message.suggestions &&
                  message.suggestions.length > 0 && (
                    <Chips
                      label={t.suggestionsLabel}
                      items={message.suggestions.filter((s) => !askedLabels.has(s))}
                      onPick={pick}
                    />
                  )}
              </div>
            ))}
            {pending && <Typing label={t.thinking} avatar />}
          </div>

          <div className="flex flex-col gap-3 border-t border-border px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <VoiceCall />
            {!limitReached && (
              <Composer
                id="pro-assistant-question"
                value={question}
                onChange={setQuestion}
                onSubmit={() => void ask(question)}
                pending={pending}
                maxLength={PRO_ASSISTANT_QUESTION_MAX_LENGTH}
                placeholder={t.placeholder}
                label={t.inputLabel}
                sendLabel={t.send}
              />
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <ButtonLink href="/pro/inscription" size="sm">
                {t.signUp}
              </ButtonLink>
              <button
                type="button"
                onClick={() => setView("callback")}
                className={`rounded-sm font-medium text-primary-strong underline-offset-2 hover:underline ${focusRing}`}
              >
                {t.callback}
              </button>
              <TextLink href="/contact">{t.write}</TextLink>
            </div>
          </div>
        </>
      )}
    </AssistantDialog>
  );
}
