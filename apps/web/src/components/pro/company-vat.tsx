"use client";

import { VAT_REGIMES, type VatRegime } from "@menao/core";
import { centsToEurosInput } from "@menao/validation";
import { useQueryClient } from "@tanstack/react-query";
import { Percent } from "lucide-react";
import { useActionState, useState } from "react";
import { Alert, Button, FieldError, Hint, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { MONEY_KEY } from "@/lib/artisan/money-data";
import { COMPANY_KEY } from "@/lib/artisan/menu-queries";
import { saveVatSettings } from "@/lib/artisan/vat-actions";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { HashFold } from "./hash-fold";

const t = fr.pro.company.vat;

export type CompanyVat = {
  /** Régime enregistré, sinon celui proposé d'après la forme juridique. */
  regime: VatRegime;
  debits: boolean;
  /** Régime confirmé par le responsable (lot 118) ; sinon, la ligne le demande. */
  confirmed: boolean;
  immatriculation: string | null;
  capitalCents: number | null;
  /** Entrepreneur individuel : pas de capital social, « EI » ajouté au nom. */
  individual: boolean;
  /**
   * Numéro de TVA intracommunautaire, calculé d'après le SIREN : montré hors franchise. La question
   * « assujetti à la TVA ? » de l'inscription se règle ici par le régime (F-332, ADR 0515).
   */
  vatNumber?: string | null;
  /** Responsable de l'entreprise : seul à pouvoir modifier (save_vat_settings). */
  canEdit: boolean;
};

/**
 * « TVA et mentions des factures » (lot 118, F-311, ADR 0502), une ligne d'« Être payé » qui
 * s'ouvre sur place (F-454, ADR 0616) : régime, exigibilité de la TVA et mentions des factures.
 * Enregistré par la base, puis la page et le bandeau d'Argent sont relus.
 */
export function CompanyVatFold({ vat, example = false }: { vat: CompanyVat; example?: boolean }) {
  const queryClient = useQueryClient();
  const [state, formAction, pending] = useActionState(
    async (prev: Awaited<ReturnType<typeof saveVatSettings>>, formData: FormData) => {
      const result = await reachAction(saveVatSettings)(prev, formData);
      if (result.success) {
        void queryClient.invalidateQueries({ queryKey: COMPANY_KEY });
        void queryClient.invalidateQueries({ queryKey: MONEY_KEY });
      }
      return result;
    },
    initialFormState,
  );
  const [regime, setRegime] = useState<VatRegime>(vat.regime);
  const [debits, setDebits] = useState(vat.debits);
  const readOnly = !vat.canEdit || example;
  const franchise = regime === "franchise";
  const errors = state.fieldErrors;
  const immatError = errors?.immatriculation?.[0];
  const capitalError = errors?.capital?.[0];
  const debitsError = errors?.debits?.[0];
  const regimeError = errors?.regime?.[0];

  return (
    <HashFold
      id="tva"
      icon={Percent}
      title={t.rowTitle}
      detail={
        vat.confirmed || !vat.canEdit ? (
          fr.pro.company.einvoice.ereporting.vatValue(
            t.regime.options[vat.regime].title,
            vat.regime === "franchise" ? null : vat.debits,
          )
        ) : (
          <span className="font-medium text-warning">{t.toConfirm}</span>
        )
      }
    >
      <p className="text-sm text-muted-foreground">{t.hint}</p>
      <form action={formAction} noValidate className="flex flex-col gap-5">
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <input type="hidden" name="regime" value={regime} />
        <input type="hidden" name="debits" value={!franchise && debits ? "on" : ""} />

        <fieldset className="flex flex-col gap-2">
          <legend className="pb-2 text-sm font-medium">{t.regime.label}</legend>
          <Segmented
            label={t.regime.label}
            disabled={readOnly}
            value={regime}
            onChange={setRegime}
            options={VAT_REGIMES.map((value) => ({ value, ...t.regime.options[value] }))}
          />
          {regimeError ? <FieldError>{regimeError}</FieldError> : <Hint>{t.regime.help}</Hint>}
        </fieldset>

        {!franchise && vat.vatNumber && (
          <p className="flex flex-col">
            <span className="text-sm font-medium">{fr.pro.onboarding.company.tvaNumber}</span>
            <span className="text-[0.9375rem] tabular-nums">{vat.vatNumber}</span>
          </p>
        )}

        <fieldset className="flex flex-col gap-2">
          <legend className="pb-2 text-sm font-medium">{t.due.label}</legend>
          <Segmented
            label={t.due.label}
            disabled={readOnly || franchise}
            value={!franchise && debits}
            onChange={setDebits}
            options={[
              { value: false, ...t.due.receipts },
              { value: true, ...t.due.debits },
            ]}
          />
          {debitsError ? <FieldError>{debitsError}</FieldError> : <Hint>{t.due.help}</Hint>}
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="pb-2 text-sm font-medium">{t.mentions.label}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="entreprise-immatriculation" className="text-sm font-medium">
                {t.mentions.immatriculation}
              </label>
              <input
                id="entreprise-immatriculation"
                name="immatriculation"
                autoComplete="off"
                maxLength={120}
                placeholder={t.mentions.immatriculationPlaceholder}
                defaultValue={state.values?.immatriculation ?? vat.immatriculation ?? ""}
                readOnly={readOnly}
                aria-invalid={immatError ? true : undefined}
                aria-describedby="entreprise-immatriculation-hint"
                className={inputClasses}
              />
              {immatError ? (
                <FieldError id="entreprise-immatriculation-hint">{immatError}</FieldError>
              ) : (
                <p id="entreprise-immatriculation-hint" className="text-xs text-muted-foreground">
                  {t.mentions.immatriculationHint}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="entreprise-capital" className="text-sm font-medium">
                {t.mentions.capital}
              </label>
              {vat.individual ? (
                <input
                  id="entreprise-capital"
                  disabled
                  value={t.mentions.capitalNone}
                  className={inputClasses}
                />
              ) : (
                <div className="relative">
                  <input
                    id="entreprise-capital"
                    name="capital"
                    inputMode="decimal"
                    autoComplete="off"
                    defaultValue={state.values?.capital ?? centsToEurosInput(vat.capitalCents)}
                    readOnly={readOnly}
                    aria-invalid={capitalError ? true : undefined}
                    aria-describedby={capitalError ? "entreprise-capital-error" : undefined}
                    className={`${inputClasses} pr-10 tabular-nums`}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm text-muted-foreground"
                  >
                    {t.mentions.capitalSuffix}
                  </span>
                </div>
              )}
              {capitalError && (
                <FieldError id="entreprise-capital-error">{capitalError}</FieldError>
              )}
            </div>
          </div>
          {vat.individual && <Hint>{t.mentions.individualHelp}</Hint>}
        </fieldset>

        {readOnly ? (
          !example && <p className="pb-1 text-[0.8125rem] text-muted-foreground">{t.readOnly}</p>
        ) : (
          <div className="flex flex-wrap items-center gap-3 pb-1">
            <Button type="submit" block={false} disabled={pending}>
              {pending ? t.saving : t.save}
            </Button>
            {state.success && !pending && (
              <p role="status" className="text-[0.8125rem] text-success">
                {state.success}
              </p>
            )}
          </div>
        )}
      </form>
    </HashFold>
  );
}

/** Choix segmenté (titre + précision), comme les réglages de devis. */
function Segmented<V extends string | boolean>({
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  label: string;
  options: { value: V; title: string; hint: string }[];
  value: V;
  onChange: (value: V) => void;
  disabled: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid gap-1 rounded-[0.875rem] bg-background p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={`flex min-h-14 flex-col items-center justify-center rounded-[0.625rem] px-2 py-2 text-center transition-colors disabled:cursor-not-allowed ${
              on ? "bg-ink text-surface" : "enabled:hover:bg-surface"
            } ${disabled && !on ? "opacity-50" : ""}`}
          >
            <span className="text-[0.875rem] font-bold sm:text-[0.9375rem]">{option.title}</span>
            <span className={`text-[0.75rem] ${on ? "text-surface/80" : "text-muted-foreground"}`}>
              {option.hint}
            </span>
          </button>
        );
      })}
    </div>
  );
}
