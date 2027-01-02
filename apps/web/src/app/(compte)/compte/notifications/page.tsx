import { roleFromAppMetadata } from "@menao/core";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { NotificationPreferences } from "@/components/notifications/preferences";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";

const title = fr.account.rows.notifications;

export const metadata: Metadata = { title: `${title} — MENAO`, robots: { index: false } };

/**
 * Préférences de notifications dans « Mon compte » (F-332, ADR 0515) : la cloche ne montre plus
 * que la liste. Mêmes formulaires qu'avant dans la page Notifications.
 */
export default async function NotificationSettingsPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth || auth.claims.is_anonymous) {
    redirect("/connexion?next=/compte/notifications" as AnyRoute);
  }
  const commercial = roleFromAppMetadata(auth.claims.app_metadata) === "commercial";
  return (
    <main>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-2">
          <Link
            href="/compte"
            className={`inline-flex min-h-touch items-center gap-1.5 self-start rounded-sm text-sm font-semibold text-muted-foreground hover:text-foreground ${focusRing}`}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {fr.account.title}
          </Link>
          <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
            {title}
          </h1>
        </div>
        <NotificationPreferences
          supabase={supabase}
          userId={auth.claims.sub}
          commercial={commercial}
        />
      </div>
    </main>
  );
}
