"use client";

import { SECRETARY_VOICES, secretaryVoice, type SecretaryVoiceKey } from "@menao/core";
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { VoiceAvatar } from "@/components/pro/secretary-voice-avatar";
import { fr } from "@/i18n/fr";

const t = fr.pro.onboarding.plans.secretary;

/**
 * Choix de l'assistant (F-459, ADR 0623) : quatre personnes en cartes sur une ligne (portrait,
 * prénom, ton), puis « Écouter » celle qui est choisie.
 */
export function SecretaryVoiceField({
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
      <p className="text-sm text-label">{tv.same}</p>
    </fieldset>
  );
}
