import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { AdminScreenSwitch } from "@/components/admin/app/screen-switch";
import { AdminDemoBanner, AdminDemoProvider } from "@/components/admin/demo-mode";
import { SectionHead } from "@/components/admin/section-head";
import { TeamAccessProvider } from "@/components/admin/team-access";
import { AppShell } from "@/components/app-shell/app-shell";
import { RememberSpace } from "@/components/app-shell/remember-space";
import { QueryProvider } from "@/components/query-provider";
import { fr } from "@/i18n/fr";
import { adminDemoActive } from "@/lib/admin/demo";
import { demoTasks } from "@/lib/admin/demo/tasks";
import { requireTeam } from "@/lib/admin/guard";
import { getAdminShell } from "@/lib/admin/shell";

export const metadata: Metadata = {
  title: fr.admin.title,
  robots: { index: false, follow: false },
};

/**
 * Pages de travail de l'administration (ADR 0035, 0640) : huit rubriques selon les droits de chacun,
 * la tête de rubrique et ses onglets, puis l'écran. Les écrans s'affichent dans le navigateur, sans
 * redemander la page au serveur (ADR 0419) ; chaque page vérifie elle-même ce qu'elle demande.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const { supabase, userId, role, rights } = await requireTeam();
  const access = { role, rights };
  const demo = await adminDemoActive();
  const { account, badges } = await getAdminShell(supabase, userId, access);
  return (
    <AppShell
      space="admin"
      account={account}
      badges={demo ? { tasks: demoTasks(access).length } : badges}
      demo={demo}
      topBanner={
        demo ? (
          <Suspense>
            <AdminDemoBanner />
          </Suspense>
        ) : null
      }
    >
      {/* Toute la largeur de l'écran (ADR 0421) : l'équipe travaille sur de grands écrans. */}
      <main className="ad-main">
        <QueryProvider>
          {account.fieldSpace && <RememberSpace space="admin" />}
          <AdminDemoProvider demo={demo}>
            <TeamAccessProvider access={access} firstName={account?.firstName}>
              <Suspense>
                <SectionHead access={access} />
              </Suspense>
              <AdminScreenSwitch access={access}>{children}</AdminScreenSwitch>
            </TeamAccessProvider>
          </AdminDemoProvider>
        </QueryProvider>
      </main>
    </AppShell>
  );
}
