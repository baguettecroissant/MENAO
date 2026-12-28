import { APPOINTMENT_DURATION_MINUTES, googleCalendarUrl, outlookCalendarUrl } from "@menao/core";
import type { ReactNode } from "react";
import { DayLeaf } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";
import type { NextInterventionData } from "@/lib/chantier/view";
import { formatDayShort, formatTime } from "@/lib/format";
import { AddToCalendar } from "./add-to-calendar";

const t = fr.chantier.next;

/**
 * « Prochaine intervention » (maquettes) : rendez-vous, démarrage ou jour de travaux (F-268), à
 * ajouter à son agenda.
 */
export function NextIntervention({
  chantierId,
  next,
  title,
  location,
  artisanName,
  clientName,
  centered = false,
  children,
}: {
  chantierId: string;
  next: NextInterventionData;
  title: string;
  location: string | null;
  artisanName: string | null;
  clientName: string | null;
  /** Contenu centré (carte de « Mes chantiers », maquette bureau). */
  centered?: boolean;
  /** Action supplémentaire (artisan : modifier la date de démarrage). */
  children?: ReactNode;
}) {
  const day = formatDayShort(next.startsAt);
  const time = formatTime(next.startsAt);
  return (
    <section
      aria-label={t.title}
      className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4 shadow-card sm:p-5"
    >
      <div className={`flex items-center gap-4 ${centered ? "justify-center" : ""}`}>
        <DayLeaf iso={next.startsAt} className="w-15" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-sm text-label">{t.title}</p>
          <p className="text-[1.0625rem] leading-snug font-bold">
            {next.kind === "demarrage"
              ? t.startOn(day, time)
              : next.kind === "travaux"
                ? t.workOn(day, time)
                : t.appointmentOn(day, time)}
          </p>
        </div>
      </div>
      <InterventionCalendar
        chantierId={chantierId}
        next={next}
        title={title}
        location={location}
        artisanName={artisanName}
        clientName={clientName}
      />
      {children}
    </section>
  );
}

/** « Ajouter à mon agenda » d'une intervention : aussi dans le bloc bleu de l'artisan (F-454). */
export function InterventionCalendar({
  chantierId,
  next,
  title,
  location,
  artisanName,
  clientName,
}: {
  chantierId: string;
  next: NextInterventionData;
  title: string;
  location: string | null;
  artisanName: string | null;
  clientName: string | null;
}) {
  const event = {
    start: new Date(next.startsAt),
    durationMinutes: APPOINTMENT_DURATION_MINUTES,
    summary: next.kind === "demarrage" ? fr.agenda.startSummary(title) : fr.agenda.summary(title),
    location,
    description: fr.agenda.description(artisanName, clientName),
  };
  return (
    <AddToCalendar
      google={googleCalendarUrl(event)}
      outlook={outlookCalendarUrl(event)}
      ics={`/agenda/${chantierId}`}
    />
  );
}
