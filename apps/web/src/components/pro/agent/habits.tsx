"use client";

import {
  agentInstant,
  type AgentHabit,
  HABIT_EXAMPLES,
  type HabitDraft,
  HABIT_TEXT_MAX,
  habitLastSaid,
  type HabitModel,
  habitModelsFor,
  type HabitPage,
  habitRhythmSaid,
  HABITS_MAX,
} from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Repeat } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Switch } from "@/components/pro/toggle";
import { DictationButton, type DictationState } from "@/components/project/dictation-button";
import { Button, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  HABITS_KEY,
  loadHabits,
  removeHabit,
  saveHabit,
  setHabit,
  understandHabit,
} from "@/lib/artisan/calls-client";
import { frenchSpacing } from "@/lib/site/typography";
import { MessageField } from "./board-parts";
import { useNow } from "./use-board";
import "./habits.css";

const t = fr.pro.agent.habits;

const useHabits = () =>
  useQuery({ queryKey: HABITS_KEY, queryFn: loadHabits, staleTime: 30_000, refetchOnMount: true });

/** « Ses habitudes · 3 en route », dans ses réglages ; rien tant que la base ne les connaît pas. */
export function HabitsCard({ onOpen }: { onOpen: () => void }) {
  const { data } = useHabits();
  if (!data) return null;
  return (
    <button type="button" onClick={onOpen} className={`ha-c ${focusRing}`}>
      <i aria-hidden="true">
        <Repeat />
      </i>
      <span>
        <strong>{t.title}</strong>
        <small>{t.running(data.habitudes.filter((h) => h.actif).length)}</small>
      </span>
      <ChevronRight aria-hidden="true" />
    </button>
  );
}

