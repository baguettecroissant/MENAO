"use client";

import {
  SECRETARY_VOICES,
  secretaryVoice,
  secretaryWords,
  type SecretaryVoiceKey,
} from "@menao/core";
import { Check, Pause, Play, RotateCcw } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { VoiceCall } from "@/components/assistant/voice-call";
import { VoiceAvatar } from "@/components/pro/secretary-voice-avatar";
import { Alert, Button, CheckboxField, Field, Hint, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import {
  markSecretaryMessage,
  prepareSecretaryCall,
  saveSecretarySettings,
  setSecretaryPaused,
} from "@/lib/artisan/secretary-actions";

const t = fr.pro.onboarding.plans.secretary;

/** Appel d'essai : le serveur prépare le jeton et le contexte juste avant l'appel. */
/**
 * Appel d'essai de la secrétaire. `compact` : bouton plein « L'essayer » de la carte de la
 * secrétaire (refonte « Nette », ADR 0249), au lieu du bouton avec sa précision.
 */
export function SecretaryTestCall({
  compact = false,
  soft,
}: {
  compact?: boolean;
  /** Bouton blanc avec ce texte (lot 103 : carte « Entendre Manon »). */
  soft?: string;
}) {
  return (
    <VoiceCall
      assistant="secretary"
      session={prepareSecretaryCall}
      labels={{ start: t.testStart, hint: t.testHint, live: t.live, speaking: t.speaking }}
      trigger={
        soft
          ? (start) => (
              <button
                type="button"
                onClick={start}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-pill border border-border-strong bg-surface px-4 text-sm font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              >
                <Play aria-hidden="true" className="size-4" />
                {soft}
              </button>
            )
          : compact
            ? (start) => (
                <button
                  type="button"
                  onClick={start}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-pill bg-foreground px-4 text-sm font-semibold text-surface hover:opacity-90 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                >
                  <Play aria-hidden="true" className="size-4" />
                  {t.testTitle}
                </button>
              )
            : undefined
      }
    />
  );
}

export function SecretarySettingsForm({
  displayName,
  fallbackName,
  canBook,
  visitMinutes,
  instructions,
  voice,
}: {
  displayName: string | null;
  fallbackName: string;
  canBook: boolean;
  visitMinutes: number;
  instructions: string | null;
  /** Voix choisie (F-273, ADR 0469). */
  voice: string | null;
}) {
  const [state, action, pending] = useActionState(saveSecretarySettings, initialFormState);
  const v = state.values;
  // Nom et voix suivis pendant la saisie : les premiers mots et les accords changent sur place.
  const [name, setName] = useState(v?.displayName ?? displayName ?? "");
  const [chosen, setChosen] = useState<SecretaryVoiceKey>(secretaryVoice(v?.voice || voice).key);
  const words = secretaryWords(chosen);
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.success && <Alert tone="success">{state.success}</Alert>}
      <Field
        label={t.displayName}
        name="displayName"
        maxLength={80}
        hint={t.displayNameHint(fallbackName)}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <SecretaryVoiceField
        value={chosen}
        onChange={setChosen}
        company={name.trim() || fallbackName}
      />
      <CheckboxField name="canBook" defaultChecked={canBook}>
        {t.canBook(words.Il)}
      </CheckboxField>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="visitMinutes" className="text-sm font-medium text-foreground">
          {t.visitMinutes}
        </label>
        <select
          id="visitMinutes"
          name="visitMinutes"
          defaultValue={v?.visitMinutes ?? String(visitMinutes)}
          className={inputClasses}
        >
          {[30, 60, 90, 120].map((m) => (
            <option key={m} value={m}>
              {t.visitChoices[m]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="instructions" className="text-sm font-medium text-foreground">
          {t.instructions}
        </label>
        <textarea
          id="instructions"
          name="instructions"
          rows={3}
          maxLength={600}
          defaultValue={v?.instructions ?? instructions ?? ""}
          aria-describedby="instructions-hint"
          className={`${inputClasses} min-h-20 py-2`}
        />
        <Hint id="instructions-hint">{t.instructionsHint}</Hint>
      </div>
      <Button type="submit" block={false} disabled={pending} className="self-start">
        {t.save}
      </Button>
    </form>
  );
}

/**
 * Choix de la voix (F-273, maquette du 10/12/2026) : quatre voix en cartes, un extrait à écouter
 * pour chacune, et ses premiers mots au téléphone, accordés à la voix choisie.
 */
function SecretaryVoiceField({
  value,
  onChange,
  company,
}: {
  value: SecretaryVoiceKey;
  onChange: (key: SecretaryVoiceKey) => void;
  company: string;
}) {
  const tv = t.voice;
  const [playing, setPlaying] = useState<SecretaryVoiceKey | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  // Extrait arrêté quand on quitte la page.
  useEffect(() => () => audio.current?.pause(), []);

  function toggle(key: SecretaryVoiceKey) {
    audio.current?.pause();
    audio.current = null;
    if (playing === key) {
      setPlaying(null);
      return;
    }
    const player = new Audio(secretaryVoice(key).sample);
    const stop = () => setPlaying((current) => (current === key ? null : current));
    player.addEventListener("ended", stop);
    player.addEventListener("error", stop);
    audio.current = player;
    setPlaying(key);
    player.play().catch(stop);
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 text-sm font-medium text-foreground in-[.app-nette]:font-semibold">
        {tv.legend}
      </legend>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {SECRETARY_VOICES.map((voice) => {
          const selected = voice.key === value;
          const isPlaying = playing === voice.key;
          return (
            <div
              key={voice.key}
              className={`flex items-center gap-2.5 rounded-[0.875rem] py-3 pr-3 pl-3.5 ${
                selected
                  ? "border-2 border-primary bg-primary-softer"
                  : "m-px border border-border-strong bg-surface"
              }`}
            >
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                <input
                  type="radio"
                  name="voice"
                  value={voice.key}
                  checked={selected}
                  onChange={() => onChange(voice.key)}
                  className="size-[1.125rem] shrink-0 accent-primary"
                />
                <VoiceAvatar voice={voice} className="size-12 sm:size-14" />
                <span className="flex min-w-0 flex-col">
                  <span className="text-[0.9375rem] font-bold">{voice.name}</span>
                  <span className="text-[0.8125rem] text-muted-foreground">
                    {tv.kind[voice.gender]} · {voice.tone}
                  </span>
                </span>
              </label>
              <button
                type="button"
                onClick={() => toggle(voice.key)}
                aria-label={isPlaying ? tv.pauseLabel(voice.name) : tv.playLabel(voice.name)}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-pill border border-border-strong bg-surface px-3 text-[0.8125rem] font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              >
                {isPlaying ? (
                  <Pause aria-hidden="true" className="size-3.5" fill="currentColor" />
                ) : (
                  <Play aria-hidden="true" className="size-3.5" fill="currentColor" />
                )}
                {isPlaying ? tv.pause : tv.play}
              </button>
            </div>
          );
        })}
      </div>
      <div className="flex items-start gap-3 rounded-[0.875rem] bg-background px-3.5 py-3">
        <VoiceAvatar voice={secretaryVoice(value)} className="size-10" />
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[0.78rem] font-semibold text-muted-foreground">
            {tv.greetingTitle}
          </span>
          <span className="text-[0.9375rem] leading-normal">
            « {tv.greeting(company, secretaryWords(value).assistant)} »
          </span>
        </div>
      </div>
    </fieldset>
  );
}

/**
 * « Mettre en pause » / « Reprendre » de l'en-tête (F-275, ADR 0471, maquette « Main ») : bleu
 * pâle en service, bleu plein en pause.
 */
export function SecretaryPauseButton({ paused }: { paused: boolean }) {
  const [state, action, pending] = useActionState(setSecretaryPaused, initialFormState);
  const tl = fr.pro.secretaryPage.line;
  return (
    <form action={action} className="flex flex-col items-start gap-1">
      <input type="hidden" name="paused" value={paused ? "non" : "oui"} />
      <button
        type="submit"
        disabled={pending}
        aria-pressed={paused}
        className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-pill px-[1.125rem] text-sm font-semibold focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-60 ${
          paused
            ? "bg-primary text-primary-foreground hover:bg-primary-hover"
            : "bg-primary-soft text-primary-strong hover:bg-primary-softer"
        }`}
      >
        {paused ? (
          <Play aria-hidden="true" className="size-4" />
        ) : (
          <Pause aria-hidden="true" className="size-4" />
        )}
        {paused ? tl.resume : tl.pause}
      </button>
      {state.error && (
        <p role="alert" className="text-xs text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}

export function SecretaryMessageToggle({ id, done }: { id: string; done: boolean }) {
  const [, action, pending] = useActionState(markSecretaryMessage, initialFormState);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="done" value={done ? "non" : "oui"} />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-pill border border-border-strong bg-surface px-4 text-sm font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-60"
      >
        {done ? (
          <RotateCcw aria-hidden="true" className="size-4" />
        ) : (
          <Check aria-hidden="true" className="size-4" />
        )}
        {done ? t.markTodo : t.markDone}
      </button>
    </form>
  );
}
