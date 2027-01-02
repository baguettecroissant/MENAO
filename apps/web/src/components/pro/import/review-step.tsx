"use client";

import {
  formatEurosInput,
  formatQuantity,
  type LineEdit,
  parseEuros,
  parseQuantity,
  type QuoteAnswer,
  type QuoteState,
  type ReadLine,
  type ReadQuote,
  VAT_RATES_BP,
} from "@menao/core";
import { Pencil } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { money, unitText, vatLabel } from "@/components/pro/quote-ui";
import { reprise } from "@/i18n/reprise";
import type { QuoteItem } from "@/lib/artisan/data-import";
import { readQuote, useImportRunner } from "@/lib/artisan/data-import-runner";
import { answerFile, dropFile } from "@/lib/artisan/data-import-take";
import { Choices, Foot, Head, Obj, Skip, useImport, useTyped } from "./import-kit";
import { Original } from "./original";
import { quoteName } from "./quotes-step";

const t = reprise.review;

/** Relire un devis : ce que MENAO a lu, à côté de l'original. */
export function ReviewStep({ id }: { id: string | null }) {
  const { ctx, model, go, say } = useImport();
  const runner = useImportRunner();
  const [face, setFace] = useState<"lu" | "orig">("lu");
  const item = model.devis.items.find((q) => q.file.id === id);
  const next = model.devis.toRead.find((q) => q.file.id !== id);

  // Le devis ouvert se lit, et le suivant pendant qu'on relit celui-ci.
  useEffect(() => {
    if (item && !(item.file.id in runner.details)) void readQuote(ctx, item.file);
  }, [ctx, item, runner.details]);
  useEffect(() => {
    if (item?.quote && next && !(next.file.id in runner.details)) void readQuote(ctx, next.file);
  }, [ctx, item?.quote, next, runner.details]);
  // Devis retiré, ou adresse gardée d'une ancienne reprise.
  useEffect(() => {
    if (!item) go("devis");
  }, [item, go]);
  if (!item) return null;

  const { file, quote, review } = item;
  const onward = () => (next ? go("relire", next.file.id) : go("devis"));
  const answer = async (change: QuoteAnswer) => {
    if (!(await answerFile(ctx, file, change))) say(reprise.failed);
  };
  const failed = runner.details[file.id];
  const reading = quote === null && (failed === undefined || failed === "lit");
  return (
    <div className="page">
      <Head
        title={quoteName(item)}
        lead={[item.clientName ?? reprise.quotes.noClient, item.numero].filter(Boolean).join(", ")}
        back={{ label: t.back, onClick: () => go("devis") }}
      />
      <div className="sw seg2" role="group" aria-label={t.face}>
        {(["lu", "orig"] as const).map((f) => (
          <button key={f} type="button" aria-pressed={face === f} onClick={() => setFace(f)}>
            {t.faces[f]}
          </button>
        ))}
      </div>
      <div className="two rd" data-face={face}>
        <Original file={file} />
        <div className="grp lu">
          {quote && quote !== "illisible" && review ? (
            <>
              <Read item={item} quote={quote} answer={answer} say={say} />
              <State item={item} quote={quote} answer={answer} />
            </>
          ) : (
            <section className="card wait" aria-live="polite">
              {reading && <Obj name="signature" />}
              <p>{reading ? t.reading : quote === "illisible" ? t.unreadable : t.unavailable}</p>
              {quote === null && !reading && (
                <button type="button" className="btn" onClick={() => void readQuote(ctx, file)}>
                  {reprise.retry}
                </button>
              )}
            </section>
          )}
        </div>
      </div>
      {review && (
        <Foot
          label={review.blocker ? t.blockers[review.blocker] : next ? t.next : t.last}
          disabled={review.blocker !== null}
          onClick={() => {
            void answer({ checked: true, state: review.state });
            onward();
          }}
        />
      )}
      <Skip
        key={file.id}
        label={t.skip}
        sure={t.skipSure}
        onSkip={async () => {
          if (await dropFile(ctx, file)) onward();
          else say(reprise.failed);
        }}
      />
    </div>
  );
}

