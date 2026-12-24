import { ArrowLeft, Lock, Sparkles } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { focusRing, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { AccessPhoto } from "./access-photo";

const t = fr.authShell;

export type AuthPanel = keyof typeof t.panel;

/**
 * Coque des pages de connexion et d'inscription (F-228, ADR 0426) : le formulaire sur une fiche,
 * sous un en-tête réduit au logo et au retour vers le site ; à côté, la porte bleue de MENAO, où
 * s'écrit ce qui attend derrière. Sur téléphone, la porte n'est plus qu'une bande au-dessus.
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
  /** Au-dessus du titre : pourquoi on se connecte. */
  context?: string | null;
  contextIcon?: "lock" | "sparkles";
  panel?: AuthPanel;
  /** Ligne du bas qui oriente les artisans. */
  proLine?: boolean;
  children: ReactNode;
}) {
  const content = t.panel[panel];
  const photo = panel === "pro" ? "bag" : "key";
  return (
    <div className="ac-page" data-photo={photo}>
      <AccessPhoto photo={photo} />
      <header className="ac-head">
        <Link href="/" aria-label={t.home} className={`rounded-md ${focusRing}`}>
          <Logo className="text-[1.875rem] lg:text-[2.375rem] 3xl:text-[3rem]" />
        </Link>
        <Link href="/" className={`ac-back ${focusRing}`}>
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
      </header>
      <div className="ac-sheet">
        <main className="ac-form">
          {title && (
            <AuthHeading title={title} intro={intro} context={context} contextIcon={contextIcon} />
          )}
          {children}
        </main>
        {proLine && (
          <footer className="ac-foot pt-6 text-center text-sm text-muted-foreground">
            <p>
              {t.proQuestion} {t.proHere} <TextLink href="/pro">{t.proLink}</TextLink>
            </p>
          </footer>
        )}
      </div>
      <aside aria-label={content.title} className="ac-words">
        <h2>{content.title}</h2>
        <ul>
          {content.lines.map(([strong, rest]) => (
            <li key={strong}>
              <b className="font-semibold">{strong}</b> {rest}
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

/** Raison, titre et phrase d'introduction d'une page de connexion. */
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
    <div className="flex flex-col gap-3">
      {context && (
        <p className="flex items-center gap-2 text-sm font-semibold text-primary-strong">
          <ContextIcon aria-hidden="true" className="size-4" />
          {context}
        </p>
      )}
      <h1 className="ac-title">{title}</h1>
      {intro && <p className="text-[1.0625rem] text-balance text-label">{intro}</p>}
    </div>
  );
}
