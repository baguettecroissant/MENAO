"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { BellRing, Check, PenLine, ReceiptText } from "lucide-react";
import { RealObject } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.pro.landing.agents;

/** Résultat de l'assistant, en vert, au bas de sa carte. */
function Done({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center gap-2 text-[0.9375rem] font-bold text-success">
      <span className="flex size-6 items-center justify-center rounded-full bg-success text-white">
        <Check strokeWidth={3} className="size-3.5" />
      </span>
      {children}
    </span>
  );
}

function Call() {
  return (
    <>
      <span className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-bold text-white">
          M
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-bold">{t.callTitle}</span>
          <span className="text-sm text-muted-foreground">{t.callMeta}</span>
        </span>
      </span>
      <span className="rounded-2xl bg-background px-4 py-3 text-[0.9375rem] leading-relaxed text-label">
        {t.callText}
      </span>
      <Done>{t.callStatus}</Done>
    </>
  );
}

function Draft() {
  return (
    <>
      <span className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-white">
          <PenLine className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-bold">{t.draftTitle}</span>
          <span className="text-sm text-muted-foreground">{t.draftTime}</span>
        </span>
      </span>
      <span className="flex flex-col gap-2.5 rounded-2xl bg-background px-4 py-4">
        {[86, 64, 92, 72, 80, 58].map((width) => (
          <span key={width} className="flex items-center justify-between">
            <span
              className="h-2 rounded-full bg-foreground/14"
              style={{ width: `${width * 0.62}%` }}
            />
            <span className="h-2 w-[14%] rounded-full bg-primary/45" />
          </span>
        ))}
      </span>
      <span className="text-[0.9375rem] text-label">{t.draftText}</span>
    </>
  );
}

function Receipt() {
  return (
    <>
      <span className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-white">
          <ReceiptText className="size-5" />
        </span>
        <span className="font-bold">{t.receiptTitle}</span>
      </span>
      <span className="flex flex-col rounded-2xl bg-background px-4">
        {t.receiptRows.map((row) => (
          <span
            key={row.label}
            className="flex justify-between gap-3 border-b border-foreground/8 py-3 text-[0.9375rem] last:border-0"
          >
            <span className="text-label">{row.label}</span>
            <span className="font-bold whitespace-nowrap tabular-nums">{row.value}</span>
          </span>
        ))}
      </span>
      <Done>{t.receiptStatus}</Done>
    </>
  );
}

function Reminders() {
  return (
    <>
      {t.reminders.map((reminder) => (
        <span key={reminder.title} className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-strong">
            <BellRing className="size-[1.125rem]" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-bold">{reminder.title}</span>
            <span className="text-sm text-muted-foreground">{reminder.text}</span>
          </span>
          <Check strokeWidth={3} className="size-5 shrink-0 text-success" />
        </span>
      ))}
    </>
  );
}

/** Manon dans MENAO (F-432) : ce qu'on lui a demandé, et ce qui est fait. */
function Chat() {
  return (
    <>
      <span className="flex items-center gap-3">
        <RealObject name="sonnette" className="size-11 shrink-0" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-bold">{t.chat.name}</span>
          <span className="text-sm text-muted-foreground">{t.chat.role}</span>
        </span>
      </span>
      {t.chat.turns.map((turn) => (
        <span key={turn.ask} className="flex flex-col gap-2">
          <span className="self-end rounded-2xl rounded-br-md bg-foreground px-3.5 py-2 text-[0.9375rem] text-surface">
            {turn.ask}
          </span>
          <Done>{turn.done}</Done>
        </span>
      ))}
    </>
  );
}

const CARDS = [Call, Chat, Draft, Receipt, Reminders];

/**
 * Les assistants (F-348). Grand écran : la liste à gauche, et la carte de l'assistant choisi
 * au-dessus du chantier ; la liste avance seule tant que rien n'est choisi, s'arrête au survol et au
 * clavier, et ne bouge pas si la personne a demandé moins de mouvement (la barre d'avancement, en
 * CSS, donne le rythme). Téléphone : une carte par écran, à faire glisser.
 */
export function AgentsStage() {
  const list = useRef<HTMLUListElement>(null);
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!list.current) return;
    const observer = new IntersectionObserver(
      (entries) => setSeen(entries.some((entry) => entry.isIntersecting)),
      { threshold: 0.4 },
    );
    observer.observe(list.current);
    return () => observer.disconnect();
  }, []);

  return (
    <ul
      ref={list}
      data-auto={auto || undefined}
      data-seen={seen || undefined}
      className="pl-agents -mx-5 flex snap-x snap-mandatory [scrollbar-width:none] scroll-px-5 gap-3 overflow-x-auto px-5 pb-2 sm:-mx-10 sm:scroll-px-10 sm:px-10 lg:static lg:mx-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:p-0 [&::-webkit-scrollbar]:hidden"
    >
      {t.items.map((item, i) => {
        const Card = CARDS[i];
        return (
          <li
            key={item.title}
            data-on={i === active || undefined}
            className="pl-agent group/agent flex w-[min(21.5rem,84vw)] shrink-0 snap-start flex-col gap-5 rounded-[1.75rem] bg-(--agent-chip) p-3 pb-6 lg:block lg:w-auto lg:rounded-none lg:bg-transparent lg:p-0"
          >
            <div className="px-3 lg:relative lg:overflow-hidden lg:rounded-[1.25rem] lg:px-6 lg:py-3 lg:transition-colors lg:duration-300 lg:group-data-on/agent:bg-(--agent-on) lg:hover:bg-(--agent-hover)">
              <h3 className="text-[1.375rem] leading-tight font-bold tracking-[-0.02em] lg:text-2xl">
                <button
                  type="button"
                  aria-pressed={i === active}
                  onClick={() => {
                    setActive(i);
                    setAuto(false);
                  }}
                  className="text-left after:absolute after:inset-0 after:rounded-[1.25rem] focus-visible:outline-none focus-visible:after:ring-4 focus-visible:after:ring-(--agent-ring) focus-visible:after:ring-inset max-lg:pointer-events-none lg:cursor-pointer"
                >
                  {frenchSpacing(item.title)}
                </button>
              </h3>
              <p className="mt-1.5 text-base leading-relaxed text-pretty">
                {frenchSpacing(item.text)}
              </p>
              <span
                aria-hidden="true"
                className="pl-agent-bar absolute inset-x-0 bottom-0 h-[0.1875rem] bg-(--agent-bar)"
                onAnimationEnd={() => setActive((i + 1) % t.items.length)}
              />
            </div>
            {Card && (
              <div
                aria-hidden="true"
                className="pl-agent-card order-first min-h-[15.5rem] lg:absolute lg:right-(--agent-right) lg:bottom-(--agent-bottom) lg:min-h-0 lg:w-(--agent-width)"
              >
                <div className="pl-hover flex h-full flex-col justify-center gap-4 rounded-[1.5rem] bg-surface p-5 text-foreground shadow-[0_30px_70px_-20px_rgb(10_24_90/0.6)] lg:h-auto">
                  <Card />
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
