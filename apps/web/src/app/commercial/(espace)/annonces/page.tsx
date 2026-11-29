import { ArrowLeft } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import {
  AnnouncementCard,
  type Announcement,
} from "@/components/commercial/team/announcement-card";
import { EmptyState } from "@/components/empty-state";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { getCommercialSpace } from "@/lib/commercial/space";

const t = fr.commercialTeam.announcements;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

/** Annonces MENAO (F-199, lot 88, ADR 0399), les plus récentes d'abord. */
export default async function CommercialAnnouncementsPage() {
  const space = await getCommercialSpace("/commercial/annonces");
  const { data } = space.active
    ? await space.supabase.rpc("commercial_announcements")
    : { data: null };
  const rows = (data ?? []) as Announcement[];
  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href={"/commercial/journee" as Route}
          className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight">{t.title}</h1>
        {!space.active ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : rows.length === 0 ? (
          <EmptyState illustration="documents">{t.empty}</EmptyState>
        ) : (
          rows.map((a) => <AnnouncementCard key={a.id} announcement={a} />)
        )}
      </div>
    </main>
  );
}
