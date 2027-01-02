import { MONITORED_DOCUMENT_TYPES, expiryStatus } from "@menao/core";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Alert, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { getOnboardingContext } from "@/lib/artisan/context";
import type { AnyRoute } from "@/lib/route";

const BACK = {
  company: { href: "/pro/entreprise", label: fr.pro.space.myCompany },
  storefront: { href: "/pro/profil", label: fr.pro.space.storefront },
} as const;

/**
 * Page d'un réglage de l'artisan validé (F-332, ADR 0515) : retour à « Mon entreprise » (ou à
 * « Ma vitrine » pour la fiche), titre et chapeau, puis le même contenu que l'étape de
 * l'inscription. `title` absent : la page porte déjà son propre titre. Au-dessus, comme dans
 * l'ancien « Mon dossier », la suspension pour documents expirés et les documents à renouveler.
 */
export async function SettingsFrame({
  back,
  title,
  lead,
  renewals = true,
  children,
}: {
  /** Absent : la page porte déjà son propre retour. */
  back?: keyof typeof BACK;
  title?: string;
  lead?: string;
  /** Rappel des documents à renouveler ; « Mes papiers » les montre déjà. */
  renewals?: boolean;
  children: ReactNode;
}) {
  const backLink = back ? BACK[back] : null;
  const { artisan, documents } = await getOnboardingContext();
  // F-51 : documents surveillés arrivant à échéance (ou expirés) sans renouvellement déposé.
  const toRenew = MONITORED_DOCUMENT_TYPES.filter((type) => {
    const current = documents.find((d) => d.type === type && d.status === "valide");
    const pending = documents.some((d) => d.type === type && d.status === "en_attente");
    return current && !pending && expiryStatus(current.date_fin) !== "ok";
  });
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        {(backLink || title) && (
          <div className="flex flex-col gap-2">
            {backLink && (
              <Link
                href={backLink.href as AnyRoute}
                className={`inline-flex min-h-touch items-center gap-1.5 self-start rounded-sm text-[0.9375rem] font-semibold hover:text-ink ${focusRing}`}
              >
                <ArrowLeft aria-hidden="true" className="size-4" />
                {backLink.label}
              </Link>
            )}
            {title && <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{title}</h1>}
            {lead && <p className="text-base text-label">{lead}</p>}
          </div>
        )}
        {artisan.status === "suspendu" && artisan.suspension_reason === "documents_expires" && (
          <Alert tone="error">{fr.pro.onboarding.status.suspenduDocuments}</Alert>
        )}
        {renewals && toRenew.length > 0 && (
          <Alert tone="error">
            {fr.pro.onboarding.documents.expiringBanner(
              toRenew.map((type) => fr.pro.onboarding.documents.types[type]).join(", "),
            )}
          </Alert>
        )}
        {children}
      </div>
    </main>
  );
}
