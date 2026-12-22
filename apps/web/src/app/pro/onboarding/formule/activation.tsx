"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Card } from "@/components/ui";
import { fr } from "@/i18n/fr";

const t = fr.pro.onboarding.plans.free;

/**
 * Retour de Stripe, moyen de paiement enregistré : l'abonnement arrive quelques secondes plus tard
 * (webhook). La page se relit d'elle-même, une minute au plus.
 */
export function SubscriptionActivation() {
  const router = useRouter();
  useEffect(() => {
    let count = 0;
    const timer = window.setInterval(() => {
      count += 1;
      if (count > 20) window.clearInterval(timer);
      else router.refresh();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [router]);
  return (
    <Card>
      <div role="status" className="flex flex-col items-start gap-3">
        <span className="flex size-12 items-center justify-center rounded-full bg-success-soft text-success">
          <Check aria-hidden="true" className="size-6" strokeWidth={3} />
        </span>
        <p className="font-display text-2xl font-bold tracking-tight">{t.savedTitle}</p>
        <p className="text-label">{t.savedText}</p>
      </div>
    </Card>
  );
}
