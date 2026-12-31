"use client";

import {
  componentAmounts,
  type ComponentKind,
  formatCoefficient,
  formatEurosInput,
  formatQuantity,
  formatRateBp,
  type LibrarySettings,
  type LibrarySupply,
  parseEuros,
  parseQuantity,
  pickInRange,
  type PricePick,
  QUOTE_UNITS,
  type QuoteUnit,
  type WorkComponent,
  workPricing,
} from "@menao/core";
import { EyeOff, Plus, X } from "lucide-react";
import { useActionState, useState } from "react";
import { Alert, Button, Card, CardTitle, Field, StatusBadge, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { MenaoChip } from "@/components/pro/menao-chip";
import { saveWork } from "@/lib/artisan/library-actions";
import type { ComponentRow, SupplyRow, WorkRow } from "@/lib/artisan/library";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { keepInput } from "@/lib/keep-input";

const t = fr.pro.library.work;
const shortDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR");
const q = fr.pro.quote;
const units = q.unitsShort as Record<string, string>;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);
const VAT = [2000, 1000, 550, 0] as const;
const LINE_TYPES = ["materiel", "main_oeuvre", "autre"] as const;

type Draft = {
  key: string;
  kind: ComponentKind;
  supplyId: string;
  label: string;
  quantity: string;
  cost: string;
};

const toDraft = (c: ComponentRow, i: number): Draft => ({
  key: `c${i}`,
  kind: c.kind,
  supplyId: c.supply_id ?? "",
  label: c.label ?? "",
  quantity: formatQuantity(c.quantity_milli),
  cost: c.cost_cents === null ? "" : formatEurosInput(c.cost_cents),
});

/**
 * Un ouvrage de la bibliothèque (F-141, ADR 0293) : ce que voit le client, la composition privée
 * (fournitures, heures, autres frais), puis coût, prix de vente et marge recalculés à la frappe.
 */
