import {
  dashboardActivity,
  exampleActivityInput,
  exampleInbox,
  examplePayments,
  exampleSecretaryCalls,
  isSecretaryTodoOutcome,
  laterAppointments,
  monthAgainstPrevious,
  monthBefore,
  parisMonth,
  previousMonthCents,
  revenueBars,
} from "@menao/core";
import type { Metadata } from "next";
import { DashboardView } from "@/components/pro/dashboard-view";
import { fr } from "@/i18n/fr";
import { callsToHandle, requestFacts } from "@/lib/artisan/dashboard-data";
import { exampleDay } from "@/lib/artisan/example-dashboard";
import { EXAMPLES_BASE, requireExampleViewer } from "@/lib/artisan/examples";
import { formatMonthName } from "@/lib/format";

export const metadata: Metadata = { title: `${fr.pro.dashboard.title} — MENAO` };

/**
 * Accueil d'exemple (ADR 0184) : mêmes calculs que pour un vrai artisan (« À faire maintenant »,
 * rendez-vous, encaissé du mois), appliqués aux demandes et chantiers d'exemple.
 */
export default async function ExampleDashboardPage() {
  const { firstName } = await requireExampleViewer();
  const now = new Date();
  const { appointments, todo } = exampleDay(now);
  const bars = revenueBars(examplePayments(now), now);
  const cents = bars.find((b) => b.current)?.cents ?? 0;
  const month = parisMonth(now);

  return (
    <DashboardView
      firstName={firstName}
      visible
      appointments={laterAppointments(
        appointments.map((a) => ({ ...a, at: a.startsAt })),
        now,
      ).slice(0, 4)}
      todo={todo}
      base={EXAMPLES_BASE}
      agendaHref={null}
      activity={dashboardActivity(exampleActivityInput(now), now.getFullYear(), now)}
      live={{
        now,
        calls: callsToHandle(
          exampleSecretaryCalls(now).calls.filter(
            (c) => isSecretaryTodoOutcome(c.outcome) && !c.done_at,
          ),
        ),
        day: { items: [], currentId: null },
        work: null,
        month: {
          month,
          cents,
          previousMonth: formatMonthName(monthBefore(month, 1)),
          against: monthAgainstPrevious(cents, previousMonthCents(examplePayments(now), now)),
          bars,
        },
        renewals: [],
        latestReview: null,
        requests: requestFacts(exampleInbox(now)),
        clients: {},
      }}
    />
  );
}
