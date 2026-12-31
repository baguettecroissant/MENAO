"use client";

import { ConnectAccountOnboarding, ConnectComponentsProvider } from "@stripe/react-connect-js";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { openConnectSession } from "@/lib/artisan/actions";
import { useStripeConnect } from "@/components/pro/use-stripe-connect";
import { useStepHref } from "@/components/pro/use-settings-route";
import { ConnectButton } from "../connect-button";

const t = fr.pro.onboarding.connect;

/**
 * Formulaire d'inscription Stripe affiché dans MENAO (composant Connect « account onboarding »,
 * ADR 0215), aux couleurs de MENAO. Il demande tout ce que Stripe exigera, même plus tard, pour
 * éviter un blocage des virements en cours de chantier. La connexion à Stripe s'ouvre dans une
 * fenêtre (imposée par Stripe). En secours, le lien vers le site de Stripe.
 */
export function ConnectEmbedded({
  loadSession = openConnectSession,
}: {
  /** Session Stripe du compte de l'artisan connecté (action serveur par défaut). */
  loadSession?: typeof openConnectSession;
}) {
  const router = useRouter();
  // Retour à l'étape Paiements (ou à « Paiement en ligne » de « Mon entreprise », F-332), qui
  // relit l'état du compte chez Stripe (`?retour=1`).
  const returnPath = useStepHref("paiements", "?retour=1");
  const { instance, error, failed, setFailed } = useStripeConnect(loadSession);

  return (
    <div className="flex flex-col gap-4">
      {error && <Alert tone="error">{error}</Alert>}
      {instance && !failed && (
        <ConnectComponentsProvider connectInstance={instance}>
          <ConnectAccountOnboarding
            onExit={() => router.push(returnPath)}
            onLoadError={() => setFailed(true)}
            collectionOptions={{ fields: "eventually_due", futureRequirements: "include" }}
          />
        </ConnectComponentsProvider>
      )}
      {!instance && !failed && (
        <p role="status" className="text-sm text-muted-foreground">
          {t.embedded.loading}
        </p>
      )}
      <div className="flex flex-col gap-2 border-t border-border pt-4">
        <p className="text-sm text-muted-foreground">{t.embedded.fallback}</p>
        <ConnectButton label={t.embedded.openStripe} variant={failed ? "primary" : "outline"} />
      </div>
    </div>
  );
}
