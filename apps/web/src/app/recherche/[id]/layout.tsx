import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell/app-shell";
import { RequestDesk } from "@/components/site-decors/search/request-desk";
import { SiteHeader } from "@/components/site/header";
import { appTheme } from "@/lib/fonts";
import { getShellAccount } from "@/lib/client/shell";

/**
 * Étapes d'une recherche (critères, artisans, fiche, envoi) : dans l'espace client pour un compte
 * particulier connecté, sans en sortir (ADR 0042) ; sinon en-tête du site et table de l'écran
 * d'analyse (visiteur, session anonyme de recherche). Pages propres à un projet : jamais mises en cache.
 */
export default async function ProjectSearchLayout({ children }: { children: ReactNode }) {
  const shell = await getShellAccount();
  if (shell?.account.role === "particulier") {
    return (
      <AppShell
        space="client"
        account={shell.account}
        badges={{ actions: shell.actions, messages: shell.unreadMessages }}
        home={shell.home}
      >
        {children}
      </AppShell>
    );
  }
  return (
    // Refonte « Nette » (ADR 0257) : le parcours de demande passe aux polices Inter.
    <div className={`${appTheme} flex flex-1 flex-col`}>
      <SiteHeader />
      <RequestDesk>{children}</RequestDesk>
    </div>
  );
}
