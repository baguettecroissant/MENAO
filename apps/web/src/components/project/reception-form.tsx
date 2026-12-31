"use client";

import { RESERVES_LIMITS } from "@menao/core";
import { receptionDocumentModel, type ReceptionPdfData } from "@menao/documents";
import { useActionState, useState, useSyncExternalStore } from "react";
import { ClientSteps } from "@/components/chantier/client-steps";
import { ReceptionPaper } from "@/components/chantier/reception-paper";
import { RealObject } from "@/components/objects/objects";
import { Alert, Button, FieldError, Hint, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState, type FormState } from "@/lib/auth/form";
import { readDraft, writeDraft } from "@/lib/draft";
import { startReception } from "@/lib/project/reception-actions";
import { reachAction } from "@/lib/reach-server";

const t = fr.reception;
const links = fr.clientQuote.signature.links;
const linkClasses = "font-medium text-primary-strong underline-offset-2 hover:underline";

/** Réserves en cours de saisie : elles survivent à un retour ou à un rechargement (F-491). */
const draftKey = (chantierId: string) => `menao:reserves:${chantierId}`;
const noSubscription = () => () => undefined;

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
  // Vide au premier rendu comme sur le serveur, puis la saisie gardée : une réserve commencée
  // rouvre son étape, le client choisit de la garder ou non.
  const draft = useSyncExternalStore(
    noSubscription,
    () => readDraft(draftKey(chantierId)),
    () => "",
  );
  const [typed, setTyped] = useState<string | null>(null);
  const [choice, setChoice] = useState<{ withReserves: boolean; step: "reserves" | "pv" } | null>(
    null,
  );
  const reserves = typed ?? draft;
  const opened = initialReserves || draft !== "";
  const { withReserves, step } = choice ?? {
    withReserves: opened,
    step: opened ? ("reserves" as const) : ("pv" as const),
  };
  const [tooShort, setTooShort] = useState(false);
  const [state, formAction, pending] = useActionState(
    async (prev: FormState, formData: FormData) => {
      // Effacées à l'envoi ; reprises si la signature ne s'ouvre pas.
      setTyped(reserves);
      writeDraft(draftKey(chantierId), "");
      const send = reachAction(startReception.bind(null, chantierId, withReserves));
      const next = await send(prev, formData);
      if (withReserves) writeDraft(draftKey(chantierId), reserves);
      // Réserves refusées par le serveur : retour à leur saisie.
      if (next.fieldErrors?.reserves) setChoice({ withReserves, step: "reserves" });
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
              setTyped(e.target.value);
              writeDraft(draftKey(chantierId), e.target.value);
              setChoice({ withReserves: true, step: "reserves" });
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
              else setChoice({ withReserves: true, step: "pv" });
            }}
          >
            {t.continue}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setTyped("");
              writeDraft(draftKey(chantierId), "");
              setTooShort(false);
              setChoice({ withReserves: false, step: "pv" });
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
                onClick={() => setChoice({ withReserves: true, step: "reserves" })}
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
                  onClick={() => setChoice({ withReserves: true, step: "reserves" })}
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
                                target="_blank"
                                rel={link.external ? "noopener noreferrer" : "noopener"}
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
                {pending ? t.submitting : t.submit}
              </Button>
              <p className="text-center text-xs text-muted-foreground">{t.balanceNext}</p>
            </form>
          </div>
        </section>
      )}
    </div>
  );
}
