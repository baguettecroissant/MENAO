import {
  addDays,
  parisDayMinutes,
  parisToday,
  sireneDisplayName,
  tourDirectionsUrl,
} from "@menao/core";
import { useSyncExternalStore } from "react";
import { fr } from "@/i18n/fr";
import { tradeOf, type AgendaEntry, type TodoItem } from "@/lib/commercial/agenda-data";
import type { Visit } from "@/lib/commercial/views/planning";
import { formatClock, formatWeekdayDayMonth } from "@/lib/format";
import { sentence } from "./sentence";

/** Une personne à appeler, à voir ou à qui envoyer la présentation (F-514). */
export type Person = {
  prospectId: string | null;
  artisanId: string | null;
  name: string;
  contact: string | null;
  /** Métier et ville, sur une ligne. */
  about: string | null;
  phone: string | null;
  note?: string | null;
};

export { sentence };

export const personOfTodo = (t: TodoItem): Person => ({
  prospectId: t.prospect_id,
  artisanId: t.artisan_id,
  name: sireneDisplayName(t.name) || (t.title ?? ""),
  contact: t.contact,
  about: null,
  phone: t.phone,
  note: t.detail,
});

export const entryName = (e: AgendaEntry) =>
  e.kind === "tournee"
    ? fr.advisor.planning.tourName(e.name ? sireneDisplayName(e.name) : null)
    : sireneDisplayName(e.name) || fr.advisor.planning.personal;

export const personOfEntry = (e: AgendaEntry): Person => ({
  prospectId: e.prospect_id,
  artisanId: e.artisan_id,
  name: entryName(e),
  contact: e.contact,
  about: sentence(tradeOf(e), sireneDisplayName(e.city)),
  phone: e.phone,
  note: e.note,
});

export const personOfVisit = (v: Visit): Person => ({
  prospectId: v.prospectId,
  artisanId: v.artisanId,
  name: sireneDisplayName(v.name),
  contact: v.contact,
  about: sentence(tradeOf({ trade: v.trade, ape_code: v.apeCode }), sireneDisplayName(v.city)),
  phone: v.phone,
  note: v.note,
});

export const fileOf = (p: { prospectId: string | null; artisanId: string | null }) =>
  p.artisanId
    ? `/commercial/artisans/${p.artisanId}`
    : p.prospectId
      ? `/commercial/prospects/${p.prospectId}`
      : null;

export const samePerson = (
  a: { prospect_id: string | null; artisan_id: string | null },
  p: { prospectId: string | null; artisanId: string | null },
) =>
  (p.prospectId !== null && a.prospect_id === p.prospectId) ||
  (p.artisanId !== null && a.artisan_id === p.artisanId);

const noSubscribe = () => () => undefined;
/** iPhone, iPad ou Mac : Plans ; ailleurs, Google Maps. */
export const useApple = () =>
  useSyncExternalStore(
    noSubscribe,
    () => /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent),
    () => false,
  );

/** Itinéraire vers un point, sinon vers l'adresse écrite. */
export function wayTo(
  to: { lat: number | null; lng: number | null; address: string | null; city: string | null },
  apple: boolean,
): string | null {
  if (to.lat !== null && to.lng !== null) {
    return tourDirectionsUrl({ lat: to.lat, lng: to.lng }, apple);
  }
  const address = sentence(to.address, to.city);
  if (!address) return null;
  const q = encodeURIComponent(address);
  return apple
    ? `https://maps.apple.com/?daddr=${q}`
    : `https://www.google.com/maps/dir/?api=1&destination=${q}`;
}

/** « aujourd'hui », « demain », sinon « jeudi 14 janvier ». */
export function dayName(day: string, today = parisToday()): string {
  if (day === today) return fr.advisor.todo.when.today.toLowerCase();
  if (day === addDays(today, 1)) return fr.advisor.todo.new.tomorrow.toLowerCase();
  return formatWeekdayDayMonth(day).toLowerCase();
}

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** « 9 h », « 10 h 15 ». */
export const hourText = (minutes: number) => {
  const m = minutes % 60;
  return `${Math.floor(minutes / 60)} h${m ? ` ${String(m).padStart(2, "0")}` : ""}`;
};
export const hourOf = (iso: string) => hourText(parisDayMinutes(iso).minutes);
/** « jeudi 14 janvier à 10 h ». */
export const whenText = (iso: string, today?: string) => {
  const { day, minutes } = parisDayMinutes(iso);
  return `${dayName(day, today)} à ${hourText(minutes)}`;
};
export { formatClock };
