"use client";

import {
  frenchSpacing,
  inOrder,
  INSTRUCTION_NOTE_MAX,
  parisToday,
  type TeamInstruction,
} from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button, focusRing, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import { checkInstruction, removeInstruction } from "@/lib/artisan/team-day-data";
import { formatDayMonthAbbr } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";

const t = fr.proLive.team;

/**
 * Consignes à cocher (F-487, ADR 0648). Cocher se voit tout de suite ; un mot se laisse ensuite,
 * s'il y a quelque chose à signaler.
 */
export function InstructionList({
  items,
  who,
  onRemove = false,
  big = false,
  day,
}: {
  items: readonly TeamInstruction[];
  /** Prénom devant chaque consigne, sur la page d'un chantier. */
  who?: (item: TeamInstruction) => string | null;
  /** L'encadrement peut retirer une consigne pas encore faite. */
  onRemove?: boolean;
  /** Sur l'accueil de celui qui les fait : de grandes cases, faciles avec des gants. */
  big?: boolean;
  /** Jour déjà dit par le titre (« Demain ») : il n'est pas répété. */
  day?: string;
}) {
  const [supabase] = useState(createClient);
  const queryClient = useQueryClient();
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  /** Mot à laisser sur cette consigne ; l'ordre des lignes, gardé le temps de l'écrire. */
  const [noting, setNoting] = useState<{ id: string; order: string[] } | null>(null);
  const [note, setNote] = useState("");
  const [failed, setFailed] = useState(false);
  const today = parisToday();
  const shown = noting ? inOrder(items, noting.order) : items;
  const refresh = () => queryClient.invalidateQueries({ queryKey: [...PRO_KEY, "equipe"] });

  const act = async (work: () => Promise<boolean>) => {
    setFailed(false);
    const ok = await work();
    if (!ok) setFailed(true);
    await refresh();
    return ok;
  };
  const tick = async (item: TeamInstruction, done: boolean) => {
    setTicked((x) => ({ ...x, [item.id]: done }));
    if (done && big) {
      setNoting({ id: item.id, order: shown.map((i) => i.id) });
      setNote("");
    }
    await act(() => checkInstruction(supabase, item.id, done));
    setTicked((x) => Object.fromEntries(Object.entries(x).filter(([id]) => id !== item.id)));
  };

  return (
    <>
      <ul className="flex flex-col">
        {shown.map((item) => {
          const done = ticked[item.id] ?? item.doneAt !== null;
          const late = !done && item.dueOn < today;
          const name = who?.(item);
          const about = [
            late && t.late(formatDayMonthAbbr(`${item.dueOn}T12:00:00Z`)),
            !late &&
              !done &&
              item.dueOn > today &&
              item.dueOn !== day &&
              formatDayMonthAbbr(`${item.dueOn}T12:00:00Z`),
            big && item.chantier,
            big && item.from && t.from(item.from),
          ].filter(Boolean);
          return (
            <li key={item.id} className="border-t border-border first:border-t-0">
              <div className={`flex items-start gap-1 ${big ? "py-1.5" : "py-0.5"}`}>
                <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3.5 py-2">
                  <input
                    type="checkbox"
                    checked={done}
                    onChange={(event) => void tick(item, event.target.checked)}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`grid shrink-0 place-items-center rounded-lg border-2 transition-colors peer-focus-visible:ring-4 peer-focus-visible:ring-primary/25 ${big ? "size-8" : "mt-px size-6"} ${done ? "border-success bg-success text-surface" : "border-border-strong bg-surface"}`}
                  >
                    {done && <Check className={big ? "size-5" : "size-4"} strokeWidth={3} />}
                  </span>
                  <span className={`flex min-w-0 flex-col ${big ? "pt-0.5" : ""}`}>
                    <span
                      className={`leading-snug text-pretty whitespace-pre-line ${big ? "text-[1.0625rem] font-semibold" : "text-[0.9375rem]"} ${done ? "text-muted-foreground line-through decoration-1" : ""}`}
                    >
                      {name && <b className="font-semibold">{name} : </b>}
                      {frenchSpacing(item.text)}
                    </span>
                    {about.length > 0 && (
                      <span
                        className={`text-sm ${late ? "font-semibold text-warning" : "text-muted-foreground"}`}
                      >
                        {about.join(" · ")}
                      </span>
                    )}
                    {item.note && (
                      <span className="mt-1 self-start rounded-xl bg-background px-3 py-1.5 text-sm">
                        « {item.note} »
                      </span>
                    )}
                  </span>
                </label>
                {onRemove && !done && (
                  <button
                    type="button"
                    aria-label={t.remove(item.text)}
                    onClick={() => void act(() => removeInstruction(supabase, item.id))}
                    className={`grid size-10 shrink-0 place-items-center rounded-full text-subtle-foreground hover:bg-background hover:text-danger ${focusRing}`}
                  >
                    <Trash2 aria-hidden="true" className="size-4.5" />
                  </button>
                )}
              </div>
              {noting?.id === item.id && done && !item.note && (
                <form
                  className="mb-3 ml-11.5 flex gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!note.trim()) return setNoting(null);
                    void act(() => checkInstruction(supabase, item.id, true, note.trim())).then(
                      (ok) => ok && setNoting((now) => (now?.id === item.id ? null : now)),
                    );
                  }}
                >
                  <input
                    aria-label={t.noteLabel}
                    placeholder={t.notePlaceholder}
                    maxLength={INSTRUCTION_NOTE_MAX}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    className={`${inputClasses} min-w-0 flex-1`}
                  />
                  <Button type="submit" variant="outline" block={false}>
                    {note.trim() ? t.noteSend : t.noteSkip}
                  </Button>
                </form>
              )}
            </li>
          );
        })}
      </ul>
      {failed && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {t.failed}
        </p>
      )}
    </>
  );
}
