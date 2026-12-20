import { buttonClasses } from "@/components/ui";
import { stepHref } from "@/lib/artisan/settings-paths";

/**
 * Page du formulaire Stripe intégré (ADR 0215). Toujours ouverte par un chargement complet, jamais
 * par une navigation interne : ses en-têtes propres (CSP avec Stripe, fenêtre de connexion Stripe
 * autorisée) ne s'appliquent qu'au document chargé. Artisan validé (`settings`) : dans « Mon
 * entreprise » (F-332, ADR 0515).
 */
export function connectStripePath(settings: boolean) {
  return stepHref("paiements", settings, "/stripe");
}

/** Ouvre le formulaire Stripe intégré (lien simple : chargement complet de la page). */
export function ConnectStripeLink({ label, settings }: { label: string; settings: boolean }) {
  return (
    // Lien simple voulu : chargement complet pour appliquer la CSP propre à la page Stripe.
    <a
      href={connectStripePath(settings)}
      className={`${buttonClasses()} sm:w-auto sm:self-start sm:px-6`}
    >
      {label}
    </a>
  );
}
