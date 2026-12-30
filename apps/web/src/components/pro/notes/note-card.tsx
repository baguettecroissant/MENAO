import type { ArtisanNote } from "@menao/core";
import { HardHat, Pin, UserRound } from "lucide-react";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDayNearTitle } from "@/lib/format";

const t = fr.pro.notes;
/** Photos montrées sur la carte ; les autres se comptent sur la dernière. */
const THUMBS = 4;

/** Une note du carnet : toute la carte l'ouvre ; la punaise la garde en tête. */
export function NoteCard({
  note,
  urls,
  now,
  onOpen,
  onPin,
}: {
  note: ArtisanNote;
  urls: Record<string, string>;
  now: Date;
  onOpen?: () => void;
  onPin?: () => void;
}) {
  const more = note.photos.length - THUMBS;
  const LinkIcon = note.link?.kind === "client" ? UserRound : HardHat;
  return (
    <article className="relative flex min-w-0 flex-col gap-3 rounded-card border border-border bg-surface p-5 shadow-card transition-shadow has-[.note-open:hover]:shadow-raised">
      <div className="flex min-h-6 items-center pr-10 text-sm text-muted-foreground">
        {formatDayNearTitle(note.updatedAt, now)}
      </div>
      {note.text && (
        <p className="line-clamp-[9] text-[1.0625rem] leading-relaxed break-words whitespace-pre-line text-foreground">
          {note.text}
        </p>
      )}
      {note.photos.length > 0 && (
        <span className="grid grid-cols-4 gap-2">
          {note.photos.slice(0, THUMBS).map((p, at) => {
            const url = urls[p.path];
            return (
              <span
                key={p.id}
                className="relative block aspect-square overflow-hidden rounded-xl bg-background"
              >
                {url && (
                  // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire, sans optimisation payante (règle 13)
                  <img src={url} alt="" loading="lazy" className="size-full object-cover" />
                )}
                {more > 0 && at === THUMBS - 1 && (
                  <span className="absolute inset-0 grid place-items-center bg-[#0b1230]/55 text-lg font-bold text-white">
                    +{more}
                  </span>
                )}
              </span>
            );
          })}
        </span>
      )}
      {note.link && (
        <span className="mt-auto flex min-w-0 items-center gap-2 pt-1 text-[0.9375rem] font-semibold text-ink">
          <LinkIcon aria-hidden="true" className="size-4 shrink-0" />
          <span className="truncate">
            {[note.link.title, note.link.detail].filter(Boolean).join(", ")}
          </span>
        </span>
      )}
      {onOpen && (
        <button
          type="button"
          onClick={onOpen}
          className={`note-open absolute inset-0 rounded-card ${focusRing}`}
        >
          <span className="sr-only">{t.open(note.text.slice(0, 60) || t.photosOnly)}</span>
        </button>
      )}
      <button
        type="button"
        onClick={onPin}
        disabled={!onPin}
        aria-pressed={note.pinned}
        aria-label={note.pinned ? t.unpin : t.pin}
        title={note.pinned ? t.unpin : t.pin}
        className={`absolute top-3 right-3 grid size-11 place-items-center rounded-full transition-colors hover:bg-background ${focusRing} ${
          note.pinned ? "text-primary-strong" : "text-subtle-foreground"
        }`}
      >
        <Pin aria-hidden="true" className="size-5" fill={note.pinned ? "currentColor" : "none"} />
      </button>
    </article>
  );
}
