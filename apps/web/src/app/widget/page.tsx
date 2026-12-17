import type { Metadata } from "next";
import { Suspense } from "react";
import { RequestsSoon } from "@/components/site/launch-notice";
import { PartnerWidget } from "@/components/widget/partner-widget";
import { fr } from "@/i18n/fr";
import { getRequestsOpening } from "@/lib/launch";
import { seoCatalog } from "@/lib/site/catalog";

export const metadata: Metadata = {
  title: fr.widget.metaTitle,
  robots: { index: false, follow: false },
};

// Page statique (métiers en cache) ; le code partenaire est lu dans l'adresse côté navigateur.
export const revalidate = 3600;

/**
 * Widget des partenaires (F-59, lot 2, ADR 0138) : seule page affichable dans une iframe, sur un
 * site en HTTPS (en-têtes dans next.config). Sans en-tête ni pied de page du site.
 */
export default async function WidgetPage() {
  const [{ trades }, opening] = await Promise.all([seoCatalog(), getRequestsOpening()]);
  const options = trades.map(({ code, label }) => ({ code, label }));
  return (
    <main className="bg-transparent">
      {/* Fond transparent : le widget se fond dans la page du partenaire. */}
      <style>{"html,body{background:transparent}"}</style>
      {opening.open ? (
        <Suspense fallback={null}>
          <PartnerWidget trades={options} />
        </Suspense>
      ) : (
        // Demandes fermées jusqu'à la date d'ouverture (ADR 0387, 0501).
        <RequestsSoon opensAt={opening.opensAt} compact />
      )}
    </main>
  );
}
