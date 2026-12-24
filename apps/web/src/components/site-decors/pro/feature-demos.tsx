import type { ComponentType, CSSProperties } from "react";
import { Check, FileText, Image as Photo, ReceiptText } from "lucide-react";
import { Rolling } from "@/components/pro-landing/rolling";
import { ScreenPhone } from "@/components/pro-landing/screen-phone";
import {
  AgendaDemo,
  DemoPanel,
  DictationDemo,
  InvoiceDemo,
  PaymentDemo,
  QuoteDemo,
  SignatureDemo,
} from "@/components/pro-landing/tool-demos";
import { fr } from "@/i18n/fr";
import type { ProFeatureSlug } from "@/lib/site/pro-features";
import paiement from "./assets/ecran-acompte.webp";
import "./pro.css";

/*
 * Une démonstration par étape des pages de fonctions (F-03) : valeurs d'exemple, dessinées en code,
 * jouées une fois à l'arrivée à l'écran. Décoratives : le texte de l'étape dit tout.
 */

const v = fr.pro.landing.featureVisuals;
const a = fr.pro.landing.agents;
const at = (ms: number) => ({ "--d": ms }) as CSSProperties;
const WAVE = [30, 55, 90, 62, 38, 72, 100, 58, 34, 66, 88, 48, 28, 60, 82, 44];

/** Réglages de la secrétaire, allumés un à un. */
function SettingsDemo() {
  return (
    <DemoPanel className="bg-surface">
      <ul className="mx-auto w-full max-w-[30rem]">
        {v.settings.map((label, i) => (
          <li
            key={label}
            className="flex items-center justify-between gap-4 border-b border-foreground/10 py-4 text-lg font-semibold last:border-0 lg:py-6 lg:text-2xl"
          >
            {label}
            <span className="fd-switch" style={at(350 + i * 320)} />
          </li>
        ))}
      </ul>
    </DemoPanel>
  );
}

/** Manon répond : l'appel, la voix, puis ce qu'elle a noté. */
function CallDemo() {
  const words = a.callText.split(" ");
  return (
    <DemoPanel className="gap-6 bg-primary-strong text-white lg:gap-8">
      <div className="flex items-center gap-4 lg:gap-6">
        <span className="relative flex size-16 shrink-0 items-center justify-center lg:size-20">
          <span className="pl-ring absolute inset-0 rounded-full bg-white/70" />
          <span className="pl-ring absolute inset-0 rounded-full bg-white/70" style={at(500)} />
          <span className="relative flex size-full items-center justify-center rounded-full bg-white font-display text-2xl font-bold text-primary-strong lg:text-3xl">
            {a.callTitle.charAt(0)}
          </span>
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="font-display text-xl font-bold tracking-tight lg:text-2xl">
            {a.callTitle}
          </span>
          <span className="text-[0.9375rem] text-white/85">{a.callMeta}</span>
        </span>
        <span className="ml-auto hidden h-12 items-center gap-1 sm:flex">
          {WAVE.map((height, i) => (
            <span
              key={i}
              className="pl-voice w-1 rounded-full bg-white/85"
              style={{ height: `${height}%`, "--v": (i * 7) % 11 } as CSSProperties}
            />
          ))}
        </span>
      </div>
      <p className="font-display text-[1.375rem] leading-[1.28] font-semibold tracking-[-0.015em] text-pretty lg:text-[1.875rem]">
        {words.map((word, i) => (
          <span key={i} className="pl-word" style={at(600 + i * 110)}>
            {word}{" "}
          </span>
        ))}
      </p>
      <span
        className="pl-pop flex items-center gap-2 self-start rounded-full bg-white px-4 py-2 font-semibold text-success"
        style={at(800 + words.length * 110)}
      >
        <Check strokeWidth={3} className="size-4" />
        {a.callStatus}
      </span>
    </DemoPanel>
  );
}

