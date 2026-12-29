import { type AgentMissionStep, type AgentSource } from "@menao/core";
import { Check, Minus } from "lucide-react";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.pro.agent;

function Mark({ state }: { state: AgentMissionStep["etat"] }) {
  const base = "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full";
  if (state === "faite") {
    return (
      <span aria-hidden="true" className={`${base} bg-success-soft text-success`}>
        <Check className="size-3.5" strokeWidth={3} />
      </span>
    );
  }
  if (state === "bloquee") {
    return (
      <span aria-hidden="true" className={`${base} bg-warning-soft text-warning`}>
        <Minus className="size-3.5" strokeWidth={3} />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${base} border-2 ${state === "en_cours" ? "border-primary motion-safe:animate-pulse" : "border-border-strong"}`}
    />
  );
}

/** Longue demande menée en plusieurs étapes (F-472) : où elle en est, et ce qui a bloqué. */
export function MissionSteps({ steps }: { steps: readonly AgentMissionStep[] }) {
  if (steps.length === 0) return null;
  return (
    <ol
      aria-label={t.mission.label}
      className="flex flex-col gap-2.5 rounded-[1.125rem] border border-border bg-surface px-4 py-3.5"
    >
      {steps.map((step) => (
        <li key={step.texte} className="flex items-start gap-2.5 text-[0.9375rem]">
          <Mark state={step.etat} />
          <span className="flex min-w-0 flex-col">
            <span className={step.etat === "a_faire" ? "text-muted-foreground" : ""}>
              {frenchSpacing(step.texte)}
              <span className="sr-only"> ({t.mission.states[step.etat]})</span>
            </span>
            {step.note && (
              <span className="text-sm text-muted-foreground">{frenchSpacing(step.note)}</span>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Pages web d'où vient la réponse. */
export function Sources({ list }: { list: readonly AgentSource[] }) {
  if (list.length === 0) return null;
  return (
    <p className="flex flex-col gap-0.5 px-1 text-sm text-muted-foreground">
      <span>{t.sources}</span>
      {list.map(({ titre, url }) => (
        <a
          key={url}
          href={url}
          target="_blank"
          rel="noreferrer nofollow"
          className={`truncate rounded font-medium text-primary-strong hover:underline ${focusRing}`}
        >
          {titre}
        </a>
      ))}
    </p>
  );
}
