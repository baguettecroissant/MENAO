"use client";

import {
  SECRETARY_GREETING_MAX,
  SECRETARY_INSTRUCTIONS_MAX,
  SECRETARY_SPOKEN_NAME_MAX,
  SECRETARY_VOICES,
  defaultSecretaryGreeting,
  hoursPhrase,
  parisToday,
  phoneToE164,
  secretaryGreeting,
  secretaryGreetingNoted,
  secretaryVoice,
  secretaryWords,
  toggleInstruction,
  type HoursRange,
  type SecretaryVoiceKey,
} from "@menao/core";
import {
  CalendarDays,
  Check,
  MessageCircle,
  NotebookPen,
  Pause,
  PhoneCall,
  Play,
  Plus,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Fold, FoldGroup } from "@/components/pro/fold";
import { VoiceAvatar } from "@/components/pro/secretary-voice-avatar";
import { Field, Hint, focusRing, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  saveSecretary,
  saveSecretaryNotice,
  type SecretaryValues,
} from "@/lib/artisan/secretary-actions";
import type { SecretaryExtras } from "@/lib/artisan/secretary-people";
import { SECRETARY_KEY } from "@/lib/artisan/menu-queries";
import { firstOfMonth, formatPhone } from "@/lib/format";
import { useRefreshed } from "@/lib/query/use-refreshed";
import { reachServer } from "@/lib/reach-server";

const t = fr.pro.onboarding.plans.secretary;
const tl = t.quick;
const area = `${inputClasses} min-h-24 rounded-[0.875rem] py-3 leading-[1.45]`;
const textButton =
  "rounded-md text-sm font-semibold text-primary-strong hover:underline focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const dayLabel = (day: string) =>
  firstOfMonth(
    new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" }).format(
      new Date(`${day}T00:00:00Z`),
    ),
  );

/** Portable des urgences : vide (la ligne branchée) ou un vrai numéro. */
const validPhone = (phone: string) => phone.trim() === "" || phoneToE164(phone) !== null;

/**
 * Enregistrement automatique : un seul envoi à la fois, le dernier état l'emporte. Un échec se dit
 * et se rejoue, rien n'est perdu.
 */
function useAutosave<T>(save: (values: T) => Promise<{ error?: string }>) {
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const waiting = useRef<T | null>(null);
  const failed = useRef<T | null>(null);
  const running = useRef(false);

  async function run() {
    if (running.current) return;
    running.current = true;
    setStatus("saving");
    while (waiting.current !== null) {
      const values = waiting.current;
      waiting.current = null;
      const result = await reachServer(save(values));
      if (result.error && waiting.current === null) {
        failed.current = values;
        running.current = false;
        setError(result.error);
        setStatus("error");
        return;
      }
    }
    running.current = false;
    setError(null);
    setStatus("saved");
  }

  return {
    status,
    error,
    push(values: T) {
      waiting.current = values;
      void run();
    },
    retry() {
      waiting.current ??= failed.current;
      void run();
    },
  };
}

/**
 * Réglages de la secrétaire (F-424, ADR 0592) : sa voix, sa première phrase, vos rendez-vous, ce
 * qu'elle peut faire pendant l'appel, puis ce qu'elle doit savoir. Une ligne chacun, avec ce qui
 * est réglé, à ouvrir pour changer (F-454, ADR 0616). Chaque interrupteur est enregistré tout de suite,
 * un texte quand on quitte son champ : plus de bouton « Enregistrer » à chercher en bas.
 */
