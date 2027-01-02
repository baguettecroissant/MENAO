"use client";

import { subscriptionPayback } from "@menao/core";
import { ClipboardList, Eye, QrCode, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { PaperSheet } from "@/components/objects/paper-sheet";
import { KitPhoto, KITS } from "@/components/pro-landing/plans/kit-photo";
import { QrSvg } from "@/components/pro/share-card";
import { SunnyWall } from "@/components/site-decors/wall/sunny-wall";
import { buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { QrData } from "@/lib/qr";
import type { AnyRoute } from "@/lib/route";
import tablet from "./assets/tablette.avif";
import tabletSmall from "./assets/tablette-s.avif";
import "./show-artisan.css";

const t = fr.commercialField.show;
const calc = fr.pro.landing.calculator;
const euros = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  });

export type ShowTab = "demo" | "calcul" | "formules" | "inscription";
type Plan = { code: string; nom: string; monthlyCents: number; accroche: string | null };

const MARGINS = [10, 15, 20, 25, 30] as const;
const JOBS = [1500, 3000, 4500, 8000, 15000] as const;

const card = "rounded-card bg-surface/95 p-5 shadow-card md:p-6";
const title =
  "font-display text-[1.75rem] leading-tight font-bold tracking-tight md:text-[2.25rem]";
const quiet =
  "flex min-h-11 items-center justify-center rounded-full border px-1 text-sm font-bold focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none";
const choice = (on: boolean) =>
  `${quiet} ${on ? "border-foreground bg-foreground text-white" : "border-border bg-surface hover:border-border-strong"}`;

/**
 * Écran « Montrer à l'artisan » (ADR 0394 ; aux couleurs du site depuis F-356, ADR 0538) : 4 onglets
 * en plein écran, sur le mur au soleil. La tablette avec le vrai espace artisan, le calcul sur une
 * feuille, ce qu'on emporte avec chaque formule, le code à scanner. Le calcul reprend
 * subscriptionPayback (@menao/core), comme le calculateur de /pro/formules, avec la même note :
 * aucune promesse de volume de demandes.
 */
