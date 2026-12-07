"use client";

import {
  REFERRAL_MONTHS_PER_YEAR,
  referralProgress,
  whatsAppShareUrl,
  type ReferralStep,
} from "@menao/core";
import { Check, Copy, MessageCircle, Printer, ShieldCheck, Users, X } from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { ArtisanPhoto } from "@/components/project/artisan-photo";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { BrandQr } from "@/components/brand/brand-qr";
import type { QrData } from "@/lib/qr";

const h = fr.pro.hub;
const s = h.share;
const t = h.referral;
const dayFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });

type Qr = QrData;
const EMPTY_QR: Qr = { size: 0, path: "", eyes: [], logo: { at: 0, side: 0 } };
type Tab = "card" | "referral";

// Sur la carte « Nuit » (lot 103) : couleurs claires lisibles sur fond sombre.
const STEP_TONE: Record<ReferralStep, string> = {
  inscription: "text-white/70",
  valide: "text-[#a5b8ff]",
  abonne: "text-[#86efac]",
  annule: "text-white/60",
};

const darkButton =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-pill px-3 text-center text-[0.8125rem] leading-tight font-semibold transition-opacity hover:opacity-90 focus-visible:ring-4 focus-visible:ring-white/30 focus-visible:outline-none";

export type ShareCardProps = {
  /** Carte de visite : fiche publique d'un artisan validé (ADR 0191). */
  card: {
    url: string;
    qr: Qr;
    name: string;
    company: string | null;
    city: string | null;
    avatarUrl: string | null;
    verified: boolean;
    score: { percent: number; count: number } | null;
  } | null;
  /** Parrainage (F-60, ADR 0137, 0154 et 0161) : artisans validés seulement. */
  referral: {
    link: string;
    code: string;
    joined: number;
    /** Confrères devenus abonnés : le score de fidélité. */
    rewarded: number;
    monthsThisYear: number;
    qr: Qr;
    referrals: { id: string; nom: string; created_at: string; etape: ReferralStep }[];
  } | null;
  /** Onglet ouvert à l'arrivée (`?onglet=parrainage` depuis le tableau de bord). */
  initialTab?: Tab;
  /** Lien « Imprimer mes cartes de visite » sous la carte (sauf quand une carte voisine y mène). */
  printLink?: boolean;
};

/**
 * Carte de visite et parrainage sur le site (ADR 0191), dans l'onglet Partager de Ma vitrine
 * depuis le lot 104 (ADR 0447), comme dans
 * l'application : deux onglets, un « ticket » avec le QR code, et un plein écran pour le montrer.
 * Lot 103 (F-247, ADR 0445) : carte « Nuit » en colonne, parrainage annoncé par une petite carte.
 * Le site garde son lien à copier, WhatsApp, les mois offerts de l'année (12 au plus), le score
 * de fidélité et le suivi de chaque filleul. Le site peut parler du mois offert ; l'application,
 * jamais (CLAUDE.md règle 10).
 */
