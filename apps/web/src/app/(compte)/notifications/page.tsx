import { roleFromAppMetadata } from "@menao/core";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AnchorRedirect } from "@/components/anchor-redirect";
import { EmptyState } from "@/components/empty-state";
import { NotificationFeed } from "@/components/notifications/feed";
import { fr } from "@/i18n/fr";
import { getShellAccount } from "@/lib/client/shell";
import { loadNotifications } from "@/lib/notifications/center";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";

const t = fr.notificationCenter;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

/**
 * Centre de notifications (F-41), client ou artisan : mêmes textes que les e-mails, lien vers la
 * page concernée, non lues signalées. Les préférences vivent dans « Mon compte » (F-332,
 * ADR 0515) : un petit lien « Régler » y mène.
 */
export default async function NotificationsPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth || auth.claims.is_anonymous) redirect("/connexion?next=/notifications" as AnyRoute);
  const { items, next } = await loadNotifications(supabase);
  // Conseiller (ADR 0452) : ni chantier ni demande.
  const commercial = roleFromAppMetadata(auth.claims.app_metadata) === "commercial";
  const shell = commercial ? await getShellAccount() : null;
  // Refonte « Nette » (ADR 0258) : notifications rangées par jour et par pages (ADR 0441).
  return (
    <main>
      {/* Ancien lien « /notifications#emails » : les préférences ont rejoint « Mon compte ». */}
      <AnchorRedirect anchor="emails" to="/compte/notifications" />
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
              {t.title}
            </h1>
            <p className="text-[0.9375rem] text-label sm:text-base">
              {commercial
                ? shell?.account.employee
                  ? t.subtitleEmployee
                  : t.subtitleCommercial
                : t.subtitle}
            </p>
          </div>
          <Link
            href={"/compte/notifications" as AnyRoute}
            className="text-sm font-semibold text-primary-strong underline-offset-4 hover:underline"
          >
            {t.settingsLink}
          </Link>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {items.length ? (
            <NotificationFeed initial={items} initialNext={next} />
          ) : (
            <EmptyState illustration="notifications">{t.empty}</EmptyState>
          )}
        </div>
      </div>
    </main>
  );
}
