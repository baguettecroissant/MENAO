"use client";

import { useActionState, useEffect, useRef, type CSSProperties } from "react";
import { ContactFields } from "@/app/(site)/contact/contact-form";
import { TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { sendContactMessage } from "@/lib/site/actions";
import { frenchSpacing } from "@/lib/site/typography";
import { LogoMark } from "../../brand/logo";
import fente from "./assets/porte-fente.avif";
import panneau from "./assets/porte-panneau.avif";
import volet from "./assets/volet-porte.avif";
import { Slot } from "./letterbox";
import "../paper.css";
import "./letter-door.css";

const t = fr.pages.contact;

/**
 * Le formulaire de contact écrit sur une lettre, contre la porte (F-03) : une fois le message parti,
 * la lettre se glisse dans son enveloppe et tombe dans la fente ; la réponse s'affiche sur le bois.
 */
export function LetterDoor() {
  const [state, action, pending] = useActionState(sendContactMessage, initialFormState);
  const letter = useRef<HTMLDivElement>(null);
  const done = useRef<HTMLDivElement>(null);
  const sent = Boolean(state.success);
  useEffect(() => {
    if (sent) done.current?.focus({ preventScroll: true });
  }, [sent]);
  return (
    <div
      className="ld-door"
      data-sent={sent ? "" : undefined}
      style={{ "--panel": `url(${panneau.src})`, "--strip": `url(${fente.src})` } as CSSProperties}
    >
      <div className="ld-panel">
        <div ref={letter} className="pp-sheet ld-letter" inert={sent}>
          <div className="ld-head">
            <h2 id="contact-form-title" className="ld-title">
              {frenchSpacing(t.formTitle)}
            </h2>
            <span aria-hidden="true" className="ld-stamp">
              <LogoMark tone="white" className="w-[58%]" />
            </span>
          </div>
          <ContactFields state={state} action={action} pending={pending} />
        </div>
        <div ref={done} role="status" tabIndex={-1} className="ld-done">
          {sent && (
            <>
              <p>{frenchSpacing(state.success ?? "")}</p>
              {state.values?.suivi && <TextLink href="/echanges">{t.follow}</TextLink>}
            </>
          )}
        </div>
      </div>
      <div aria-hidden="true" className="ld-strip">
        <Slot flap={volet} />
      </div>
    </div>
  );
}
