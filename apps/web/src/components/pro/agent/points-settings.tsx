"use client";

import {
  AGENT_EVENING_TIMES,
  AGENT_MORNING_HOURS,
  type AgentPreferences,
  clockSaid,
} from "@menao/core";
import { MessageSquare, Phone } from "lucide-react";
import Link from "next/link";
import { type ReactNode, use, useId, useState } from "react";
import { useAssistant } from "@/components/pro/assistant";
import { Toggle } from "@/components/pro/toggle";
import { focusRing } from "@/components/ui";
import { ProSpaceContext } from "@/components/pro/app/space-context";
import { fr } from "@/i18n/fr";
import { voiceIncluded } from "@/lib/artisan/assistant-voice";
import type { AnyRoute } from "@/lib/route";
import { frenchSpacing } from "@/lib/site/typography";
import "./habits.css";

const t = fr.pro.agent.memory;
const locked = fr.pro.agent.talk;

/** Cinq heures à toucher. */
function Hours({
  label,
  list,
  value,
  onPick,
}: {
  label: string;
  /** En minutes depuis minuit. */
  list: readonly number[];
  value: number;
  onPick: (minutes: number) => void;
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className="ha-h">
      {list.map((minutes) => (
        <label key={minutes}>
          <input
            type="radio"
            name={name}
            checked={value === minutes}
            onChange={() => onPick(minutes)}
            className="sr-only"
          />
          {frenchSpacing(clockSaid(minutes))}
        </label>
      ))}
    </div>
  );
}

/** Un point : en route ou non, écrit ou à voix haute, et son heure. */
function Point({
  title,
  text,
  on,
  onToggle,
  calls,
  onCalls,
  children,
}: {
  title: string;
  text: string;
  on: boolean;
  onToggle: (on: boolean) => void;
  /** `undefined` : elle ne peut qu'écrire ici. */
  calls?: boolean;
  onCalls: (calls: boolean) => void;
  children: ReactNode;
}) {
  const { il } = useAssistant();
  return (
    <li>
      <Toggle title={title} text={frenchSpacing(text)} checked={on} onChange={onToggle} />
      {on && calls !== undefined && (
        <div role="group" aria-label={title} className="mn-choix ha-choix">
          {(
            [
              [false, MessageSquare, t.writes(il)],
              [true, Phone, t.calls(il)],
            ] as const
          ).map(([value, Icon, label]) => (
            <button
              key={label}
              type="button"
              aria-pressed={calls === value}
              onClick={() => calls !== value && onCalls(value)}
              className={focusRing}
            >
              <Icon aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      )}
      {on && children}
    </li>
  );
}

/**
 * « Quand vous faites le point » (F-510, ADR 0669) : soir et matin, chacun son interrupteur, son
 * heure, et s'il s'écrit ou s'il se fait à voix haute. Les appels sont éteints tant qu'il ne les
 * choisit pas.
 */
export function PointsSettings({
  settings,
  onChange,
  worker,
  patron,
}: {
  settings: AgentPreferences;
  onChange: (change: Partial<AgentPreferences>) => Promise<void>;
  /** Un ouvrier n'a que le point du matin, écrit. */
  worker: boolean;
  patron: boolean;
}) {
  // Logiciel seul (F-515) : la voix est une option, pas une formule.
  const option = use(ProSpaceContext)?.software ? fr.pro.software.locked : null;
  const { il, voice } = useAssistant();
  const title = useId();
  const [refused, setRefused] = useState(false);
  const { points } = settings;
  const callable = points && !worker;
  const choose = (change: Partial<NonNullable<typeof points>>) => {
    if (!points) return;
    if ((change.soir_appel || change.matin_appel) && !points.appels) return setRefused(true);
    setRefused(false);
    void onChange({ points: { ...points, ...change } });
    if (change.soir_appel || change.matin_appel) void voiceIncluded();
  };
  const rings = (settings.soir && points?.soir_appel) || (settings.matin && points?.matin_appel);
  const evening = points?.soir_appel
    ? voice.gender === "m"
      ? t.eveningTextHe
      : t.eveningText
    : t.eveningWritten;
  return (
    <section aria-labelledby={title} className="ha">
      <h3 id={title}>{t.moments}</h3>
      <ul className="ha-l">
        {!worker && (
          <Point
            title={t.evening}
            text={evening}
            on={settings.soir}
            onToggle={(soir) => void onChange({ soir })}
            calls={callable ? points.soir_appel : undefined}
            onCalls={(soir_appel) => choose({ soir_appel })}
          >
            {points && (
              <Hours
                label={t.hour(t.evening)}
                list={AGENT_EVENING_TIMES}
                value={points.soir_a}
                onPick={(at) =>
                  choose({ soir_a: AGENT_EVENING_TIMES.find((time) => time === at) ?? 1110 })
                }
              />
            )}
          </Point>
        )}
        <Point
          title={t.morning}
          text={t.morningText}
          on={settings.matin}
          onToggle={(matin) => void onChange({ matin })}
          calls={callable ? points.matin_appel : undefined}
          onCalls={(matin_appel) => choose({ matin_appel })}
        >
          <Hours
            label={t.hour(t.morning)}
            list={AGENT_MORNING_HOURS.map((hour) => hour * 60)}
            value={settings.heure * 60}
            onPick={(at) => void onChange({ heure: at / 60 })}
          />
        </Point>
        {refused && (
          <li role="alert" className="text-[0.9375rem]">
            <span>
              {frenchSpacing(option?.voice ?? locked.troubles.formule)}{" "}
              {patron && (
                <Link
                  href={"/pro/entreprise/formule" as AnyRoute}
                  className={`font-semibold text-primary-strong underline-offset-2 hover:underline ${focusRing}`}
                >
                  {option?.voiceCta ?? locked.plans}
                </Link>
              )}
            </span>
          </li>
        )}
        {rings && (
          <li>
            <div>
              <strong>{t.once(il)}</strong>
              <small>{frenchSpacing(t.onceText(il))}</small>
            </div>
          </li>
        )}
      </ul>
    </section>
  );
}
