"use client";

import {
  TRUST_DELAYS,
  TRUST_GESTURES,
  parseAgentTrust,
  type AgentThread,
  type AgentTrust,
} from "@menao/core";
import { LockKeyhole } from "lucide-react";
import { useState } from "react";
import { useAssistant } from "@/components/pro/assistant";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { setTrust, setTrustDelay } from "@/lib/artisan/preparations-client";
import { frenchSpacing } from "@/lib/site/typography";
import { useBoardRefresh } from "./use-board";

const t = fr.pro.agent.board.trust;

function Choice({
  label,
  options,
  onPick,
}: {
  label: string;
  options: { key: string; text: string; on: boolean; strong?: boolean }[];
  onPick: (key: string) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`mn-choix ${options.length > 2 ? "trois" : ""}`}
    >
      {options.map(({ key, text, on, strong }) => (
        <button
          key={key}
          type="button"
          aria-pressed={on}
          onClick={() => !on && onPick(key)}
          className={`${strong ? "s" : ""} ${focusRing}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/**
 * « Ce que Manon fait seule » (F-483, ADR 0644) : l'artisan décide geste par geste. Rien ne
 * s'affiche tant que la base ne le permet pas, ni pour l'équipe.
 */
export function TrustSettings({
  settings,
  onChanged,
}: {
  settings: AgentThread["reglages"];
  onChanged: () => void;
}) {
  const { name, voice } = useAssistant();
  const m = voice.gender === "m";
  const refresh = useBoardRefresh();
  const read = parseAgentTrust(settings);
  // Choix affiché tout de suite ; un refus le ramène à celui de la base.
  const [pending, setPending] = useState<AgentTrust | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!read) return null;
  const now = pending ?? read;
  const change = async (next: AgentTrust, act: Promise<string | null>) => {
    setPending(next);
    const refused = await act;
    setError(refused);
    if (refused) setPending(null);
    onChanged();
    void refresh();
  };
  return (
    <section className="flex flex-col gap-2.5">
      <h3 className="font-sans text-base font-bold">{now.ouverte ? t.title(name, m) : t.before}</h3>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      {now.ouverte && (
        <ul className="mn-conf">
          {TRUST_GESTURES.map((g) => {
            const [title, detail] = t.gestures[g] ?? [g, ""];
            return (
              <li key={g}>
                <span>
                  <strong>{title}</strong>
                  <p>{frenchSpacing(detail)}</p>
                </span>
                <Choice
                  label={title}
                  options={[
                    { key: "demander", text: t.ask, on: !now.seule[g] },
                    { key: "seule", text: t.alone(m), on: now.seule[g], strong: true },
                  ]}
                  onPick={(key) => {
                    const alone = key === "seule";
                    void change(
                      { ...now, seule: { ...now.seule, [g]: alone } },
                      setTrust(g, alone),
                    );
                  }}
                />
              </li>
            );
          })}
        </ul>
      )}
      <ul className="mn-conf">
        <li>
          <span>
            <strong>{t.delay}</strong>
            <p>{t.delayText}</p>
          </span>
          <Choice
            label={t.delay}
            options={TRUST_DELAYS.map((d) => ({
              key: String(d),
              text: frenchSpacing(t.minutes(d)),
              on: now.delai === d,
            }))}
            onPick={(key) => {
              const delai = TRUST_DELAYS.find((d) => String(d) === key) ?? 10;
              void change({ ...now, delai }, setTrustDelay(delai));
            }}
          />
        </li>
        <li>
          <span>
            <strong>{t.quiet}</strong>
            <p>{frenchSpacing(t.quietText)}</p>
          </span>
        </li>
      </ul>
      <div className="mn-boite mn-verrou">
        <LockKeyhole aria-hidden="true" />
        <span>
          <strong className="text-[0.9375rem]">{t.always}</strong>
          <p className="text-[0.8125rem] leading-[1.45] text-muted-foreground">{t.alwaysText}</p>
        </span>
      </div>
    </section>
  );
}
