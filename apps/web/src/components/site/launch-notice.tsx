import { Clock } from "lucide-react";
import { Card } from "@/components/ui";
import { LaunchAnnouncement } from "./launch-announcement";
import { fr } from "@/i18n/fr";

const t = fr.launch;

/**
 * Demandes de devis fermées jusqu'au lancement (F-188, ADR 0387) : à la place de la saisie, de la
 * demande préparée et du widget des partenaires, l'annonce du 1er avril (lot 110, F-283).
 */
export function RequestsSoon({ compact = false }: { compact?: boolean }) {
  return (
    <section
      aria-label={t.requestsTitle}
      className={`mx-auto w-full max-w-[32.5rem] ${compact ? "py-4" : "px-4 py-12 sm:py-20"}`}
    >
      <LaunchAnnouncement />
    </section>
  );
}

/** Étapes de paiement de l'inscription fermées jusqu'au lancement (ADR 0387). */
export function PaymentsSoonCard() {
  return (
    <Card className="flex gap-3.5">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-strong">
        <Clock aria-hidden="true" className="size-5" />
      </span>
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-bold">{t.paymentsTitle}</h2>
        <p className="text-sm text-label">{t.paymentsText}</p>
      </div>
    </Card>
  );
}
