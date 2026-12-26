import { CARD_MODELS, isCardModel } from "@menao/core";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SheetHint } from "@/components/business-card/card-sheet";
import { CardStudio } from "@/components/business-card/card-studio";
import { HiddenFicheNotice } from "@/components/pro/share-panel";
import { sheetCard } from "@/components/pro/sheet";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { loadArtisanCard } from "@/lib/artisan/business-card";
import { requireTeamPermission } from "@/lib/artisan/space";
import { qrSvg } from "@/lib/qr";
import { PrintButton } from "./print-button";

const t = fr.pro.businessCards;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

/**
 * Cartes de visite à donner aux clients (ADR 0161, modèles de l'ADR 0549) : nom, métiers, téléphone
 * et QR code de la fiche publique, pour les inviter à repasser par MENAO et à voir les avis
 * vérifiés. Planche A4 à imprimer depuis le navigateur, hors de la coque de l'espace pro.
 */
export default async function BusinessCardsPage({
  searchParams,
}: {
  searchParams: Promise<{ modele?: string }>;
}) {
  const { modele } = await searchParams;
  const space = await requireTeamPermission("storefront");
  const data = await loadArtisanCard(space, { withLogo: true });

  return (
    <main className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 pt-5 pb-12 sm:px-6 sm:pt-8 lg:px-10 print:block print:max-w-none print:p-0">
      <div className="flex flex-col gap-4 print:hidden">
        <Link
          href="/pro/partager"
          className="inline-flex min-h-10 items-center gap-1.5 self-start rounded-md text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
          <p className="max-w-3xl text-[0.9375rem] text-label sm:text-base">{t.intro}</p>
        </div>
        {!data && <Alert tone="info">{t.unavailable}</Alert>}
        {/* Fiche retirée du site public : le QR code des cartes mène à une page introuvable. */}
        {data && space.publicHidden && <HiddenFicheNotice />}
      </div>

      {data && (
        <CardStudio
          card={data.card}
          qr={qrSvg(data.url, { withCompact: true })}
          texts={{ qrAlt: t.qrAlt, scan: t.scan, verified: t.verified }}
          models={CARD_MODELS.map((key) => ({ key, ...t.models[key] }))}
          initial={isCardModel(modele) ? modele : CARD_MODELS[0]}
          labels={{
            model: t.modelTitle,
            preview: t.previewTitle,
            sheet: t.title,
            faces: t.faces,
          }}
        >
          <section aria-labelledby="imprimer" className={sheetCard}>
            <h2 id="imprimer" className="text-lg">
              {t.printTitle}
            </h2>
            <p className="text-sm text-label">
              <SheetHint text={t.printHint} />
            </p>
            <p className="text-[0.8125rem] text-muted-foreground">{t.printNoDuplex}</p>
            <PrintButton label={t.print} />
          </section>
          <section aria-labelledby="ecran" className={sheetCard}>
            <h2 id="ecran" className="font-sans text-base font-semibold">
              {t.screenTitle}
            </h2>
            <p className="text-sm text-label">{t.screenText}</p>
          </section>
        </CardStudio>
      )}
    </main>
  );
}
