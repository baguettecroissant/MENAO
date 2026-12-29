"use client";

import {
  buildInsurerRequest,
  insurerMailto,
  type InsuranceDocument,
  type InsurerRequestInput,
} from "@menao/core";
import { Check, Copy, Lock, Send } from "lucide-react";
import { useState } from "react";
import { Button, Field, buttonClasses, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.pro.onboarding.help.insurer;

/** Conseiller qui a inscrit l'artisan. */
type Advisor = { nom: string; email: string };

/**
 * Formulaire du message pour l'assureur : adresse, objet et texte modifiables, puis ouverture de la
 * messagerie de l'artisan (lien mailto) ou copie du texte. Rien ne part depuis MENAO. Inscrit avec
 * un conseiller (F-463, ADR 0626) : il est en copie, et l'artisan peut le retirer.
 */
export function InsurerRequest({
  input,
  from,
  advisor,
}: {
  input: Omit<InsurerRequestInput, "documents" | "advisorName">;
  from: InsuranceDocument;
  advisor: Advisor | null;
}) {
  const [to, setTo] = useState("");
  const [withBoth, setWithBoth] = useState(true);
  const [withAdvisor, setWithAdvisor] = useState(advisor !== null);
  // Objet et texte modifiés par l'artisan ; un autre choix repart du message préparé.
  const [edited, setEdited] = useState<{ subject?: string; body?: string }>({});
  const [copied, setCopied] = useState(false);
  const prepared = buildInsurerRequest({
    ...input,
    documents: withBoth ? ["decennale", "rc_pro"] : [from],
    advisorName: withAdvisor ? advisor?.nom : null,
  });
  const subject = edited.subject ?? prepared.subject;
  const body = edited.body ?? prepared.body;

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${subject}\n\n${body}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Copie refusée par le navigateur : le texte reste sélectionnable dans le champ.
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Field
        id="assureur-email"
        name="to"
        type="email"
        label={t.to}
        placeholder={t.toPlaceholder}
        autoComplete="off"
        value={to}
        onChange={(e) => setTo(e.target.value)}
      />
      <Field
        id="assureur-objet"
        name="subject"
        label={t.subject}
        value={subject}
        onChange={(e) => setEdited((m) => ({ ...m, subject: e.target.value }))}
      />
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="assureur-message"
          className="text-sm font-medium in-[.app-nette]:font-semibold"
        >
          {t.message}
        </label>
        <textarea
          id="assureur-message"
          rows={14}
          value={body}
          onChange={(e) => setEdited((m) => ({ ...m, body: e.target.value }))}
          className={`${inputClasses} py-3 leading-relaxed`}
        />
      </div>
      <label className="flex min-h-touch cursor-pointer items-center justify-between gap-4 rounded-input border border-border bg-surface px-4 py-3">
        <span className="flex flex-col gap-0.5">
          <span className="font-semibold">{t.withRcPro}</span>
          <span className="text-sm text-muted-foreground">{t.withRcProHint}</span>
        </span>
        <input
          type="checkbox"
          checked={withBoth}
          onChange={(e) => {
            setWithBoth(e.target.checked);
            setEdited({});
          }}
          className="size-5 shrink-0 accent-success"
        />
      </label>
      {advisor && (
        <label className="flex min-h-touch cursor-pointer items-center justify-between gap-4 rounded-input border border-border bg-surface px-4 py-3">
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="font-semibold">{t.advisor(advisor.nom)}</span>
            <span className="text-sm break-words text-muted-foreground">
              {t.advisorHint(advisor.email)}
            </span>
          </span>
          <input
            type="checkbox"
            checked={withAdvisor}
            onChange={(e) => {
              setWithAdvisor(e.target.checked);
              setEdited({});
            }}
            className="size-5 shrink-0 accent-success"
          />
        </label>
      )}
      <p className="flex gap-2.5 rounded-input bg-background p-3 text-sm text-label">
        <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        {t.privacy}
      </p>
      <a
        href={insurerMailto(to, subject, body, withAdvisor ? advisor?.email : undefined)}
        className={buttonClasses({ variant: "primary" })}
      >
        <Send aria-hidden="true" className="size-4" />
        {t.send}
      </a>
      <Button type="button" variant="outline" onClick={copy}>
        {copied ? (
          <Check aria-hidden="true" className="size-4" />
        ) : (
          <Copy aria-hidden="true" className="size-4" />
        )}
        {copied ? t.copied : t.copy}
      </Button>
      <p className="text-center text-sm text-muted-foreground">{frenchSpacing(t.after)}</p>
    </div>
  );
}
