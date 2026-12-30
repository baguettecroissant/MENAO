"use client";

import {
  agentEuros,
  departureSaid,
  parisToday,
  quoteReviewPoints,
  reviewFingerprint,
  reviewQuantity,
  type ReviewLine,
  type ReviewPoint,
} from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RotateCw } from "lucide-react";
import { useState } from "react";
import { AssistantFace } from "@/components/pro/assistant";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { cancelPreparation } from "@/lib/artisan/preparations-client";
import {
  askClient,
  leaveQuotePoint,
  loadQuoteReview,
  readQuoteAgain,
  reviewKey,
} from "@/lib/artisan/quote-review-client";
import { frenchSpacing } from "@/lib/site/typography";
import { useBoard, useBoardRefresh, useNow } from "./use-board";

const t = fr.pro.agent.board;
const r = t.review;
/** Au-delà, la relecture deviendrait une liste de reproches. */
const SHOWN = 5;

type Line = ReviewLine & { key: string };
/** Point rattaché à sa ligne : il la suit si le devis change d'ordre. */
type Point = ReviewPoint & { lineKey: string | null };
type Done = { text: string; sent?: { id: string; at: string } };

const attach = (points: readonly ReviewPoint[], lines: readonly Line[]): Point[] =>
  points.map((p) => ({
    ...p,
    lineKey: p.fix && "line" in p.fix ? (lines[p.fix.line]?.key ?? null) : null,
  }));

/** Précision déjà ajoutée au devis. */
const written = ({ fix }: ReviewPoint, lines: readonly Line[]) =>
  fix?.kind === "precision" && lines.some((l) => l.description?.includes(fix.texte));

/**
 * « J'ai relu votre devis » (F-483, ADR 0644) : le temps, les prix et la TVA se comparent à chaque
 * frappe ; les oublis viennent de la dernière lecture de l'assistante. Rien ne change sans un geste.
 */
