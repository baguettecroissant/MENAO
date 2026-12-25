import { ArrowRight, ChevronRight } from "lucide-react";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";
import { SiteAnalytics } from "@/components/site/analytics";
import { fr } from "@/i18n/fr";

const t = fr.qrLanding;

export const metadata: Metadata = {
  title: t.metaTitle,
  description: t.metaDescription,
  alternates: { canonical: "/go" },
  // Page d'arrivée du QR code : utile aux personnes qui scannent, pas aux moteurs de recherche.
  robots: { index: false, follow: true },
};

export const viewport: Viewport = { themeColor: "#0d1430" };

const CHOICES = [
  {
    href: "/pro",
    title: t.artisan,
    text: t.artisanText,
    image: "/images/go/artisan.webp",
    imageLarge: "/images/go/artisan-grand.webp",
    primary: true,
  },
  {
    href: "/",
    title: t.client,
    text: t.clientText,
    image: "/images/go/particulier.webp",
    imageLarge: "/images/go/particulier-grand.webp",
    primary: false,
  },
] as const;

/**
 * Page du QR code des autocollants (F-281, ADR 0477) : version « Nuit » du lot 109. Celui qui
 * vient de scanner choisit d'un pouce entre l'espace artisan et l'accueil des particuliers. Page
 * statique, hors en-tête et pied du site, non indexée.
 */
export default function QrLandingPage() {
  return (
    <main className="relative flex min-h-dvh flex-1 flex-col overflow-hidden bg-[#0d1430] text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_60%_at_80%_0%,rgba(72,105,246,0.55)_0%,rgba(13,20,48,0)_60%),radial-gradient(90%_50%_at_0%_100%,rgba(244,183,64,0.22)_0%,rgba(13,20,48,0)_60%)]"
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 30 26"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="pointer-events-none absolute top-40 -right-20 w-[22rem] text-white/[0.07] lg:top-24 lg:-right-32 lg:w-[46rem] lg:text-white/[0.05]"
      >
        <polyline points="8 10 15 4 22 10" />
        <path d="M4 15c3 6 19 6 22 0" />
      </svg>

      {/* Téléphone (la page de celui qui scanne) : inchangée sur ordinateur, masquée à partir de lg. */}
      <div className="relative mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-10 pb-12 lg:hidden">
        <Link href="/" aria-label={t.logo} className="inline-flex items-center gap-2 self-start">
          <LogoMark tone="white" className="h-7 w-8" />
          <span className="font-display text-[1.6rem] leading-none font-extrabold tracking-[-0.05em]">
            menao
          </span>
        </Link>

        <div className="mt-auto flex flex-col gap-3 pt-16">
          <p className="text-[15px] font-semibold text-[#F4B740]">{t.eyebrow}</p>
          <h1 className="font-display text-[2.9rem] leading-[0.98] font-extrabold tracking-[-0.03em]">
            {t.title}
          </h1>
        </div>

        <ul className="mt-8 flex flex-col gap-3.5">
          {CHOICES.map((c) => (
            <li key={c.href}>
              <Link
                href={c.href}
                className={`group flex items-center gap-4 rounded-[26px] p-3 pr-4 transition-transform duration-200 active:scale-[0.98] ${
                  c.primary
                    ? "bg-[#4869f6] shadow-[0_22px_40px_-22px_rgba(72,105,246,1)]"
                    : "border border-white/15 bg-white/[0.06] backdrop-blur"
                }`}
              >
                {/* Photo décorative (le titre dit déjà tout), WebP précompressé dans public/images/go. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={c.image}
                  alt=""
                  width={96}
                  height={116}
                  className="h-[116px] w-24 flex-none rounded-[18px] object-cover"
                />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="font-display text-2xl leading-tight font-extrabold">
                    {c.title}
                  </span>
                  <span className={`text-sm leading-snug ${c.primary ? "" : "text-white/80"}`}>
                    {c.text}
                  </span>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-6 flex-none opacity-90 transition-transform group-hover:translate-x-0.5"
                />
              </Link>
            </li>
          ))}
        </ul>
      </div>

      {/* Ordinateur (F-281) : deux grandes cartes photo côte à côte. */}
      <div className="relative mx-auto hidden w-full max-w-6xl flex-1 flex-col px-10 pt-10 pb-14 lg:flex">
        <Link href="/" aria-label={t.logo} className="inline-flex items-center gap-2.5 self-start">
          <LogoMark tone="white" className="h-8 w-9" />
          <span className="font-display text-[1.9rem] leading-none font-extrabold tracking-[-0.05em]">
            menao
          </span>
        </Link>

        <div className="mt-auto flex flex-col gap-4 pt-14">
          <p className="text-lg font-semibold text-[#F4B740]">{t.eyebrow}</p>
          <h1 className="font-display text-[5.5rem] leading-[0.92] font-extrabold tracking-[-0.04em]">
            {t.title}
          </h1>
        </div>

        <ul className="mt-12 grid grid-cols-2 gap-6">
          {CHOICES.map((c) => (
            <li key={c.href}>
              <Link
                href={c.href}
                className={`group relative flex h-[min(58vh,540px)] min-h-[380px] flex-col justify-end overflow-hidden rounded-[36px] p-8 transition duration-300 hover:-translate-y-1 ${
                  c.primary
                    ? "shadow-[0_40px_80px_-40px_rgba(72,105,246,0.9)] ring-2 ring-[#4869f6]"
                    : "shadow-[0_40px_80px_-40px_rgba(0,0,0,0.8)] ring-1 ring-white/15"
                }`}
              >
                {/* Photo décorative, WebP précompressé dans public/images/go. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={c.imageLarge}
                  alt=""
                  width={800}
                  height={1200}
                  loading="lazy"
                  className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                />
                <span
                  aria-hidden="true"
                  className={`absolute inset-0 ${
                    c.primary
                      ? "bg-[linear-gradient(180deg,rgba(13,20,48,0.05)_25%,rgba(13,20,48,0.55)_55%,rgba(42,63,170,0.96)_100%)]"
                      : "bg-[linear-gradient(180deg,rgba(13,20,48,0.05)_25%,rgba(13,20,48,0.6)_55%,rgba(13,20,48,0.97)_100%)]"
                  }`}
                />
                <span className="relative flex items-end justify-between gap-6">
                  <span className="flex max-w-md flex-col gap-2">
                    <span className="font-display text-5xl leading-none font-extrabold tracking-[-0.03em]">
                      {c.title}
                    </span>
                    <span className="text-lg leading-snug text-balance text-white/85">
                      {c.text}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`flex size-16 flex-none items-center justify-center rounded-full transition-transform duration-300 group-hover:translate-x-1 ${
                      c.primary ? "bg-[#4869f6] text-white" : "bg-white text-[#0d1430]"
                    }`}
                  >
                    <ArrowRight className="size-7" />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <SiteAnalytics />
    </main>
  );
}