/** Une habitude confiée : son rythme, ce qu'elle a donné, et de quoi l'arrêter ou la changer. */
function Row({
  habit,
  fresh,
  now,
  open,
  onOpen,
  onToggle,
  onChange,
  onRemove,
}: {
  habit: AgentHabit;
  fresh: boolean;
  now: Date;
  open: boolean;
  onOpen: () => void;
  onToggle: (on: boolean) => void;
  onChange: () => void;
  onRemove: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const last = habitLastSaid(habit, now);
  return (
    <li className={fresh ? "ha-neuf" : undefined}>
      <div className="ha-r">
        <button
          type="button"
          onClick={onOpen}
          aria-expanded={open}
          aria-label={t.edit(habit.titre)}
          className={focusRing}
        >
          <strong>{frenchSpacing(habit.titre)}</strong>
          <small>{frenchSpacing(habitRhythmSaid(habit.rythme, habit.heure))}</small>
          {last && <small className="d">{frenchSpacing(last)}</small>}
        </button>
        <label>
          <span className="sr-only">{habit.titre}</span>
          <Switch checked={habit.actif} onChange={onToggle} />
        </label>
      </div>
      {open && (
        <div className="ha-plus">
          <p>{frenchSpacing(`« ${habit.consigne} »`)}</p>
          {habit.actif && habit.prochaine && (
            <p className="text-muted-foreground">
              {frenchSpacing(t.nextTime(agentInstant(habit.prochaine)))}
            </p>
          )}
          {asking ? (
            <>
              <p className="font-semibold">{frenchSpacing(t.removeSure)}</p>
              <Button type="button" variant="danger" size="sm" block={false} onClick={onRemove}>
                {t.remove}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                block={false}
                onClick={() => setAsking(false)}
              >
                {t.keep}
              </Button>
            </>
          ) : (
            <>
              <Button type="button" variant="secondary" size="sm" block={false} onClick={onChange}>
                {t.change}
              </Button>
              <Button
                type="button"
                variant="danger-text"
                size="sm"
                block={false}
                onClick={() => setAsking(true)}
              >
                {t.remove}
              </Button>
            </>
          )}
        </div>
      )}
    </li>
  );
}

/** Prête à lancer : un toucher, et elle passe dans « En route ». */
function Model({ model, onStart }: { model: HabitModel; onStart: () => Promise<void> }) {
  const [on, setOn] = useState(false);
  return (
    <li>
      <label className="ha-r cursor-pointer">
        <span>
          <strong>{frenchSpacing(model.titre)}</strong>
          <small>{frenchSpacing(model.quand)}</small>
        </span>
        <Switch
          checked={on}
          onChange={async () => {
            if (on) return;
            setOn(true);
            await onStart();
            setOn(false);
          }}
        />
      </label>
    </li>
  );
}

/** « Dites-le comme à une collègue », puis « J'ai compris » : rien ne s'enregistre sans son accord. */
function Form({
  habit,
  onDone,
}: {
  /** À changer ; absente : une nouvelle. */
  habit?: AgentHabit;
  /** `saved` : enregistrée. */
  onDone: (saved: boolean) => void;
}) {
  const [text, setText] = useState(
    habit ? `${habitRhythmSaid(habit.rythme, habit.heure)}, ${habit.consigne}` : "",
  );
  const [mic, setMic] = useState<DictationState>("idle");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<HabitDraft | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) field.current?.focus({ preventScroll: true });
    box.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const understand = async (said: string) => {
    if (busy) return;
    if (!said.trim()) return field.current?.focus();
    setText(said);
    setBusy(true);
    setError(null);
    const got = await understandHabit(said.trim());
    setBusy(false);
    if (!got) setError(t.unclear);
    else if ("question" in got) setError(got.question);
    else setDraft(got);
  };
  const save = async () => {
    if (!draft) return;
    setBusy(true);
    const refused = await saveHabit(habit?.id ?? null, draft);
    setBusy(false);
    if (refused) setError(refused);
    else onDone(true);
  };
  const alert = error && (
    <p role="alert" className="text-[0.9375rem] font-medium text-danger">
      {frenchSpacing(error)}
    </p>
  );
  if (draft)
    return (
      <section ref={box} aria-label={t.understood} className="ha-n">
        <strong>{t.understood}</strong>
        <dl className="ha-s">
          <dt>{t.when}</dt>
          <dd>{frenchSpacing(habitRhythmSaid(draft.rythme, draft.heure))}</dd>
          <dt>{t.what}</dt>
          <dd>{frenchSpacing(draft.consigne)}</dd>
          <dt>{t.then}</dt>
          <dd>{t.thenText}</dd>
        </dl>
        {alert}
        <div className="flex gap-2">
          <div className="min-w-0 flex-1 [&>button]:w-full">
            <Button type="button" disabled={busy} onClick={() => void save()}>
              {t.yes}
            </Button>
          </div>
          <Button
            type="button"
            variant="secondary"
            block={false}
            disabled={busy}
            onClick={() => {
              setDraft(null);
              setError(null);
              requestAnimationFrame(() => field.current?.focus());
            }}
          >
            {t.fix}
          </Button>
        </div>
      </section>
    );
  return (
    <section ref={box} className="ha-n">
      <strong>{t.say}</strong>
      <div className="ha-z">
        <MessageField
          ref={field}
          aria-label={t.label}
          placeholder={t.placeholder}
          value={text}
          maxLength={HABIT_TEXT_MAX}
          readOnly={busy || mic !== "idle"}
          enterKeyHint="go"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            void understand(text);
          }}
        />
        <span>
          <DictationButton
            look="field"
            labels={fr.pro.agent.dictation}
            onError={setError}
            onStateChange={setMic}
            onText={(said) => void understand(said)}
          />
        </span>
      </div>
      {alert}
      {text.trim() || busy ? (
        <div className="flex gap-2">
          <div className="min-w-0 flex-1 [&>button]:w-full">
            <Button
              type="button"
              disabled={busy || mic !== "idle"}
              onClick={() => void understand(text)}
            >
              {busy ? t.thinking : t.next}
            </Button>
          </div>
          <Button
            type="button"
            variant="ghost"
            block={false}
            disabled={busy}
            onClick={() => onDone(false)}
          >
            {t.cancel}
          </Button>
        </div>
      ) : (
        <div className="ha-e">
          {HABIT_EXAMPLES.map((phrase) => (
            <button
              key={phrase}
              type="button"
              onClick={() => void understand(phrase)}
              className={focusRing}
            >
              {frenchSpacing(phrase)}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * « Ses habitudes » (F-510, ADR 0669) : ce qu'elle fait à heure fixe, ce qu'elle a trouvé la dernière
 * fois, et celles prêtes à lancer. Une nouvelle se dit en une phrase.
 */
export function Habits({ onNone }: { onNone: () => void }) {
  const now = useNow();
  const client = useQueryClient();
  const { data, isPending } = useHabits();
  const none = data === null;
  // Un ouvrier n'en confie pas : un lien direct le mène à ses réglages.
  useEffect(() => {
    if (none) onNone();
  }, [none, onNone]);
  const [form, setForm] = useState<"nouvelle" | AgentHabit | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Arrivée dans « En route » depuis l'ouverture : elle se remarque.
  const [known, setKnown] = useState<ReadonlySet<string> | null>(null);
  if (data && !known) setKnown(new Set(data.habitudes.map((h) => h.id)));
  const reread = () => client.invalidateQueries({ queryKey: HABITS_KEY });
  /** Montre le changement tout de suite ; un refus remet la liste de la base. */
  const change = async (work: Promise<string | null>, next?: (page: HabitPage) => HabitPage) => {
    if (next)
      client.setQueryData<HabitPage | null>(HABITS_KEY, (page) => (page ? next(page) : page));
    setError(await work);
    await reread();
  };
  if (!data)
    return (
      <div className="ha-page">
        <p role="status" className="text-sm text-muted-foreground">
          {isPending ? t.loading : fr.pro.agent.board.failed}
        </p>
      </div>
    );
  const { habitudes } = data;
  const models = habitModelsFor(data);
  const full = habitudes.length >= HABITS_MAX;
  const done = async (saved: boolean) => {
    if (saved) await reread();
    setForm(null);
    setOpen(null);
  };
  return (
    <div className="ha-page">
      {form === "nouvelle" ? (
        <Form onDone={(saved) => void done(saved)} />
      ) : (
        <Button
          type="button"
          size="lg"
          disabled={full}
          onClick={() => {
            setForm("nouvelle");
            setError(null);
          }}
        >
          <Repeat aria-hidden="true" className="size-5" />
          {t.new}
        </Button>
      )}
      {(error ?? full) && (
        <p role="alert" className="-mt-3 text-[0.9375rem] font-medium text-danger">
          {frenchSpacing(error ?? t.full(HABITS_MAX))}
        </p>
      )}
      <section className="ha">
        <h3>{t.on}</h3>
        {habitudes.length === 0 ? (
          <p className="text-[0.9375rem] text-muted-foreground">{frenchSpacing(t.none)}</p>
        ) : (
          <ul className="ha-l">
            {habitudes.map((habit) =>
              typeof form === "object" && form?.id === habit.id ? (
                <li key={habit.id} className="p-0!">
                  <Form habit={habit} onDone={(saved) => void done(saved)} />
                </li>
              ) : (
                <Row
                  key={habit.id}
                  habit={habit}
                  fresh={!!known && !known.has(habit.id)}
                  now={now}
                  open={open === habit.id}
                  onOpen={() => setOpen((id) => (id === habit.id ? null : habit.id))}
                  onToggle={(on) =>
                    void change(setHabit(habit.id, on), (page) => ({
                      ...page,
                      habitudes: page.habitudes.map((h) =>
                        h.id === habit.id ? { ...h, actif: on } : h,
                      ),
                    }))
                  }
                  onChange={() => setForm(habit)}
                  onRemove={() =>
                    void change(removeHabit(habit.id), (page) => ({
                      ...page,
                      habitudes: page.habitudes.filter((h) => h.id !== habit.id),
                    }))
                  }
                />
              ),
            )}
          </ul>
        )}
      </section>
      {models.length > 0 && !full && (
        <section className="ha">
          <h3>{t.ready}</h3>
          <ul className="ha-l">
            {models.map((model) => (
              <Model
                key={model.modele}
                model={model}
                onStart={() => change(saveHabit(null, model, model.modele))}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