export function ShowArtisan({
  initialTab,
  plans,
  link,
  qr,
  signupDemo,
}: {
  initialTab: ShowTab;
  plans: Plan[];
  link: string | null;
  qr: QrData | null;
  /** Inscription de démonstration (ADR 0522) : commercial actif ou équipe. */
  signupDemo: boolean;
}) {
  // Un seul titre principal par onglet : celui de la première carte.
  const DemoHeading = signupDemo ? "h2" : "h1";
  const router = useRouter();
  const [tab, setTab] = useState<ShowTab>(initialTab);
  const [job, setJob] = useState(4500);
  const [margin, setMargin] = useState(20);
  const [code, setCode] = useState(plans[0]?.code ?? "");
  const plan = plans.find((p) => p.code === code) ?? plans[0];
  const result = plan ? subscriptionPayback(plan.monthlyCents, job * 100, margin) : null;

  // L'objet de la formule, dans l'ordre des offres : la caisse, la servante, le fourgon.
  const kitOf = (code: string) => KITS[plans.findIndex((p) => p.code === code)] ?? null;
  const kit = plan ? kitOf(plan.code) : null;

  return (
    <main>
      <SunnyWall color="255 236 210" className="sa-page">
        <div className="mx-auto flex w-full max-w-lg flex-col gap-5 px-4 pt-5 pb-10 md:max-w-5xl md:gap-8 md:px-8 md:pt-7 3xl:max-w-7xl">
          <div className="flex items-center justify-between gap-6">
            <Logo />
            <button
              type="button"
              aria-label={t.close}
              onClick={() =>
                window.history.length > 1 ? router.back() : router.push("/commercial/tournee")
              }
              className="inline-flex size-11 items-center justify-center rounded-full bg-surface shadow-card focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>
          <div
            role="tablist"
            aria-label={t.label}
            className="flex gap-1 rounded-full bg-surface p-1 shadow-card md:w-full md:max-w-xl md:self-center"
          >
            {(Object.keys(t.tabs) as ShowTab[]).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={`min-h-11 flex-auto rounded-full px-1.5 text-[0.8125rem] font-bold whitespace-nowrap focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none md:text-[0.9375rem] ${tab === key ? "bg-foreground text-white" : "text-label hover:bg-background"}`}
              >
                {t.tabs[key]}
              </button>
            ))}
          </div>

          {tab === "demo" && (
            <section
              className="flex flex-col gap-6 md:grid md:grid-cols-[1.45fr_1fr] md:items-center md:gap-10"
              role="tabpanel"
            >
              <Link
                href={"/pro/decouvrir/tableau-de-bord" as AnyRoute}
                aria-hidden="true"
                tabIndex={-1}
                className="sa-tablet"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4) */}
                <img
                  src={tablet.src}
                  srcSet={`${tabletSmall.src} 684w, ${tablet.src} 1368w`}
                  sizes="(min-width: 48rem) 36rem, 92vw"
                  width={1368}
                  height={899}
                  alt=""
                />
              </Link>
              <div className="flex flex-col gap-3 md:gap-4">
                {signupDemo && (
                  <div className={`${card} flex flex-col gap-4`}>
                    <div className="flex flex-col gap-1">
                      <h1 className="font-display text-[1.4375rem] leading-tight font-bold tracking-tight">
                        {t.signupDemoTitle}
                      </h1>
                      <p className="text-[0.90625rem] text-label">{t.signupDemoText}</p>
                    </div>
                    {/* Route qui pose le cookie de la démonstration : navigation complète. */}
                    {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                    <a href="/pro/onboarding/demonstration" className={buttonClasses({})}>
                      <ClipboardList aria-hidden="true" className="size-5" />
                      {t.signupDemoOpen}
                    </a>
                  </div>
                )}
                <div className={`${card} flex flex-col gap-4`}>
                  <div className="flex flex-col gap-1">
                    <DemoHeading className="font-display text-[1.4375rem] leading-tight font-bold tracking-tight">
                      {t.demoTitle}
                    </DemoHeading>
                    <p className="text-[0.90625rem] text-label">{t.demoText}</p>
                  </div>
                  <Link
                    href={"/pro/decouvrir/tableau-de-bord" as AnyRoute}
                    className={buttonClasses({ variant: signupDemo ? "secondary" : "primary" })}
                  >
                    <Eye aria-hidden="true" className="size-5" />
                    {t.demoOpen}
                  </Link>
                </div>
              </div>
            </section>
          )}

          {tab === "calcul" && plan && (
            <section
              className="flex flex-col gap-5 md:grid md:grid-cols-2 md:items-start md:gap-x-10"
              role="tabpanel"
            >
              <div className="flex flex-col gap-4">
                <h1 className={title}>{t.calcTitle}</h1>
                {plans.length > 1 && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {plans.map((p) => (
                      <button
                        key={p.code}
                        type="button"
                        aria-pressed={p.code === plan.code}
                        onClick={() => setCode(p.code)}
                        className={choice(p.code === plan.code)}
                      >
                        {p.nom}
                      </button>
                    ))}
                  </div>
                )}
                {kit && (
                  // Tablette couchée : les montants à toucher d'abord, la photo dessous.
                  <div className="overflow-clip rounded-card shadow-card max-md:hidden [@media(max-height:52rem)]:order-last">
                    <KitPhoto key={kit} kit={kit} />
                  </div>
                )}
                <p className="text-sm font-semibold text-label">{t.job}</p>
                <div className="-mt-2 grid grid-cols-5 gap-1.5">
                  {JOBS.map((j) => (
                    <button
                      key={j}
                      type="button"
                      aria-pressed={job === j}
                      onClick={() => setJob(j)}
                      className={choice(job === j)}
                    >
                      {(j / 1000).toLocaleString("fr-FR")} k€
                    </button>
                  ))}
                </div>
                <p className="text-sm font-semibold text-label">{t.margin}</p>
                <div className="-mt-2 grid grid-cols-5 gap-1.5">
                  {MARGINS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={margin === m}
                      onClick={() => setMargin(m)}
                      className={choice(margin === m)}
                    >
                      {m} %
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-6 md:gap-8 md:pt-3">
                <PaperSheet className="px-5 pt-5 pb-6 pl-9 md:px-9 md:pt-8 md:pb-9 md:pl-12">
                  <dl className="flex flex-col">
                    <div className="flex items-baseline justify-between gap-3 py-3">
                      <dt className="text-[0.9375rem] text-label">{t.marginPerJob}</dt>
                      <dd className="font-display text-xl font-bold md:text-2xl">
                        {result ? euros(result.marginCents) : "—"}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-3 border-t border-border py-3">
                      <dt className="text-[0.9375rem] text-label">{t.plan(plan.nom)}</dt>
                      <dd className="font-display text-xl font-bold md:text-2xl">
                        {t.perMonth(euros(plan.monthlyCents))}
                      </dd>
                    </div>
                    <div className="flex flex-col gap-1.5 border-t border-border pt-4">
                      <dt className="text-[0.9375rem] text-label">{t.paidBy(plan.nom)}</dt>
                      <dd className="sa-result font-display text-[1.875rem] text-balance leading-tight font-bold tracking-tight text-success md:text-[2.5rem]">
                        {result
                          ? result.kind === "every"
                            ? calc.every(result.months)
                            : calc.perMonth(result.jobs)
                          : "—"}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-5 text-xs text-label">{t.calcNote}</p>
                </PaperSheet>
                <button
                  type="button"
                  onClick={() => setTab("inscription")}
                  className={buttonClasses({})}
                >
                  <QrCode aria-hidden="true" className="size-5" />
                  {t.signupCta}
                </button>
              </div>
            </section>
          )}

          {tab === "formules" && (
            <section className="flex flex-col gap-4 md:gap-6" role="tabpanel">
              <h1 className={title}>{t.plansTitle}</h1>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-5">
                {plans.map((p, i) => {
                  const own = kitOf(p.code);
                  return (
                    <div
                      key={p.code}
                      className="flex flex-col overflow-clip rounded-card bg-surface shadow-card"
                    >
                      {own && <KitPhoto kit={own} wait={i * 180} />}
                      <div className="flex flex-col gap-1.5 p-5">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <span className="font-display text-xl font-bold tracking-tight">
                            {p.nom}
                          </span>
                          <span className="font-display text-xl font-bold tracking-tight">
                            {t.perMonth(euros(p.monthlyCents))}
                          </span>
                        </div>
                        {p.accroche && <p className="text-sm text-label">{p.accroche}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="text-sm text-label">{t.plansNote}</p>
            </section>
          )}

          {tab === "inscription" && (
            <section
              className="flex flex-col items-center gap-5 text-center md:grid md:grid-cols-2 md:gap-14 md:text-left"
              role="tabpanel"
            >
              <h1 className={`${title} md:col-start-1 md:row-start-1 md:self-end`}>
                {t.signupTitle}
              </h1>
              {qr && link ? (
                <>
                  <div className="sa-panel w-full max-w-80 md:col-start-2 md:row-span-2 md:row-start-1 md:max-w-md md:justify-self-center">
                    <QrSvg qr={qr} label={t.signupTitle} className="aspect-square w-full" />
                  </div>
                  <div className="flex flex-col gap-2 md:col-start-1 md:row-start-2 md:-mt-9 md:self-start">
                    <p className="text-[0.9375rem] text-label md:text-lg">{t.signupText}</p>
                    <p className="text-sm break-all text-label">{link}</p>
                  </div>
                </>
              ) : (
                <p className="text-[0.9375rem] text-label">{t.noCode}</p>
              )}
            </section>
          )}
        </div>
      </SunnyWall>
    </main>
  );
}
