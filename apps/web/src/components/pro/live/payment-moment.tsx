"use client";

import { Check, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { fr } from "@/i18n/fr";
import type { ReceivedPayment } from "@/lib/artisan/money-ensemble-model";
import type { AnyRoute } from "@/lib/route";

const t = fr.proLive.payment;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/** Confettis légers : position, taille, couleur, rotation, délai. */
const CONFETTI = [
  [8, 14, 7, 12, "#4869f6", 20, 0],
  [22, 6, 6, 6, "#22c55e", 0, 60],
  [62, 10, 7, 12, "#f59e0b", -30, 120],
  [82, 22, 6, 6, "#f472b6", 0, 40],
  [50, 4, 6, 10, "#4869f6", 40, 160],
  [92, 8, 7, 11, "#22c55e", 60, 90],
  [37, 18, 5, 5, "#f472b6", 0, 200],
] as const;

const storageKey = (artisanId: string) => `menao:pro:paiement-vu:${artisanId}`;

/**
 * « Paiement reçu » (lot 102, F-246, ADR 0444) : carte en bas à droite quand un paiement est arrivé
 * depuis la dernière visite (ou pendant que la page est ouverte), une seule fois par paiement. La
 * date du dernier paiement vu est gardée dans ce navigateur ; à la toute première visite, rien ne
 * s'affiche (les anciens paiements ne sont pas fêtés). Confettis seulement sans « réduire les
 * animations ».
 */
export function PaymentMoment({
  artisanId,
  payment,
  base = "/pro",
}: {
  artisanId: string;
  payment: ReceivedPayment | null;
  base?: string;
}) {
  const [shown, setShown] = useState<ReceivedPayment | null>(null);
  const [motion, setMotion] = useState(false);

  useEffect(() => {
    if (!payment) return;
    const key = storageKey(artisanId);
    let seen: string | null;
    try {
      seen = window.localStorage.getItem(key);
      // Toute première visite : on retient le dernier paiement sans le fêter.
      if (!seen) window.localStorage.setItem(key, payment.paidAt);
    } catch {
      return; // Stockage indisponible (navigation privée stricte) : pas de carte.
    }
    if (!seen || Date.parse(payment.paidAt) <= Date.parse(seen)) return;
    // La carte arrive un instant après la page, pour qu'on la remarque ; retenue dès qu'elle
    // s'affiche, pour qu'un rechargement ne refasse pas la fête.
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(key, payment.paidAt);
      } catch {
        // Sans stockage, la carte reviendrait à la prochaine visite : sans gravité.
      }
      setMotion(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      setShown(payment);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [artisanId, payment]);

  if (!shown) return null;
  const client = shown.clientName ?? t.someone;
  const close = () => setShown(null);
  return (
    <div
      role="status"
      className="fixed right-4 bottom-4 left-4 z-40 overflow-hidden rounded-[1.375rem] bg-surface shadow-[0_30px_60px_-24px_rgba(17,23,40,0.45),0_0_0_1px_rgba(17,23,40,0.06)] sm:left-auto sm:w-[25rem] lg:right-8 lg:bottom-8 motion-safe:animate-menao-fade-up"
    >
      <div
        aria-hidden="true"
        className="relative h-10 bg-gradient-to-b from-success-soft to-surface"
      >
        {motion &&
          CONFETTI.map(([x, y, w, h, color, rotate, delay], i) => (
            <span
              key={i}
              className="absolute rounded-[2px] animate-menao-pop"
              style={{
                left: `${x}%`,
                top: y,
                width: w,
                height: h,
                backgroundColor: color,
                rotate: `${rotate}deg`,
                animationDelay: `${delay}ms`,
              }}
            />
          ))}
      </div>
      <div className="flex flex-col gap-2.5 px-5 pb-[1.125rem]">
        <div className="flex items-center gap-3.5">
          <span className="flex size-13 shrink-0 items-center justify-center rounded-full bg-success text-surface shadow-[0_0_0_8px_rgba(15,122,85,0.12)]">
            <Check aria-hidden="true" className="size-6" strokeWidth={3} />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-[0.84375rem] font-semibold text-success">{t.title}</span>
            <span className="font-display text-[2rem] leading-none font-bold tracking-[-0.03em] tabular-nums">
              {t.amount(euros.format(shown.amountCents / 100))}
            </span>
          </span>
          <button
            type="button"
            onClick={close}
            aria-label={t.close}
            className="ml-auto self-start rounded-md p-1 text-muted-foreground hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <X aria-hidden="true" className="size-[1.125rem]" />
          </button>
        </div>
        <p className="text-sm text-label">
          {t.text(client, t.kinds[shown.kind], shown.chantierTitle ?? "")}
        </p>
        <div className="flex gap-2">
          <Link
            href={`${base}/chantiers/${shown.chantierId}` as AnyRoute}
            onClick={close}
            className="inline-flex min-h-10 items-center rounded-pill bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary-strong focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            {t.open}
          </Link>
          <button
            type="button"
            onClick={close}
            className="inline-flex min-h-10 items-center rounded-pill border border-border-strong bg-surface px-4 text-sm font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            {t.close}
          </button>
        </div>
      </div>
    </div>
  );
}
