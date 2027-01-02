import { ArrowLeft, FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AdvisorCard } from "@/components/business-card/advisor-card";
import { CardSheet, SheetHint } from "@/components/business-card/card-sheet";
import { CardStage } from "@/components/business-card/card-stage";
import { Alert } from "@/components/ui";
import { env } from "@/env";
import { fr } from "@/i18n/fr";
import { roleTitle } from "@/lib/commercial/role-title";
import { getCommercialSpace, signupLink } from "@/lib/commercial/space";
import { formatPhone } from "@/lib/format";
import { qrSvg } from "@/lib/qr";
import { PrintButton } from "@/app/pro/cartes-de-visite/print-button";

const t = fr.commercialSpace.cards;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

/**
 * Carte de visite du commercial (ADR 0205, 0608) : la même que celle remise à l'imprimeur, avec son
 * nom, son téléphone, son adresse et le QR code de sa page. Planche A4 imprimée depuis le
 * navigateur, hors de la coque de l'espace.
 */
export default async function CommercialCardsPage() {
  const space = await getCommercialSpace("/commercial/cartes");
  const { commercial } = space;
  const link = signupLink(space, env.NEXT_PUBLIC_SITE_URL);
  const qr = link ? qrSvg(link) : null;
  const { firstName, lastName } = space.account;
  const card = commercial && {
    firstName: firstName || commercial.nom,
    lastName: firstName ? lastName : null,
    phone: space.phone ? formatPhone(space.phone) : null,
    email: space.email,
  };
  const texts = {
    ...t.card,
    role: roleTitle(t.card, space),
    qrAlt: fr.commercialSpace.code.qrAlt,
  };
  const faces = fr.pro.businessCards.faces;
  const recto = card && qr && <AdvisorCard card={card} qr={qr} texts={texts} />;
  const verso = card && qr && <AdvisorCard face="verso" card={card} qr={qr} texts={texts} />;

  return (
    <main className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 pt-5 pb-12 sm:px-6 sm:pt-8 lg:px-10 print:block print:max-w-none print:p-0">
      <div className="flex flex-col gap-4 print:hidden">
        <Link
          href="/commercial/outils"
          className="inline-flex min-h-10 items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
          <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">{t.intro}</p>
        </div>
        {recto && verso ? (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21rem] 3xl:grid-cols-[minmax(0,1fr)_26rem]">
            <CardStage
              label={t.previewLabel}
              faces={faces}
              recto={recto}
              verso={verso}
              className="lg:min-h-[min(100dvh-14rem,64rem)]"
            />
            <section
              id="imprimer"
              className="flex scroll-mt-6 flex-col gap-3 rounded-card border border-border bg-surface p-5 shadow-card"
            >
              <h2 className="text-lg font-semibold">{t.print}</h2>
              <p className="text-sm text-muted-foreground">
                <SheetHint text={t.printHint} />
              </p>
              <PrintButton label={t.print} />
              <Link
                href="/commercial/memo"
                className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-primary-strong hover:underline"
              >
                <FileText aria-hidden="true" className="size-4" />
                {t.memo}
              </Link>
            </section>
          </div>
        ) : (
          <Alert tone="info">{t.unavailable}</Alert>
        )}
      </div>

      {recto && verso && <CardSheet label={t.title} faces={faces} recto={recto} verso={verso} />}
    </main>
  );
}
