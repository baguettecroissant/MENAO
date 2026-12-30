"use client";

import {
  createVisit,
  VISIT_TOLD_MAX,
  VISIT_TOPICS,
  VISIT_WANTS,
  visitRequest,
  visitTopics,
  type VisitWant,
} from "@menao/core";
import { Check, Mic, Pause } from "lucide-react";
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { MicLevel } from "@/components/project/mic-level";
import { useAssistant } from "@/components/pro/assistant";
import { Button, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { visitDevice } from "@/lib/artisan/listen";
import { frenchSpacing } from "@/lib/site/typography";
import "./talk.css";

const t = fr.pro.agent.visit;

/**
 * Raconter une visite en repartant de chez le client (F-485, ADR 0646). Le récit part par morceaux,
 * coupés dans un silence : quand il a fini de parler, le texte est déjà là. Il le relit, choisit ce que
 * l'assistante prépare, et le lui donne.
 */
export function VisitStory({
  onGive,
  draft,
  onDraft,
}: {
  /** La demande est prête. */
  onGive: (request: string) => void;
  /** Récit gardé quand la fenêtre se ferme en route. */
  draft: string;
  onDraft: (told: string) => void;
}) {
  const { name } = useAssistant();
  const [level, setLevel] = useState(0);
  const [visit] = useState(() =>
    createVisit(
      visitDevice((now) => setLevel((before) => (Math.abs(before - now) > 0.05 ? now : before))),
      draft,
    ),
  );
  const { mode, told, seconds, trouble, room } = useSyncExternalStore(
    visit.subscribe,
    visit.view,
    visit.view,
  );
  const [wants, setWants] = useState<readonly VisitWant[]>(VISIT_WANTS);
  const seen = visitTopics(told);
  // Fenêtre fermée en route : ce qui est écrit reste.
  const keep = useEffectEvent(onDraft);
  useEffect(() => keep(told), [told]);
  useEffect(() => () => visit.leave(), [visit]);

  const reviewing = mode === "relit";
  return (
    <div className="vi">
      <div className="vi-body">
        {reviewing ? (
          <>
            <div className="flex flex-col gap-1">
              <label htmlFor="visite-recit" className="text-lg font-bold">
                {t.review}
              </label>
              <p className="text-[0.9375rem] text-muted-foreground">
                {frenchSpacing(told ? t.reviewHint : t.nothing)}
              </p>
            </div>
            <textarea
              id="visite-recit"
              value={told}
              maxLength={VISIT_TOLD_MAX}
              onChange={(event) => visit.edit(event.target.value)}
              className={`${inputClasses} field-sizing-content max-h-[22rem] min-h-40 resize-none rounded-[1.125rem] py-3 leading-normal`}
            />
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-1 text-base font-bold">{t.wantsTitle}</legend>
              {VISIT_WANTS.map((want) => (
                <label key={want} className="flex min-h-12 items-center gap-3 text-[0.9375rem]">
                  <input
                    type="checkbox"
                    checked={wants.includes(want)}
                    onChange={(event) =>
                      setWants((now) =>
                        event.target.checked ? [...now, want] : now.filter((w) => w !== want),
                      )
                    }
                    className="size-5.5 shrink-0 accent-primary"
                  />
                  {t.wants[want]}
                </label>
              ))}
            </fieldset>
          </>
        ) : (
          <>
            <p className="text-lg leading-snug font-medium">{frenchSpacing(t.lead)}</p>
            {mode !== "avant" && (
              <div className="flex items-end gap-3">
                <p className="vi-clock" aria-hidden="true">
                  {t.clock(seconds)}
                </p>
                <p
                  role="status"
                  className="flex items-center gap-2 pb-1 font-semibold text-muted-foreground"
                >
                  {mode === "ecoute" && <MicLevel level={level} />}
                  {mode === "ecoute" ? t.listening : mode === "ecrit" ? t.writing : t.paused}
                </p>
              </div>
            )}
            <div className="flex flex-col gap-2.5">
              <h3 className="font-sans text-base font-bold">{t.topicsTitle}</h3>
              <ul className="vi-topics">
                {VISIT_TOPICS.map((topic) => (
                  <li key={topic} data-said={seen.includes(topic) || undefined}>
                    <span aria-hidden="true">
                      <Check className="size-3.5" strokeWidth={3} />
                    </span>
                    <span>
                      {t.topics[topic]}
                      {seen.includes(topic) && <span className="sr-only"> : {t.topicSaid}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            {told && <p className="vi-told">{frenchSpacing(told)}</p>}
          </>
        )}
      </div>
      <div className="vi-foot">
        {trouble && (
          <p role="alert" className="text-sm font-medium text-danger">
            {frenchSpacing(t.troubles[trouble])}
          </p>
        )}
        {mode === "avant" && (
          <Button type="button" onClick={() => void visit.start()}>
            <Mic aria-hidden="true" className="size-5" />
            {t.start}
          </Button>
        )}
        {(mode === "ecoute" || mode === "pause" || mode === "ecrit") && (
          <div className="grid grid-cols-2 gap-2.5">
            <Button
              type="button"
              variant="secondary"
              disabled={mode === "ecrit"}
              onClick={() => (mode === "pause" ? void visit.start() : visit.pause())}
            >
              {mode === "pause" ? (
                <Mic aria-hidden="true" className="size-5" />
              ) : (
                <Pause aria-hidden="true" className="size-5" />
              )}
              {mode === "pause" ? t.resume : t.pause}
            </Button>
            <Button type="button" disabled={mode === "ecrit"} onClick={() => void visit.finish()}>
              {t.done}
            </Button>
          </div>
        )}
        {reviewing && (
          <>
            <Button
              type="button"
              disabled={!told.trim()}
              onClick={() => {
                onDraft("");
                onGive(visitRequest(told, wants));
              }}
            >
              {t.send(name)}
            </Button>
            {room && (
              <Button type="button" variant="ghost" onClick={() => void visit.start()}>
                <Mic aria-hidden="true" className="size-5" />
                {t.more}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
