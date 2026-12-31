import type { CSSProperties, ReactNode } from "react";
import { Check, FileText, Landmark, Mic, Star, UserRound } from "lucide-react";
import { fr } from "@/i18n/fr";
import { InView } from "./in-view";
import { Rolling } from "./rolling";
import { ScreenPhone } from "./screen-phone";
import demande from "./screens/demande.webp";
import { SIGNATURE } from "./signature";

/*
 * Petites démonstrations de la partie « Tout-en-un » (F-348) : valeurs d'exemple, dessinées en
 * code, jouées une fois à l'arrivée à l'écran. Décoratives : le texte de chaque carte dit tout.
 */

const v = fr.pro.landing.featureVisuals;
const voice = fr.pro.landing.features.voice;
const request = fr.pro.landing.features.request;

const at = (ms: number, more: Record<string, string | number> = {}) =>
  ({ "--d": ms, ...more }) as CSSProperties;

// Forme de la voix : deux phrases, donc deux souffles.
const WAVE = Array.from({ length: 56 }, (_, i) => {
  const breath = Math.abs(Math.sin((i / 56) * Math.PI * 2.05)) ** 0.7;
  const grain = 0.55 + 0.45 * Math.abs(Math.sin(i * 12.9898) * 0.6 + Math.sin(i * 4.1) * 0.4);
  return Math.round(14 + 86 * breath * grain);
});

const WORDS = voice.transcript.split(" ");
const START = 500;
const STEP = 150;

/** La voix, puis les mots qui s'écrivent. */
function Dictation() {
  return (
    <>
      <div className="flex items-center gap-4 sm:gap-6">
        <span className="relative flex size-16 shrink-0 items-center justify-center rounded-full bg-primary text-white sm:size-20">
          <span className="pl-ring absolute inset-0 rounded-full bg-primary" />
          <span className="pl-ring absolute inset-0 rounded-full bg-primary" style={at(500)} />
          <Mic className="relative size-7 sm:size-9" />
        </span>
        <span className="flex h-16 min-w-0 flex-1 items-center gap-[0.1875rem] overflow-hidden sm:h-20 sm:gap-1">
          {WAVE.map((height, i) => (
            <span
              key={i}
              className="pl-voice min-w-[0.1875rem] flex-1 rounded-full bg-primary/85 max-sm:nth-[n+34]:hidden"
              style={{ height: `${height}%`, "--v": (i * 7) % 11 } as CSSProperties}
            />
          ))}
        </span>
      </div>
      <p className="font-display text-[1.375rem] leading-[1.28] font-semibold tracking-[-0.015em] text-pretty sm:text-[1.75rem]">
        {WORDS.map((word, i) => (
          <span
            key={i}
            className={`pl-word ${/^\d|^euros/.test(word) ? "text-primary-strong" : ""}`}
            style={at(START + i * STEP)}
          >
            {word}{" "}
          </span>
        ))}
      </p>
    </>
  );
}

/** Les lignes chiffrées et le total, à partir de `from` (ms). */
function QuoteLines({ from }: { from: number }) {
  return (
    <>
      {voice.lines.map((line, i) => (
        <span
          key={line.label}
          className="pl-in flex items-baseline gap-3 border-b border-foreground/10 py-3.5 text-[0.9375rem] sm:text-base"
          style={at(from + i * 260)}
        >
          <span className="min-w-0 flex-1 font-medium">{line.label}</span>
          <span className="text-muted-foreground max-sm:hidden">{line.qty}</span>
          <span className="w-20 shrink-0 text-right font-semibold whitespace-nowrap tabular-nums sm:w-24">
            {line.amount}
          </span>
        </span>
      ))}
      <span className="pl-in flex items-center justify-between gap-3 py-3.5" style={at(from + 560)}>
        <span className="font-semibold">{voice.totalLabel}</span>
        <span style={at(from + 620)}>
          <Rolling
            value={voice.total}
            className="font-display text-[1.75rem] font-bold tracking-[-0.03em] sm:text-[2.125rem]"
          />
        </span>
      </span>
    </>
  );
}

