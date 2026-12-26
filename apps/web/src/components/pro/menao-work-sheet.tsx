"use client";

import {
  type Catalogue,
  type CataloguePart,
  type LibrarySettings,
  type OwnSupplyPrices,
  type PricedCatalogueWork,
  catalogueParts,
  formatCoefficient,
  formatEurosInput,
  formatQuantity,
  formatRateBp,
  parseEuros,
  vatCents,
} from "@menao/core";
import { RotateCcw } from "lucide-react";
import type { Route } from "next";
import { useState, useTransition } from "react";
import { Drawer, DrawerFooter } from "@/components/drawer";
import { Alert, Button, ButtonLink, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { adaptMenaoWork } from "@/lib/artisan/library-actions";
import { reachServer } from "@/lib/reach-server";
import { money, unitText, vatLabel } from "./quote-ui";

const t = fr.pro.library.catalogue;
const ts = t.sheet;

const hours = (milli: number) => (milli / 1000).toLocaleString("fr-FR");
const row = "flex items-baseline justify-between gap-4 py-2.5";

/**
 * Fiche d'un ouvrage de la bibliothèque MENAO (F-378) : son prix, comment il est fait, et chaque
 * fourniture avec son prix public, à remplacer par le sien. « Adapter » en fait un ouvrage à soi.
 */
export function MenaoWorkSheet({
  work,
  catalogue,
  settings,
  own,
  mineHref,
  onPrice,
  onClose,
  locked = false,
}: {
  /** Ouvrage ouvert ; rien : tiroir fermé. */
  work: PricedCatalogueWork | null;
  catalogue: Catalogue | null;
  settings: LibrarySettings;
  own: OwnSupplyPrices;
  /** Sa version de l'ouvrage, s'il l'a déjà adapté. */
  mineHref: Route | null;
  /** Enregistre un prix d'achat (null : retour au prix public) ; rend l'erreur éventuelle. */
  onPrice: (code: string, priceCents: number | null) => Promise<string | null>;
  onClose: () => void;
  locked?: boolean;
}) {
  return (
    <Drawer
      open={work !== null}
      onClose={onClose}
      title={work?.designation ?? ""}
      backLabel={ts.back}
      side
    >
      {work && catalogue && (
        <Sheet
          key={work.code}
          work={work}
          parts={catalogueParts(catalogue, work.code, settings, own)}
          settings={settings}
          mineHref={mineHref}
          onPrice={onPrice}
          locked={locked}
        />
      )}
    </Drawer>
  );
}

function Sheet({
  work,
  parts,
  settings,
  mineHref,
  onPrice,
  locked,
}: {
  work: PricedCatalogueWork;
  parts: CataloguePart[];
  settings: LibrarySettings;
  mineHref: Route | null;
  onPrice: (code: string, priceCents: number | null) => Promise<string | null>;
  locked: boolean;
}) {
  const [adapting, startAdapting] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const { pricing } = work;
  const price = pricing.priceCents;
  const labor = pricing.labor.saleCents;
  const rate = vatLabel(work.vatRateBp);
  // Le milieu de la fourchette s'arrondit une seule fois : les deux parts font bien le total.
  const supplies = price !== null && labor !== null ? price - labor : pricing.supplies.saleCents;
  const range =
    pricing.range && pricing.range.lowCents !== pricing.range.highCents ? pricing.range : null;

  function adapt() {
    if (locked || adapting) return;
    startAdapting(async () => {
      const result = await reachServer(adaptMenaoWork(work.code));
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <>
      <div className="flex flex-col gap-1">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-display text-[2.25rem] leading-none font-bold tracking-tight tabular-nums">
            {price === null ? "—" : money(price)}
          </span>
          <span className="text-base text-muted-foreground">{ts.per(unitText(work))}</span>
        </p>
        <p className="text-sm text-muted-foreground">
          {price === null
            ? t.rates.missing
            : work.vatRateBp > 0
              ? ts.ttc(money(price + vatCents(price, work.vatRateBp)), rate)
              : ts.vat(rate)}
        </p>
      </div>

      <section aria-label={ts.how} className="flex flex-col">
        <h3 className="text-base font-semibold">{ts.how}</h3>
        <dl className="mt-1 divide-y divide-border text-[0.9375rem]">
          {work.hoursMilli > 0 && (
            <div className={row}>
              <dt>
                {ts.labor}
                <span className="block text-[0.8125rem] text-muted-foreground tabular-nums">
                  {ts.laborDetail(
                    hours(work.hoursMilli),
                    settings.hourPriceCents === null ? "—" : money(settings.hourPriceCents),
                  )}
                </span>
              </dt>
              <dd className="font-semibold tabular-nums">{labor === null ? "—" : money(labor)}</dd>
            </div>
          )}
          {parts.length > 0 && (
            <div className={row}>
              <dt>
                {ts.supplies}
                <span className="block text-[0.8125rem] text-muted-foreground tabular-nums">
                  {ts.suppliesDetail(formatCoefficient(settings.supplyCoefBp))}
                </span>
              </dt>
              <dd className="font-semibold tabular-nums">
                {supplies === null ? "—" : money(supplies)}
              </dd>
            </div>
          )}
          {pricing.marginCents !== null && pricing.markupBp !== null && (
            <div className={row}>
              <dt>{ts.margin}</dt>
              <dd
                className={`font-semibold tabular-nums ${pricing.marginCents < 0 ? "text-danger" : "text-success"}`}
              >
                {money(pricing.marginCents)} · {formatRateBp(pricing.markupBp)}
              </dd>
            </div>
          )}
        </dl>
        {range && (
          <p className="text-[0.8125rem] text-muted-foreground">
            {ts.range(money(range.lowCents), money(range.highCents))}
          </p>
        )}
      </section>

      <section aria-label={ts.list} className="flex flex-col">
        <h3 className="text-base font-semibold">{ts.list}</h3>
        <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">
          {parts.length > 0 ? ts.listLead : ts.noSupplies}
        </p>
        {parts.length > 0 && (
          <ul className="mt-2 divide-y divide-border">
            {parts.map((part) => (
              <SupplyPrice key={part.code} part={part} onPrice={onPrice} locked={locked} />
            ))}
          </ul>
        )}
      </section>

      {(work.description || work.reference) && (
        <section className="flex flex-col gap-3 text-sm leading-relaxed">
          {work.description && (
            <div>
              <h3 className="font-semibold">{ts.description}</h3>
              <p className="text-label">{work.description}</p>
            </div>
          )}
          {work.reference && (
            <p className="text-muted-foreground">
              {ts.reference} : {work.reference}
            </p>
          )}
        </section>
      )}

      <DrawerFooter>
        <div className="flex flex-col gap-2">
          {error && <Alert tone="error">{error}</Alert>}
          {mineHref ? (
            <ButtonLink href={mineHref} size="lg" block>
              {ts.open}
            </ButtonLink>
          ) : (
            <Button type="button" size="lg" onClick={adapt} disabled={adapting || locked}>
              {adapting ? ts.adapting : ts.adapt}
            </Button>
          )}
          <p className="text-center text-[0.8125rem] text-muted-foreground">
            {mineHref ? ts.openHint : ts.adaptHint}
          </p>
        </div>
      </DrawerFooter>
    </>
  );
}

/** Une fourniture : quantité, prix public ou prix d'achat de l'artisan, modifiable sur place. */
function SupplyPrice({
  part,
  onPrice,
  locked,
}: {
  part: CataloguePart;
  onPrice: (code: string, priceCents: number | null) => Promise<string | null>;
  locked: boolean;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const saved =
    part.own && part.unitPriceCents !== null ? formatEurosInput(part.unitPriceCents) : "";
  const value = typed ?? saved;
  const unit = unitText(part);

  function save(next: string) {
    const priceCents = next.trim() ? parseEuros(next) : null;
    if (next.trim() && (priceCents === null || priceCents < 1)) return setError(ts.priceInvalid);
    if (next.trim() === saved || locked) return setTyped(null);
    startSaving(async () => {
      const failed = await onPrice(part.code, priceCents);
      setError(failed);
      if (!failed) setTyped(null);
    });
  }

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3">
      <span className="min-w-0">
        <span className="block text-[0.9375rem] leading-snug">{part.designation}</span>
        <span className="text-[0.8125rem] text-muted-foreground tabular-nums">
          {formatQuantity(part.quantityMilli)}&nbsp;{unit}
          {part.saleCents !== null && ` · ${money(part.saleCents)}`}
        </span>
      </span>
      <span className="flex items-center gap-1.5">
        {part.own && (
          <button
            type="button"
            onClick={() => {
              setTyped("");
              save("");
            }}
            disabled={saving || locked}
            aria-label={ts.reset(part.designation)}
            title={ts.reset(part.designation)}
            className="flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <RotateCcw aria-hidden="true" className="size-4" />
          </button>
        )}
        <span className="flex flex-col items-end gap-0.5">
          <span className="flex items-center gap-1.5">
            <input
              aria-label={ts.price(part.designation)}
              aria-invalid={error !== null || undefined}
              value={value}
              placeholder={
                part.unitPriceCents === null ? "" : formatEurosInput(part.unitPriceCents)
              }
              disabled={locked}
              inputMode="decimal"
              autoComplete="off"
              onFocus={(event) => event.currentTarget.select()}
              onChange={(event) => {
                setTyped(event.target.value);
                setError(null);
              }}
              onBlur={() => typed !== null && save(typed)}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              className={`${inputClasses} min-h-10! w-24! px-3! text-right text-base font-semibold tabular-nums ${saving ? "opacity-60" : ""}`}
            />
            <span className="w-10 text-[0.8125rem] text-muted-foreground">{ts.each(unit)}</span>
          </span>
          <span
            className={`pr-11.5 text-xs ${part.own ? "font-semibold text-primary-strong" : "text-muted-foreground"}`}
          >
            {part.own ? ts.own : ts.public}
          </span>
        </span>
      </span>
      {error && (
        <p role="alert" className="col-span-2 text-right text-[0.8125rem] text-danger">
          {error}
        </p>
      )}
    </li>
  );
}
