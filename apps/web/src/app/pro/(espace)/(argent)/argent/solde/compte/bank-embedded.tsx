"use client";

import { ConnectAccountManagement, ConnectComponentsProvider } from "@stripe/react-connect-js";
import { useCallback, useState } from "react";
import { useStripeConnect } from "@/components/pro/use-stripe-connect";
import { Alert, buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { openBankSession } from "@/lib/artisan/balance-data";
import { createClient } from "@/lib/supabase/client";

const errors = fr.proLive.balance.errors;
const t = fr.proLive.balance.iban;

/** Bloc « compte » de Stripe : l'IBAN s'y change après la vérification d'identité de Stripe. */
export function BankEmbedded() {
  const [supabase] = useState(createClient);
  const load = useCallback(() => openBankSession(supabase), [supabase]);
  const { instance, error, failed, setFailed } = useStripeConnect(load);
  if (error === "demo") return <Alert tone="info">{errors.demo}</Alert>;
  if (failed) {
    return (
      <div className="flex flex-col items-start gap-4">
        <Alert tone="error">{t.failed}</Alert>
        <a
          href="https://dashboard.stripe.com/settings/payouts"
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClasses({ block: false })}
        >
          {t.openStripe}
        </a>
      </div>
    );
  }
  if (!instance) {
    return (
      <p role="status" className="text-muted-foreground">
        {t.loading}
      </p>
    );
  }
  return (
    <ConnectComponentsProvider connectInstance={instance}>
      <ConnectAccountManagement onLoadError={() => setFailed(true)} />
    </ConnectComponentsProvider>
  );
}
