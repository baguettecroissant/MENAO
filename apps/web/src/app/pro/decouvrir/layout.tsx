import type { ReactNode } from "react";
import { AppShell } from "@/components/app-shell/app-shell";
import { ExampleAgent } from "@/components/pro/agent/example-agent";
import { ExamplesBanner } from "@/components/pro/examples";
import { ExampleQuickMenu } from "@/components/pro/quick/example-quick-menu";
import { QueryProvider } from "@/components/query-provider";
import { requireExampleViewer } from "@/lib/artisan/examples";

/**
 * Espace pro rempli d'exemples (ADR 0184) : ouvert à tout compte artisan, pendant la vérification
 * du dossier comme après la validation, aux commerciaux et à l'équipe pour leurs démos (ADR 0205,
 * ADR 0522). Données fictives, rien n'est lu ni écrit en base. L'assistante y répond aussi, à des
 * demandes prêtes (ADR 0594).
 */
export default async function ExamplesLayout({ children }: { children: ReactNode }) {
  const { account, firstName, company, validated, presenter } = await requireExampleViewer();
  // Mêmes composants que le vrai espace : ils attendent le cache, même s'ils ne lisent rien ici.
  return (
    <QueryProvider>
      <AppShell
        space="exemples"
        account={account}
        company={company}
        badges={{ requests: 2, quotes: 1, messages: 1, reviews: 1, secretary: 3 }}
        topBanner={<ExamplesBanner validated={validated} presenter={presenter} />}
      >
        {children}
        <ExampleQuickMenu />
        <ExampleAgent firstName={firstName} />
      </AppShell>
    </QueryProvider>
  );
}