/** La dictée : la voix, les mots, puis les lignes chiffrées et le total. */
export function VoiceDemo() {
  return (
    <InView aria-hidden="true" className="flex flex-col gap-6 lg:gap-7">
      <Dictation />
      <div className="flex flex-col rounded-[1.25rem] bg-background px-4 sm:px-6">
        <QuoteLines from={START + WORDS.length * STEP} />
      </div>
    </InView>
  );
}

/** Grand panneau d'une étape (pages de fonctions, F-03). */
export function DemoPanel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <InView
      aria-hidden="true"
      amount={0.45}
      className={`relative flex min-h-[21rem] flex-col justify-center overflow-hidden rounded-[2rem] p-5 sm:p-10 lg:min-h-[28rem] ${className}`}
    >
      {children}
    </InView>
  );
}

/** La dictée seule. */
export function DictationDemo() {
  return (
    <DemoPanel className="gap-6 bg-surface lg:gap-8">
      <Dictation />
    </DemoPanel>
  );
}

/** Le devis mis en forme, seul. */
export function QuoteDemo() {
  return (
    <DemoPanel className="bg-[#d5e0ff]">
      <div className="flex flex-col rounded-[1.5rem] bg-surface px-5 py-2 shadow-[0_24px_60px_-20px_rgb(20_40_120/0.35)] sm:px-8 sm:py-4">
        <QuoteLines from={250} />
      </div>
    </DemoPanel>
  );
}

/** La demande dans l'appli : le vrai écran, et ce qui est déjà vérifié avant d'accepter. */
export function RequestDemo() {
  const places = [
    "top-[4%] -left-2 sm:-left-[7%]",
    "top-[21%] -right-2 sm:-right-[8%]",
    "top-[43%] -left-2 sm:-left-[7%]",
    "top-[68%] -right-2 sm:-right-[7%]",
  ];
  return (
    <InView
      aria-hidden="true"
      className="relative mx-auto h-[25rem] w-full max-w-[26rem] sm:h-[28rem]"
    >
      <div className="pl-in absolute inset-x-0 top-0 mx-auto w-[58%] sm:w-[60%]">
        <ScreenPhone screen={demande} alt="" />
      </div>
      {request.checks.map((check, i) => (
        <span
          key={check}
          className={`pl-pop absolute flex items-center gap-2 rounded-full bg-surface py-2 pr-4 pl-2 text-sm font-semibold whitespace-nowrap shadow-[0_12px_30px_-6px_rgb(20_40_120/0.35)] sm:text-[0.9375rem] ${places[i] ?? ""}`}
          style={at(550 + i * 330)}
        >
          <span className="flex size-6 items-center justify-center rounded-full bg-success text-white">
            <Check strokeWidth={3} className="size-3.5" />
          </span>
          {check}
        </span>
      ))}
    </InView>
  );
}

/** `large` : la même démonstration en grand panneau, sur les pages de fonctions (F-03). */
type DemoProps = { large?: boolean };

function Stage({
  children,
  className = "",
  large = false,
  ground = "bg-surface",
}: DemoProps & { children: ReactNode; className?: string; ground?: string }) {
  if (large)
    return (
      <DemoPanel className={`items-center ${ground}`}>
        <div
          className={`relative flex h-52 w-[17rem] shrink-0 scale-[1.12] items-center justify-center bg-transparent! sm:w-[19rem] sm:scale-[1.45] lg:scale-[1.6] ${className}`}
        >
          {children}
        </div>
      </DemoPanel>
    );
  return (
    <InView
      aria-hidden="true"
      amount={0.6}
      className={`relative flex h-52 items-center justify-center overflow-hidden rounded-[1.25rem] px-5 ${className}`}
    >
      {children}
    </InView>
  );
}

export function SignatureDemo({ large }: DemoProps) {
  return (
    <Stage large={large} className="flex-col gap-1 bg-background">
      <svg viewBox="0 0 222 100" className="h-[6.25rem] w-auto overflow-visible" fill="none">
        {SIGNATURE.map((stroke, i) => (
          <path
            key={stroke}
            d={stroke}
            pathLength={1}
            className="pl-draw"
            stroke="var(--color-primary-strong)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={at(250 + i * 1600, { "--t": i ? "0.35s" : "1.6s" })}
          />
        ))}
      </svg>
      <span className="text-sm text-muted-foreground">{v.signedBy}</span>
      <span
        className="pl-pop mt-1 flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1.5 text-[0.8125rem] font-semibold text-success"
        style={at(2300)}
      >
        <Check strokeWidth={3} className="size-3.5" />
        {v.codeOk}
      </span>
    </Stage>
  );
}

