import type { Metadata } from "next";
import { z } from "zod";
import { WallCalendar } from "@/components/objects/wall-calendar";
import { MeetingBoard } from "@/components/recruitment/meeting-chooser";
import { SunnyWall } from "@/components/site-decors/wall/sunny-wall";
import "@/components/site-decors/site-decors.css";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { sharedAs } from "@/lib/site/images";
import { openMeetings } from "@/lib/site/recruitment";
import { createPublicClient } from "@/lib/supabase/public";

const t = fr.pages.recruitment;

export const metadata: Metadata = {
  title: `${t.reunionTitle} — MENAO`,
  description: t.metaDescription,
  robots: { index: false, follow: false },
  ...sharedAs("conseiller"),
};

/**
 * Réunion d'information d'un candidat conseiller (F-183, ADR 0380), ouverte depuis les e-mails
 * avec le jeton de sa candidature : voir sa réservation, changer de créneau, ou être rappelé.
 */
export default async function RecruitmentMeetingPage({
  searchParams,
}: {
  searchParams: Promise<{ t?: string }>;
}) {
  const { t: token = "" } = await searchParams;
  const supabase = createPublicClient();
  const valid = z.uuid().safeParse(token).success;
  const [{ data, error }, meetings] = valid
    ? await Promise.all([
        supabase.rpc("recruitment_candidate", { p_token: token }),
        openMeetings(supabase),
      ])
    : [{ data: null, error: true }, []];
  const candidate = !error ? data?.[0] : undefined;

  return (
    <main className="sd-main">
      <SunnyWall>
        <div className="sd-wrap pt-26 pb-14 sm:pt-32 sm:pb-24">
          <h1 className="sr-only">{t.reunionTitle}</h1>
          {candidate ? (
            <MeetingBoard
              token={token}
              firstName={candidate.first_name}
              email={candidate.email}
              meetings={meetings}
              booked={
                candidate.meeting_starts_at
                  ? {
                      startsAt: candidate.meeting_starts_at,
                      durationMinutes: candidate.meeting_duration,
                    }
                  : null
              }
            />
          ) : (
            <div className="mx-auto grid max-w-lg justify-items-center gap-7">
              <WallCalendar iso={null} className="w-[min(12rem,48vw)]" />
              <Alert tone="info">{t.invalidLink}</Alert>
            </div>
          )}
        </div>
      </SunnyWall>
    </main>
  );
}
