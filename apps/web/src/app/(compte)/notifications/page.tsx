import { emailPreferences, recapPreferences, roleFromAppMetadata } from "@menao/core";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  EmailPreferencesForm,
  MarkAllRead,
  RecapPreferencesForm,
} from "@/components/notifications/center-client";
import { CommunicationsForm } from "@/components/account/account-forms";
import { NotificationFeed } from "@/components/notifications/feed";
import { fr } from "@/i18n/fr";
import { loadNotifications } from "@/lib/notifications/center";
import { createClient } from "@/lib/supabase/server";
import { EmptyState } from "@/components/empty-state";

const t = fr.notificationCenter;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

/**
 * Centre de notifications (F-41), client ou artisan : mêmes textes que les e-mails, lien vers la
 * page concernée, non lues signalées ; préférences d'e-mail.
 */
export default async function NotificationsPage() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth || auth.claims.is_anonymous) redirect("/connexion?next=/notifications" as Route);
  const [{ items, next }, { data: profile }, { data: recapData }] = await Promise.all([
    loadNotifications(supabase),
    supabase
      .from("profiles")
      .select("notification_preferences, marketing_opt_in")
      .eq("user_id", auth.claims.sub)
      .maybeSingle(),
    // Récapitulatifs (F-234) : réglages du patron ou du chef d'équipe, vide pour les autres.
    supabase.rpc("my_recap_preferences"),
  ]);
  const recap = recapPreferences(recapData);
  // Conseiller (ADR 0452) : ni chantier ni demande ; ses alertes se règlent sur son téléphone.
  const commercial = roleFromAppMetadata(auth.claims.app_metadata) === "commercial";
  // Refonte « Nette » (ADR 0258) : notifications rangées par jour et par pages (ADR 0441),
  // préférences à droite.
  return (
    <main>
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
              {t.title}
            </h1>
            <p className="text-[0.9375rem] text-label sm:text-base">
              {commercial ? t.subtitleCommercial : t.subtitle}
            </p>
          </div>
          <MarkAllRead />
        </div>
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-4">
            {items.length ? (
              <NotificationFeed initial={items} initialNext={next} />
            ) : (
              <EmptyState illustration="notifications">{t.empty}</EmptyState>
            )}
          </div>
          <div className="flex flex-col gap-4 lg:sticky lg:top-24">
            {recap && (
              <section
                aria-labelledby="recap-title"
                className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5 shadow-card"
              >
                <h2 id="recap-title" className="text-[1.0625rem]">
                  {t.recapTitle}
                </h2>
                <p className="text-sm text-muted-foreground">{t.recapIntro}</p>
                <RecapPreferencesForm initial={recap} />
              </section>
            )}
            {commercial ? (
              <section
                aria-labelledby="phone-title"
                className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5 shadow-card"
              >
                <h2 id="phone-title" className="text-[1.0625rem]">
                  {t.commercialPhoneTitle}
                </h2>
                <p className="text-sm text-muted-foreground">{t.commercialPhoneIntro}</p>
                <Link
                  href={"/commercial/notifications" as Route}
                  className="self-start text-sm font-semibold text-primary-strong underline-offset-4 hover:underline"
                >
                  {t.commercialPhoneLink} →
                </Link>
              </section>
            ) : (
              <section
                id="emails"
                aria-labelledby="prefs-title"
                className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5 shadow-card"
              >
                <h2 id="prefs-title" className="text-[1.0625rem]">
                  {t.prefsTitle}
                </h2>
                <p className="text-sm text-muted-foreground">{t.prefsIntro}</p>
                {/* Lot 107 : actualités dans le même formulaire, un seul « Enregistrer ». */}
                <EmailPreferencesForm
                  initial={emailPreferences(profile?.notification_preferences)}
                  marketingOptIn={profile?.marketing_opt_in ?? false}
                />
              </section>
            )}
            {/* Lot A (ADR 0446) : tous les choix d'e-mails au même endroit (conseiller). */}
            {commercial && (
              <section
                aria-labelledby="news-title"
                className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5 shadow-card"
              >
                <h2 id="news-title" className="text-[1.0625rem]">
                  {t.newsTitle}
                </h2>
                <CommunicationsForm
                  marketingOptIn={profile?.marketing_opt_in ?? false}
                  notificationsLink={false}
                />
              </section>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
