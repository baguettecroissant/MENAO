import { daysBetween, type AvailabilityStatus, type HoursRange } from "@menao/core";
import { ArrowLeft, Palmtree, RefreshCw } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Fold, FoldGroup } from "@/components/pro/fold";
import { HashFold } from "@/components/pro/hash-fold";
import { fr } from "@/i18n/fr";
import type { AgendaAbsence } from "@/lib/artisan/agenda";
import { formatDayMonth, formatTimeAgo } from "@/lib/format";
import { AbsencesManager } from "./absences-manager";
import { AgendaTabs } from "./agenda-tabs";
import { CalendarSync } from "./calendar-sync";
import { HoursEditor } from "./hours-editor";
import { StatusCard } from "./status-card";

const t = fr.pro.agenda.availability;

/** « Du 13 au 20 février · 8 jours », la prochaine absence ; les suivantes sont comptées. */
function nextAbsence(absences: AgendaAbsence[]): string {
  const first = absences[0];
  if (!first) return t.absences.empty;
  const [from, to] = [formatDayMonth(first.startsOn), formatDayMonth(first.endsOn)];
  // Même mois : dit une fois.
  const sameMonth = first.startsOn.slice(0, 7) === first.endsOn.slice(0, 7);
  const period = t.absences.period(
    sameMonth && from !== to ? (from.split(" ")[0] ?? from) : from,
    to,
  );
  return [
    period.charAt(0).toUpperCase() + period.slice(1),
    " · ",
    t.absences.days(daysBetween(first.startsOn, first.endsOn) + 1),
    absences.length > 1 ? t.absences.more(absences.length - 1) : "",
  ].join("");
}

/**
 * Écran « Mes disponibilités » (F-44 ; F-454, ADR 0616) : recevoir ou non des demandes, la semaine
 * d'un coup d'œil, puis les congés et l'agenda du téléphone, chacun sur sa ligne.
 */
export function AvailabilityScreen({
  availability,
  paused,
  availableFrom,
  today,
  visible,
  hours,
  absences,
  feedUrl,
  feedLastReadAt,
  planningCard,
}: {
  availability: AvailabilityStatus;
  paused: boolean;
  availableFrom: string | null;
  today: string;
  visible: boolean;
  hours: HoursRange[];
  absences: AgendaAbsence[];
  feedUrl: string | null;
  feedLastReadAt: string | null;
  /** « Mon planning est à jour » (score MENAO, ADR 0105), rendu par la page. */
  planningCard?: ReactNode;
}) {
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-4 px-4 py-6 sm:px-6 sm:py-10 md:gap-6">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <Link
            href="/pro/agenda"
            className="flex min-h-10 items-center gap-2 self-start rounded-sm text-[0.9375rem] font-semibold hover:text-ink md:hidden"
          >
            <ArrowLeft aria-hidden="true" className="size-5" />
            {t.back}
          </Link>
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
          <AgendaTabs current="disponibilites" />
        </div>

        <StatusCard
          status={availability}
          paused={paused}
          availableFrom={availableFrom}
          today={today}
          visible={visible}
        />

        {/* Deux colonnes selon la place restante, menu déduit : une seule sur iPad couché. */}
        <div className="@container">
          <div className="grid grid-cols-1 gap-4 md:gap-6 @4xl:grid-cols-[minmax(0,1fr)_minmax(0,23.25rem)] @4xl:items-start">
            <HoursEditor initial={hours} glance />
            <div className="flex min-w-0 flex-col gap-4 md:gap-6">
              <FoldGroup>
                <Fold
                  id="absences"
                  icon={Palmtree}
                  title={t.absences.title}
                  detail={nextAbsence(absences)}
                  action={t.absences.open}
                >
                  <AbsencesManager absences={absences} today={today} />
                </Fold>
                <HashFold
                  id="calendrier"
                  icon={RefreshCw}
                  title={t.sync.title}
                  detail={
                    feedUrl
                      ? t.sync.linked(feedLastReadAt && formatTimeAgo(feedLastReadAt))
                      : t.sync.brief
                  }
                  action={feedUrl ? undefined : t.sync.open}
                >
                  <CalendarSync url={feedUrl} lastReadAt={feedLastReadAt} />
                </HashFold>
              </FoldGroup>
              {planningCard}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
