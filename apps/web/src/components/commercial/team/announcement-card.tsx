import Link from "next/link";
import { RealObject } from "@/components/objects/objects";
import { buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDayMonth } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { ReadButton } from "./team-buttons";

const t = fr.commercialTeam.announcements;

export type Announcement = {
  id: string;
  title: string;
  body: string;
  link_url: string | null;
  link_label: string | null;
  author_name: string | null;
  published_at: string;
  read: boolean;
};

/** Annonce MENAO (F-199, ADR 0399) : en tête d'« Aujourd'hui » tant qu'elle n'est pas lue. */
export function AnnouncementCard({ announcement: a }: { announcement: Announcement }) {
  return (
    <section className="flex gap-4 rounded-card bg-surface p-4 shadow-card sm:gap-6 sm:p-6">
      <RealObject name="megaphone" className="size-14 sm:size-24" />
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <span className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-bold tracking-[0.04em] text-primary-strong uppercase">
            {t.badge}
          </span>
          <span className="text-[0.78125rem] text-muted-foreground">
            {t.by(formatDayMonth(a.published_at), a.author_name)}
          </span>
        </span>
        <h2 className="text-[1.25rem] leading-tight font-bold">{a.title}</h2>
        <p className="text-[0.875rem] leading-relaxed whitespace-pre-line text-label">{a.body}</p>
        <div className="flex flex-wrap gap-2">
          {a.link_url &&
            a.link_label &&
            (a.link_url.startsWith("/") ? (
              <Link
                href={a.link_url as AnyRoute}
                className={buttonClasses({ variant: "primary", block: false })}
              >
                {a.link_label}
              </Link>
            ) : (
              <a
                href={a.link_url}
                target="_blank"
                rel="noreferrer"
                className={buttonClasses({ variant: "primary", block: false })}
              >
                {a.link_label}
              </a>
            ))}
          {!a.read && <ReadButton id={a.id} />}
        </div>
      </div>
    </section>
  );
}
