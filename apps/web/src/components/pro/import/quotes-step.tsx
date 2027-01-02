"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { money } from "@/components/pro/quote-ui";
import { reprise } from "@/i18n/reprise";
import type { QuoteItem } from "@/lib/artisan/data-import";
import { answerFile } from "@/lib/artisan/data-import-take";
import { formatDay } from "@/lib/format";
import { Foot, Good, Head, nextAfter, Obj, useImport, useReadAhead } from "./import-kit";

const t = reprise.quotes;

export const quoteName = (q: QuoteItem) => q.title ?? t.untitled(q.numero);
export const quoteLine = (q: QuoteItem) =>
  [q.clientName ?? t.noClient, q.issuedOn && formatDay(q.issuedOn)].filter(Boolean).join(", ");

/** « Vos devis en cours » : chacun se relit une fois. */
export function QuotesStep() {
  const { ctx, model, go, say } = useImport();
  const { items, old, toRead } = model.devis;
  const first = toRead[0];
  useReadAhead();
  return (
    <div className="page">
      <Head
        title={t.title}
        lead={items.length === 0 ? t.none : undefined}
        back={{ label: reprise.piles.all, onClick: () => go("verifier") }}
      />
      {items.length > 0 && (
        <section className="card">
          {items.map((q) => (
            <button
              key={q.file.id}
              type="button"
              className="row"
              onClick={() => go("relire", q.file.id)}
            >
              <Obj name="signature" />
              <span className="t">
                <b>{quoteName(q)}</b>
                <span>{quoteLine(q)}</span>
                {q.checked && q.review ? (
                  <Good>{t.states[q.review.state]}</Good>
                ) : (
                  <span className="tag o">{q.quote === "illisible" ? t.unreadable : t.toRead}</span>
                )}
              </span>
              {q.totalTtcCents !== null && <b className="am">{money(q.totalTtcCents)}</b>}
              <ChevronRight aria-hidden="true" size={20} />
            </button>
          ))}
        </section>
      )}
      {old.length > 0 && (
        <details className="card oldq" open={items.length === 0}>
          <summary className="row">
            <span className="t">
              <b>{t.old(old.length)}</b>
              <span>{t.oldNote}</span>
            </span>
            <ChevronDown aria-hidden="true" size={20} />
          </summary>
          {old.map((q) => (
            <div key={q.file.id} className="row fx">
              <span className="t">
                <b>{quoteName(q)}</b>
                <span>{quoteLine(q)}</span>
              </span>
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  if (!(await answerFile(ctx, q.file, { include: true }))) say(reprise.failed);
                }}
              >
                {t.takeToo}
              </button>
            </div>
          ))}
        </details>
      )}
      {first ? (
        <Foot label={t.readFirst} onClick={() => go("relire", first.file.id)} />
      ) : (
        <Foot label={t.ok} onClick={() => go(nextAfter(model, "devis"))} />
      )}
    </div>
  );
}
