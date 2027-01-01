import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell/app-shell";
import { ClientScreenSwitch } from "@/components/client/app/screen-switch";
import { QueryProvider } from "@/components/query-provider";
import { getShellAccount } from "@/lib/client/shell";

/**
 * Application client (ADR 0034, 0035) : chantiers, devis, messages, documents, avec le menu
 * latéral. Les pages partagent un cache de données, et pour un particulier connecté les écrans
 * qui en ont un s'affichent dans le navigateur sans redemander la page au serveur (ADR 0417).
 */
export default async function ClientSpaceLayout({ children }: { children: ReactNode }) {
  const shell = await getShellAccount();
  const particulier = shell?.account.role === "particulier";
  return (
    <AppShell
      space="client"
      account={shell?.account ?? null}
      home={shell?.home ?? null}
      badges={{ actions: shell?.actions ?? 0, messages: shell?.unreadMessages ?? 0 }}
    >
      <QueryProvider owner={particulier ? `client:${shell.userId}` : null}>
        {particulier ? <ClientScreenSwitch>{children}</ClientScreenSwitch> : children}
      </QueryProvider>
    </AppShell>
  );
}
