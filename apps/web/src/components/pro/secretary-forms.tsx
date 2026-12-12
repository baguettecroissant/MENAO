"use client";

import {
  SECRETARY_GREETING_MAX,
  SECRETARY_SPOKEN_NAME_MAX,
  SECRETARY_VOICES,
  defaultSecretaryGreeting,
  secretaryGreeting,
  secretaryVoice,
  secretaryWords,
  type SecretaryVoiceKey,
} from "@menao/core";
import { Pause, Play } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { VoiceCall } from "@/components/assistant/voice-call";
import { VoiceAvatar } from "@/components/pro/secretary-voice-avatar";
import { Alert, Button, Field, Hint, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { formatPhone } from "@/lib/format";
import {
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

/** Réglages enregistrés de la secrétaire (lot 4, F-277 : les nouveaux sont facultatifs). */
export type SecretarySettingsValues = {
  displayName: string | null;
  canBook: boolean;
  visitMinutes: number;
  instructions: string | null;
  /** Voix choisie (F-273, ADR 0469). */
  voice: string | null;
  greeting?: string | null;
  transferUrgent?: boolean;
  urgentPhone?: string | null;
  smsCaller?: boolean;
  screenSpam?: boolean;
  announceClosed?: boolean;
  /** F-279 : nom écrit comme il se prononce, pour la voix seulement. */
  spokenName?: string | null;
};

const TOGGLES = ["rdv", "urgence", "sms", "demarchage", "horaires"] as const;
type ToggleKey = (typeof TOGGLES)[number];
const TOGGLE_FIELDS: Record<ToggleKey, string> = {
  rdv: "canBook",
  urgence: "transferUrgent",
  sms: "smsCaller",
  demarchage: "screenSpam",
  horaires: "announceClosed",
};

const card = "flex flex-col gap-3 rounded-[1.5rem] bg-surface p-[1.125rem] shadow-card";
const cardTitle = "font-display text-[1.0625rem] font-extrabold";
const textareaClasses = `${inputClasses} min-h-24 rounded-[0.875rem] py-3 text-[0.9375rem] leading-[1.45]`;

/**
 * Réglages de la secrétaire (F-277, ADR 0473, maquette « Réglages » validée) : sa voix, sa première
 * phrase (modifiable, avec l'aperçu), cinq interrupteurs (rendez-vous, urgences, SMS au client,
 * démarchage, fermeture), puis ce qu'elle doit savoir (consignes).
 */
export function SecretarySettingsForm({
  settings,
  fallbackName,
  forwardLine,
}: {
  settings: SecretarySettingsValues;
  fallbackName: string;
  /** Ligne branchée (F-275), affichée comme portable des urgences par défaut. */
  forwardLine?: string | null;
}) {
  const [state, action, pending] = useActionState(saveSecretarySettings, initialFormState);
  const v = state.values;
  const [name, setName] = useState(v?.displayName ?? settings.displayName ?? "");
  const [chosen, setChosen] = useState<SecretaryVoiceKey>(
    secretaryVoice(v?.voice || settings.voice).key,
  );
  const company = name.trim() || fallbackName;
  const voiceName = secretaryVoice(chosen).name;
  // Phrase par défaut tant que l'artisan n'en a pas écrit d'autre : elle suit le nom et la voix.
  const [custom, setCustom] = useState<string | null>(v?.greeting ?? settings.greeting ?? null);
  const greeting = custom ?? defaultSecretaryGreeting(company, voiceName);
  const [on, setOn] = useState<Record<ToggleKey, boolean>>({
    rdv: settings.canBook,
    urgence: settings.transferUrgent ?? true,
    sms: settings.smsCaller ?? true,
    demarchage: settings.screenSpam ?? true,
    horaires: settings.announceClosed ?? true,
  });
  const words = secretaryWords(chosen);
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.success && <Alert tone="success">{state.success}</Alert>}
      <input type="hidden" name="company" value={fallbackName} />

      <section className={card} aria-labelledby="reglages-voix">
        <h3 id="reglages-voix" className={cardTitle}>
          {t.voiceTitle}
        </h3>
        <SecretaryVoiceField value={chosen} onChange={setChosen} />
      </section>

      <section className={card} aria-labelledby="reglages-accueil">
        <h3 id="reglages-accueil" className={cardTitle}>
          {t.greetingTitle}
        </h3>
        <label htmlFor="greeting" className="text-[0.8125rem] text-muted-foreground">
          {t.greetingLabel}
        </label>
        <textarea
          id="greeting"
          name="greeting"
          rows={3}
          maxLength={SECRETARY_GREETING_MAX}
          value={greeting}
          onChange={(event) => setCustom(event.target.value)}
          aria-describedby="greeting-hint"
          className={`${textareaClasses} resize-none`}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Hint id="greeting-hint">{t.greetingHint}</Hint>
          {custom !== null && (
            <button
              type="button"
              onClick={() => setCustom(null)}
              className="text-[0.8125rem] font-semibold text-primary-strong hover:underline focus-visible:underline focus-visible:outline-none"
            >
              {t.greetingReset}
            </button>
          )}
        </div>
        <div className="flex items-start gap-3 rounded-[0.875rem] bg-background px-3.5 py-3">
          <VoiceAvatar voice={secretaryVoice(chosen)} className="size-10" />
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[0.78rem] font-semibold text-muted-foreground">
              {t.greetingPreview}
            </span>
            <span className="text-[0.9375rem] leading-normal">
              « {secretaryGreeting(custom, company, voiceName)} »
            </span>
          </div>
        </div>
        <Field
          label={t.displayName}
          name="displayName"
          maxLength={80}
          hint={t.displayNameHint(fallbackName)}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Field
          label={t.spokenName}
          name="spokenName"
          maxLength={SECRETARY_SPOKEN_NAME_MAX}
          hint={t.spokenNameHint}
          defaultValue={v?.spokenName ?? settings.spokenName ?? ""}
        />
      </section>

      <section className="flex flex-col rounded-[1.5rem] bg-surface px-[1.125rem] py-1.5 shadow-card">
        {TOGGLES.map((key, index) => (
          <div
            key={key}
            className={`flex flex-col gap-3 py-3.5 ${index < TOGGLES.length - 1 ? "border-b border-border" : ""}`}
          >
            <label className="flex cursor-pointer items-center gap-3">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <strong className="text-[0.9375rem]">{t.toggles[key]?.title}</strong>
                <span className="text-[0.8125rem] leading-[1.45] text-muted-foreground">
                  {t.toggles[key]?.text}
                </span>
              </span>
              <Switch
                name={TOGGLE_FIELDS[key]}
                checked={on[key]}
                onChange={(checked) => setOn((current) => ({ ...current, [key]: checked }))}
              />
            </label>
            {key === "rdv" && on.rdv && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="visitMinutes" className="text-sm font-medium text-foreground">
                  {t.visitMinutes}
                </label>
                <select
                  id="visitMinutes"
                  name="visitMinutes"
                  defaultValue={v?.visitMinutes ?? String(settings.visitMinutes)}
                  className={inputClasses}
                >
                  {[30, 60, 90, 120].map((m) => (
                    <option key={m} value={m}>
                      {t.visitChoices[m]}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {key === "urgence" && on.urgence && (
              <Field
                label={t.urgentPhone}
                name="urgentPhone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                defaultValue={
                  v?.urgentPhone ?? (settings.urgentPhone ? formatPhone(settings.urgentPhone) : "")
                }
                hint={t.urgentPhoneHint(forwardLine ? formatPhone(forwardLine) : null)}
              />
            )}
          </div>
        ))}
        {/* Durée gardée quand les rendez-vous sont coupés (champ obligatoire du serveur). */}
        {!on.rdv && (
          <input
            type="hidden"
            name="visitMinutes"
            value={v?.visitMinutes ?? String(settings.visitMinutes)}
          />
        )}
      </section>

      <section className={card} aria-labelledby="reglages-savoir">
        <h3 id="reglages-savoir" className={cardTitle}>
          {t.knowTitle(words.il)}
        </h3>
        <span
          id="instructions-hint"
          className="text-[0.8125rem] leading-[1.45] text-muted-foreground"
        >
          {t.knowText}
        </span>
        <textarea
          id="instructions"
          name="instructions"
          rows={3}
          maxLength={600}
          defaultValue={v?.instructions ?? settings.instructions ?? ""}
          aria-label={t.instructions}
          aria-describedby="instructions-hint"
          placeholder={t.instructionsHint}
          className={`${textareaClasses} resize-none`}
        />
      </section>

      <Button type="submit" disabled={pending} className="min-h-[3.375rem] text-base font-bold">
        {t.save}
      </Button>
    </form>
  );
}

/** Interrupteur de la maquette (52 × 32, bleu quand il est activé). */
function Switch({
  name,
  checked,
  onChange,
}: {
  name: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <span className="relative inline-flex shrink-0 items-center">
      <input
        type="checkbox"
        role="switch"
        name={name}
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
      <div className="grid grid-cols-4 gap-2">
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

/**
 * Interrupteur « En service » / « En pause » de l'en-tête (F-275, ADR 0471 ; V2, F-280) : vert en
 * service, gris en pause.
 */
export function SecretaryPauseButton({ paused, name }: { paused: boolean; name: string }) {
  const [state, action, pending] = useActionState(setSecretaryPaused, initialFormState);
  const tl = fr.pro.secretaryPage.line;
  return (
    <form action={action} className="flex flex-col items-start gap-1">
      <input type="hidden" name="paused" value={paused ? "non" : "oui"} />
      <button
        type="submit"
        role="switch"
        aria-checked={!paused}
        aria-label={tl.switchLabel(name)}
        disabled={pending}
        className="inline-flex min-h-11 items-center gap-2.5 rounded-pill border border-border bg-surface py-0 pr-4 pl-2.5 text-sm font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-60"
      >
        <span
          aria-hidden="true"
          className={`flex h-[1.375rem] w-9 items-center rounded-full p-0.5 transition-colors ${
            paused ? "justify-start bg-border-strong" : "justify-end bg-[#22c55e]"
          }`}
        >
          <span className="size-[1.125rem] rounded-full bg-white shadow-sm" />
        </span>
        <span aria-hidden="true">{paused ? tl.switchOff : tl.switchOn}</span>
      </button>
      {state.error && (
        <p role="alert" className="text-xs text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}