type Answer = (change: QuoteAnswer) => Promise<void>;

/** Les lignes lues, le total, et l'écart avec celui de l'original. */
function Read({
  item: { file, review },
  quote,
  answer,
  say,
}: {
  item: QuoteItem;
  quote: ReadQuote;
  answer: Answer;
  say: (text: string) => void;
}) {
  if (!review) return null;
  const save = (index: number, edit: LineEdit) => {
    const edits = { ...file.answers.edits };
    edits[String(index)] = { ...edits[String(index)], ...edit };
    void answer({ edits });
  };
  return (
    <section className="card">
      <div className="ct">
        <h2>{t.read}</h2>
      </div>
      {review.lines.map((line, i) => {
        const section = line.section !== (review.lines[i - 1]?.section ?? null) && line.section;
        return (
          <div key={i}>
            {section && <p className="sect">{section}</p>}
            <Line line={line} onSave={(edit) => save(i, edit)} say={say} />
          </div>
        );
      })}
      {review.discountCents > 0 && (
        <div className="tot sub">
          <span>{t.discount}</span>
          <span>-{money(review.discountCents)}</span>
        </div>
      )}
      <div className="tot">
        <span>{t.total}</span>
        <b>{money(review.totalTtcCents)}</b>
      </div>
      {review.gapCents !== 0 && quote.printed.ttc !== null && (
        <p className="tot ko">{t.printed(money(quote.printed.ttc))}</p>
      )}
    </section>
  );
}

const FIELD_OF = { quantite: "quantity", prix: "price", tva: "vat" } as const;
type Field = (typeof FIELD_OF)[keyof typeof FIELD_OF];
const ALL_FIELDS: readonly Field[] = ["quantity", "price", "vat"];