export function PaymentDemo({ large }: DemoProps) {
  return (
    <Stage
      large={large}
      ground="bg-primary-strong text-white"
      className="flex-col gap-6 bg-white/12"
    >
      <span className="flex w-full max-w-[17rem] items-center gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white text-primary-strong">
          <UserRound className="size-6" />
        </span>
        <span className="relative h-0 flex-1 border-t-2 border-dashed border-white/60">
          <span
            className="pl-pay absolute -top-[0.8125rem] -ml-3 flex size-6 items-center justify-center rounded-full bg-[#ffd15c] text-xs font-bold text-[#6b4700]"
            style={at(350)}
          >
            €
          </span>
        </span>
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white text-primary-strong">
          <Landmark className="size-6" />
        </span>
      </span>
      <span className="flex flex-col items-center gap-1.5 text-center" style={at(1450)}>
        <Rolling
          value={v.deposit}
          className="font-display text-[2.375rem] leading-none font-bold tracking-[-0.04em] [--roll:#fff]"
        />
        <span className="text-sm text-white">{v.depositNote}</span>
      </span>
    </Stage>
  );
}

export function AgendaDemo({ large }: DemoProps) {
  const hours = ["", "", "", ""];
  const rows = [
    { top: "9%", height: "33%", tone: "bg-primary text-white" },
    { top: "55%", height: "34%", tone: "bg-[#ffe2b8] text-[#6b4700]" },
  ];
  return (
    <Stage large={large} className="bg-background">
      <span className="absolute inset-0 flex flex-col justify-evenly">
        {hours.map((_, i) => (
          <span key={i} className="h-px bg-foreground/8" />
        ))}
      </span>
      {v.agenda.map((slot, i) => (
        <span
          key={slot.time}
          className={`pl-in absolute right-5 left-5 flex items-center gap-3 rounded-2xl px-4 ${rows[i]?.tone ?? ""}`}
          style={{ ...at(200 + i * 380), top: rows[i]?.top, height: rows[i]?.height }}
        >
          <span className="font-display text-lg font-bold tabular-nums">{slot.time}</span>
          <span className="text-[0.9375rem] font-semibold">{slot.label}</span>
        </span>
      ))}
    </Stage>
  );
}

function ReportDemo() {
  return (
    <Stage className="items-end bg-background">
      <span className="flex h-[88%] w-[13.5rem] flex-col gap-4 rounded-t-2xl bg-surface px-5 pt-5 shadow-[0_10px_40px_-10px_rgb(17_23_40/0.2)]">
        {[72, 88, 60].map((width, i) => (
          <span key={width} className="flex items-center gap-3">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-success-soft text-success">
              <svg viewBox="0 0 16 16" className="size-4" fill="none">
                <path
                  d="M3.5 8.5 6.6 11.6 12.5 5"
                  pathLength={1}
                  className="pl-draw"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={at(250 + i * 280, { "--t": "0.35s" })}
                />
              </svg>
            </span>
            <span className="h-2.5 rounded-full bg-foreground/10" style={{ width: `${width}%` }} />
          </span>
        ))}
      </span>
      <span
        className="pl-stamp absolute bottom-6 rounded-xl border-[2.5px] border-success bg-surface px-4 py-2 text-[0.9375rem] font-bold whitespace-nowrap text-success"
        style={at(1250)}
      >
        {v.pv}
      </span>
    </Stage>
  );
}

