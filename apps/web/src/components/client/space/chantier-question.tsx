"use client";

import {
  CHANTIER_QUESTION_MAX,
  CHANTIER_QUESTION_MIN,
  chantierSuggestions,
  frenchSpacing,
  type ChantierQuestion as Exchange,
  type ChantierStatus,
  type ClientAssistant,
} from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUp, CircleCheck } from "lucide-react";
import type { Route } from "next";
import { useState } from "react";
import femme from "@/components/objects/assets/manon.webp";
import homme from "@/components/objects/assets/manon-homme.webp";
import { sheetCard } from "@/components/pro/sheet";
import { Button, focusRing, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  askChantierQuestion,
  chantierAssistantKey,
  fetchChantierAssistant,
  forwardChantierQuestion,
} from "@/lib/chantier/questions";
import { createClient } from "@/lib/supabase/client";

const t = fr.chantierQuestion;
/** Une même question, écrite avec ou sans espace insécable. */
const plain = (text: string) => text.replace(/\s/g, " ");
/**
 * « Une question sur vos travaux ? » (F-488, ADR 0649) : l'assistante de l'artisan répond avec ce
 * que le client voit déjà ; sinon la question part à l'artisan, d'un toucher. Absente tant que
 * l'artisan ne l'a pas allumée.
 */
export function ChantierQuestion({
  chantierId,
  status,
  artisan,
}: {
  chantierId: string;
  status: ChantierStatus;
  artisan: string;
}) {
  const [supabase] = useState(createClient);
  const queryClient = useQueryClient();
  const queryKey = chantierAssistantKey(chantierId);
  const { data } = useQuery({
    queryKey,
    queryFn: () => fetchChantierAssistant(supabase, chantierId),
  });
  const [opened] = useState(() => new Date().toISOString());
  const [text, setText] = useState("");
  const [asked, setAsked] = useState<string | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!data) return null;
  const { who, company, questions } = data;

  const update = (change: (before: Exchange[]) => Exchange[]) =>
    queryClient.setQueryData<ClientAssistant | null>(
      queryKey,
      (now) => now && { ...now, questions: change(now.questions) },
    );
  const ask = async (question: string) => {
    if (asked !== null || question.length < CHANTIER_QUESTION_MIN) return;
    setAsked(question);
    setError(null);
    setText("");
    const result = await askChantierQuestion(supabase, chantierId, question);
    setAsked(null);
    if ("exchange" in result) return update((before) => [...before, result.exchange]);
    // Rien ne se perd : la question revient dans le champ.
    setText(question);
    setError(result.refused === "limite" ? t.limit(artisan) : t.failed);
  };
  const forward = async (id: string) => {
    setSending(id);
    setError(null);
    const sent = await forwardChantierQuestion(supabase, id);
    setSending(null);
    if (!sent) return setError(t.failed);
    update((before) => before.map((q) => (q.id === id ? { ...q, forwarded: true } : q)));
  };
  // La carte reste courte : cette visite, et le dernier échange d'avant.
  const past = questions.filter((q) => q.at < opened).slice(-1);
  const shown = [...past, ...questions.filter((q) => q.at >= opened)];
  const already = new Set(shown.map((q) => plain(q.question)));
  const ideas = chantierSuggestions(status)
    .map((key) => t.suggestions[key])
    .filter((idea) => !already.has(plain(idea)) && idea !== asked);

  return (
    <section aria-labelledby="question-title" className={sheetCard}>
      {/* Une colonne de lecture, même sur un écran de 27 pouces. */}
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
        <div className="flex items-center gap-3.5">
          <span aria-hidden="true" className="so size-13 shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4) */}
            <img src={(who.voice.gender === "m" ? homme : femme).src} alt="" />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 id="question-title" className="text-lg leading-tight">
              {frenchSpacing(t.title)}
            </h2>
            <p className="text-sm text-label">{t.intro(who.name, who.assistant, company)}</p>
          </div>
        </div>
        <ul aria-live="polite" className="flex flex-col gap-4 empty:hidden">
          {shown.map((q) => (
            <li key={q.id} className="flex flex-col gap-2">
              <Asked text={q.question} />
              <div className="flex max-w-[92%] flex-col items-start gap-2.5 self-start rounded-2xl rounded-bl-md bg-background px-4 py-3">
                <p className="text-[0.9375rem] leading-relaxed text-pretty whitespace-pre-line">
                  {frenchSpacing(q.answer ?? t.unknown(artisan))}
                </p>
                {q.answer === null &&
                  (q.forwarded ? (
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <CircleCheck aria-hidden="true" className="size-4.5 text-success" />
                      <span className="font-semibold text-success">{t.forwarded(artisan)}</span>
                      <TextLink href={`/mon-espace/messages/${chantierId}` as Route}>
                        {t.conversation}
                      </TextLink>
                    </p>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      block={false}
                      disabled={sending !== null}
                      onClick={() => void forward(q.id)}
                    >
                      {t.forward(artisan)}
                    </Button>
                  ))}
              </div>
            </li>
          ))}
          {asked !== null && (
            <li className="flex flex-col gap-2">
              <Asked text={asked} />
              <p className="self-start rounded-2xl rounded-bl-md bg-background px-4 py-3 text-[0.9375rem] text-muted-foreground motion-safe:animate-pulse">
                {t.working}
              </p>
            </li>
          )}
        </ul>
        {error && (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        )}
        {ideas.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {ideas.map((idea) => (
              <li key={idea}>
                <button
                  type="button"
                  disabled={asked !== null}
                  onClick={() => void ask(idea)}
                  className={`min-h-11 rounded-pill border border-border-strong bg-surface px-4 py-2 text-left text-sm font-semibold hover:border-primary hover:text-primary-strong disabled:opacity-60 ${focusRing}`}
                >
                  {frenchSpacing(idea)}
                </button>
              </li>
            ))}
          </ul>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void ask(text.trim());
          }}
          className="flex items-center gap-2 rounded-pill border border-border-strong bg-surface py-1.5 pr-1.5 pl-5 focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/20"
        >
          <input
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={CHANTIER_QUESTION_MAX}
            aria-label={t.label}
            placeholder={t.placeholder}
            enterKeyHint="send"
            autoComplete="off"
            className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-subtle-foreground"
          />
          <button
            type="submit"
            aria-label={t.send}
            disabled={asked !== null || text.trim().length < CHANTIER_QUESTION_MIN}
            className={`grid size-11 shrink-0 place-items-center rounded-full bg-primary text-white transition-colors hover:bg-primary-strong disabled:bg-border disabled:text-muted-foreground ${focusRing}`}
          >
            <ArrowUp aria-hidden="true" className="size-5" />
          </button>
        </form>
        <p className="text-sm text-muted-foreground">{t.automatic}</p>
      </div>
    </section>
  );
}

function Asked({ text }: { text: string }) {
  return (
    <p className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-primary-soft px-4 py-2.5 text-[0.9375rem] leading-relaxed text-pretty">
      {frenchSpacing(text)}
    </p>
  );
}