export function WorkEditor({
  title,
  work,
  components,
  supplies,
  settings,
}: {
  /** Titre de la page, avec « Enregistrer » à sa droite (maquette du lot 36). */
  title: string;
  work: WorkRow | null;
  components: ComponentRow[];
  supplies: SupplyRow[];
  settings: LibrarySettings;
}) {
  const [state, formAction, pending] = useActionState(reachAction(saveWork), initialFormState);
  const [designation, setDesignation] = useState(work?.designation ?? "");
  const [description, setDescription] = useState(work?.description ?? "");
  const [unit, setUnit] = useState<QuoteUnit>(work?.unit ?? "u");
  const [lineType, setLineType] = useState<(typeof LINE_TYPES)[number]>(work?.line_type ?? "autre");
  const [vat, setVat] = useState<number>(work?.vat_rate_bp ?? 1000);
  const [detailed, setDetailed] = useState(work?.detailed ?? false);
  const [manual, setManual] = useState<string | null>(
    work?.manual_price_cents == null ? null : formatEurosInput(work.manual_price_cents),
  );
  const [drafts, setDrafts] = useState<Draft[]>(() => components.map(toDraft));
  const [added, setAdded] = useState(0);
  const [pick, setPick] = useState<PricePick>(work?.price_pick ?? "milieu");
  // Prix d'achat saisis en ligne pour les fournitures qui n'en ont pas encore (F-147).
  const [purchases, setPurchases] = useState<Record<string, string>>({});
  const purchaseCents = Object.fromEntries(
    Object.entries(purchases)
      .filter(([, v]) => v.trim())
      .map(([id, v]) => [id, parseEuros(v)]),
  );
  const bySupply = new Map<string, LibrarySupply>(
    supplies.map((s) => [
      s.id,
      {
        id: s.id,
        purchasePriceCents: s.purchase_price_cents ?? purchaseCents[s.id] ?? null,
        wasteBp: s.waste_bp,
        publicRange: s.public_range
          ? { minCents: s.public_range.minCents, maxCents: s.public_range.maxCents }
          : null,
      },
    ]),
  );
  const isMenao = work?.source === "menao";
  const parsed = drafts.map((d) => ({
    d,
    quantityMilli: parseQuantity(d.quantity),
    costCents: d.kind === "frais" ? parseEuros(d.cost) : null,
  }));
  const manualCents = manual === null ? null : parseEuros(manual);
  const comps: WorkComponent[] = parsed
    .filter((p) => p.quantityMilli !== null && p.quantityMilli > 0)
    .map((p) => ({
      kind: p.d.kind,
      supplyId: p.d.kind === "fourniture" ? p.d.supplyId || null : null,
      quantityMilli: p.quantityMilli ?? 0,
      costCents: p.costCents,
    }));
  const pricing = workPricing(manualCents, comps, settings, bySupply, pick);
  // Fourchette indicative : ni prix à la main, ni prix d'achat complets (F-147).
  const range =
    pricing.computedPriceCents === null &&
    pricing.range !== null &&
    pricing.range.lowCents !== pricing.range.highCents
      ? pricing.range
      : null;
  const invalid =
    !designation.trim() ||
    (manual !== null && manualCents === null) ||
    Object.values(purchaseCents).some((v) => v === null) ||
    parsed.some(
      (p) =>
        p.quantityMilli === null ||
        p.quantityMilli <= 0 ||
        (p.d.kind === "fourniture" && !p.d.supplyId) ||
        (p.d.kind === "frais" && (!p.d.label.trim() || p.costCents === null)),
    );

  const payload = JSON.stringify({
    work: {
      designation: designation.trim(),
      description: description.trim(),
      unit,
      lineType,
      vatRateBp: vat,
      detailed,
      manualPriceCents: manualCents,
      pricePick: pick,
    },
    supplyPrices: Object.entries(purchaseCents)
      .filter(([id, v]) => v !== null && drafts.some((d) => d.supplyId === id))
      .map(([supplyId, priceCents]) => ({ supplyId, priceCents })),
    components: parsed.map((p) =>
      p.d.kind === "fourniture"
        ? { kind: "fourniture", supplyId: p.d.supplyId, quantityMilli: p.quantityMilli }
        : p.d.kind === "heures"
          ? { kind: "heures", quantityMilli: p.quantityMilli }
          : {
              kind: "frais",
              label: p.d.label.trim(),
              quantityMilli: p.quantityMilli,
              costCents: p.costCents,
            },
    ),
  });

  const add = (kind: ComponentKind) => {
    setDrafts((list) => [
      ...list,
      {
        key: `n${added}`,
        kind,
        supplyId: "",
        label: "",
        quantity: kind === "heures" ? "1" : "1",
        cost: "",
      },
    ]);
    setAdded((n) => n + 1);
  };
  const set = (key: string, patch: Partial<Draft>) =>
    setDrafts((list) => list.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  const coef = formatCoefficient(settings.supplyCoefBp);
  const hoursMissing =
    drafts.some((d) => d.kind === "heures") &&
    (settings.hourCostCents === null || settings.hourPriceCents === null);
  const select = `${inputClasses} !min-h-10 px-2.5`;
  const name = (d: Draft): string =>
    (d.kind === "fourniture"
      ? supplies.find((s) => s.id === d.supplyId)?.designation
      : d.kind === "frais"
        ? d.label
        : undefined) ||
    (t.kinds[d.kind] ?? "");

  const priceText =
    range && manual === null
      ? `${money(range.lowCents)} – ${money(range.highCents)}`
      : pricing.priceCents === null
        ? "—"
        : money(pricing.priceCents);

  return (
    <div className="@container">
      <form
        onSubmit={keepInput((formData) => {
          formData.set("id", work?.id ?? "");
          formData.set("payload", payload);
          formAction(formData);
        })}
        className="grid items-start gap-5 @4xl:grid-cols-[1fr_20rem]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 @4xl:col-span-2">
          <h1 className="text-[1.75rem] leading-[1.05] sm:text-[2.25rem]">{title}</h1>
          <div className="flex flex-col items-end gap-1 @max-4xl:hidden">
            <Button type="submit" block={false} disabled={pending || invalid}>
              {t.save}
            </Button>
            {invalid && designation.trim() && <p className="text-sm text-danger">{t.invalid}</p>}
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          {(state.error || state.success) && (
            <div className="@max-4xl:hidden">
              <Alert tone={state.error ? "error" : "success"}>{state.error || state.success}</Alert>
            </div>
          )}
          <Card className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <CardTitle title={t.clientTitle} />
              {isMenao ? <MenaoChip /> : <StatusBadge tone="primary">{t.clientBadge}</StatusBadge>}
            </div>
            <Field
              label={t.designation}
              name="designation"
              required
              maxLength={200}
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
            />
            <label className="flex flex-col gap-1.5 text-sm font-semibold">
              <span>
                {t.description}{" "}
                <span className="font-normal text-muted-foreground">{t.descriptionNote}</span>
              </span>
              <textarea
                value={description}
                maxLength={1000}
                rows={3}
                onChange={(e) => setDescription(e.target.value)}
                className={`${inputClasses} py-3 font-normal`}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="flex flex-col gap-1.5 text-sm font-semibold">
                {t.unit}
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as QuoteUnit)}
                  className={inputClasses}
                >
                  {QUOTE_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {(q.units as Record<string, string>)[u] ?? u}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-semibold">
                {t.vat}
                <select
                  value={vat}
                  onChange={(e) => setVat(Number(e.target.value))}
                  className={inputClasses}
                >
                  {VAT.map((rate) => (
                    <option key={rate} value={rate}>
                      {fr.pro.tenders.vatOptions[rate]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-semibold">
                {t.lineType}
                <select
                  value={lineType}
                  onChange={(e) => setLineType(e.target.value as (typeof LINE_TYPES)[number])}
                  className={inputClasses}
                >
                  {LINE_TYPES.map((lt) => (
                    <option key={lt} value={lt}>
                      {q.types[lt]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-semibold">{t.display}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    [false, t.displayLine, t.displayLineHint],
                    [true, t.displayDetail, t.displayDetailHint],
                  ] as const
                ).map(([value, label, hint]) => (
                  <label
                    key={label}
                    className="flex cursor-pointer items-start gap-3 rounded-input border border-border bg-surface p-3 has-[:checked]:border-primary has-[:checked]:bg-primary-softer"
                  >
                    <input
                      type="radio"
                      name="display"
                      checked={detailed === value}
                      onChange={() => setDetailed(value)}
                      className="mt-0.5 size-[1.125rem] accent-primary"
                    />
                    <span className="flex flex-col">
                      <span className="font-semibold">{label}</span>
                      <span className="text-xs text-muted-foreground">{hint}</span>
                    </span>
                  </label>
                ))}
              </div>
              <p className="text-sm text-muted-foreground">{t.displayNote}</p>
            </fieldset>
          </Card>

          <Card className="flex flex-col gap-0 overflow-hidden !p-0">
            <div className="flex items-center justify-between gap-3 px-5 py-4">
              <h2 className="text-lg font-semibold">{t.compoTitle}</h2>
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
                <EyeOff aria-hidden="true" className="size-4" />
                {t.private}
              </span>
            </div>
            {drafts.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[38rem] text-left text-sm">
                  <caption className="sr-only">{t.compoTitle}</caption>
                  <thead className="border-y border-border bg-background text-[0.8125rem] text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-5 py-2.5 font-semibold">
                        {t.element}
                      </th>
                      <th scope="col" className="px-2 py-2.5 text-right font-semibold">
                        {t.quantity}
                      </th>
                      <th scope="col" className="px-2 py-2.5 text-right font-semibold">
                        {t.unitCost}
                      </th>
                      <th scope="col" className="px-2 py-2.5 text-right font-semibold">
                        {t.costColumn}
                      </th>
                      <th scope="col" className="w-10 pr-3">
                        <span className="sr-only">{t.removeColumn}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsed.map(({ d, quantityMilli, costCents }) => {
                      const amounts =
                        quantityMilli !== null && quantityMilli > 0
                          ? componentAmounts(
                              {
                                kind: d.kind,
                                supplyId: d.kind === "fourniture" ? d.supplyId || null : null,
                                quantityMilli,
                                costCents,
                              },
                              settings,
                              bySupply,
                            )
                          : null;
                      const supply =
                        d.kind === "fourniture"
                          ? supplies.find((s) => s.id === d.supplyId)
                          : undefined;
                      const unitLabel =
                        d.kind === "heures"
                          ? "h"
                          : supply
                            ? (units[supply.unit] ?? supply.unit)
                            : "";
                      return (
                        <tr key={d.key} className="border-t border-border align-middle">
                          <td className="px-5 py-2.5">
                            <div className="flex flex-col gap-1">
                              {d.kind === "fourniture" ? (
                                <select
                                  value={d.supplyId}
                                  aria-label={t.fieldOf(t.element, name(d))}
                                  onChange={(e) => set(d.key, { supplyId: e.target.value })}
                                  className={`${select} w-full font-semibold`}
                                >
                                  <option value="">
                                    {supplies.length ? t.chooseSupply : t.noSupplies}
                                  </option>
                                  {supplies.map((s) => (
                                    <option key={s.id} value={s.id}>
                                      {s.designation}
                                    </option>
                                  ))}
                                </select>
                              ) : d.kind === "frais" ? (
                                <input
                                  value={d.label}
                                  maxLength={200}
                                  placeholder={t.otherLabel}
                                  aria-label={t.fieldOf(t.element, name(d))}
                                  onChange={(e) => set(d.key, { label: e.target.value })}
                                  className={`${select} w-full font-semibold`}
                                />
                              ) : (
                                <span className="font-semibold">
                                  {isMenao ? t.poseTitle : t.kinds.heures}
                                </span>
                              )}
                              <span className="text-xs text-muted-foreground">
                                {d.kind === "heures"
                                  ? isMenao
                                    ? t.poseHint
                                    : t.hourCost
                                  : supply?.public_range
                                    ? t.publicSource(
                                        supply.public_range.source,
                                        supply.public_range.on && shortDate(supply.public_range.on),
                                      ) || t.kinds[d.kind]
                                    : [t.kinds[d.kind], supply?.supplier]
                                        .filter(Boolean)
                                        .join(" · ")}
                              </span>
                            </div>
                          </td>
                          <td className="px-2 py-2.5">
                            <span className="flex items-center justify-end gap-1.5">
                              <input
                                value={d.quantity}
                                inputMode="decimal"
                                aria-label={t.fieldOf(t.quantity, name(d))}
                                aria-invalid={
                                  quantityMilli === null || quantityMilli <= 0 || undefined
                                }
                                onChange={(e) => set(d.key, { quantity: e.target.value })}
                                className={`${select} !w-20 text-right tabular-nums`}
                              />
                              {unitLabel && (
                                <span className="w-6 text-muted-foreground">{unitLabel}</span>
                              )}
                            </span>
                          </td>
                          <td className="px-2 py-2.5 text-right text-muted-foreground tabular-nums">
                            {d.kind === "frais" ? (
                              <input
                                value={d.cost}
                                inputMode="decimal"
                                placeholder={t.unitCost}
                                aria-label={t.fieldOf(t.unitCost, name(d))}
                                onChange={(e) => set(d.key, { cost: e.target.value })}
                                className={`${select} !w-24 text-right tabular-nums`}
                              />
                            ) : d.kind === "heures" ? (
                              settings.hourCostCents === null ? (
                                "—"
                              ) : (
                                money(settings.hourCostCents)
                              )
                            ) : supply ? (
                              supply.purchase_price_cents === null ? (
                                <span className="flex flex-col items-end gap-1">
                                  <input
                                    value={purchases[supply.id] ?? ""}
                                    inputMode="decimal"
                                    placeholder={t.myPurchase}
                                    aria-label={t.fieldOf(t.myPurchase, name(d))}
                                    aria-invalid={purchaseCents[supply.id] === null || undefined}
                                    onChange={(e) =>
                                      setPurchases((all) => ({
                                        ...all,
                                        [supply.id]: e.target.value,
                                      }))
                                    }
                                    className={`${select} !w-36 border-dashed text-right !text-sm tabular-nums`}
                                  />
                                  {supply.public_range && (
                                    <span className="text-xs whitespace-nowrap">
                                      {t.publicPrices(
                                        money(supply.public_range.minCents),
                                        money(supply.public_range.maxCents),
                                      )}
                                    </span>
                                  )}
                                </span>
                              ) : (
                                money(supply.purchase_price_cents)
                              )
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="px-2 py-2.5 text-right font-bold tabular-nums">
                            {amounts?.costCents == null ? "—" : money(amounts.costCents)}
                          </td>
                          <td className="pr-3">
                            <button
                              type="button"
                              aria-label={t.removeComponent(name(d))}
                              onClick={() =>
                                setDrafts((list) => list.filter((x) => x.key !== d.key))
                              }
                              className="rounded-full p-1.5 text-muted-foreground hover:bg-background hover:text-foreground"
                            >
                              <X aria-hidden="true" className="size-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {supplies.some((s) => s.public_range && drafts.some((d) => d.supplyId === s.id)) && (
              <p className="border-t border-border px-5 py-2.5 text-xs text-muted-foreground">
                {t.publicNote}
              </p>
            )}
            <div className="flex flex-wrap gap-4 border-t border-border px-5 py-3 text-sm font-semibold text-primary-strong">
              {(
                [
                  ["fourniture", t.addSupply],
                  ["heures", t.addHours],
                  ["frais", t.addOther],
                ] as const
              ).map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => add(kind)}
                  className="inline-flex items-center gap-1.5"
                >
                  <Plus aria-hidden="true" className="size-4" />
                  {label}
                </button>
              ))}
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-4 @4xl:sticky @4xl:top-6">
          <Card className="flex flex-col gap-3">
            <CardTitle title={range || isMenao ? t.indicativeTitle : t.pricingTitle} />
            <dl className="flex flex-col gap-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{t.costLine}</dt>
                <dd className="font-semibold tabular-nums">
                  {pricing.costCents === null ? "—" : money(pricing.costCents)}
                </dd>
              </div>
              {pricing.supplies.costCents ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {t.suppliesLine(money(pricing.supplies.costCents), coef)}
                  </dt>
                  <dd className="font-semibold tabular-nums">
                    {pricing.supplies.saleCents === null ? "—" : money(pricing.supplies.saleCents)}
                  </dd>
                </div>
              ) : null}
              {pricing.labor.hoursMilli > 0 && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {t.hoursLine(
                      formatQuantity(pricing.labor.hoursMilli),
                      settings.hourPriceCents === null ? "—" : money(settings.hourPriceCents),
                    )}
                  </dt>
                  <dd className="font-semibold tabular-nums">
                    {pricing.labor.saleCents === null ? "—" : money(pricing.labor.saleCents)}
                  </dd>
                </div>
              )}
              {pricing.other.costCents ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">
                    {t.otherLine(money(pricing.other.costCents), coef)}
                  </dt>
                  <dd className="font-semibold tabular-nums">
                    {pricing.other.saleCents === null ? "—" : money(pricing.other.saleCents)}
                  </dd>
                </div>
              ) : null}
              {range && manual === null && pricing.labor.saleCents !== null && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">{t.suppliesRange(coef)}</dt>
                  <dd className="font-semibold whitespace-nowrap tabular-nums">
                    {money(range.lowCents - pricing.labor.saleCents)} –{" "}
                    {money(range.highCents - pricing.labor.saleCents)}
                  </dd>
                </div>
              )}
            </dl>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-border pt-3">
              <span className="font-semibold whitespace-nowrap">{t.salePrice}</span>
              <span
                className={`font-bold whitespace-nowrap tabular-nums ${range && manual === null ? "text-[1.375rem]" : "text-2xl"}`}
                aria-live="polite"
              >
                {priceText}
              </span>
            </div>
            {range && (
              <fieldset className="flex flex-col gap-2 rounded-input bg-background px-3.5 py-3">
                <legend className="float-left mb-2 text-[0.84375rem] font-semibold">
                  {t.pickTitle}
                </legend>
                <div className="clear-left flex gap-2">
                  {(["bas", "milieu", "haut", "main"] as const).map((p) => {
                    const on = p === "main" ? manual !== null : manual === null && pick === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        aria-pressed={on}
                        onClick={() => {
                          if (p === "main") {
                            setManual(formatEurosInput(pickInRange(range, pick)));
                          } else {
                            setPick(p);
                            setManual(null);
                          }
                        }}
                        className={`flex-1 rounded-input bg-surface px-1 py-2 text-[0.8125rem] font-semibold whitespace-nowrap ${
                          on ? "border-2 border-ink" : "border border-border"
                        }`}
                      >
                        {t.picks[p]}
                      </button>
                    );
                  })}
                </div>
                {manual === null && (
                  <span className="text-[0.8125rem] text-muted-foreground">
                    {t.pickValue(
                      t.picks[pick] ?? "",
                      money(pickInRange(range, pick)),
                      units[unit] ?? unit,
                    )}
                  </span>
                )}
              </fieldset>
            )}
            {pricing.marginCents !== null && pricing.markupBp !== null ? (
              <p
                className={`flex items-center justify-between gap-3 rounded-input px-3 py-2.5 text-sm font-semibold ${
                  pricing.marginCents < 0
                    ? "bg-danger-soft text-danger"
                    : "bg-success-soft text-success"
                }`}
              >
                <span>
                  {pricing.marginCents < 0 ? t.loss : t.margin(money(pricing.marginCents))}
                </span>
                <span>{t.rate(formatRateBp(pricing.markupBp))}</span>
              </p>
            ) : (
              !range && <p className="text-sm text-muted-foreground">{t.unknownCost}</p>
            )}
            {hoursMissing && <p className="text-sm text-warning">{t.missingSettings}</p>}
            {range && (
              <p className="rounded-input bg-background px-3 py-2.5 text-sm text-muted-foreground">
                {t.rangeNote}
              </p>
            )}
            {manual === null && range ? null : manual === null ? (
              <button
                type="button"
                onClick={() =>
                  setManual(pricing.priceCents === null ? "" : formatEurosInput(pricing.priceCents))
                }
                className="self-start text-sm font-semibold text-primary-strong"
              >
                {t.manual}
              </button>
            ) : (
              <div className="flex flex-col gap-2">
                <Field
                  label={t.manualLabel}
                  name="manual"
                  inputMode="decimal"
                  value={manual}
                  onChange={(e) => setManual(e.target.value)}
                />
                {comps.length > 0 && !range && (
                  <button
                    type="button"
                    onClick={() => setManual(null)}
                    className="self-start text-sm font-semibold text-primary-strong"
                  >
                    {t.computed}
                  </button>
                )}
              </div>
            )}
            {pricing.marginCents !== null && pricing.costCents ? (
              <p className="text-xs text-muted-foreground">
                {t.rateNote(
                  formatRateBp(Math.round((pricing.marginCents * 10_000) / pricing.costCents)),
                )}
              </p>
            ) : null}
          </Card>
        </div>

        {/* Téléphone et iPad : le prix et « Enregistrer » restent sous la main (F-418). */}
        <div
          data-dock=""
          className="sticky bottom-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-border bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-6 sm:px-6 @4xl:hidden"
        >
          {(state.error || state.success || (invalid && designation.trim())) && (
            <p
              className={`basis-full text-sm font-semibold ${state.success && !invalid ? "text-success" : "text-danger"}`}
            >
              {state.error || (invalid ? t.invalid : state.success)}
            </p>
          )}
          <span className="min-w-0 font-bold tabular-nums">{t.barPrice(priceText)}</span>
          <Button type="submit" block={false} disabled={pending || invalid}>
            {t.save}
          </Button>
        </div>
      </form>
    </div>
  );
}