export function ShareCard({
  card,
  referral,
  initialTab = "card",
  printLink = true,
}: ShareCardProps) {
  // Deux cartes sur la même page (onglet Partager, ADR 0447) : identifiants propres à chacune.
  const uid = useId();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [full, setFull] = useState<Tab | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  if (!card && !referral) return null;
  const current: Tab = tab === "card" && card ? "card" : referral ? "referral" : "card";

  function open(which: Tab) {
    setFull(which);
    dialog.current?.showModal();
  }

  return (
    <>
      <section
        id={referral ? "parrainage" : undefined}
        aria-labelledby={`${uid}-titre`}
        className="flex scroll-mt-24 flex-col gap-4 rounded-[1.625rem] bg-foreground p-5 text-white shadow-[0_30px_50px_-30px_rgb(17_23_40/0.8)]"
      >
        {card && referral && (
          <h2 id={`${uid}-titre`} className="sr-only">
            {s.label}
          </h2>
        )}
        {card && !referral && (
          <h2 id={`${uid}-titre`} className="text-[0.97rem] font-semibold">
            {s.tabs.card}
          </h2>
        )}
        {card && referral && (
          <div
            role="tablist"
            aria-label={s.label}
            className="flex gap-1 rounded-pill bg-white/10 p-1"
          >
            {(["card", "referral"] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                id={`${uid}-${value}`}
                aria-selected={current === value}
                aria-controls={`${uid}-panneau`}
                onClick={() => setTab(value)}
                className="flex min-h-9 flex-1 items-center justify-center rounded-pill px-2 text-[0.8125rem] whitespace-nowrap font-semibold text-white/70 transition-colors hover:text-white focus-visible:ring-4 focus-visible:ring-white/30 focus-visible:outline-none aria-selected:bg-white aria-selected:text-foreground"
              >
                {s.tabs[value]}
              </button>
            ))}
          </div>
        )}

        <div
          id={`${uid}-panneau`}
          role={card && referral ? "tabpanel" : undefined}
          aria-labelledby={card && referral ? `${uid}-${current}` : undefined}
          className="flex flex-col gap-4"
        >
          {current === "card" && card ? (
            <CardPanel card={card} onExpand={() => open("card")} printLink={printLink} />
          ) : referral ? (
            <ReferralPanel
              referral={referral}
              headingId={card ? undefined : `${uid}-titre`}
              onExpand={() => open("referral")}
            />
          ) : null}
        </div>

        <dialog
          ref={dialog}
          aria-labelledby={`${uid}-plein-ecran`}
          onClose={() => setFull(null)}
          onClick={(event) => {
            if (event.target === event.currentTarget) event.currentTarget.close();
          }}
          className="m-auto w-[min(92vw,30rem)] rounded-hero bg-white p-0 text-foreground backdrop:bg-foreground/60"
        >
          {full && (
            <div className="flex flex-col items-center gap-5 px-6 pt-4 pb-8 text-center">
              <button
                type="button"
                aria-label={s.close}
                onClick={() => dialog.current?.close()}
                className="flex size-11 items-center justify-center self-end rounded-full bg-background hover:bg-border focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
              <h3 id={`${uid}-plein-ecran`} className="text-2xl font-medium tracking-tight">
                {full === "card" ? card?.name : s.fullscreen.referral}
              </h3>
              <QrSvg
                qr={(full === "card" ? card?.qr : referral?.qr) ?? EMPTY_QR}
                label={full === "card" ? s.card.qrAlt : t.qrAlt}
                className="aspect-square w-full max-w-[22rem]"
              />
              {full === "referral" && referral && (
                <p className="flex flex-col gap-0.5">
                  <span className="text-xs text-muted-foreground">{s.referral.orCode}</span>
                  <span className="text-3xl font-medium tracking-[0.2em] text-primary-strong">
                    {referral.code.toUpperCase()}
                  </span>
                </p>
              )}
              <p className="text-muted-foreground">
                {full === "card" ? s.fullscreen.cardHint : s.fullscreen.referralHint}
              </p>
            </div>
          )}
        </dialog>
      </section>
      {card && referral && current === "card" && (
        // Maquette du lot 103 : le parrainage en petite carte sous la carte de visite.
        <div className="flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-3.5 shadow-card">
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-[0.85rem] bg-[#efe8ff] text-[#7c3aed]"
          >
            <Users className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <b className="text-[0.9rem]">{s.invite.title}</b>
            <span className="text-[0.8125rem] text-muted-foreground">{s.invite.hint}</span>
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            block={false}
            onClick={() => {
              setTab("referral");
              document.getElementById(`${uid}-referral`)?.focus();
            }}
          >
            {s.invite.action}
          </Button>
        </div>
      )}
    </>
  );
}

function CardPanel({
  card,
  onExpand,
  printLink,
}: {
  card: NonNullable<ShareCardProps["card"]>;
  onExpand: () => void;
  printLink: boolean;
}) {
  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center gap-3">
        <ArtisanPhoto
          url={card.avatarUrl}
          name={card.name}
          className="size-11 shrink-0 rounded-full"
          initialsClassName="text-base"
        />
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-[0.95rem] font-semibold">{card.name}</span>
          <span className="truncate text-[0.78rem] text-white/70">
            {[card.company, card.city, card.score && h.score(card.score.percent, card.score.count)]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
      </div>
      {card.verified && (
        <span className="inline-flex items-center gap-1 self-start rounded-chip bg-white/10 px-2 py-1 text-xs font-semibold text-[#86efac]">
          <ShieldCheck aria-hidden="true" className="size-3.5" />
          {h.verified}
        </span>
      )}
      <QrTile qr={card.qr} label={s.card.qrAlt} onExpand={onExpand} />
      <p className="text-center text-[0.78rem] text-white/75">{s.card.hint}</p>
      <div className="grid grid-cols-2 gap-2">
        <CopyButton text={card.url} />
        <WhatsAppLink href={whatsAppShareUrl(s.card.shareMessage(card.name, card.url))} />
      </div>
      {printLink && (
        <Link
          href="/pro/cartes-de-visite"
          className="inline-flex items-center justify-center gap-1.5 text-[0.8125rem] font-semibold text-white/90 underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
        >
          <Printer aria-hidden="true" className="size-4" />
          {s.card.print}
        </Link>
      )}
    </div>
  );
}

