import "server-only";
import { alertDaysLeft, nextActions, parisLocalToDate, wholeDaysBetween } from "@menao/core";
import type { ShownAction } from "@/components/commercial/field/home-todo";
import { fr } from "@/i18n/fr";
import { formatDayMonth, formatTime } from "@/lib/format";

const t = fr.commercialCoach.next;
const stepLabels = fr.admin.stalled.steps as Record<string, string>;

type AlertRow = {
  kind: "fin_essai" | "bloque" | "lien";
  subject: string;
  entreprise: string;
  phone: string | null;
  at: string;
  steps: readonly string[];
};
type DayRow = {
  id: string;
  kind: string;
  nom: string;
  phone: string | null;
  next_action_at: string;
};

/**
 * Actions du jour prêtes à afficher (F-198, ADR 0398) : ordre des règles du cœur, titres, raisons
 * et liens. `bonuses` : faux pour un salarié, sans prime (ADR 0645). Aucun appel à l'IA.
 */
export function shownActions(
  alerts: readonly AlertRow[],
  day: readonly DayRow[],
  today: string,
  bonuses = true,
  now = new Date(),
): ShownAction[] {
  const endOfDay = parisLocalToDate(today, "23:59");
  const when = (iso: string) => {
    const left = alertDaysLeft(iso, now);
    return left <= 0 ? t.chips.today : left === 1 ? t.chips.tomorrow : `le ${formatDayMonth(iso)}`;
  };
  return nextActions({ now, endOfDay, alerts, day }).map((a) => {
    const name = a.name ?? "";
    switch (a.kind) {
      case "fin_essai":
        return {
          ...a,
          title: t.title.fin_essai(name),
          reason: t.reason.fin_essai(when(a.at ?? now.toISOString())),
          chips: bonuses ? [t.chips.prime] : [],
          href: "/commercial/journee#vos-artisans",
          cta: t.call,
        };
      case "rdv":
        return {
          ...a,
          title: t.title.rdv(name, formatTime(a.at ?? now.toISOString())),
          reason: t.reason.rdv,
          chips: [],
          href: `/commercial/prospects/${a.prospectId}`,
          cta: t.open,
        };
      case "bloque":
        return {
          ...a,
          title: t.title.bloque(name),
          reason: t.reason.bloque(
            Math.max(1, wholeDaysBetween(a.at ?? now.toISOString(), now)),
            a.steps.map((s) => stepLabels[s] ?? s).join(", "),
          ),
          chips: [],
          href: "/commercial/journee#vos-artisans",
          cta: t.relaunch,
        };
      case "relance":
        return {
          ...a,
          title: t.title.relance(name),
          // Relance d'un jour passé : dite en retard (ADR 0452).
          reason:
            a.at && a.at < now.toISOString() && !a.at.startsWith(today)
              ? t.reason.relanceLate(formatDayMonth(a.at))
              : t.reason.relance(`à ${formatTime(a.at ?? now.toISOString())}`),
          chips: [],
          href: `/commercial/prospects/${a.prospectId}`,
          cta: t.open,
        };
      case "lien":
        return {
          ...a,
          title: t.title.lien(name),
          reason: t.reason.lien,
          chips: [],
          href: "/commercial/inscriptions",
          cta: t.resend,
        };
      default:
        return {
          ...a,
          title: t.title.tournee,
          reason: t.reason.tournee,
          chips: [],
          href: "/commercial/tournee",
          cta: t.tour,
        };
    }
  });
}
