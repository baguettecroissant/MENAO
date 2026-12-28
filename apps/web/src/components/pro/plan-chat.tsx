"use client";

import {
  chatIdeas,
  firstPlanPage,
  frenchSpacing,
  planNameKey,
  type ExampleChat,
  type PlanTrace,
} from "@menao/core";
import { ArrowUp, Check, HelpCircle, Map as MapIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Drawer } from "@/components/drawer";
import { PlanChatAnswer } from "@/components/pro/plan-chat-answer";
import {
  PlanViewer,
  type PlanFileLink,
  type PlanOverlay,
  type PlanView,
} from "@/components/pro/plan-viewer";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { PlanChatMessage, PlanChatResult } from "@/lib/artisan/plan-chat";
import { reloadPlanChat } from "@/lib/artisan/plan-chat-actions";
import { askPlanChatInBrowser, type PlanChatStep } from "@/lib/artisan/plan-chat-client";

const c = fr.pro.tenders.plan.chat;
/** Relecture de la conversation pendant l'attente d'une réponse. */
const POLL_MS = 6000;
/** Dossier d'exemple : temps d'une étape, pour qu'elle se lise. */
const STEP_MS = 750;
/** Étapes montrées pendant l'attente : les dernières. */
const STEPS_SHOWN = 4;

/** Pièces citées par une réponse : métré, chiffrage, changements (« Chambre 1 (Étage) »). */
const roomsOf = (result: PlanChatResult | null | undefined) =>
  new Set(
    [
      ...(result?.lignes ?? []).map((l) => l.piece),
      ...(result?.chiffrage?.lignes ?? []).map((l) => l.piece),
      ...(result?.actions ?? []).map((a) =>
        a.type === "piece" ? a.libelle.replace(/ \([^)]*\)$/, "") : null,
      ),
    ].flatMap((name) => (name ? [planNameKey(name)] : [])),
  );

/** MENAO au travail : ce qu'il fait en ce moment, et ce qu'il vient de finir. */
function Working({ steps }: { steps: PlanChatStep[] }) {
  const said = steps.map((s) =>
    [c.doing[s.outil] ?? c.doing.calculer, s.sujet].filter(Boolean).join(" : "),
  );
  const all = [c.start, ...said.filter((s, i) => s !== said[i - 1])];
  const shown = all.slice(-STEPS_SHOWN);
  return (
    <div
      role="status"
      aria-label={c.working}
      className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4 text-sm shadow-card sm:p-5"
    >
      {shown.map((step, i) => {
        const current = i === shown.length - 1;
        return (
          <p
            key={all.length - shown.length + i}
            className={`flex items-center gap-2.5 motion-safe:animate-menao-fade-up ${current ? "font-semibold" : "text-muted-foreground"}`}
          >
            {current ? (
              <span className="flex size-4 shrink-0 items-center justify-center">
                <span className="size-2 rounded-full bg-primary motion-safe:animate-menao-pulse" />
              </span>
            ) : (
              <Check aria-hidden="true" strokeWidth={3} className="size-4 shrink-0 text-success" />
            )}
            <span className="line-clamp-2">{step}</span>
          </p>
        );
      })}
    </div>
  );
}

const Question = ({ text }: { text: string }) => (
  <p className="max-w-[85%] self-end rounded-[1.25rem] rounded-br-md bg-ink px-4 py-2.5 text-[0.9688rem] text-surface">
    {text}
  </p>
);

/**
 * « Demander à MENAO » (F-160, F-388, ADR 0557) : l'artisan demande, MENAO fait. La conversation
 * porte tout (chiffrage, métré, changements à appliquer) ; le plan est à côté, avec les pièces dont
 * on parle, ou à un toucher sur téléphone et tablette.
 */
