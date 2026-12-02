import {
  ArrowLeft,
  Lock,
  MessageSquare,
  PenLine,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { focusRing, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";

const t = fr.authShell;

export type AuthPanel = keyof typeof t.panel;

const PANEL_ICONS = {
  client: [Search, MessageSquare, PenLine],
  nouveau: [ShieldCheck, Search, Sparkles],
  pro: [Search, PenLine, ShieldCheck],
} as const;

/**
 * Coque des pages de connexion et d'inscription (F-228, ADR 0426) : à gauche le formulaire sous
 * un en-tête réduit au logo et au retour vers le site ; à droite, sur ordinateur, un panneau
 * bleu nuit illustré qui dit ce qui attend derrière. Sur téléphone, le formulaire seul.
 */
export function AuthPage({
  title,
  intro,
  context,
  contextIcon = "lock",
  panel = "client",
  proLine = true,
  children,
}: {
  /** Absent : la page pose elle-même son titre (`AuthHeading`), qui change d'une étape à l'autre. */
  title?: string;
  intro?: ReactNode;
  /** Pastille au-dessus du titre : pourquoi on se connecte. */
  context?: string | null;
  contextIcon?: "lock" | "sparkles";
  panel?: AuthPanel;
  /** Ligne du bas qui oriente les artisans. */
  proLine?: boolean;
  children: ReactNode;
}) {
  const content = t.panel[panel];
  return (
    <div className="flex min-h-dvh flex-1 bg-background">
      <div className="flex min-w-0 flex-1 flex-col px-5 pt-4 pb-6 sm:px-10 lg:px-14 lg:pt-8 lg:pb-7">
        <header className="flex items-center justify-between">
          <Link href="/" aria-label={t.home} className={`rounded-md ${focusRing}`}>
            <Logo />
          </Link>
          <Link
            href="/"
            className={`inline-flex min-h-touch items-center gap-2 rounded-md text-sm font-semibold text-label hover:text-foreground ${focusRing}`}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t.back}
          </Link>
        </header>
        <main className="flex flex-1 items-start justify-center py-8 lg:items-center lg:py-10">
          <div className="flex w-full max-w-[26.25rem] flex-col gap-5">
            {title && (
              <AuthHeading
                title={title}
                intro={intro}
                context={context}
                contextIcon={contextIcon}
              />
            )}
            {children}
          </div>
        </main>
        {proLine && (
          <p className="text-center text-sm text-muted-foreground">
            {t.proQuestion} {t.proHere} <TextLink href="/pro">{t.proLink}</TextLink>
          </p>
        )}
      </div>
      <aside
        aria-label={content.title}
        className="sticky top-4 m-4 hidden h-[calc(100dvh-2rem)] w-[41rem] max-w-[46%] shrink-0 flex-col self-start overflow-hidden rounded-[1.75rem] bg-foreground text-white lg:flex"
      >
        {/* Illustration statique, sans optimisation d'image payante (règle 13). */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/connexion/panneau.webp"
          alt={t.panelAlt}
          width={800}
          height={1200}
          className="mt-3 min-h-0 w-full flex-1 object-contain"
        />
        <div className="flex flex-col gap-4 px-12 pt-2 pb-11">
          <h2 className="font-display text-[1.75rem] leading-[1.15] font-bold tracking-[-0.02em]">
            {content.title}
          </h2>
          <ul className="flex flex-col gap-4">
            {content.lines.map(([strong, rest], i) => {
              const Icon = PANEL_ICONS[panel][i] ?? Search;
              return (
                <li key={strong} className="flex items-center gap-3.5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#f4b740]">
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <span className="text-base text-[#dfe4f3]">
                    <b className="font-semibold text-white">{strong}</b> {rest}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </aside>
    </div>
  );
}

/** Pastille, titre et phrase d'introduction d'une page de connexion. */
export function AuthHeading({
  title,
  intro,
  context,
  contextIcon = "lock",
}: {
  title: string;
  intro?: ReactNode;
  context?: string | null;
  contextIcon?: "lock" | "sparkles";
}) {
  const ContextIcon = contextIcon === "sparkles" ? Sparkles : Lock;
  return (
    <>
      {context && (
        <p className="inline-flex items-center gap-2 self-start rounded-full bg-primary-soft px-3 py-1.5 text-[0.8125rem] font-semibold text-primary-strong">
          <ContextIcon aria-hidden="true" className="size-3.5" />
          {context}
        </p>
      )}
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-[2rem] leading-[1.05] font-extrabold tracking-[-0.035em] sm:text-[2.5rem]">
          {title}
        </h1>
        {intro && <p className="text-base text-muted-foreground">{intro}</p>}
      </div>
    </>
  );
}