function ReferralPanel({
  referral,
  headingId,
  onExpand,
}: {
  referral: NonNullable<ShareCardProps["referral"]>;
  /** Parrainage seul (onglet « Partager ») : son titre est celui de la section. */
  headingId?: string;
  onExpand: () => void;
}) {
  const progress = referralProgress(referral.monthsThisYear);
  const code = referral.code.toUpperCase();
  return (
    <>
      <div className="flex flex-col gap-1">
        {headingId ? (
          <h2 id={headingId} className="text-[0.95rem] font-semibold">
            {t.title}
          </h2>
        ) : (
          <span className="text-[0.95rem] font-semibold">{t.title}</span>
        )}
        <p className="text-[0.78rem] text-white/75">{t.lead}</p>
      </div>
      <QrTile qr={referral.qr} label={t.qrAlt} onExpand={onExpand} />
      <p className="flex flex-col items-center gap-0.5">
        <span className="text-xs text-white/70">{s.referral.orCode}</span>
        <span className="text-2xl font-semibold tracking-[0.15em] select-all">{code}</span>
      </p>
      <p className="text-center text-[0.78rem] text-white/75">{s.referral.hint}</p>
      <div className="flex flex-col gap-2">
        <label htmlFor="lien-parrainage" className="sr-only">
          {t.linkLabel}
        </label>
        <input
          id="lien-parrainage"
          readOnly
          value={referral.link}
          onFocus={(e) => e.currentTarget.select()}
          className="min-h-10 min-w-0 rounded-input border border-white/20 bg-white/10 px-3 text-[0.8125rem] text-white"
        />
        <div className="grid grid-cols-2 gap-2">
          <CopyButton text={referral.link} />
          <WhatsAppLink href={whatsAppShareUrl(t.shareMessage(referral.link, code))} />
        </div>
      </div>
      <div className="flex flex-col gap-1 border-t border-white/15 pt-3" aria-live="polite">
        <p className="text-[0.8125rem] font-semibold">
          {t.joined(referral.joined)}
          {progress.earned > 0 && !progress.capped && (
            <span className="text-[#86efac]">
              {" · "}
              {t.thisYear(progress.earned, REFERRAL_MONTHS_PER_YEAR)}
            </span>
          )}
        </p>
        {progress.capped && (
          <p className="text-[0.8125rem] text-[#86efac]">{t.capped(REFERRAL_MONTHS_PER_YEAR)}</p>
        )}
        <p className="text-[0.8125rem]">
          <span className="font-semibold">{t.loyalty(referral.rewarded)}</span>
          <span className="text-white/70"> · {t.loyaltyHint}</span>
        </p>
      </div>
      {referral.referrals.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-[0.8125rem] font-semibold">{t.listTitle}</h3>
          <ul className="flex flex-col gap-1.5">
            {referral.referrals.map((row) => (
              <li
                key={row.id}
                className="flex flex-col gap-0.5 rounded-xl bg-white/10 px-3 py-2 text-[0.8125rem]"
              >
                <span className="truncate font-semibold">{row.nom}</span>
                <span className="text-xs text-white/70">
                  {t.joinedOn(dayFormat.format(new Date(row.created_at)))}
                </span>
                <span className={`text-xs font-semibold ${STEP_TONE[row.etape]}`}>
                  {t.steps[row.etape]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

/** QR code sur sa tuile blanche ; un clic l'agrandit. */
function QrTile({ qr, label, onExpand }: { qr: Qr; label: string; onExpand: () => void }) {
  return (
    <button
      type="button"
      aria-label={`${label}, ${s.expand}`}
      onClick={onExpand}
      className="self-center rounded-[1.25rem] bg-white p-3 transition-opacity hover:opacity-90 focus-visible:ring-4 focus-visible:ring-white/30 focus-visible:outline-none"
    >
      <QrSvg qr={qr} label={label} className="size-40" />
    </button>
  );
}

export function QrSvg({ qr, label, className }: { qr: Qr; label: string; className: string }) {
  return <BrandQr qr={qr} label={label} className={className} />;
}

/** « Copier le lien » ; le lien reste sélectionnable si le navigateur refuse la copie. */
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Copie refusée par le navigateur.
    }
  }
  return (
    <button type="button" onClick={copy} className={`${darkButton} bg-white/12 text-white`}>
      {copied ? (
        <Check aria-hidden="true" className="size-4 shrink-0" />
      ) : (
        <Copy aria-hidden="true" className="size-4 shrink-0" />
      )}
      {copied ? t.copied : t.copy}
    </button>
  );
}

/** Partage WhatsApp, au vert de WhatsApp. */
function WhatsAppLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t.whatsApp}
      className={`${darkButton} bg-[#25d366] text-white`}
    >
      <MessageCircle aria-hidden="true" className="size-4 shrink-0" />
      {s.whatsApp}
    </a>
  );
}
