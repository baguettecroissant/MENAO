"use client";

import { RESERVES_LIMITS } from "@menao/core";
import { receptionDocumentModel, type ReceptionPdfData } from "@menao/documents";
import { useActionState, useState } from "react";
import { ClientSteps } from "@/components/chantier/client-steps";
import { ReceptionPaper } from "@/components/chantier/reception-paper";
import { RealObject } from "@/components/objects/objects";
import { Alert, Button, FieldError, Hint, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState, type FormState } from "@/lib/auth/form";
import { startReception } from "@/lib/project/reception-actions";

const t = fr.reception;
const links = fr.clientQuote.signature.links;
const linkClasses = "font-medium text-primary-strong underline-offset-2 hover:underline";

/**
 * Réception côté client (maquettes « Signature du PV », « PV avec réserves ») : réserves
 * éventuelles, aperçu du PV tel qu'il sera signé, cases à cocher, puis signature chez le
 * prestataire.
 */
export function ReceptionForm({
  chantierId,
  preview,
  withReserves: initialReserves,
  artisanName,
  balance,
  logoUrl = null,
}: {
  chantierId: string;
  /** PV sans numéro (attribué à la signature) ni réserves. */
  preview: ReceptionPdfData;
  withReserves: boolean;
  artisanName: string;
  balance: string;
  /** Logo de l'entreprise (URL signée), en tête du PV. */
  logoUrl?: string | null;
}) {
  // Réserves aussi possibles depuis le PV lui-même (check-up particulier, ADR 0454) : le lien
  // « Réceptionner » de l'accueil arrive ici sans passer par la fiche du chantier.
  const [withReserves, setWithReserves] = useState(initialReserves);
  const [step, setStep] = useState<"reserves" | "pv">(initialReserves ? "reserves" : "pv");
  const [reserves, setReserves] = useState("");
  const [tooShort, setTooShort] = useState(false);
  const [state, formAction, pending] = useActionState(
    async (prev: FormState, formData: FormData) => {
      const next = await startReception(chantierId, withReserves, prev, formData);
      // Réserves refusées par le serveur : retour à leur saisie.
      if (next.fieldErrors?.reserves) setStep("reserves");
      return next;
    },
    initialFormState,
  );
  const errors = state.fieldErrors ?? {};
  const reservesError = tooShort ? t.reservesTooShort : errors.reserves?.[0];
  const model = {
    ...receptionDocumentModel({
      ...preview,
      withReserves,
      reserves: withReserves ? reserves : null,
    }),
    numberLine: t.numberPending,
  };
  const steps = [...(withReserves ? (["reserves"] as const) : []), "pv", "solde"] as const;
  const items = [
    { name: "document", label: t.consents.document, links: [] },
    {
      name: "cgu_prestataire",
      label: t.consents.cgu_prestataire,
      links: [{ href: "https://www.docuseal.com/terms", label: links.provider, external: true }],
    },
    {
      name: "cgu_menao",
      label: t.consents.cgu_menao,
      links: [
        { href: "/cgu", label: links.terms, external: false },
        { href: "/confidentialite", label: links.privacy, external: false },
      ],
    },
    { name: "echeancier", label: t.consents.echeancier(balance), links: [] },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* Refonte « Nette » (ADR 0256) : les étapes de la réception, puis l'étape en carte. */}
      <ClientSteps
        label={t.stepsLabel}
        steps={[...steps, "avis" as const].map((s, index, all) => ({
          label: t.steps[s],
          state: s === step ? "current" : index < all.indexOf(step) ? "done" : ("todo" as const),
        }))}
      />

      {step === "reserves" ? (
        <section
          className="flex max-w-3xl flex-col gap-3 rounded-card border border-border bg-surface p-5 shadow-card sm:p-6"
          aria-labelledby="reserves-title"
        >
          <h2 id="reserves-title" className="text-lg">
            {t.reservesTitle}
          </h2>
          <p className="text-sm font-medium">{fr.chantier.reception.reservesQuestion}</p>
          <p className="text-sm text-muted-foreground">{t.reservesHelp(artisanName)}</p>
          <label htmlFor="reserves" className="text-sm font-medium">
            {t.reservesLabel}
          </label>
          <textarea
            id="reserves"
            rows={6}
            maxLength={RESERVES_LIMITS.max}
            value={reserves}
            onChange={(e) => {
              setReserves(e.target.value);
              setTooShort(false);
            }}
            placeholder={t.reservesPlaceholder}
            aria-invalid={reservesError ? true : undefined}
            aria-describedby={reservesError ? "reserves-error" : undefined}
            className={`${inputClasses} min-h-36 py-3`}
          />
          {reservesError && <FieldError id="reserves-error">{reservesError}</FieldError>}
          <Button
            type="button"
            size="lg"
            onClick={() => {
              if (reserves.trim().length < RESERVES_LIMITS.min) setTooShort(true);
              else setStep("pv");
            }}
          >
            {t.continue}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setWithReserves(false);
              setReserves("");
              setTooShort(false);
              setStep("pv");
            }}
          >
            {t.noReserves}
          </Button>
        </section>
      ) : (
        // Le PV sur sa feuille ; à côté, les réserves, les cases et la signature (F-353).
        <section
          className="grid items-start gap-x-6 gap-y-5 xl:grid-cols-[minmax(0,1fr)_24rem]"
          aria-labelledby="pv-title"
        >
          <div className="flex min-w-0 flex-col gap-3">
            <h2 id="pv-title" className="text-lg">
              {t.pvTitle}
            </h2>
            <p className="max-w-2xl text-sm text-muted-foreground">{t.pvIntro}</p>
            <ReceptionPaper model={model} label={t.pvLabel} logoUrl={logoUrl} />
          </div>
          <div className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5 shadow-card sm:p-6 xl:sticky xl:top-24">
            <RealObject name="cles" className="-mt-1 size-16" />
            {withReserves ? (
              <Button
                type="button"
                variant="secondary"
                block={false}
                className="self-start"
                onClick={() => setStep("reserves")}
              >
                {t.editReserves}
              </Button>
            ) : (
              <div className="flex flex-col items-start gap-2 rounded-input bg-primary-softer px-4 py-3">
                <p className="text-sm text-primary-strong">
                  {fr.chantier.reception.reservesQuestion}
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  block={false}
                  onClick={() => {
                    setWithReserves(true);
                    setStep("reserves");
                  }}
                >
                  {fr.chantier.reception.addReservesSubmit}
                </Button>
              </div>
            )}
            <form action={formAction} noValidate className="flex flex-col gap-4">
              {state.error && <Alert tone="error">{state.error}</Alert>}
              <input type="hidden" name="reserves" value={withReserves ? reserves : ""} />
              {/* TODO(legal): quatre cases à cocher avant de signer le PV (check-up particulier, lot
                107). Lesquelles sont exigées par la loi ou par le prestataire de signature, et
                lesquelles pourraient être regroupées en une seule attestation ? À trancher par
                l'avocat ; rien n'est retiré d'ici là. */}
              <div className="flex flex-col gap-3">
                {items.map((item) => {
                  const error = errors[item.name]?.[0];
                  return (
                    <div key={item.name} className="flex flex-col gap-1">
                      <label className="flex items-start gap-3 text-sm in-[.app-nette]:text-[0.9375rem]">
                        <input
                          type="checkbox"
                          name={item.name}
                          defaultChecked={state.values?.[item.name] === "on"}
                          aria-invalid={error ? true : undefined}
                          aria-describedby={error ? `${item.name}-error` : undefined}
                          className="mt-0.5 size-4 shrink-0 accent-primary in-[.app-nette]:size-[1.125rem] in-[.app-nette]:accent-foreground"
                        />
                        <span>
                          {item.label}
                          {item.links.map((link) => (
                            <span key={link.href}>
                              {" "}
                              <a
                                href={link.href}
                                className={linkClasses}
                                {...(link.external
                                  ? { target: "_blank", rel: "noopener noreferrer" }
                                  : {})}
                              >
                                {link.label}
                              </a>
                            </span>
                          ))}
                        </span>
                      </label>
                      {error && <FieldError id={`${item.name}-error`}>{error}</FieldError>}
                    </div>
                  );
                })}
              </div>
              <Hint>{t.otp}</Hint>
              <Button type="submit" size="lg" disabled={pending}>
                {t.submit}
              </Button>
              <p className="text-center text-xs text-muted-foreground">{t.balanceNext}</p>
            </form>
          </div>
        </section>
      )}
    </div>
  );
}
