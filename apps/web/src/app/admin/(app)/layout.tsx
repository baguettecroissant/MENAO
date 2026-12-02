import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminScreenSwitch } from "@/components/admin/app/screen-switch";
import { AppShell } from "@/components/app-shell/app-shell";
import { QueryProvider } from "@/components/query-provider";
import { fr } from "@/i18n/fr";
import { requireTeam } from "@/lib/admin/guard";
import { getAdminShell } from "@/lib/admin/shell";

export const metadata: Metadata = {
  title: fr.admin.title,
  robots: { index: false, follow: false },
};

/**
 * Pages de travail du back-office (ADR 0035) : menu latéral avec les dossiers et tickets à traiter.
 * Ouvertes à l'équipe ; chaque page réservée aux admins le vérifie elle-même (ADR 0049). Les écrans
 * qui en ont un s'affichent dans le navigateur, sans redemander la page au serveur (ADR 0419).
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const { supabase, userId, role } = await requireTeam();
  const { account, badges } = await getAdminShell(supabase, userId, role);
  return (
    <AppShell space="admin" account={account} badges={badges}>
      {/* Toute la largeur de l'écran (ADR 0421) : l'équipe travaille sur de grands écrans. */}
      <main className="flex w-full flex-col gap-6 px-4 py-6 sm:px-6 xl:px-8 2xl:px-10">
        <QueryProvider>
          <AdminScreenSwitch role={role}>{children}</AdminScreenSwitch>
        </QueryProvider>
      </main>
    </AppShell>
  );
}
