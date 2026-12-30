"use client";

import {
  agentInstant,
  agentTime,
  departureSaid,
  minutesToTime,
  parisDateTime,
  type AdviceReason,
  type AdviceSlot,
  type PlanChange,
  type PlanDay,
  type Preparation,
  type ReviewFigure,
} from "@menao/core";
import { ArrowRight, Check, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type TextareaHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { PHONE, usePhoneWindow } from "@/components/assistant/use-phone-window";
import { AssistantFace } from "@/components/pro/assistant";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { appTheme } from "@/lib/fonts";
import { frenchSpacing } from "@/lib/site/typography";
import { cancelPreparation } from "@/lib/artisan/preparations-client";
import { useBoardRefresh, useNow } from "./use-board";

const t = fr.pro.agent.board;

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const clock = (iso: string) =>
  agentTime(minutesToTime(parisDateTime(new Date(iso)).minutes));

/** Panneau de l'assistante : plein écran au téléphone, à la place de la discussion sur ordinateur. */
export function BoardPanel({
  title,
  detail,
  onClose,
  children,
}: {
  title: string;
  detail: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const { closing, close } = usePhoneWindow(ref, onClose);
  const [phone] = useState(() => window.matchMedia(PHONE).matches);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);
  return createPortal(
    <div className={appTheme} data-agent>
      <section
        ref={ref}
        role="dialog"
        tabIndex={-1}
        aria-modal={phone || undefined}
        aria-label={title}
        data-closing={closing || undefined}
        className="mn-panneau animate-menao-assistant fixed inset-0 z-50 flex h-dvh flex-col overflow-hidden bg-background text-left text-foreground outline-none max-sm:data-closing:top-0! max-sm:data-closing:h-dvh! sm:inset-auto sm:right-5 sm:bottom-5 sm:h-[min(46rem,calc(100dvh-2.5rem))] sm:w-[27rem] sm:rounded-[1.5rem] sm:border sm:border-border sm:shadow-[0_30px_70px_-20px_rgb(17_23_40/0.4)] 3xl:w-[30rem] print:hidden"
      >
        <header className="flex items-center gap-3 border-b border-border bg-surface pt-[max(0.75rem,env(safe-area-inset-top))] pr-2.5 pb-3 pl-4">
          <AssistantFace className="size-10" />
          <span className="flex min-w-0 flex-1 flex-col">
            <h2 className="font-sans text-base leading-tight font-bold">{title}</h2>
            <span className="truncate text-[0.9375rem] text-muted-foreground">{detail}</span>
          </span>
          <button
            type="button"
            onClick={close}
            aria-label={t.close}
            className={`grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-background ${focusRing}`}
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </header>
        {children}
      </section>
    </div>,
    document.body,
  );
}

export function Box({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="mn-boite">
      {title && <h4>{title}</h4>}
      {children}
    </div>
  );
}

/** Deux ou trois chiffres, le plus parlant d'abord. */
export function Figures({ list }: { list: readonly ReviewFigure[] }) {
  return (
    <dl className="mn-chiffres">
      {list.map(({ nom, valeur, detail, ton }) => (
        <div key={nom} className={ton}>
          <dt>{frenchSpacing(nom)}</dt>
          <dd>
            <b>{frenchSpacing(valeur)}</b>
            {detail && <small>{frenchSpacing(detail)}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Raisons d'un avis, cochées ; `next` : des choses à faire, donc une flèche et non une coche. */
export function Reasons({ list, next }: { list: readonly AdviceReason[]; next?: boolean }) {
  const Icon = next ? ArrowRight : Check;
  return (
    <ul className="mn-pts">
      {list.map(({ texte, attention }) => (
        <li key={texte} className={attention ? "w" : next ? "n" : undefined}>
          {attention ? <TriangleAlert aria-hidden="true" /> : <Icon aria-hidden="true" />}
          <span>{frenchSpacing(texte)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Créneaux à laisser ou à retirer d'un toucher. */
export function Slots({
  list,
  chosen,
  onChange,
}: {
  list: readonly AdviceSlot[];
  chosen: readonly string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <div className="mn-puces">
      {list.map(({ debut, detail }) => {
        const on = chosen.includes(debut);
        return (
          <button
            key={debut}
            type="button"
            aria-pressed={on}
            onClick={() =>
              onChange(
                on
                  ? chosen.filter((d) => d !== debut)
                  : list.map((s) => s.debut).filter((d) => d === debut || chosen.includes(d)),
              )
            }
            className={`mn-puce ${focusRing}`}
          >
            <i aria-hidden="true">
              <Check strokeWidth={3} />
            </i>
            <span>
              {frenchSpacing(capital(agentInstant(debut)).replace(" à ", ", "))}
              <small>{frenchSpacing(detail)}</small>
            </span>
          </button>
        );
      })}
    </div>
  );
}

const LETTER = ["D", "L", "M", "M", "J", "V", "S"];
const DAY_CLASS: Record<PlanDay["etat"], string> = {
  travail: "t",
  ajoute: "n",
  libere: "v",
  vide: "",
};
const sayDays = (days: readonly PlanDay[]) =>
  days
    .filter((d) => d.etat === "travail" || d.etat === "ajoute")
    .map((d) => Number(d.date.slice(8)))
    .join(", ");

/** Jours travaillés avant et après, sur la même semaine. */
export function Plan({ plan }: { plan: PlanChange }) {
  return (
    <div className="mn-plan">
      {(
        [
          [t.before, plan.avant],
          [t.after, plan.apres],
        ] as const
      ).map(([label, days]) => (
        <div key={label} className="contents">
          <span>{label}</span>
          <div className="mn-jours" role="img" aria-label={sayDays(days)}>
            {days.map((d) => (
              <span key={d.date} className={DAY_CLASS[d.etat]}>
                {LETTER[new Date(`${d.date}T12:00:00Z`).getUTCDay()]}
                <b>{Number(d.date.slice(8))}</b>
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function MessageField(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={3} {...props} className="mn-texte" />;
}

/** Bandeau vert : c'est décidé, ça part bientôt, et ça s'arrête encore. */
export function Leaving({
  text,
  detail,
  onCancel,
  big = false,
}: {
  text: string;
  detail?: string;
  onCancel?: () => Promise<string | null>;
  big?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div role="status" className={`mn-parti ${big ? "g" : ""}`}>
      <span>
        {frenchSpacing(text)}
        {(error ?? detail) && (
          <small className={error ? "text-danger!" : undefined}>
            {frenchSpacing(error ?? detail ?? "")}
          </small>
        )}
      </span>
      {onCancel && (
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(await onCancel());
            setBusy(false);
          }}
          className={focusRing}
        >
          {t.cancel}
        </button>
      )}
    </div>
  );
}

/** Départ d'une préparation, avec son heure et « Annuler ». */
export function LeavingPreparation({
  p,
  text,
  detail,
  big,
}: {
  p: Preparation;
  text: string;
  detail?: (when: string) => string;
  big?: boolean;
}) {
  const now = useNow();
  const refresh = useBoardRefresh();
  const when = p.le ? departureSaid(p.le, now) : "";
  return (
    <Leaving
      big={big}
      text={text}
      detail={(detail ?? t.leaves)(when)}
      onCancel={async () => {
        const error = await cancelPreparation(p.id);
        await refresh();
        return error;
      }}
    />
  );
}