export function QuoteReviewCard({
  chantierId,
  lines,
  past,
  homeYear,
  client,
  hasAccount,
  settled,
  onQuantity,
  onPrice,
  onPrecision,
}: {
  chantierId: string;
  lines: readonly Line[];
  past: Parameters<typeof quoteReviewPoints>[0]["past"];
  /** Année de construction du logement, si le client l'a dite. */
  homeYear: number | null;
  client: string | null;
  /** Client MENAO : on peut lui écrire. */
  hasAccount: boolean;
  /** Tout est enregistré : la relecture lit les mêmes lignes. */
  settled: boolean;
  onQuantity: (key: string, quantityMilli: number) => void;
  onPrice: (key: string, unitPriceHtCents: number) => void;
  onPrecision: (key: string, text: string) => void;
}) {
  // Patron, et base à jour : les mêmes conditions que la pile.
  const available = useBoard() !== null;
  const queryClient = useQueryClient();
  const refresh = useBoardRefresh();
  const now = useNow();
  const { data: read } = useQuery({
    queryKey: reviewKey(chantierId),
    queryFn: () => loadQuoteReview(chantierId),
    enabled: available && settled,
  });
  // Points du modèle, rattachés aux lignes le jour de leur lecture : une correction ne les efface pas.
  const [kept, setKept] = useState<{ of: string; exact: boolean; points: Point[] } | null>(null);
  const print = reviewFingerprint(lines);
  const stamp = read?.empreinte ? `${read.empreinte}:${read.points.length}` : null;
  const exact = read?.empreinte === print;
  if (stamp && read && (kept?.of !== stamp || (exact && !kept.exact))) {
    setKept({
      of: stamp,
      exact,
      // Devis changé depuis : le point reste à voir, mais sans bouton, sa ligne a pu bouger.
      points: exact
        ? attach(read.points, lines)
        : read.points
            .filter((p) => !written(p, lines))
            .map((p) => ({ ...p, fix: p.fix?.kind === "question" ? p.fix : null, lineKey: null })),
    });
  }
  const [done, setDone] = useState<Record<string, Done>>({});
  const [left, setLeft] = useState<Record<string, true>>({});
  const [known, setKnown] = useState<Point[]>([]);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Avant de savoir ce qui a été laissé, on ne montre rien : un point écarté ne doit pas revenir.
  if (!available || lines.length === 0 || read === undefined) return null;

  const quoteId = read?.quoteId ?? null;
  const sure = attach(
    quoteReviewPoints({
      lines,
      past,
      annee: homeYear,
      thisYear: Number(parisToday().slice(0, 4)),
      clientFirstName: client,
    }),
    lines,
  );
  const fresh = [...sure, ...(kept?.points ?? [])].filter(
    (p) =>
      (!read?.laisses.includes(p.key) || known.some((k) => k.key === p.key)) &&
      (p.lineKey === null || lines.some((l) => l.key === p.lineKey)),
  );
  const added = fresh.filter((p) => !known.some((k) => k.key === p.key));
  if (added.length > 0) setKnown([...known, ...added]);
  // Un point réglé garde sa place, en vert ; les autres suivent le devis.
  const points = known
    .flatMap((k) => (done[k.key] || left[k.key] ? k : (fresh.find((p) => p.key === k.key) ?? [])))
    .slice(0, SHOWN);
  const open = points.filter((p) => !done[p.key] && !left[p.key]).length;
  const stale = read !== null && !exact;
  if (points.length === 0 && !read?.empreinte) return null;

  const settle = (p: Point, how: Done | null) => {
    if (how) setDone((map) => ({ ...map, [p.key]: how }));
    else setLeft((map) => ({ ...map, [p.key]: true }));
  };
  const leave = (p: Point) => {
    settle(p, null);
    if (quoteId) void leaveQuotePoint(quoteId, p.key);
  };
  const apply = async (p: Point) => {
    const { fix, lineKey } = p;
    setError(null);
    if (fix?.kind === "quantite" && lineKey) {
      onQuantity(lineKey, fix.quantityMilli);
      const unit = lines.find((l) => l.key === lineKey)?.unit ?? "h";
      settle(p, { text: r.quantityDone(reviewQuantity(fix.quantityMilli, unit)) });
    } else if (fix?.kind === "prix" && lineKey) {
      onPrice(lineKey, fix.unitPriceHtCents);
      settle(p, { text: r.priceDone(agentEuros(fix.unitPriceHtCents)) });
    } else if (fix?.kind === "precision" && lineKey) {
      onPrecision(lineKey, fix.texte);
      settle(p, { text: r.precisionDone });
    } else if (fix?.kind === "question") {
      const result = await askClient(chantierId, fix.texte);
      if ("error" in result) return setError(result.error);
      settle(p, {
        text: r.askDone(client ?? fr.pro.followUp.yourClientFallback),
        sent: result,
      });
      if (quoteId) void leaveQuotePoint(quoteId, p.key);
      void refresh();
    }
  };
  const labelOf = (p: Point): string | null => {
    const { fix, lineKey } = p;
    if (!fix) return null;
    if (fix.kind === "question") return hasAccount ? r.ask : null;
    if (!lineKey) return null;
    if (fix.kind === "precision") return r.precision;
    if (fix.kind === "prix") return r.price(agentEuros(fix.unitPriceHtCents));
    const unit = lines.find((l) => l.key === lineKey)?.unit ?? "h";
    return r.quantity(reviewQuantity(fix.quantityMilli, unit));
  };
  const again = async () => {
    if (!quoteId) return;
    setReading(true);
    setError(null);
    const ok = await readQuoteAgain(quoteId);
    if (ok) await queryClient.invalidateQueries({ queryKey: reviewKey(chantierId) });
    else setError(r.failed);
    setReading(false);
  };

  return (
    <section aria-labelledby="relecture-du-devis" className="mn-avis">
      <header>
        <AssistantFace className="size-12" />
        <span className="min-w-0 flex-1">
          <h2 id="relecture-du-devis">{r.title}</h2>
          <span aria-live="polite" className="mn-gris block">
            {reading ? r.reading : points.length === 0 ? r.clean : r.left(open)}
          </span>
        </span>
        {stale && settled && !reading && (
          <button
            type="button"
            onClick={() => void again()}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-pill px-3 text-[0.9375rem] font-semibold text-ink hover:bg-surface focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <RotateCw aria-hidden="true" className="size-4" />
            <span className="max-sm:sr-only">{r.again}</span>
          </button>
        )}
      </header>
      {(points.length > 0 || error) && (
        <div>
          {error && (
            <p role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          )}
          <ul className="mn-relu">
            {points.map((p) => {
              const ok = done[p.key];
              const label = labelOf(p);
              if (ok) {
                return (
                  <li key={p.key} className="ok">
                    <span>
                      <b>{frenchSpacing(ok.text)}</b>
                      {ok.sent && (
                        <span className="mn-gris">
                          {frenchSpacing(t.leaves(departureSaid(ok.sent.at, now)))}
                        </span>
                      )}
                    </span>
                    {ok.sent && Date.parse(ok.sent.at) > now.getTime() && (
                      <span className="r">
                        <Button
                          type="button"
                          variant="ghost"
                          block={false}
                          onClick={async () => {
                            const refused = await cancelPreparation(ok.sent!.id);
                            setError(refused);
                            if (!refused) {
                              setDone((map) =>
                                Object.fromEntries(
                                  Object.entries(map).filter(([key]) => key !== p.key),
                                ),
                              );
                              void refresh();
                            }
                          }}
                        >
                          {t.cancel}
                        </Button>
                      </span>
                    )}
                  </li>
                );
              }
              if (left[p.key]) {
                return (
                  <li key={p.key}>
                    <span className="mn-gris">{r.left_}</span>
                  </li>
                );
              }
              return (
                <li key={p.key}>
                  <span>
                    <b>{frenchSpacing(p.titre)}</b>
                    <span className="mn-gris">{frenchSpacing(p.detail)}</span>
                  </span>
                  <span className="r">
                    {label && (
                      <Button
                        type="button"
                        variant="secondary"
                        block={false}
                        onClick={() => void apply(p)}
                      >
                        {frenchSpacing(label)}
                      </Button>
                    )}
                    <Button type="button" variant="ghost" block={false} onClick={() => leave(p)}>
                      {label ? r.leave : r.seen}
                    </Button>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
