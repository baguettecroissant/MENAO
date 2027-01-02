import { emailPreferences, recapPreferences } from "@menao/core";
import Link from "next/link";
import { CommunicationsForm } from "@/components/account/account-forms";
import {
  EmailPreferencesForm,
  RecapPreferencesForm,
} from "@/components/notifications/center-client";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import type { createClient } from "@/lib/supabase/server";

const t = fr.notificationCenter;

/**
 * Préférences de notifications (F-41, F-234), rangées dans « Mon compte » (F-332, ADR 0515) :
 * récapitulatifs du patron ou du chef d'équipe, e-mails et actualités ; pour un conseiller, ses
 * alertes sur le téléphone et les actualités. Mêmes formulaires qu'avant, au même fonctionnement.
 */
export async function NotificationPreferences({
  supabase,
  userId,
  commercial,
}: {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  commercial: boolean;
}) {
  const [{ data: profile }, { data: recapData }] = await Promise.all([
    supabase
      .from("profiles")
      .select("notification_preferences, marketing_opt_in")
      .eq("user_id", userId)
      .maybeSingle(),
    // Récapitulatifs (F-234) : réglages du patron ou du chef d'équipe, vide pour les autres.
    supabase.rpc("my_recap_preferences"),
  ]);
  const recap = recapPreferences(recapData);
  return (
    <div className="flex flex-col gap-4">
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
            href={"/commercial/notifications" as AnyRoute}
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
  );
}
