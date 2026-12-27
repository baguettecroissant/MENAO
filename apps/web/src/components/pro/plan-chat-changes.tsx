"use client";

import { type ChatAction, chatActionsDelta } from "@menao/core";
import Link from "next/link";
import { ArrowRight, Check, CheckCircle2 } from "lucide-react";
import { useState, useTransition } from "react";
import { useTenderPlace } from "@/components/pro/tender-place";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { applyPlanChat } from "@/lib/artisan/plan-chat-actions";

const c = fr.pro.tenders.plan.chat.changes;
const finishes = fr.pro.tenders.plan.finishes;
const units = fr.pro.quote.unitsShort;
/** Changements montrés d'emblée. */
const SHOWN = 6;
const number = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 3 });
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const signed = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  signDisplay: "exceptZero",
});
const money = (cents: number | null) => (cents === null ? c.empty : euros.format(cents / 100));
const measure = (value: number | null, by: number, unit: string) =>
  value === null ? c.empty : `${number(value / by)} ${unit}`.trim();

type Row = { label: string; before?: string; after: string };

/** Ce qui change, en lignes « avant → après ». */
function describe(action: ChatAction): { title: string; rows: Row[] } {
  if (action.type === "poste") {
    const { avant: a, apres: b } = action;
    const q = (v: number | null) => measure(v, 1000, action.unite ?? "");
    return {
      title: [action.code, action.libelle].filter(Boolean).join(" "),
      rows: [
        { label: c.quantity, before: q(a.quantite_milli), after: q(b.quantite_milli) },
        { label: c.price, before: money(a.prix_centimes), after: money(b.prix_centimes) },
      ].filter((r) => r.before !== r.after),
    };
  }
  if (action.type === "coefficient") {
    return {
      title: action.lot_libelle ?? c.allPosts,
      rows: [
        {
          label: `${c.coefficient(number(action.coefficient))} · ${c.posts(action.postes)}`,
          before: money(action.avant_centimes),
          after: money(action.apres_centimes),
        },
      ],
    };
  }
  if (action.type === "ajout") {
    return {
      title: c.addTo(action.lot_libelle),
      rows: action.ouvrages.map((w) => ({
        label: [w.libelle, w.piece].filter(Boolean).join(" · "),
        after: [
          measure(w.quantite_milli, 1000, units[w.unite]),
          w.prix_centimes === null ? null : money(w.prix_centimes),
        ]
          .filter(Boolean)
          .join(" × "),
      })),
    };
  }
  const { avant: a, apres: b } = action;
  const name = (options: Record<string, string>, v: string | null) =>
    v === null ? c.empty : (options[v] ?? v);
  return {
    title: action.libelle,
    rows: [
      {
        label: c.floor,
        before: name(finishes.floorOptions, a.sol),
        after: name(finishes.floorOptions, b.sol),
      },
      {
        label: c.walls,
        before: name(finishes.wallOptions, a.murs),
        after: name(finishes.wallOptions, b.murs),
      },
      {
        label: c.ceiling,
        before: name(finishes.ceilingOptions, a.plafond),
        after: name(finishes.ceilingOptions, b.plafond),
      },
      {
        label: c.tile,
        before: measure(a.faience_mm, 1000, "m"),
        after: measure(b.faience_mm, 1000, "m"),
      },
      {
        label: c.area,
        before: measure(a.surface_cm2, 10_000, "m²"),
        after: measure(b.surface_cm2, 10_000, "m²"),
      },
      {
        label: c.perimeter,
        before: measure(a.perimetre_mm, 1000, "ml"),
        after: measure(b.perimetre_mm, 1000, "ml"),
      },
      {
        label: c.height,
        before: measure(a.hauteur_mm, 1000, "m"),
        after: measure(b.hauteur_mm, 1000, "m"),
      },
    ].filter((r) => r.before !== r.after),
  };
}

/**
 * Changements préparés par MENAO (F-388) : l'avant et l'après de chacun, puis « Appliquer ». Rien ne
 * change dans le DPGF sans ce geste ; un changement décoché reste de côté.
 */