export function InvoiceDemo({ large }: DemoProps) {
  const poses = [
    "rotate(-7deg) translate(-3.1rem, 0.6rem)",
    "rotate(5deg) translate(3rem, 1.1rem)",
  ];
  return (
    <Stage large={large} ground="bg-[#d5e0ff]" className="bg-background">
      {v.invoices.map((invoice, i) => (
        <span
          key={invoice.ref}
          className="pl-fan absolute flex h-44 w-36 flex-col gap-2 rounded-2xl bg-surface p-4 shadow-[0_16px_40px_-12px_rgb(17_23_40/0.28)]"
          style={{ ...at(200 + i * 160), transform: poses[i] }}
        >
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary-soft text-primary">
            <FileText className="size-4" />
          </span>
          <span className="text-[0.8125rem] leading-tight font-bold">{invoice.title}</span>
          <span className="text-xs text-muted-foreground">{invoice.ref}</span>
          <span className="mt-auto h-2 w-[85%] rounded-full bg-foreground/8" />
          <span className="h-2 w-[60%] rounded-full bg-foreground/8" />
        </span>
      ))}
    </Stage>
  );
}

function ReviewDemo() {
  return (
    <Stage className="flex-col gap-4 bg-[#fff3d9]">
      <span className="flex gap-1.5 text-[#e39a00]">
        {[0, 1, 2, 3, 4].map((n) => (
          <Star key={n} className="pl-pop size-10 fill-current" style={at(200 + n * 140)} />
        ))}
      </span>
      <span
        className="pl-in max-w-[14rem] text-center font-display text-xl leading-tight font-semibold tracking-[-0.015em] text-balance"
        style={at(1000)}
      >
        {v.review}
      </span>
    </Stage>
  );
}

/** « Mon solde » (F-498) : le montant, puis le jour où il arrive. */
function BalanceDemo() {
  return (
    <Stage className="bg-background">
      <span className="flex w-full max-w-[17rem] flex-col gap-3 rounded-[1.25rem] bg-primary-strong p-5 text-white shadow-[0_18px_40px_-16px_rgb(20_40_140/0.6)]">
        <span className="text-sm">{v.balance.label}</span>
        <span style={at(300)}>
          <Rolling
            value={v.balance.amount}
            className="font-display text-[2rem] leading-none font-bold tracking-[-0.04em] [--roll:#fff]"
          />
        </span>
        <span
          className="pl-in flex items-center gap-2 border-t border-white/25 pt-3 text-sm font-medium"
          style={at(1300)}
        >
          <Landmark className="size-4 shrink-0" />
          {v.balance.note}
        </span>
      </span>
    </Stage>
  );
}

/** « Mes notes » (F-481) : deux feuilles du carnet. */
function NotesDemo() {
  const poses = ["-rotate-3 -translate-x-3", "rotate-2 translate-x-4"];
  return (
    <Stage className="flex-col bg-[#d5e0ff]">
      {v.notes.map((note, i) => (
        <span
          key={note.text}
          className="pl-in w-full max-w-[14.5rem] first:-mb-2"
          style={at(200 + i * 420)}
        >
          <span
            className={`flex flex-col gap-1.5 rounded-xl bg-[#fffdf6] px-4 py-3 text-left shadow-[0_14px_30px_-14px_rgb(17_23_40/0.35)] ${poses[i] ?? ""}`}
          >
            <span className="text-[0.9375rem] leading-snug font-semibold">{note.text}</span>
            <span className="text-xs text-muted-foreground">{note.place}</span>
          </span>
        </span>
      ))}
    </Stage>
  );
}

/** Note technique (F-470) : les étapes de l'artisan, l'une après l'autre. */
function SheetDemo() {
  return (
    <Stage className="items-end bg-background">
      <span className="flex h-[88%] w-full max-w-[16rem] flex-col gap-3 rounded-t-2xl bg-surface px-5 pt-5 shadow-[0_10px_40px_-10px_rgb(17_23_40/0.2)]">
        <span className="font-bold">{v.sheet.title}</span>
        {v.sheet.steps.map((step, i) => (
          <span key={step} className="pl-in flex items-start gap-2.5" style={at(250 + i * 380)}>
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary-strong">
              {i + 1}
            </span>
            <span className="text-sm leading-snug font-medium">{step}</span>
          </span>
        ))}
      </span>
    </Stage>
  );
}

/** Une démonstration par carte, dans l'ordre des textes (`features.items`). */
export const TOOL_DEMOS = [
  SignatureDemo,
  PaymentDemo,
  AgendaDemo,
  ReportDemo,
  InvoiceDemo,
  ReviewDemo,
  BalanceDemo,
  NotesDemo,
  SheetDemo,
];
