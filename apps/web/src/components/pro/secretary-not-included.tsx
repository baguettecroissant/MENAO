"use client";

import { assistantOf, type SecretaryVoiceKey } from "@menao/core";
import { settingsHref } from "@/lib/artisan/settings-paths";
import { CalendarDays, CircleCheck, Phone, Send } from "lucide-react";
import { useState, useTransition } from "react";
import { useProSpace } from "@/components/pro/app/space-context";
import { useAssistant } from "@/components/pro/assistant";
import { SecretaryVoiceField } from "@/components/pro/secretary-voice-field";
import { ButtonLink, Card, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { saveAssistant } from "@/lib/artisan/secretary-actions";
import { reachServer } from "@/lib/reach-server";

const t = fr.pro.secretaryPage;

const tv = fr.pro.onboarding.plans.secretary.voice;

/** L'assistant se choisit dans toutes les formules (F-459, ADR 0623) : il écrit déjà ici. */
function ChooseAssistant({
  value,
  onChange,
}: {
  value: SecretaryVoiceKey;
  onChange: (key: SecretaryVoiceKey) => void;
}) {
  const saved = useAssistant();
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  return (
    <Card className="flex max-w-xl flex-col gap-3 sm:p-6">
      <h2 className="font-sans text-base font-bold">{tv.legend}</h2>
      <SecretaryVoiceField
        value={value}
        onChange={(key) => {
          onChange(key);
          setError(null);
          start(async () => {
            const result = await reachServer(saveAssistant(key));
            if (!result.error) return;
            setError(result.error);
            onChange(saved.voice.key);
          });
        }}
      />
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </Card>
  );
}

/**
 * Rubrique « Appels » hors formule (ADR 0244) : présentation, et lien vers les formules pour
 * le patron. Refonte « Nette » (lot 46, ADR 0315) : ce qu'elle fait à gauche, un exemple d'appel
 * à droite.
 */
export function SecretaryNotIncluded({ patron }: { patron: boolean }) {
  const n = t.notIncluded;
  // Logiciel seul (F-515) : Manon au téléphone est une option, pas une formule.
  const option = useProSpace().software ? fr.pro.software.locked : null;
  const [voice, setVoice] = useState(useAssistant().voice.key);
  const who = assistantOf(voice);
  const icons = [Phone, CalendarDays, Send];
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <h1 className="text-[1.75rem] leading-[1.05] sm:text-[2rem]">{t.title}</h1>
        <div className="grid items-stretch gap-6 lg:grid-cols-[1.15fr_1fr]">
          <Card className="flex flex-col items-start gap-4 sm:p-7">
            <StatusBadge tone="primary">{option?.badge ?? n.badge}</StatusBadge>
            <h2 className="font-display text-[1.625rem] leading-[1.15] font-bold tracking-tight">
              {n.title(who.name)}
            </h2>
            <p className="text-[0.9375rem] leading-normal text-label">{n.lead(who.Il)}</p>
            <ul className="flex flex-col gap-3">
              {n.points(who.Il).map(([title, text], i) => {
                const Icon = icons[i] ?? Phone;
                return (
                  <li key={title} className="flex items-start gap-3">
                    <span className="flex size-[2.125rem] shrink-0 items-center justify-center rounded-[0.625rem] bg-background text-label">
                      <Icon aria-hidden="true" className="size-[1.0625rem]" />
                    </span>
                    <span className="flex flex-col gap-0.5">
                      <b className="text-[0.9375rem] font-semibold">{title}</b>
                      <span className="text-[0.84375rem] leading-[1.4] text-muted-foreground">
                        {text}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
            {patron ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1">
                <ButtonLink href={settingsHref("formule")} block={false}>
                  {option?.cta ?? n.cta}
                </ButtonLink>
                {option ? null : (
                  <span className="text-[0.8125rem] text-muted-foreground">{n.included}</span>
                )}
              </div>
            ) : (
              <p className="text-sm font-semibold">{n.askPatron}</p>
            )}
          </Card>
          <Card className="flex flex-col gap-3" role="region" aria-label={n.example.label}>
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-full bg-success-soft text-success">
                <Phone aria-hidden="true" className="size-[1.0625rem]" />
              </span>
              <span className="flex flex-col">
                <b className="text-[0.90625rem] font-semibold">{n.example.incoming}</b>
                <span className="text-[0.78125rem] text-muted-foreground">{n.example.busy}</span>
              </span>
            </div>
            <div className="flex flex-col gap-2 rounded-[0.875rem] bg-background p-3">
              {n.example.lines.map(([from, text]) => (
                <p
                  key={text}
                  className={`max-w-[80%] rounded-[0.875rem] border border-border px-3 py-2.5 text-[0.84375rem] leading-[1.4] ${
                    from === "client" ? "self-end bg-primary-soft" : "self-start bg-surface"
                  }`}
                >
                  <b className="block text-xs font-semibold text-muted-foreground">
                    {from === "client" ? n.example.client : who.name}
                  </b>
                  {text}
                </p>
              ))}
            </div>
            <p className="flex items-center gap-2.5 rounded-xl bg-success-soft px-3 py-2.5 text-[0.84375rem]">
              <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-success" />
              <span>
                <b>{n.example.booked}</b> {n.example.bookedDetail}
              </span>
            </p>
          </Card>
        </div>
        <ChooseAssistant value={voice} onChange={setVoice} />
      </div>
    </main>
  );
}