/** L'acompte réglé au curseur, et ce que cela donne en euros. */
function ShareDemo() {
  return (
    <DemoPanel className="gap-7 bg-surface lg:gap-10">
      <span className="flex items-baseline justify-center" style={at(250)}>
        <Rolling
          value={v.share}
          className="font-display text-[5.5rem] leading-none font-bold tracking-[-0.06em] lg:text-[8.5rem]"
        />
      </span>
      <span
        className="fd-track relative mx-auto h-3 w-full max-w-[32rem] rounded-full bg-primary-soft"
        style={{ "--share": "30%" } as CSSProperties}
      >
        <span className="absolute inset-y-0 left-0 rounded-full bg-primary">
          <span className="absolute top-1/2 right-0 size-8 translate-x-1/2 -translate-y-1/2 rounded-full border-[5px] border-primary bg-white shadow-[0_6px_16px_rgb(20_40_120/0.35)]" />
        </span>
      </span>
      <ul className="mx-auto w-full max-w-[32rem]">
        {v.shareRows.map((row, i) => (
          <li
            key={row.label}
            className="flex items-baseline justify-between gap-4 border-t border-foreground/10 py-3 text-base lg:text-lg"
          >
            <span className="text-label">{row.label}</span>
            <span
              className={`font-semibold whitespace-nowrap tabular-nums ${i ? "text-primary-strong" : ""}`}
            >
              {row.value}
            </span>
          </li>
        ))}
      </ul>
    </DemoPanel>
  );
}

/** Le vrai écran de paiement du client. */
function PayDemo() {
  return (
    <DemoPanel className="items-center bg-[#d5e0ff]">
      <div className="pl-in absolute top-8 w-[15rem] sm:top-10 lg:w-[19rem]">
        <ScreenPhone screen={paiement} alt="" />
      </div>
    </DemoPanel>
  );
}

/** Le ticket photographié, puis les montants lus. */
function ReceiptDemo() {
  return (
    <DemoPanel className="items-center bg-[#fff3d9]">
      <div className="relative w-full max-w-[21rem] drop-shadow-[0_14px_20px_rgb(90_60_0/0.16)] lg:max-w-[25rem]">
        <div className="fd-ticket relative overflow-hidden bg-surface px-6 pt-7 lg:px-8 lg:pt-9">
          {[86, 58, 72].map((width) => (
            <span
              key={width}
              className="mb-3 block h-2.5 rounded-full bg-foreground/10"
              style={{ width: `${width}%` }}
            />
          ))}
          <ul className="mt-5 border-t border-dashed border-foreground/25">
            {a.receiptRows.map((row, i) => (
              <li
                key={row.label}
                className="pl-in flex items-baseline justify-between gap-4 border-b border-foreground/10 py-3.5 lg:py-4 lg:text-lg"
                style={at(1000 + i * 350)}
              >
                <span className="text-label">{row.label}</span>
                <span className="font-semibold whitespace-nowrap tabular-nums">{row.value}</span>
              </li>
            ))}
          </ul>
          <span className="fd-scan" />
        </div>
      </div>
      <span
        className="pl-pop absolute right-5 bottom-5 flex items-center gap-2 rounded-full bg-success px-4 py-2 font-semibold text-white sm:right-8 sm:bottom-8"
        style={at(1900)}
      >
        <Check strokeWidth={3} className="size-4" />
        {a.receiptTitle}
      </span>
    </DemoPanel>
  );
}

/** Les pièces du mois partent chez le comptable. */
function AccountantDemo() {
  const icons = [FileText, ReceiptText, Photo];
  return (
    <DemoPanel className="items-center gap-8 bg-surface lg:gap-12">
      <span className="flex gap-3 lg:gap-5">
        {v.files.map((label, i) => {
          const Icon = icons[i] ?? FileText;
          return (
            <span
              key={label}
              className="pl-in flex aspect-[3/4] w-[5.75rem] flex-col justify-between rounded-2xl bg-background p-3 shadow-[0_18px_40px_-18px_rgb(17_23_40/0.4)] sm:w-32 sm:p-4 lg:w-40 lg:p-5"
              style={at(200 + i * 240)}
            >
              <span className="flex size-9 items-center justify-center rounded-xl bg-primary-soft text-primary lg:size-12">
                <Icon className="size-5 lg:size-6" />
              </span>
              <span className="text-[0.8125rem] font-bold sm:text-base lg:text-lg">{label}</span>
            </span>
          );
        })}
      </span>
      <span
        className="pl-pop flex items-center gap-2 rounded-full bg-success-soft px-5 py-2.5 font-semibold text-success lg:text-lg"
        style={at(1250)}
      >
        <Check strokeWidth={3} className="size-4" />
        {a.receiptStatus}
      </span>
    </DemoPanel>
  );
}

export const FEATURE_DEMOS: Record<ProFeatureSlug, readonly ComponentType[]> = {
  "logiciel-devis": [DictationDemo, QuoteDemo, () => <SignatureDemo large />],
  "secretaire-telephonique": [SettingsDemo, CallDemo, () => <AgendaDemo large />],
  "acompte-en-ligne": [ShareDemo, PayDemo, () => <PaymentDemo large />],
  facturation: [() => <InvoiceDemo large />, ReceiptDemo, AccountantDemo],
};
