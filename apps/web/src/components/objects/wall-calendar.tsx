import type { CSSProperties } from "react";
import { formatDayParts } from "@/lib/format";
import page from "./assets/ephemeride-grande.webp";
import "./wall-calendar.css";

/** Ce qu'on y fait au crayon : le jour entouré, reporté plus loin, ou barré. */
export type CalendarMark = "ring" | "later" | "struck" | null;

/**
 * L'éphéméride du mur, en grand, au jour du rendez-vous (F-358) ; blanche sans rendez-vous. Décor :
 * la date est toujours écrite à côté.
 */
export function WallCalendar({
  iso,
  mark = null,
  className = "",
}: {
  iso: string | null;
  mark?: CalendarMark;
  className?: string;
}) {
  const day = iso ? formatDayParts(iso) : null;
  return (
    <span
      aria-hidden="true"
      className={`wcal ${className}`}
      data-mark={mark ?? undefined}
      style={{ "--page": `url(${page.src})` } as CSSProperties}
    >
      {day && (
        <span className="wcal-day">
          <span data-text={day.weekday} />
          <b data-text={day.day} />
          <span data-text={day.month} />
        </span>
      )}
      <svg viewBox="0 0 100 100" className="wcal-pencil">
        <g data-for="ring">
          <path
            pathLength="1"
            d="M62 27C40 19 18 31 17 50c-1 20 22 30 42 26 18-3 27-17 24-31C80 28 56 20 34 27"
          />
          <path pathLength="1" d="M30 30C20 36 15 47 19 58c5 13 23 19 40 16" />
        </g>
        <g data-for="later">
          <path pathLength="1" d="M77 53c7-3.5 13-3.5 19.5-1" />
          <path pathLength="1" d="M90 44.5l7 7.5-8.5 6.5" />
        </g>
        <g data-for="struck">
          <path pathLength="1" d="M22 68C40 58 62 42 80 31" />
          <path pathLength="1" d="M24 33c16 9 38 24 55 36" />
        </g>
      </svg>
    </span>
  );
}