export function PlanChat({
  tenderId,
  initialMessages,
  quota: initialQuota,
  files,
  traces,
  lots,
  fromPlans,
  trades,
  script,
}: {
  tenderId: string;
  initialMessages: PlanChatMessage[];
  quota: { used: number; limit: number };
  files: PlanFileLink[];
  traces: PlanTrace[];
  /** Lots où ajouter un ouvrage. */
  lots: { key: string; label: string }[];
  /** DPGF calculé des plans, et non reçu de l'architecte. */
  fromPlans: boolean;
  /** Métiers du dossier : les premières questions proposées parlent d'eux. */
  trades: string[];
  /** Dossier d'exemple (ADR 0588) : questions prêtes et réponses calculées, sans appel à l'IA. */
  script?: ExampleChat;
}) {
  const [messages, setMessages] = useState(initialMessages);
  const [quota, setQuota] = useState(initialQuota);
  const [draft, setDraft] = useState("");
  const [asking, setAsking] = useState<string | null>(null);
  const [steps, setSteps] = useState<PlanChatStep[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [view, setView] = useState<PlanView>(() => {
    const [traced] = traces;
    if (traced) return { file: traced.file - 1, page: traced.page ?? 1 };
    const named = files.flatMap((f, i) =>
      (f.pages ?? []).map((p) => ({ index: i * 1000 + p.page, name: p.name ?? "" })),
    );
    const first = firstPlanPage(named) ?? 1;
    return { file: Math.floor(first / 1000), page: first % 1000 };
  });
  /** Réponse et pièce que l'artisan regarde ; à défaut, la dernière réponse. */
  const [looked, setLooked] = useState<{ id: string; room: string } | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const thread = useRef<HTMLDivElement>(null);
  // Numéro de la question en cours, et de la dernière réponse lue en base pendant l'attente.
  const turn = useRef(0);
  const answered = useRef(0);
  const full = quota.used >= quota.limit;
  const busy = asking !== null;
  const hasPlans = files.length > 0;

  // La dernière question en haut de l'écran : la réponse se lit depuis son début. La conversation
  // défile dans son cadre sur ordinateur, avec la page ailleurs.
  const follow = useCallback((smooth: boolean) => {
    const box = thread.current;
    const last = [...(box?.querySelectorAll<HTMLElement>("[data-question]") ?? [])].at(-1);
    if (!box || !last) return;
    const behavior = smooth ? "smooth" : "instant";
    if (box.scrollHeight > box.clientHeight + 1) {
      box.scrollTo({ top: last.offsetTop - box.offsetTop - 16, behavior });
    } else {
      window.scrollTo({ top: last.getBoundingClientRect().top + window.scrollY - 88, behavior });
    }
  }, []);
  const first = useRef(true);
  useEffect(() => {
    follow(!first.current);
    first.current = false;
  }, [messages.length, asking, follow]);

  // Pendant l'attente, la conversation enregistrée est relue : la réponse s'affiche dès qu'elle est
  // en base, même si l'appel tarde ou se coupe (F-263, point 122).
  useEffect(() => {
    if (!asking || script) return;
    const known = new Set(messages.map((m) => m.id));
    let stopped = false;
    const timer = setInterval(() => {
      void reloadPlanChat(tenderId).then((chat) => {
        if (stopped || !chat) return;
        const answer = chat.messages.at(-1);
        if (answer?.role !== "menao" || known.has(answer.id)) return;
        stopped = true;
        clearInterval(timer);
        answered.current = turn.current;
        setAsking(null);
        setError(null);
        setLooked(null);
        setMessages(chat.messages);
        setQuota(chat.quota);
      });
    }, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
    // La conversation de départ est celle du moment de la question.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asking, tenderId]);

  /** Réponse du dossier d'exemple : les étapes défilent, puis la réponse s'affiche. */
  async function play(text: string, mine: number) {
    const reply = script?.replies[text];
    if (!reply) return;
    for (const step of reply.steps) {
      setSteps((list) => [...list, step]);
      await new Promise((resolve) => setTimeout(resolve, STEP_MS));
      if (turn.current !== mine) return;
    }
    const createdAt = new Date().toISOString();
    setAsking(null);
    setLooked(null);
    setMessages((list) => [
      ...list,
      { id: `${mine}-q`, role: "artisan", content: text, result: null, createdAt },
      { id: `${mine}`, role: "menao", content: reply.answer, result: reply.result, createdAt },
    ]);
  }

  function ask(question: string) {
    const text = question.trim();
    if (!text || busy || full) return;
    setError(null);
    setSteps([]);
    setAsking(text);
    setDraft("");
    const mine = ++turn.current;
    if (script) {
      void play(text, mine);
      return;
    }
    startTransition(async () => {
      const reply = await askPlanChatInBrowser(
        tenderId,
        text,
        hasPlans ? { fichier: view.file + 1, page: view.page } : null,
        (step) => {
          if (turn.current === mine) setSteps((list) => [...list, step]);
        },
      );
      // Réponse déjà affichée depuis la base, ou question plus récente : l'appel revenu tard ne
      // change plus rien.
      if (answered.current === mine || turn.current !== mine) return;
      setAsking(null);
      if (reply.status !== "ok") {
        const message = c.errors[reply.status] ?? c.errors.error;
        setError(typeof message === "function" ? message(quota.limit) : (message ?? null));
        if (reply.status === "quota") setQuota((q) => ({ ...q, used: q.limit }));
        if (reply.status !== "quota") setDraft(text);
        return;
      }
      const createdAt = new Date().toISOString();
      const { messageId, answer, result } = reply;
      setLooked(null);
      setMessages((list) => [
        ...list,
        { id: `${messageId}-q`, role: "artisan", content: text, result: null, createdAt },
        { id: messageId, role: "menao", content: answer, result, createdAt },
      ]);
      setQuota({ used: reply.used, limit: reply.limit });
    });
  }

  const markApplied = (id: string, actions: number[]) =>
    setMessages((list) =>
      list.map((m) =>
        m.id === id && m.result
          ? {
              ...m,
              result: {
                ...m.result,
                actions_faites: [...(m.result.actions_faites ?? []), ...actions],
              },
            }
          : m,
      ),
    );

  // Où se trouve chaque pièce : fichier et page de son contour.
  const places = useMemo(
    () =>
      new Map(
        traces.flatMap((trace) =>
          trace.rooms.map((r) => [
            planNameKey(r.name),
            { file: trace.file - 1, page: trace.page ?? 1 },
          ]),
        ),
      ),
    [traces],
  );
  const roomOn = (id: string) => (name: string | null) => {
    const key = name ? planNameKey(name) : "";
    const place = places.get(key);
    if (!place) return {};
    return {
      active: looked?.id === id && looked.room === key,
      onShow: () => {
        setLooked({ id, room: key });
        setView(place);
        // Sous 1 280 px, le plan n'est pas à côté : il s'ouvre par-dessus.
        if (!window.matchMedia("(min-width: 80rem)").matches) setPlanOpen(true);
      },
    };
  };

  const lastAnswer = [...messages].reverse().find((m) => m.role === "menao") ?? null;
  const rooms = roomsOf(messages.find((m) => m.id === looked?.id)?.result ?? lastAnswer?.result);
  const shownPage = files[view.file]?.kind === "pdf" ? view.page : 1;
  const trace = traces.find((x) => x.file === view.file + 1 && (x.page ?? 1) === shownPage);
  const overlay: PlanOverlay | null =
    trace && rooms.size > 0
      ? {
          width: trace.width,
          height: trace.height,
          anchors: [],
          shapes: trace.rooms
            .filter((r) => rooms.has(planNameKey(r.name)))
            .map((r, i) => ({
              key: `${i}-${r.name}`,
              points: r.contour,
              tone: "measured" as const,
              selected: looked?.room === planNameKey(r.name),
            })),
        }
      : null;
  const viewer = (
    <PlanViewer files={files} view={view} onView={setView} hint={c.planHint} overlay={overlay} />
  );

  const examples =
    script?.ideas ??
    chatIdeas(
      c.examples[fromPlans ? "plans" : hasPlans ? "both" : "dpgf"],
      trades,
      c.tradeExamples,
    );
  // Exemple : les questions pas encore posées ; sinon, celles que MENAO propose à la suite.
  const left =
    messages.length > 0 &&
    script?.ideas.map(([, idea]) => idea).filter((x) => !messages.some((m) => m.content === x));
  const suites =
    busy || lastAnswer?.result?.question ? [] : left || (lastAnswer?.result?.suites ?? []);

  return (
    <div
      className={`xl:grid xl:h-[calc(100dvh-8.75rem)] xl:min-h-[34rem] xl:gap-5 ${hasPlans ? "xl:grid-cols-[minmax(0,1fr)_minmax(26rem,42%)] 3xl:grid-cols-[minmax(0,58rem)_minmax(0,1fr)]" : ""}`}
    >
      <section
        aria-label={c.conversation}
        className="flex min-h-[calc(100dvh-9.875rem)] sm:min-h-[calc(100dvh-11rem)] min-w-0 flex-col xl:min-h-0 xl:overflow-clip xl:rounded-card xl:border xl:border-border"
      >
        <div
          ref={thread}
          className="flex flex-1 flex-col gap-4 pb-5 xl:overflow-y-auto xl:p-5 [&>*]:shrink-0"
        >
          {messages.length === 0 && !asking && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <h2 className="text-xl font-semibold">{c.introTitle}</h2>
                <p className="max-w-xl text-[0.9688rem] text-label">{c.intro}</p>
              </div>
              <ul className="grid gap-2.5 sm:grid-cols-2">
                {examples.map(([verb, example]) => (
                  <li key={example}>
                    <button
                      type="button"
                      aria-label={example}
                      disabled={full}
                      onClick={() => ask(example)}
                      className="flex h-full w-full flex-col gap-1 rounded-card border border-border bg-surface px-4 py-3.5 text-left shadow-card transition-colors hover:border-primary/50 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-50"
                    >
                      <span className="text-sm font-semibold text-primary-strong">{verb}</span>
                      <span className="text-[0.9375rem]">{frenchSpacing(example)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {messages.map((m) => {
            if (m.role === "artisan") {
              return (
                <div key={m.id} data-question className="flex flex-col">
                  <Question text={m.content} />
                </div>
              );
            }
            const question = m.result?.question;
            return question ? (
              <div
                key={m.id}
                className="flex flex-col gap-3 rounded-card border-2 border-primary bg-surface p-4 sm:p-5"
              >
                <b className="flex items-center gap-2 text-sm text-primary-strong">
                  <HelpCircle aria-hidden="true" className="size-4" />
                  {c.precision}
                </b>
                <p className="text-[0.9688rem]">{m.content}</p>
                {m.id === lastAnswer?.id && (
                  <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                    {question.choix.map((choice) => (
                      <Button
                        key={choice}
                        type="button"
                        variant="secondary"
                        block={false}
                        disabled={busy || full}
                        onClick={() => ask(choice)}
                      >
                        {frenchSpacing(choice)}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <PlanChatAnswer
                key={m.id}
                tenderId={tenderId}
                messageId={m.id}
                content={m.content}
                result={m.result}
                lots={lots}
                fromPlans={fromPlans}
                room={roomOn(m.id)}
                onApplied={(actions) => markApplied(m.id, actions)}
              />
            );
          })}
          {asking && (
            <div data-question className="flex flex-col gap-4">
              <Question text={asking} />
              <Working steps={steps} />
            </div>
          )}
          {suites.length > 0 && !full && (
            <div className="flex flex-wrap gap-2">
              {suites.map((suite) => (
                <button
                  key={suite}
                  type="button"
                  onClick={() => ask(suite)}
                  className="min-h-10 rounded-[1.25rem] border border-border bg-surface px-4 py-2 text-left text-sm font-semibold hover:border-primary/50 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                >
                  {frenchSpacing(suite)}
                </button>
              ))}
            </div>
          )}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(draft);
          }}
          data-dock=""
          className="sticky bottom-0 z-20 -mx-4 flex flex-col gap-2 border-t border-border bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-6 sm:px-6 xl:static xl:mx-0 xl:bg-surface xl:px-5 xl:backdrop-blur-none"
        >
          {error && <Alert tone="error">{error}</Alert>}
          {!script && (
            <div className="flex items-end gap-2 rounded-[1.5rem] border border-border bg-input p-1.5 pl-4 focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/20">
              <textarea
                aria-label={c.placeholder}
                placeholder={c.placeholder}
                value={draft}
                maxLength={2000}
                rows={1}
                disabled={full}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    ask(draft);
                  }
                }}
                className="field-sizing-content max-h-40 min-h-10 flex-1 resize-none bg-transparent py-2 text-base outline-none"
              />
              <Button
                type="submit"
                block={false}
                aria-label={c.send}
                disabled={busy || full || draft.trim().length < 2}
                className="!size-10 !min-h-10 shrink-0 !rounded-full !p-0"
              >
                <ArrowUp aria-hidden="true" className="size-5" />
              </Button>
            </div>
          )}
          <div className="flex min-h-6 items-center justify-between gap-3 text-xs text-muted-foreground">
            <span className={script ? "text-sm" : undefined}>
              {script
                ? fr.pro.tenders.example.chat
                : full
                  ? c.quotaFull(quota.limit)
                  : c.quota(quota.used, quota.limit)}
            </span>
            {hasPlans && (
              <button
                type="button"
                onClick={() => setPlanOpen(true)}
                className="inline-flex min-h-8 shrink-0 items-center gap-1.5 text-sm font-semibold whitespace-nowrap text-primary-strong xl:hidden"
              >
                <MapIcon aria-hidden="true" className="size-4" />
                {c.plan}
              </button>
            )}
          </div>
        </form>
      </section>
      {hasPlans && (
        <div className="hidden min-h-0 overflow-y-auto [--plan-h:max(26rem,calc(100dvh-16.25rem))] xl:block">
          {viewer}
        </div>
      )}
      <Drawer
        open={planOpen}
        onClose={() => setPlanOpen(false)}
        title={fr.pro.tenders.plan.viewerLabel}
        backLabel={c.planClose}
      >
        {planOpen && viewer}
      </Drawer>
    </div>
  );
}
