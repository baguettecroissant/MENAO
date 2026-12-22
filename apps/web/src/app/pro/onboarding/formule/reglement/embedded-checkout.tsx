"use client";

import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";

const t = fr.pro.onboarding.plans.checkout;

/** Bibliothèque de Stripe, à la version de l'API utilisée par le serveur. */
const STRIPE_JS = "https://js.stripe.com/endive/stripe.js";

type StripeCheckout = { mount: (el: HTMLElement) => void; destroy: () => void };
type StripeJs = {
  createEmbeddedCheckoutPage: (options: {
    fetchClientSecret: () => Promise<string>;
  }) => Promise<StripeCheckout>;
};
declare global {
  interface Window {
    Stripe?: (publishableKey: string) => StripeJs;
  }
}

let loading: Promise<void> | null = null;

/** Charge Stripe une seule fois, depuis son site (Stripe interdit d'en garder une copie). */
function loadStripe(): Promise<void> {
  if (window.Stripe) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = STRIPE_JS;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error("stripe"));
    };
    document.head.append(script);
  });
  return loading;
}

/** Formulaire de Stripe affiché dans la page : IBAN ou carte, puis retour à « Ma formule ». */
export function EmbeddedCheckout({
  clientSecret,
  publishableKey,
}: {
  clientSecret: string;
  publishableKey: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    let cancelled = false;
    let checkout: StripeCheckout | null = null;
    // Stripe n'accepte qu'un formulaire à la fois : l'ancien est toujours retiré avant le suivant.
    const start = async () => {
      await loadStripe();
      if (cancelled || !window.Stripe) return;
      const created = await window
        .Stripe(publishableKey)
        .createEmbeddedCheckoutPage({ fetchClientSecret: () => Promise.resolve(clientSecret) });
      if (cancelled || !box.current) {
        created.destroy();
        return;
      }
      checkout = created;
      created.mount(box.current);
      setState("ready");
    };
    const timer = window.setTimeout(() => {
      start().catch(() => {
        if (!cancelled) setState("failed");
      });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      checkout?.destroy();
    };
  }, [clientSecret, publishableKey]);

  return (
    <>
      {state === "loading" && (
        <p role="status" className="text-sm text-muted-foreground">
          {t.loading}
        </p>
      )}
      {state === "failed" && <Alert tone="error">{t.loadError}</Alert>}
      {/* Le fond du formulaire de Stripe est blanc : mêmes coins arrondis que nos cartes. */}
      <div
        ref={box}
        className={`overflow-hidden rounded-3xl bg-white ${state === "ready" ? "shadow-card sm:py-5" : ""}`}
      />
    </>
  );
}
