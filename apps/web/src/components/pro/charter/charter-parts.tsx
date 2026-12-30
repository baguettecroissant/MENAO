import {
  CHARTER_LADDER,
  CHARTER_RULES,
  CHARTER_SCORE_WEIGHTS,
  CHARTER_SECTIONS,
  CHARTER_TEXT,
  ENGAGEMENT_DRAFT,
  ENGAGEMENT_TEXT,
  type CharterSection,
} from "@menao/core";
import { Check } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { LogoMark } from "@/components/brand/logo";
import yard from "@/components/pro/signup/assets/arrivee-bande.avif";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import "./charter.css";

/**
 * Éléments de la charte qualité (ADR 0104) : introduction, en-têtes de section, bandeau des 72 h,
 * score, procédure, engagements de MENAO, encouragement. Un document qu'on lit et qu'on signe : des
 * chiffres, des titres et des filets, ni émoticône ni icône décorative (F-475).
 * Sans état : utilisés par le formulaire de signature et par la relecture de la charte signée.
 */
const T = CHARTER_TEXT;
const t = fr.pro.onboarding.charter;

/** La feuille de la charte, la même partout. */
export const charterSheet =
  "rounded-[1.75rem] border border-border bg-surface p-5 shadow-card sm:p-8";

export const CHARTER_TOTAL = CHARTER_RULES.length;

