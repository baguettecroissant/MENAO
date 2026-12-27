"use client";

import {
  SITUATION_MAX_PERCENT,
  situationLineKey,
  situationLinePercent,
  situationPartPercent,
  type SituationLine,
} from "@menao/core";
import { Check, ChevronDown } from "lucide-react";
import { useId, useState, type KeyboardEvent } from "react";
import { inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";

const t = fr.pro.situation;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const euro = (cents: number) => euros.format(cents / 100);

/** Poste du devis signé, avec ce qu'il faut pour le reconnaître à l'écran. */
export type SituationPost = SituationLine & { position: number; designation: string };

/** « Entrée » passe au champ suivant : jamais d'émission de facture par mégarde. */
function nextField(event: KeyboardEvent<HTMLInputElement>) {
  if (event.key !== "Enter") return;
  event.preventDefault();
  const form = event.currentTarget.form;
  const fields = [...(form?.querySelectorAll<HTMLInputElement>("input[data-percent]") ?? [])];
  const next = fields[fields.indexOf(event.currentTarget) + 1];
  if (next) next.focus();
  else event.currentTarget.blur();
}

/**
 * Pourcentage cumulé, jamais sous le déjà facturé. La saisie reste libre le temps de taper (« 5 »
 * avant « 50 ») ; seule une valeur possible est retenue, et le champ se corrige en le quittant.
 */
function PercentField({
  value,
  before,
  label,
  onChange,
}: {
  value: number;
  before: number;
  label: string;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="flex shrink-0 items-center gap-1 text-[0.9375rem] tabular-nums">
      <input
        type="number"
        inputMode="numeric"
        data-percent=""
        min={before}
        max={SITUATION_MAX_PERCENT}
        step={1}
        value={draft ?? String(value)}
        aria-label={label}
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={nextField}
        onChange={(e) => {
          setDraft(e.target.value);
          const next = Number(e.target.value);
          if (e.target.value === "" || !Number.isInteger(next)) return;
          if (next >= before && next <= SITUATION_MAX_PERCENT) onChange(next);
        }}
        onBlur={() => {
          const next = Math.round(Number(draft));
          if (draft) onChange(Math.min(SITUATION_MAX_PERCENT, Math.max(before, next || 0)));
          setDraft(null);
        }}
        className={`${inputClasses} !min-h-10 w-[4.5rem] !px-2 text-right tabular-nums`}
      />
      %
    </label>
  );
}

/** Une partie (du devis ou d'un avenant) : avancement cumulé en %, jamais en baisse. */
export function ProgressPart({
  title,
  htCents,
  before,
  value,
  onChange,
}: {
  title: string;
  htCents: number;
  before: number;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <li className="flex flex-col gap-2 rounded-card border border-border p-3.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="line-clamp-2 min-w-0 font-semibold">{title}</span>
        <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
          {euro(htCents)} HT
        </span>
      </div>
      <div className="flex items-center gap-3">
        <input
          type="range"
          min={0}
          max={SITUATION_MAX_PERCENT}
          step={5}
          value={value}
          aria-label={t.progressOf(title)}
          onChange={(e) => onChange(Math.max(before, Number(e.target.value)))}
          className="min-w-0 flex-1 accent-foreground"
        />
        <PercentField
          value={value}
          before={before}
          label={t.progressOf(title)}
          onChange={onChange}
        />
      </div>
      {before > 0 && <span className="text-xs text-muted-foreground">{t.already(before)}</span>}
    </li>
  );
}

/**
 * Une partie suivie poste par poste (F-416) : un rond à cocher quand le poste est fini, sinon son
 * pourcentage. La partie affiche sa moyenne, comme sur la facture.
 */
export function PostsPart({
  title,
  partKey,
  posts,
  progress,
  previous,
  defaultOpen,
  onChange,
}: {
  title: string;
  partKey: string;
  posts: readonly SituationPost[];
  progress: Readonly<Record<string, number>>;
  previous: Readonly<Record<string, number>>;
  defaultOpen: boolean;
  onChange: (values: Record<string, number>) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const listId = useId();
  const percent = situationPartPercent(partKey, posts, progress);
  const htCents = posts.reduce((sum, post) => sum + post.totalHtCents, 0);
  return (
    <li className="overflow-clip rounded-card border border-border">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 p-3.5 text-left hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none focus-visible:ring-inset"
      >
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 font-semibold">{title}</span>
          <span className="text-sm text-muted-foreground tabular-nums">
            {t.posts(posts.length)} · {euro(htCents)} HT
          </span>
        </span>
        <span
          className={`shrink-0 font-semibold tabular-nums ${percent === SITUATION_MAX_PERCENT ? "text-success" : ""}`}
        >
          {percent} %
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`size-5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div id={listId} className="border-t border-border">
          <ul className="divide-y divide-border">
            {posts.map((post) => {
              const key = situationLineKey(post.position);
              const before = situationLinePercent(post, previous);
              const value = progress[key] ?? before;
              const finished = value === SITUATION_MAX_PERCENT;
              return (
                <li key={key} className="flex items-center gap-1 py-1.5 pr-3.5 pl-1.5">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={finished}
                    aria-label={t.finished(post.designation)}
                    disabled={before === SITUATION_MAX_PERCENT}
                    onClick={() => onChange({ [key]: finished ? before : SITUATION_MAX_PERCENT })}
                    className="group flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-50"
                  >
                    <span
                      className={`flex size-6 items-center justify-center rounded-full border-2 ${finished ? "border-success bg-success text-white" : "border-border-strong group-hover:border-success"}`}
                    >
                      {finished && <Check aria-hidden="true" className="size-4" strokeWidth={3} />}
                    </span>
                  </button>
                  <span className="min-w-0 flex-1 pr-2">
                    <span className="line-clamp-3 text-[0.9375rem] leading-snug">
                      {post.designation}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {euro(post.totalHtCents)} HT
                      {before > 0 && ` · ${t.alreadyShort(before)}`}
                    </span>
                  </span>
                  {before < SITUATION_MAX_PERCENT && (
                    <PercentField
                      value={value}
                      before={before}
                      label={t.progressOf(post.designation)}
                      onChange={(next) => onChange({ [key]: next })}
                    />
                  )}
                </li>
              );
            })}
          </ul>
          {percent < SITUATION_MAX_PERCENT && posts.length > 1 && (
            <button
              type="button"
              onClick={() =>
                onChange(
                  Object.fromEntries(
                    posts.map((post) => [situationLineKey(post.position), SITUATION_MAX_PERCENT]),
                  ),
                )
              }
              className="flex min-h-11 w-full items-center justify-center border-t border-border px-3.5 text-sm font-semibold text-primary-strong hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none focus-visible:ring-inset"
            >
              {t.allFinished}
            </button>
          )}
        </div>
      )}
    </li>
  );
}