function Line({
  line,
  onSave,
  say,
}: {
  line: ReadLine;
  onSave: (edit: LineEdit) => void;
  say: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const { quantityMilli: quantity, unitPriceHtCents: price, doubt } = line;
  const unit = unitText({ unit: line.unit, unitLabel: line.unitLabel ?? undefined });
  const details = [
    price !== null && t.each(money(price), unit),
    line.vatRateBp !== null && `${t.vat} ${vatLabel(line.vatRateBp)}`,
    line.isOption && t.option,
  ].filter(Boolean);
  return (
    <div className={`row ln${doubt ? " doubt" : open ? " open" : ""}`}>
      <span className="t">
        <b>{line.designation}</b>
        <span>{doubt ? t.doubt[doubt] : details.join(", ")}</span>
      </span>
      {!doubt && !open && quantity !== null && price !== null && (
        <>
          <span className="muted">
            {formatQuantity(quantity)} {unit}
          </span>
          <b className="am">{money(Math.round((quantity * price) / 1000))}</b>
        </>
      )}
      {!open && (
        <button
          type="button"
          className="rm"
          aria-label={t.edit(line.designation)}
          onClick={() => setOpen(true)}
        >
          <Pencil aria-hidden="true" size={17} />
        </button>
      )}
      {(open || doubt) && (
        <LineForm
          key={open ? "tout" : "doute"}
          line={line}
          fields={open || !doubt ? ALL_FIELDS : [FIELD_OF[doubt]]}
          say={say}
          onSave={(edit) => {
            setOpen(false);
            onSave(edit);
          }}
        />
      )}
    </div>
  );
}

function LineForm({
  line,
  fields,
  onSave,
  say,
}: {
  line: ReadLine;
  fields: readonly Field[];
  onSave: (edit: LineEdit) => void;
  say: (text: string) => void;
}) {
  const [quantity, setQuantity] = useState(
    line.quantityMilli === null ? "" : formatQuantity(line.quantityMilli),
  );
  const [price, setPrice] = useState(
    line.unitPriceHtCents === null ? "" : formatEurosInput(line.unitPriceHtCents),
  );
  const [vat, setVat] = useState(line.vatRateBp ?? VAT_RATES_BP[1]);
  const rates = [...new Set<number>([...VAT_RATES_BP, vat])].sort((a, b) => a - b);
  function submit(event: FormEvent) {
    event.preventDefault();
    const edit: LineEdit = {};
    if (fields.includes("quantity")) {
      const milli = parseQuantity(quantity);
      if (milli === null) return say(t.badQuantity);
      edit.quantityMilli = milli;
    }
    if (fields.includes("price")) {
      const cents = parseEuros(price);
      if (cents === null) return say(t.badPrice);
      edit.unitPriceHtCents = cents;
    }
    if (fields.includes("vat")) edit.vatRateBp = vat;
    onSave(edit);
  }
  return (
    <form className="edit" onSubmit={submit} noValidate>
      {fields.includes("quantity") && (
        <label>
          {t.quantity}
          <span className="field">
            <input
              inputMode="decimal"
              value={quantity}
              autoComplete="off"
              onChange={(event) => setQuantity(event.target.value)}
            />
          </span>
        </label>
      )}
      {fields.includes("price") && (
        <label>
          {t.price}
          <span className="field">
            <input
              inputMode="decimal"
              value={price}
              autoComplete="off"
              onChange={(event) => setPrice(event.target.value)}
            />
          </span>
        </label>
      )}
      {fields.includes("vat") && (
        <label>
          {t.vat}
          <select value={vat} onChange={(event) => setVat(Number(event.target.value))}>
            {rates.map((rate) => (
              <option key={rate} value={rate}>
                {vatLabel(rate)}
              </option>
            ))}
          </select>
        </label>
      )}
      <button className="btn">{t.confirm}</button>
    </form>
  );
}

/** « Où en est ce devis ? », et ce qui manque pour le reprendre. */
function State({
  item: { file, doc, review },
  quote,
  answer,
}: {
  item: QuoteItem;
  quote: ReadQuote;
  answer: Answer;
}) {
  const hasOriginal = !file.reading?.sheet;
  const { answers } = file;
  // Le nom se demande quand l'original ne le dit pas, et reste modifiable une fois donné.
  const c = quote.client;
  const unnamed = !c.companyName && !c.firstName && !c.lastName && !doc?.clientName;
  const name = useTyped(answers.clientName ?? "", (text) => {
    if (text.trim() !== (answers.clientName ?? "")) void answer({ clientName: text.trim() });
  });
  const siren = useTyped(answers.siren ?? "", (text) => {
    const digits = text.replace(/\s/g, "");
    if (digits !== (answers.siren ?? "")) void answer({ siren: digits });
  });
  const deposit = useTyped(formatEurosInput(answers.depositCents ?? quote.depositCents), (text) => {
    const cents = text.trim() ? parseEuros(text) : 0;
    if (cents !== null && cents !== (answers.depositCents ?? quote.depositCents))
      void answer({ depositCents: cents });
  });
  if (!review) return null;
  const paid = deposit.value.trim() ? (parseEuros(deposit.value) ?? review.depositCents) : 0;
  return (
    <section className="card pad sts">
      {unnamed && (
        <div className="dep">
          <label>
            <span>{t.client}</span>
            <span className="field">
              <input autoComplete="off" {...name} />
            </span>
          </label>
        </div>
      )}
      <h2>{t.state}</h2>
      <Choices<QuoteState>
        label={t.state}
        value={review.state}
        options={[
          { value: "attente", title: t.waiting, note: t.waitingNote },
          {
            value: "signe",
            title: t.signed,
            note: hasOriginal ? t.signedNote : t.signedOriginal,
            disabled: !hasOriginal,
          },
        ]}
        onChange={(state) => void answer({ state })}
      />
      {review.state === "signe" && (
        <div className="dep">
          {(review.needsSiren || answers.siren !== undefined) && (
            <label>
              <span>{t.siren}</span>
              <span className="field">
                <input inputMode="numeric" autoComplete="off" maxLength={11} {...siren} />
              </span>
            </label>
          )}
          <label>
            <span>{t.deposit}</span>
            <span className="field">
              <input inputMode="decimal" autoComplete="off" {...deposit} />
              <span>€</span>
            </span>
          </label>
          <p className="left">
            <span>{t.left}</span>
            <b>{money(Math.max(0, review.totalTtcCents - paid))}</b>
          </p>
        </div>
      )}
    </section>
  );
}