export function CharterHero({
  howTo,
}: { /** Mode d'emploi de l'écran, s'il diffère (lecture par parties). */ howTo?: string } = {}) {
  return (
    <section className={`${charterSheet} flex flex-col gap-6`}>
      <div className="flex flex-col gap-3">
        <p className="text-sm font-semibold text-primary-strong">{T.eyebrow}</p>
        <h2 className="text-[2rem] leading-[1.02] font-extrabold tracking-[-0.04em] text-balance sm:text-[2.75rem]">
          {T.title}
          <span className="text-primary">{T.titleAccent}</span>
        </h2>
        <p className="max-w-[62ch] text-label">{T.lead}</p>
      </div>
      <ol className="grid gap-x-7 gap-y-5 md:grid-cols-3">
        {T.journey.map((step, i) => (
          <li
            key={step.title}
            className="grid grid-cols-[2.75rem_minmax(0,1fr)] border-t border-border-strong pt-4 md:flex md:flex-col md:gap-3"
          >
            <span
              aria-hidden="true"
              className="font-display text-[2rem] leading-none font-extrabold tracking-tight text-primary md:text-[2.75rem]"
            >
              {i + 1}
            </span>
            <span className="flex flex-col gap-1">
              <b className="text-[1.0625rem] leading-snug">{step.title}</b>
              <span className="text-sm text-label">{step.text}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-2 border-t border-border pt-5 text-sm text-label">
        <p>
          <b className="text-foreground">{T.codeHintStrong}</b>
          {T.codeHintBefore}
          <b className="text-foreground">{CHARTER_RULES[0]?.code}</b>
          {T.codeHintAfter}
        </p>
        <p>{howTo ?? T.howTo(CHARTER_TOTAL)}</p>
      </div>
    </section>
  );
}

export function PrincipleCard() {
  return (
    <div className="flex flex-col gap-1 rounded-[1.5rem] bg-primary-soft px-5 py-4.5 sm:px-8">
      <h3 className="font-semibold">{T.principleTitle}</h3>
      <p className="text-label">{T.principle}</p>
    </div>
  );
}

export function SectionHeader({
  section,
  index,
  state,
}: {
  section: CharterSection;
  index: number;
  state?: ReactNode;
}) {
  return (
    <PartHeader id={`h-${section.id}`} index={index + 1} title={section.title} why={section.why}>
      {state}
    </PartHeader>
  );
}

/** En-tête d'une partie : son numéro en grand, son titre, à quoi elle sert. */
export function PartHeader({
  id,
  index,
  title,
  why,
  children,
}: {
  id: string;
  index?: number;
  title: string;
  why?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2
          id={id}
          className="min-w-0 flex-1 basis-48 text-[1.625rem] leading-[1.08] font-bold tracking-[-0.03em] text-balance sm:text-[2rem]"
        >
          {index !== undefined && <span className="text-primary">{index}. </span>}
          {title}
        </h2>
        {children}
      </div>
      {why && <p className="max-w-[62ch] text-label">{why}</p>}
    </div>
  );
}

/** « Validé », sur une partie acceptée. */
export function ValidatedTag() {
  return (
    <span className="rounded-pill bg-success-soft px-3 py-1.5 text-xs font-bold whitespace-nowrap text-success">
      {t.validated}
    </span>
  );
}

export function KeyBanner() {
  return (
    <div className="mt-5 flex flex-col gap-3 rounded-[1.5rem] bg-primary p-5 text-white sm:flex-row sm:items-center sm:gap-7 sm:p-6">
      <span className="font-display text-[4rem] leading-[0.85] font-extrabold tracking-[-0.05em] whitespace-nowrap">
        {T.keyBig}
      </span>
      <p className="font-medium">{T.keyText}</p>
    </div>
  );
}

export function ScoreBlock() {
  return (
    <div aria-label={t.scoreLabel} role="group" className="mt-5 flex flex-col gap-3.5">
      <p className="font-semibold">{T.scoreTitle}</p>
      {CHARTER_SCORE_WEIGHTS.map((w) => (
        <div
          key={w.key}
          className="grid grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-x-3 gap-y-1.5 text-sm sm:grid-cols-[minmax(0,1fr)_10rem_2.75rem]"
        >
          <span className="max-sm:col-span-2">{w.label}</span>
          <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-primary-soft">
            <span
              className="block h-full rounded-full bg-primary"
              style={{ width: `${w.weight * 2}%` }}
            />
          </span>
          <b className="text-right tabular-nums">{w.weight} %</b>
        </div>
      ))}
      <p className="text-sm text-label">
        {T.scoreNote}
        <b className="text-foreground">{T.scoreElite}</b>.
      </p>
    </div>
  );
}

const LADDER_TONES = {
  info: "bg-primary-soft",
  warning: "bg-warning-soft",
  orange: "bg-[#ffe3cc]",
  danger: "bg-danger-soft",
} as const;

export function Ladder() {
  return (
    <ol className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
      {CHARTER_LADDER.map((step) => (
        <li
          key={step.title}
          className={`flex flex-col gap-1 rounded-[1.25rem] p-4 text-sm ${LADDER_TONES[step.tone]}`}
        >
          <b className="text-base">{step.title}</b>
          <span className="text-label">{step.text}</span>
        </li>
      ))}
    </ol>
  );
}

/** Contenu propre à une section : bandeau des 72 h, score, procédure. */
export function SectionExtras({ section }: { section: CharterSection }) {
  return (
    <>
      {section.key && <KeyBanner />}
      {section.score && <ScoreBlock />}
      {section.ladder && <Ladder />}
    </>
  );
}

/** Une règle : son numéro, son titre, son texte, et sa coche une fois acceptée. */
export function RuleRow({
  code,
  rank,
  title,
  text,
  tag,
  checked,
}: {
  code: string;
  /** Rang dans la partie : les coches arrivent l'une après l'autre. */
  rank: number;
  title: string;
  text: string;
  tag?: string;
  checked: boolean;
}) {
  return (
    <li
      style={{ "--i": String(rank) } as CSSProperties}
      className="grid grid-cols-[2.75rem_minmax(0,1fr)_1.5rem] gap-x-2 border-t border-border py-4 sm:grid-cols-[3.5rem_minmax(0,1fr)_1.75rem] sm:gap-x-3"
    >
      <span className="pt-0.5 text-sm font-bold text-primary-strong tabular-nums">{code}</span>
      <span className="flex min-w-0 flex-col gap-1">
        <b className="leading-snug">
          {title}
          {tag && (
            <span className="ml-2 inline-block rounded-pill bg-warning-soft px-2.5 py-0.5 align-[1px] text-xs font-bold text-warning">
              {tag}
            </span>
          )}
        </b>
        <span className="text-[0.9375rem] leading-relaxed text-label">{frenchSpacing(text)}</span>
      </span>
      {checked && (
        <span
          aria-hidden="true"
          className="oc-tick flex size-6 items-center justify-center rounded-full bg-success text-white"
        >
          <Check className="size-3.5" strokeWidth={3.4} />
        </span>
      )}
    </li>
  );
}

export function PromisesSection({ index }: { index: number }) {
  return (
    <section
      id="engagement"
      aria-labelledby="h-eng"
      className={`${charterSheet} flex scroll-mt-24 flex-col gap-6`}
    >
      <PartHeader id="h-eng" index={index} title={T.promisesTitle} why={T.promisesWhy} />
      <ul className="grid gap-x-10 sm:grid-cols-2">
        {T.promises.map((p) => (
          <li key={p.title} className="flex flex-col gap-1 border-t border-border py-4">
            <b className="leading-snug">{p.title}</b>
            <span className="text-[0.9375rem] leading-relaxed text-label">{p.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Engagement de l'artisan (ADR 0117), signé avec la charte. `children` : la case à cocher du
 * formulaire de signature ; sans, la relecture de l'engagement signé.
 */
export function EngagementBlock({ children }: { children?: ReactNode }) {
  const E = ENGAGEMENT_TEXT;
  return (
    <div
      id="engagement-artisan"
      role="group"
      aria-labelledby="h-eng-artisan"
      className={`${charterSheet} flex scroll-mt-24 flex-col gap-4`}
    >
      <PartHeader id="h-eng-artisan" title={E.title} why={E.why}>
        {ENGAGEMENT_DRAFT && (
          <span className="rounded-pill bg-warning-soft px-3 py-1.5 text-xs font-bold text-warning">
            {E.draft}
          </span>
        )}
      </PartHeader>
      <p className="font-semibold">{E.intro}</p>
      <ul className="flex flex-col">
        {E.items.map((item) => (
          <li key={item} className="flex items-start gap-3 border-t border-border py-3.5">
            <Check
              aria-hidden="true"
              className="mt-1 size-4 shrink-0 text-primary"
              strokeWidth={3}
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>
      {children}
    </div>
  );
}

/** Le mot de bienvenue : la cour ouverte derrière la porte bleue. */
export function CheerSection() {
  return (
    <section
      aria-labelledby="h-cheer"
      className="overflow-hidden rounded-[1.75rem] bg-[#0b2f63] text-white shadow-card"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- déjà légère (règle 13 : pas d'optimisation d'images payante) */}
      <img
        src={yard.src}
        alt=""
        loading="lazy"
        decoding="async"
        className="h-44 w-full object-cover object-[50%_62%] sm:h-64"
      />
      <div className="flex flex-col gap-4 p-6 sm:p-8">
        <h2
          id="h-cheer"
          className="text-[1.75rem] leading-[1.05] font-bold tracking-[-0.03em] text-balance sm:text-[2.25rem]"
        >
          {T.cheerTitle}
        </h2>
        {T.cheer.map((p) => (
          <p key={p} className="max-w-[64ch] text-white/90">
            {p}
          </p>
        ))}
        <ul className="grid sm:grid-cols-3 sm:gap-x-7">
          {T.cheerTrio.map((item) => (
            <li
              key={item.text}
              className="border-t border-white/30 py-3.5 font-display text-lg leading-tight font-bold"
            >
              {item.text}
            </li>
          ))}
        </ul>
        <p className="font-semibold">{T.cheerSign}</p>
      </div>
    </section>
  );
}

/** Le sceau de MENAO, sur la charte signée. */
export function CharterSeal() {
  return (
    <span
      aria-hidden="true"
      className="oc-seal flex size-28 -rotate-6 items-center justify-center rounded-full border-2 border-white bg-primary outline-4 outline-primary"
    >
      <LogoMark tone="white" className="h-auto w-16" />
    </span>
  );
}

export { CHARTER_SECTIONS };