export function PlanChatChanges({
  tenderId,
  messageId,
  actions,
  done,
  onApplied,
}: {
  tenderId: string;
  messageId: string;
  actions: ChatAction[];
  done: number[];
  onApplied: (actions: number[]) => void;
}) {
  const [off, setOff] = useState<number[]>([]);
  const [all, setAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState<string[]>([]);
  const [applying, startApplying] = useTransition();
  const place = useTenderPlace();
  const left = actions.flatMap((_, i) => (done.includes(i) ? [] : [i]));
  const picked = left.filter((i) => !off.includes(i));
  const delta = chatActionsDelta(actions.filter((_, i) => picked.includes(i)));
  const long = actions.length > SHOWN + 1;

  function apply() {
    setError(null);
    if (place.example) {
      place.apply(actions.filter((_, i) => picked.includes(i)));
      onApplied(picked);
      return;
    }
    startApplying(async () => {
      const reply = await applyPlanChat({ tenderId, messageId, actions: picked });
      if ("error" in reply) {
        setError(reply.error);
        return;
      }
      setGone(reply.gone);
      onApplied(picked);
    });
  }

  return (
    <section
      aria-label={c.title(actions.length)}
      className="flex flex-col overflow-hidden rounded-2xl border border-primary/30 bg-primary-softer"
    >
      <p className="px-4 pt-3 pb-2 text-sm font-semibold text-primary-strong">
        {c.title(actions.length)}
      </p>
      <ul className="flex flex-col bg-surface">
        {(long && !all ? actions.slice(0, SHOWN) : actions).map((action, i) => {
          const { title, rows } = describe(action);
          const applied = done.includes(i);
          return (
            <li key={i} className="border-t border-border">
              <label className={`flex gap-3 px-4 py-3 ${applied ? "" : "cursor-pointer"}`}>
                {applied ? (
                  <Check
                    aria-hidden="true"
                    strokeWidth={3}
                    className="mt-0.5 size-5 shrink-0 text-success"
                  />
                ) : (
                  <input
                    type="checkbox"
                    aria-label={c.choose(title)}
                    checked={!off.includes(i)}
                    disabled={applying}
                    onChange={(e) =>
                      setOff(e.target.checked ? off.filter((x) => x !== i) : [...off, i])
                    }
                    className="mt-0.5 size-5 shrink-0 accent-primary"
                  />
                )}
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-sm font-semibold">{title}</span>
                  {rows.map((row) => (
                    <span
                      key={row.label}
                      className="flex flex-wrap items-center gap-x-2 text-sm tabular-nums"
                    >
                      <span className="text-muted-foreground">{row.label}</span>
                      {row.before !== undefined && (
                        <>
                          <s className="text-muted-foreground">{row.before}</s>
                          <ArrowRight aria-hidden="true" className="size-3.5 text-primary-strong" />
                        </>
                      )}
                      <b>{row.after}</b>
                    </span>
                  ))}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {long && !all && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="min-h-11 border-t border-border bg-surface px-4 text-left text-sm font-semibold text-primary-strong"
        >
          {c.more(actions.length)}
        </button>
      )}
      <div className="flex flex-col gap-2.5 border-t border-border px-4 py-3">
        {error && <Alert tone="error">{error}</Alert>}
        {gone.length > 0 && <p className="text-sm text-warning">{c.gone(gone)}</p>}
        {left.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            {delta !== null && delta !== 0 && (
              <p className="text-sm font-semibold tabular-nums">
                {c.delta(signed.format(delta / 100))}
              </p>
            )}
            <Button
              type="button"
              block={false}
              disabled={applying || picked.length === 0}
              onClick={apply}
              className="ml-auto max-sm:w-full"
            >
              {applying ? c.applying : c.apply(picked.length)}
            </Button>
          </div>
        ) : (
          <p
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold"
          >
            <span className="flex items-center gap-1.5 text-success">
              <CheckCircle2 aria-hidden="true" className="size-4" />
              {c.done}
            </span>
            <Link
              href={place.tenderHref(tenderId, place.example ? "dpgf" : undefined)}
              className="inline-flex min-h-10 items-center gap-1.5 text-primary-strong"
            >
              {c.see}
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </p>
        )}
      </div>
    </section>
  );
}
