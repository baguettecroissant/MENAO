"use client";

import { useActionState, useRef, useState } from "react";
import { Alert, Button, Field, RadioGroup } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { saveCompany } from "@/lib/artisan/actions";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { useFirstError } from "@/lib/first-error";
import { keepInput } from "@/lib/keep-input";

const t = fr.pro.onboarding.company;

export function CompanyForm(props: {
  partial: boolean;
  raisonSociale: string | null;
  nomCommercial: string | null;
  assujettiTva: boolean | null;
  vatNumber: string | null;
  /**
   * Question « assujetti à la TVA ? » : pendant l'inscription seulement. Un artisan validé règle
   * sa TVA dans « Ma TVA et mes factures » (F-332, ADR 0515) ; le choix enregistré reste tel
   * quel.
   */
  withVat: boolean;
}) {
  const [state, action, pending] = useActionState(reachAction(saveCompany), initialFormState);
  const form = useRef<HTMLFormElement>(null);
  useFirstError(form, state.fieldErrors);
  const [tva, setTva] = useState(
    props.assujettiTva === null ? "" : props.assujettiTva ? "oui" : "non",
  );
  const errors = state.fieldErrors ?? {};

  return (
    <form
      ref={form}
      action={action}
      onSubmit={keepInput(action)}
      data-signup-demo="next"
      className="flex flex-col gap-4"
      noValidate
    >
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.success && <Alert tone="success">{state.success}</Alert>}
      {props.partial && (
        <>
          <p className="text-sm text-muted-foreground">{t.partialDiffusion}</p>
          <Field
            label={t.raisonSociale}
            name="raisonSociale"
            required
            defaultValue={props.raisonSociale ?? ""}
            errors={errors.raisonSociale}
          />
        </>
      )}
      <Field
        label={t.nomCommercial}
        name="nomCommercial"
        hint={t.nomCommercialHint}
        defaultValue={props.nomCommercial ?? ""}
        errors={errors.nomCommercial}
      />
      {props.withVat && (
        <RadioGroup
          legend={t.tva}
          grid={2}
          name="assujettiTva"
          value={tva}
          onChange={setTva}
          options={[
            { value: "oui", label: t.tvaYes },
            { value: "non", label: t.tvaNo },
          ]}
          errors={errors.assujettiTva}
        />
      )}
      {props.withVat && tva === "oui" && props.vatNumber && (
        <p>
          <span className="block text-sm text-muted-foreground">{t.tvaNumber}</span>
          <span className="font-medium">{props.vatNumber}</span>
        </p>
      )}
      <Button type="submit" disabled={pending} className="!min-h-12 !rounded-pill">
        {props.withVat ? fr.pro.onboarding.saveAndContinue : fr.pro.onboarding.save}
      </Button>
    </form>
  );
}
