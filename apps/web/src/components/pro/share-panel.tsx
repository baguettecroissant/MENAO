import { EyeOff, Gift, Globe, QrCode } from "lucide-react";
import type { ComponentProps } from "react";
import { ArtisanCard, type ArtisanCardData } from "@/components/business-card/artisan-card";
import { CardThumb } from "@/components/business-card/card-view";
import { Fold, FoldGroup, FoldRow } from "@/components/pro/fold";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { ShareCard } from "./share-card";
import { WebPresence } from "./web-presence";

const t = fr.pro.share;

/**
 * Ma vitrine › « Partager » (lot 104, F-249, ADR 0447) : tout ce qui sert à se faire connaître.
 * D'abord la carte avec le QR code de la fiche (lien, WhatsApp) ; puis une ligne chacun (F-454,
 * ADR 0616) : cartes à imprimer, parrainage d'un confrère, fiche sur internet (Google, badge).
 * Fiche retirée du site public par l'équipe : un encadré le dit au-dessus du QR code (point 130).
 */
export function SharePanel({
  publicHidden = false,
  card,
  printedCard,
  referral,
  webPresence,
  focus = "card",
}: {
  publicHidden?: boolean;
  card: ComponentProps<typeof ShareCard>["card"];
  /** Ses cartes à imprimer (F-379) : la vraie carte en vignette, dans deux papiers. */
  printedCard: ArtisanCardData | null;
  referral: ComponentProps<typeof ShareCard>["referral"];
  webPresence: ComponentProps<typeof WebPresence> | null;
  /** Arrivée depuis un lien « parrainage » : la carte du parrainage d'abord sur téléphone. */
  focus?: "card" | "referral";
}) {
  return (
    <main className="flex-1">
      <div className="mx-auto grid w-full max-w-app items-start gap-4 px-4 pt-5 pb-10 sm:px-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          {card && publicHidden && <HiddenFicheNotice />}
          {card ? (
            <ShareCard card={card} referral={null} printLink={false} />
          ) : (
            <p className="rounded-card border border-border bg-surface p-5 text-sm text-label shadow-card">
              {t.unavailable}
            </p>
          )}
        </div>
        <FoldGroup className={focus === "referral" ? "max-xl:order-first" : ""}>
          {card && (
            <FoldRow
              href="/pro/cartes-de-visite"
              icon={QrCode}
              visual={
                printedCard && (
                  <span className="flex shrink-0 py-1 pr-1">
                    {(["nuit", "relief"] as const).map((model, i) => (
                      <CardThumb
                        key={model}
                        className={`[--card-scale:0.24] ${i ? "-ml-[3.4rem] translate-y-1 rotate-3" : "-rotate-6"}`}
                      >
                        <ArtisanCard
                          model={model}
                          card={printedCard}
                          qr={card.qr}
                          texts={fr.pro.businessCards}
                        />
                      </CardThumb>
                    ))}
                  </span>
                )
              }
              title={t.cardsTitle}
              detail={t.cardsText}
            />
          )}
          {referral && (
            <Fold
              icon={Gift}
              title={fr.pro.hub.referral.title}
              detail={t.referralText}
              open={focus === "referral"}
            >
              <div>
                <ShareCard card={null} referral={referral} />
              </div>
            </Fold>
          )}
          {webPresence && (
            <Fold
              icon={Globe}
              title={fr.pro.publicProfile.web.title}
              detail={webPresence.visible ? t.webText : t.webHidden}
            >
              <WebPresence {...webPresence} />
            </Fold>
          )}
        </FoldGroup>
      </div>
    </main>
  );
}

/**
 * Fiche masquée du site public (`masque_public`) : le QR code et le lien mènent à une page
 * introuvable. Seule l'équipe peut la remettre : on propose de lui écrire.
 */
export function HiddenFicheNotice() {
  return (
    <section
      role="alert"
      className="flex flex-col gap-2 rounded-card bg-warning-soft p-[1.125rem] text-sm"
    >
      <p className="flex items-center gap-2 font-semibold text-warning">
        <EyeOff aria-hidden="true" className="size-4 shrink-0" />
        {t.hidden.title}
      </p>
      <p className="text-foreground/85">{t.hidden.text}</p>
      <ButtonLink href="/contact" variant="secondary" block={false} className="self-start">
        {t.hidden.action}
      </ButtonLink>
    </section>
  );
}
