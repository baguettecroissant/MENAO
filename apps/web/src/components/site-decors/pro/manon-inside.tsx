import type { CSSProperties } from "react";
import { Check, CircleCheck } from "lucide-react";
import { RealObject } from "@/components/objects/objects";
import { Headline } from "@/components/pro-landing/headline";
import { DemoPanel } from "@/components/pro-landing/tool-demos";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.pro.landing.featureVisuals.inside;
const chat = fr.pro.landing.agents.chat;
const at = (ms: number) => ({ "--d": ms }) as CSSProperties;

/**
 * La discussion avec Manon, comme dans l'espace de l'artisan : deux demandes faites aussitôt, puis
 * un message au client qui attend son accord. Décorative : le texte à côté dit tout.
 */
function ManonDemo() {
  return (
    <DemoPanel className="bg-[#d5e0ff]">
      <div className="mx-auto flex w-full max-w-[30rem] flex-col gap-3 rounded-[1.5rem] bg-background p-4 shadow-[0_24px_60px_-20px_rgb(20_40_120/0.35)] sm:p-6">
        <span className="flex items-center gap-3 border-b border-foreground/10 pb-3">
          <RealObject name="sonnette" className="size-11" />
          <span className="flex flex-col">
            <span className="font-bold">{chat.name}</span>
            <span className="text-sm text-muted-foreground">{chat.role}</span>
          </span>
        </span>
        {chat.turns.map((turn, i) => (
          <span key={turn.ask} className="flex flex-col gap-2.5">
            <Ask d={300 + i * 1000}>{turn.ask}</Ask>
            <span
              className="pl-in flex items-center gap-3 self-start rounded-2xl bg-surface px-4 py-3"
              style={at(800 + i * 1000)}
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
                <Check strokeWidth={3} className="size-4" />
              </span>
              <span className="flex flex-col">
                <span className="font-bold">{turn.done}</span>
                <span className="text-sm text-label">{turn.detail}</span>
              </span>
            </span>
          </span>
        ))}
        <Ask d={2300}>{chat.confirm.ask}</Ask>
        <span
          className="pl-in flex flex-col gap-3 rounded-2xl bg-surface p-4 ring-2 ring-primary/35"
          style={at(2800)}
        >
          <span className="font-bold">{chat.confirm.title}</span>
          <span className="rounded-xl bg-background px-3.5 py-3 text-[0.9375rem] leading-relaxed">
            {chat.confirm.text}
          </span>
          <span className="flex items-center gap-4 font-semibold">
            <span className="rounded-full bg-primary px-6 py-2.5 text-white">
              {chat.confirm.send}
            </span>
            <span className="text-label">{chat.confirm.skip}</span>
          </span>
        </span>
      </div>
    </DemoPanel>
  );
}

function Ask({ children, d }: { children: string; d: number }) {
  return (
    <span
      className="pl-in max-w-[85%] self-end rounded-2xl rounded-br-md bg-foreground px-4 py-2.5 text-surface"
      style={at(d)}
    >
      {children}
    </span>
  );
}

/** Manon dans MENAO (F-432, ADR 0600), sur sa page : ce qu'elle fait, ce qu'elle laisse à l'artisan. */
export function ManonInside({ id }: { id: string }) {
  return (
    <section
      aria-labelledby={id}
      className="sd-wrap grid items-center gap-10 pt-24 lg:grid-cols-2 lg:gap-20 lg:pt-44"
    >
      <div className="flex flex-col gap-6">
        <Headline id={id} title={t.title} />
        <p className="text-[1.0625rem] leading-relaxed text-pretty text-label lg:text-xl lg:leading-relaxed">
          {frenchSpacing(t.text)}
        </p>
        <ul className="flex flex-col gap-3.5 lg:text-lg">
          {[...t.points, t.availability].map((point) => (
            <li key={point} className="flex gap-3">
              <CircleCheck aria-hidden="true" className="mt-1 size-5 shrink-0 text-success" />
              <span className="text-pretty">{frenchSpacing(point)}</span>
            </li>
          ))}
        </ul>
      </div>
      <ManonDemo />
    </section>
  );
}
