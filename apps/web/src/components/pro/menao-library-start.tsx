"use client";

import { formatCoefficient, formatEurosInput, parseCoefficient, parseEuros } from "@menao/core";
import { BookOpen, Check, FileText, Plus, Upload } from "lucide-react";
import { type ReactNode, useActionState, useRef, useState } from "react";
import { Alert, Button, Card, Field } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { startLibrary } from "@/lib/artisan/library-actions";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";

const t = fr.pro.library.menao;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);
/** Repère MENAO de la cloison BA13 : 0,35 h de pose au m² (exemple du lot 41). */
const EXAMPLE_HOURS_MILLI = 350;

export type StartTrade = { code: string; label: string; count: number; mine: boolean };

/**
 * Premier passage dans la bibliothèque (F-147, lot 41 ; F-454, ADR 0616), une question à la fois :
 * d'où viennent les ouvrages (bibliothèque MENAO pour ses métiers, import, devis), puis les deux
 * réglages qui donnent les prix. Les deux étapes restent montées : rien de saisi n'est perdu.
 */
export function MenaoLibraryStart({
  trades,
  devisCount,
  hourPriceCents,
  coef,
}: {
  trades: StartTrade[];
  devisCount: number;
  hourPriceCents: number | null;
  coef: string;
}) {
  const [state, formAction, pending] = useActionState(reachAction(startLibrary), initialFormState);
  const [step, setStep] = useState<1 | 2>(1);
  const top = useRef<HTMLFormElement>(null);
  /** Change d'étape et remonte en haut de la carte : on lit l'étape depuis son titre. */
  const goTo = (next: 1 | 2) => {
    setStep(next);
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
  };
  const [others, setOthers] = useState(false);
  const [choice, setChoice] = useState<"menao" | "import" | "devis">("menao");
  const [picked, setPicked] = useState<Set<string>>(() => {
    const mine = trades.filter((tr) => tr.mine).map((tr) => tr.code);
    return new Set(mine.length ? mine : []);
  });
  const [hourPrice, setHourPrice] = useState(
    hourPriceCents === null ? "" : formatEurosInput(hourPriceCents),
  );
  const [coefText, setCoefText] = useState(coef);
  const hourCents = parseEuros(hourPrice);
  const coefBp = parseCoefficient(coefText);
  const count = trades.filter((tr) => picked.has(tr.code)).reduce((s, tr) => s + tr.count, 0);
  const toggle = (code: string) =>
    setPicked((set) => {
      const next = new Set(set);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });

  // Ses métiers d'abord ; les autres d'un toucher (et ceux déjà cochés restent visibles).
  const mine = trades.filter((tr) => tr.mine || picked.has(tr.code));
  const shown = others || mine.length === 0 ? trades : mine;
  const ready = choice !== "menao" || picked.size > 0;

  return (
    <form ref={top} action={formAction} className="mx-auto w-full max-w-2xl scroll-mt-20">
      <Card className="flex flex-col gap-5 sm:p-7">
        <p className="-mb-3 text-sm font-semibold text-muted-foreground">{t.stepOf(step)}</p>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <div className={step === 1 ? "flex flex-col gap-5" : "hidden"}>
          <StartTitle title={t.startTitle} text={t.startLead} />
          <div role="radiogroup" aria-label={t.choiceLabel} className="flex flex-col gap-3">
            <Choice
              icon={<BookOpen aria-hidden="true" className="size-5" />}
              title={t.menaoTitle}
              text={t.menaoText}
              value="menao"
              checked={choice === "menao"}
              onChange={() => setChoice("menao")}
            >
              <fieldset className="flex flex-col gap-2.5 border-t border-border pt-3.5">
                <legend className="sr-only">{t.tradesLabel}</legend>
                <div className="flex flex-wrap gap-2">
                  {shown.map((tr) => (
                    <label
                      key={tr.code}
                      className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-pill border border-border bg-surface px-4 text-[0.9375rem] font-semibold has-[:checked]:border-primary has-[:checked]:bg-primary-softer has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/20"
                    >
                      <input
                        type="checkbox"
                        name="trade"
                        value={tr.code}
                        checked={picked.has(tr.code)}
                        onChange={() => toggle(tr.code)}
                        className="peer sr-only"
                      />
                      <Check
                        aria-hidden="true"
                        className="hidden size-4 text-primary-strong peer-checked:block"
                        strokeWidth={3}
                      />
                      {tr.label}
                      <span className="font-medium text-muted-foreground tabular-nums">
                        {tr.count}
                      </span>
                    </label>
                  ))}
                  {shown.length < trades.length && (
                    <button
                      type="button"
                      onClick={() => setOthers(true)}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-pill border border-dashed border-border-strong px-4 text-[0.9375rem] font-semibold text-label hover:border-primary/50 hover:text-primary-strong focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                    >
                      <Plus aria-hidden="true" className="size-4" />
                      {fr.pro.library.catalogue.others}
                    </button>
                  )}
                </div>
                <span className="text-sm text-muted-foreground">{t.tradesHint(count)}</span>
              </fieldset>
            </Choice>
            <Choice
              icon={<Upload aria-hidden="true" className="size-5" />}
              title={t.importTitle}
              text={t.importText}
              value="import"
              checked={choice === "import"}
              onChange={() => setChoice("import")}
            />
            <Choice
              icon={<FileText aria-hidden="true" className="size-5" />}
              title={t.devisTitle}
              text={t.devisText(devisCount)}
              value="devis"
              checked={choice === "devis"}
              onChange={() => setChoice("devis")}
            />
          </div>
          <Button key="suite" type="button" size="lg" disabled={!ready} onClick={() => goTo(2)}>
            {t.next}
          </Button>
        </div>

        <div className={step === 2 ? "flex flex-col gap-5" : "hidden"}>
          <StartTitle title={t.settingsTitle} text={t.settingsLead} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={fr.pro.library.settings.hourPrice}
              name="hourPrice"
              inputMode="decimal"
              value={hourPrice}
              onChange={(e) => setHourPrice(e.target.value)}
              // Un champ masqué ne peut pas être montré par le navigateur : exigé à son étape.
              required={step === 2 && choice === "menao"}
            />
            <Field
              label={fr.pro.library.settings.coef}
              name="coef"
              inputMode="decimal"
              value={coefText}
              onChange={(e) => setCoefText(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2 rounded-card bg-background p-4 text-sm">
            <p className="font-semibold">{t.exampleTitle}</p>
            <dl className="flex flex-col gap-1.5">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">
                  {t.examplePose(hourCents === null ? "—" : money(hourCents))}
                </dt>
                <dd className="font-bold whitespace-nowrap tabular-nums">
                  {hourCents === null
                    ? "—"
                    : money(Math.round((hourCents * EXAMPLE_HOURS_MILLI) / 1000))}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">
                  {t.exampleSupplies(coefBp === null ? "—" : formatCoefficient(coefBp))}
                </dt>
                <dd className="font-bold whitespace-nowrap">{t.exampleSuppliesValue}</dd>
              </div>
            </dl>
            <p className="border-t border-border pt-2 text-muted-foreground">{t.settingsNote}</p>
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row-reverse">
            <Button key="creer" type="submit" size="lg" disabled={pending || !ready}>
              {t.create}
            </Button>
            <Button type="button" size="lg" variant="secondary" onClick={() => goTo(1)}>
              {t.back}
            </Button>
          </div>
        </div>
      </Card>
    </form>
  );
}

function StartTitle({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="text-2xl leading-tight text-balance sm:text-[1.75rem]">{title}</h2>
      <p className="text-[0.9375rem] text-label">{text}</p>
    </div>
  );
}

function Choice({
  icon,
  title,
  text,
  value,
  checked,
  onChange,
  children,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  children?: ReactNode;
}) {
  return (
    <div
      className={`flex flex-col gap-3.5 rounded-card border p-4 transition-colors ${
        checked ? "border-primary bg-surface ring-1 ring-primary" : "border-border bg-surface"
      }`}
    >
      <label className="flex cursor-pointer items-center gap-3.5">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-background text-ink">
          {icon}
        </span>
        <span className="flex flex-1 flex-col gap-0.5">
          <b>{title}</b>
          <span className="text-sm text-muted-foreground">{text}</span>
        </span>
        <input
          type="radio"
          name="choice"
          value={value}
          checked={checked}
          onChange={onChange}
          className="size-5 shrink-0 accent-primary"
        />
      </label>
      {checked && children}
    </div>
  );
}