export function SecretarySettings({
  settings,
  extras,
  company,
  hours,
  trades,
  forwardLine,
  base,
}: {
  settings: SecretaryValues;
  extras: SecretaryExtras;
  company: string;
  hours: HoursRange[];
  /** Métiers de l'artisan, pour les consignes à cocher. */
  trades: string[];
  /** Ligne branchée, portable des urgences par défaut. */
  forwardLine: string | null;
  base: string;
}) {
  const [values, setValues] = useState(settings);
  const [spoken, setSpoken] = useState(Boolean(settings.spokenName));
  const [phoneError, setPhoneError] = useState(false);
  const [today] = useState(parisToday);
  const refreshed = useRefreshed(SECRETARY_KEY);
  const { status, error, push, retry } = useAutosave(async (next: SecretaryValues) => {
    const result = await saveSecretary(next, company);
    if (!result.error) void refreshed("later");
    return result;
  });
  const words = secretaryWords(values.voice);
  const voice = secretaryVoice(values.voice);
  const spokenAs = values.displayName.trim() || company;
  const defaultGreeting = defaultSecretaryGreeting(spokenAs, voice.name);
  const ideas = [...t.ideas.common, ...trades.flatMap((trade) => t.ideas.byTrade[trade] ?? [])];

  /** Un portable mal écrit se signale sous son champ, sans retenir les autres réglages. */
  const [lastPhone, setLastPhone] = useState(settings.urgentPhone);
  function send(next: SecretaryValues) {
    const valid = validPhone(next.urgentPhone);
    if (valid) setLastPhone(next.urgentPhone);
    push(valid ? next : { ...next, urgentPhone: lastPhone });
  }

  /** Le changement s'affiche et part ; un texte (`keep`) part quand on quitte le champ. */
  function change(patch: Partial<SecretaryValues>, keep = false) {
    const next = { ...values, ...patch };
    setValues(next);
    if (!keep) send(next);
  }
  const typed = (key: "displayName" | "spokenName" | "instructions" | "urgentPhone") => ({
    value: values[key],
    onChange: (event: { target: { value: string } }) => change({ [key]: event.target.value }, true),
  });
  const commit = () => send(values);
  const greeting = secretaryGreetingNoted(secretaryGreeting(values.greeting, spokenAs, voice.name));
  const allowed = [
    values.transferUrgent && tl.can.urgence,
    values.smsCaller && tl.can.sms,
    values.screenSpam && tl.can.demarchage,
    values.announceClosed && tl.can.horaires,
  ].filter((text) => text !== false);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-label">{tl.lead}</p>
      {/* Reste sous les yeux pendant qu'on descend dans la page. */}
      <div className="pointer-events-none sticky top-[8.5rem] z-20 -mt-4 -mb-1 flex h-0 justify-end lg:top-[4.75rem]">
        <span
          role="status"
          className={`pointer-events-auto inline-flex h-10 -translate-y-16 items-center gap-1.5 rounded-pill text-sm font-semibold whitespace-nowrap ${
            status === "idle" ? "" : "bg-surface px-4 shadow-raised"
          }`}
        >
          {status === "saving" && <span className="text-label">{tl.saving}</span>}
          {status === "saved" && (
            <span className="inline-flex items-center gap-1.5 text-success">
              <Check aria-hidden="true" strokeWidth={3} className="size-4" />
              {tl.saved}
            </span>
          )}
          {status === "error" && (
            <span className="flex items-center gap-2 text-danger">
              {tl.notSaved}
              <button type="button" onClick={retry} className={textButton}>
                {tl.retry}
              </button>
            </span>
          )}
        </span>
      </div>
      {error && status === "error" && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <FoldGroup>
        <Fold
          visual={<VoiceAvatar voice={voice} className="size-10 shrink-0" />}
          title={t.voiceTitle}
          detail={`${voice.name}, ${voice.tone}`}
        >
          <SecretaryVoiceField value={values.voice} onChange={(key) => change({ voice: key })} />
        </Fold>
        <Fold icon={MessageCircle} title={t.greetingTitle} detail={`« ${greeting} »`}>
          <div className="flex flex-col gap-4 pt-1">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="greeting" className="text-sm font-medium">
                {t.greetingLabel}
              </label>
              <textarea
                id="greeting"
                rows={3}
                maxLength={SECRETARY_GREETING_MAX}
                value={values.greeting ?? defaultGreeting}
                onChange={(event) => change({ greeting: event.target.value }, true)}
                onBlur={commit}
                aria-describedby="greeting-hint"
                className={`${area} resize-none`}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Hint id="greeting-hint">{t.greetingHint}</Hint>
                {values.greeting !== null && values.greeting !== defaultGreeting && (
                  <button
                    type="button"
                    onClick={() => change({ greeting: null })}
                    className={textButton}
                  >
                    {t.greetingReset}
                  </button>
                )}
              </div>
            </div>
            <Field
              label={t.displayName}
              name="displayName"
              maxLength={80}
              hint={t.displayNameHint(company)}
              {...typed("displayName")}
              onBlur={commit}
            />
            {spoken ? (
              <Field
                label={t.spokenName}
                name="spokenName"
                maxLength={SECRETARY_SPOKEN_NAME_MAX}
                hint={t.spokenNameHint}
                {...typed("spokenName")}
                onBlur={commit}
              />
            ) : (
              <button
                type="button"
                onClick={() => setSpoken(true)}
                className={`${textButton} self-start`}
              >
                {tl.spokenAsk}
              </button>
            )}
          </div>
        </Fold>
        <Fold
          icon={CalendarDays}
          title={tl.bookTitle}
          detail={
            !values.canBook ? (
              tl.booksNone(capitalize(words.il))
            ) : hours.length === 0 ? (
              <span className="font-medium text-warning">{tl.hoursNone}</span>
            ) : (
              tl.booksSome(t.visitChoices[values.visitMinutes] ?? "")
            )
          }
        >
          <Toggle
            title={t.toggles.rdv?.title}
            text={t.toggles.rdv?.text}
            checked={values.canBook}
            onChange={(canBook) => change({ canBook })}
          />
          {values.canBook && (
            <>
              <div className="flex items-start justify-between gap-3 border-t border-border pt-4">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-semibold">{tl.hours}</span>
                  <span className={`text-sm ${hours.length ? "text-label" : "text-warning"}`}>
                    {hours.length ? capitalize(hoursPhrase(hours)) : tl.hoursNone}
                  </span>
                </div>
                <Link href={`${base}/agenda/disponibilites` as Route} className={textButton}>
                  {hours.length ? tl.edit : tl.choose}
                </Link>
              </div>
              <fieldset className="flex flex-col gap-2 border-t border-border pt-4">
                <legend className="float-left mb-2 text-sm font-semibold">{t.visitMinutes}</legend>
                <div className="grid grid-cols-2 gap-2 min-[26rem]:grid-cols-4">
                  {([30, 60, 90, 120] as const).map((minutes) => (
                    <label
                      key={minutes}
                      className="flex min-h-11 cursor-pointer items-center justify-center rounded-input border border-border px-2 text-sm font-medium has-[:checked]:border-primary has-[:checked]:bg-primary-softer has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/20"
                    >
                      <input
                        type="radio"
                        name="visitMinutes"
                        checked={values.visitMinutes === minutes}
                        onChange={() => change({ visitMinutes: minutes })}
                        className="sr-only"
                      />
                      {t.visitChoices[minutes]}
                    </label>
                  ))}
                </div>
              </fieldset>
            </>
          )}
        </Fold>
        <Fold
          icon={PhoneCall}
          title={tl.callTitle(words.il)}
          detail={allowed.length ? capitalize(allowed.join(", ")) : tl.canNone}
        >
          <div className="flex flex-col gap-4 *:not-first:border-t *:not-first:border-border *:not-first:pt-4">
            <div className="flex flex-col gap-4">
              <Toggle
                title={t.toggles.urgence?.title}
                text={t.toggles.urgence?.text}
                checked={values.transferUrgent}
                onChange={(transferUrgent) => change({ transferUrgent })}
              />
              {values.transferUrgent && (
                <div className="flex flex-col gap-4 rounded-[1.125rem] bg-background p-4">
                  {values.transferNight !== undefined && (
                    <Toggle
                      title={t.toggles.nuit?.title}
                      text={t.toggles.nuit?.text}
                      checked={values.transferNight}
                      onChange={(transferNight) => change({ transferNight })}
                    />
                  )}
                  <Field
                    label={t.urgentPhone}
                    name="urgentPhone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    {...typed("urgentPhone")}
                    onBlur={() => {
                      const wrong = !validPhone(values.urgentPhone);
                      setPhoneError(wrong);
                      if (!wrong) commit();
                    }}
                    errors={phoneError ? [t.urgentPhoneInvalid] : undefined}
                    hint={t.urgentPhoneHint(forwardLine ? formatPhone(forwardLine) : null)}
                  />
                </div>
              )}
            </div>
            <Toggle
              title={t.toggles.sms?.title}
              text={t.toggles.sms?.text}
              checked={values.smsCaller}
              onChange={(smsCaller) => change({ smsCaller })}
            />
            <Toggle
              title={t.toggles.demarchage?.title}
              text={t.toggles.demarchage?.text}
              checked={values.screenSpam}
              onChange={(screenSpam) => change({ screenSpam })}
            />
            <Toggle
              title={t.toggles.horaires?.title}
              text={t.toggles.horaires?.text}
              checked={values.announceClosed}
              onChange={(announceClosed) => change({ announceClosed })}
            />
          </div>
        </Fold>
        <Fold
          icon={NotebookPen}
          title={t.knowTitle(words.il)}
          detail={
            // Une consigne dont la date est passée n'est plus donnée à la secrétaire.
            extras?.notice && extras.noticeUntil && extras.noticeUntil < today
              ? tl.nowOver(dayLabel(extras.noticeUntil))
              : extras?.notice || values.instructions.trim() || t.knowText
          }
        >
          {(extras?.notice || values.instructions.trim()) && (
            <p className="text-sm text-label">{t.knowText}</p>
          )}
          {extras && <NoticeField notice={extras.notice} until={extras.noticeUntil} />}
          <fieldset className="flex flex-col gap-2 border-t border-border pt-4">
            <legend className="float-left mb-2 text-sm font-semibold">{tl.ideasTitle}</legend>
            <div className="flex flex-wrap gap-2">
              {ideas.map((idea) => {
                const on = values.instructions.includes(idea);
                const full =
                  !on && toggleInstruction(values.instructions, idea) === values.instructions;
                return (
                  <button
                    key={idea}
                    type="button"
                    aria-pressed={on}
                    disabled={full}
                    onClick={() =>
                      change({ instructions: toggleInstruction(values.instructions, idea) })
                    }
                    className={`inline-flex min-h-10 items-center gap-2 rounded-[1.25rem] border px-3.5 py-1.5 text-left text-sm font-medium focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-50 ${
                      on
                        ? "border-primary bg-primary-softer"
                        : "border-border bg-surface hover:bg-background"
                    }`}
                  >
                    {on ? (
                      <Check
                        aria-hidden="true"
                        strokeWidth={3}
                        className="size-3.5 shrink-0 text-primary-strong"
                      />
                    ) : (
                      <Plus aria-hidden="true" className="size-3.5 shrink-0 text-label" />
                    )}
                    {idea}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="instructions" className="text-sm font-semibold">
              {tl.ownTitle}
            </label>
            <textarea
              id="instructions"
              rows={4}
              maxLength={SECRETARY_INSTRUCTIONS_MAX}
              {...typed("instructions")}
              onBlur={commit}
              placeholder={t.instructionsHint}
              className={area}
            />
          </div>
        </Fold>
      </FoldGroup>
    </div>
  );
}

/** « En ce moment » : la consigne du jour, avec sa date de fin. */
function NoticeField({ notice, until }: { notice: string | null; until: string | null }) {
  const [text, setText] = useState(notice ?? "");
  const [end, setEnd] = useState(until ?? "");
  const [saved, setSaved] = useState({ text: notice ?? "", end: until ?? "" });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [today] = useState(parisToday);
  const refreshed = useRefreshed(SECRETARY_KEY);
  const over = saved.text !== "" && saved.end !== "" && saved.end < today;
  const dirty = text.trim() !== saved.text || (text.trim() !== "" && end !== saved.end);

  // Page quittée sans toucher « Enregistrer » : la consigne écrite part quand même.
  const leave = useRef(() => {});
  useEffect(() => {
    leave.current = () => {
      if (!dirty || pending) return;
      const last = text.trim();
      void reachServer(saveSecretaryNotice(last, last ? end : ""));
    };
  });
  useEffect(() => () => leave.current(), []);

  function save(nextText: string, nextEnd: string) {
    setError(null);
    start(async () => {
      const result = await reachServer(saveSecretaryNotice(nextText, nextEnd));
      if (result.error) return setError(result.error);
      setText(nextText);
      setEnd(nextText ? nextEnd : "");
      setSaved({ text: nextText, end: nextText ? nextEnd : "" });
      await refreshed("later");
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-[1.125rem] bg-background p-4">
      <div className="flex flex-col gap-0.5">
        <label htmlFor="notice" className="text-sm font-semibold">
          {tl.nowTitle}
        </label>
        <Hint id="notice-hint">{tl.nowText}</Hint>
      </div>
      <textarea
        id="notice"
        rows={2}
        maxLength={300}
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-describedby="notice-hint"
        placeholder={tl.nowPlaceholder}
        className={`${area} min-h-16 resize-none`}
      />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Field
          label={tl.nowUntil}
          name="noticeUntil"
          type="date"
          min={today}
          value={end}
          onChange={(event) => setEnd(event.target.value)}
          hint={over ? tl.nowOver(dayLabel(saved.end)) : tl.nowUntilHint}
        />
        <div className="flex items-center gap-3">
          {saved.text && (
            <button
              type="button"
              disabled={pending}
              onClick={() => save("", "")}
              className={textButton}
            >
              {tl.nowClear}
            </button>
          )}
          <button
            type="button"
            disabled={pending || !dirty}
            onClick={() => save(text.trim(), end)}
            className={`inline-flex min-h-11 items-center rounded-pill bg-ink px-4 text-sm font-semibold text-background hover:opacity-90 disabled:opacity-40 ${focusRing}`}
          >
            {pending ? tl.saving : tl.nowSave}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function Toggle({
  title,
  text,
  checked,
  onChange,
}: {
  title: ReactNode;
  text: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <strong className="text-[0.9375rem]">{title}</strong>
        <span className="text-[0.8125rem] leading-[1.45] text-label">{text}</span>
      </span>
      <Switch checked={checked} onChange={onChange} />
    </label>
  );
}

/** Interrupteur de la maquette (52 × 32, bleu quand il est activé). */
function Switch({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <span className="relative inline-flex shrink-0 items-center">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="h-8 w-[3.25rem] rounded-full bg-border-strong transition-colors peer-checked:bg-primary peer-focus-visible:ring-4 peer-focus-visible:ring-primary/20"
      />
      <span
        aria-hidden="true"
        className="absolute top-[3px] left-[3px] size-[1.625rem] rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-5 motion-reduce:transition-none"
      />
    </span>
  );
}

/**
 * Choix de la voix (maquette « Réglages ») : quatre voix en cartes sur une ligne (avatar, prénom,
 * ton), puis « Écouter » la voix choisie.
 */
function SecretaryVoiceField({
  value,
  onChange,
}: {
  value: SecretaryVoiceKey;
  onChange: (key: SecretaryVoiceKey) => void;
}) {
  const tv = t.voice;
  const [playing, setPlaying] = useState<SecretaryVoiceKey | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const current = secretaryVoice(value);

  // Extrait arrêté quand on quitte la page.
  useEffect(() => () => audio.current?.pause(), []);

  function stop() {
    audio.current?.pause();
    audio.current = null;
    setPlaying(null);
  }

  function toggle() {
    if (playing === value) return stop();
    stop();
    const player = new Audio(current.sample);
    const ended = () => setPlaying((p) => (p === value ? null : p));
    player.addEventListener("ended", ended);
    player.addEventListener("error", ended);
    audio.current = player;
    setPlaying(value);
    player.play().catch(ended);
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="sr-only">{tv.legend}</legend>
      <div className="grid grid-cols-2 gap-2 min-[23rem]:grid-cols-4">
        {SECRETARY_VOICES.map((voice) => {
          const selected = voice.key === value;
          return (
            <label
              key={voice.key}
              className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-[1.125rem] border-2 bg-surface px-1 py-2.5 text-center has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/20 ${
                selected ? "border-primary" : "border-border"
              }`}
            >
              <input
                type="radio"
                name="voice"
                value={voice.key}
                checked={selected}
                onChange={() => {
                  stop();
                  onChange(voice.key);
                }}
                className="sr-only"
                aria-label={`${voice.name}, ${tv.kind[voice.gender]} · ${voice.tone}`}
              />
              <VoiceAvatar voice={voice} className="size-[3.25rem]" />
              <strong className="text-[0.8125rem]">{voice.name}</strong>
              <span className="text-[0.6875rem] text-muted-foreground">{voice.tone}</span>
            </label>
          );
        })}
      </div>
      <button
        type="button"
        onClick={toggle}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-pill border border-border bg-surface px-4 text-sm font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
      >
        {playing === value ? (
          <Pause aria-hidden="true" className="size-3.5" fill="currentColor" />
        ) : (
          <Play aria-hidden="true" className="size-3.5" fill="currentColor" />
        )}
        {playing === value ? t.stopListening(current.name) : t.listen(current.name)}
      </button>
    </fieldset>
  );
}
