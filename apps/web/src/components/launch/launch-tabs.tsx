import Link from "next/link";
import type { ReactNode } from "react";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";

const t = fr.admin.launch.tabs;

/** Pages du lancement, dans l'ordre des onglets (F-66, lot 2, ADR 0209). */
const TABS = [
  { key: "planning", href: "/admin/lancement", label: t.planning },
  { key: "chiffres", href: "/admin/lancement/chiffres", label: t.figures },
  // Rythme des conseillers vers l'objectif commun (ADR 0381).
  { key: "rythme", href: "/admin/lancement/rythme", label: t.pace },
  { key: "codes", href: "/admin/lancement/codes", label: t.codes },
] as const;
export type LaunchTab = (typeof TABS)[number]["key"];

/**
 * Onglets en pilule en tête des pages Lancement : planning, chiffres, rythme, codes de suivi. Le menu du
 * back-office garde une seule entrée « Lancement ». Onglet courant passé par la page (pas lu dans
 * l'adresse : rendu serveur, sans script).
 */
export function LaunchTabs({ current }: { current: LaunchTab }) {
  return (
    <nav
      aria-label={t.label}
      className="flex w-max max-w-full gap-1 overflow-x-auto rounded-pill bg-surface p-1 shadow-card"
    >
      {TABS.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href as AnyRoute}
          aria-current={tab.key === current ? "page" : undefined}
          className="flex min-h-10 items-center rounded-pill px-4 text-sm whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 aria-[current=page]:bg-foreground aria-[current=page]:font-semibold aria-[current=page]:text-white"
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

/**
 * En-tête commun des pages Lancement : onglets, phrase de la page, élément à droite
 * facultatif (« Mon planning », état du direct). Le titre est dans la tête de la rubrique (F-479).
 */
export function LaunchHeader({
  current,
  intro,
  aside,
}: {
  current: LaunchTab;
  intro: string;
  aside?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      <LaunchTabs current={current} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-3xl text-[0.9375rem] text-label">{intro}</p>
        {aside}
      </div>
    </div>
  );
}
