import {
  Award,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Eye,
  Flame,
  LifeBuoy,
  Megaphone,
  MessageSquare,
  Mic,
  Printer,
  ReceiptText,
  Trophy,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { fr } from "@/i18n/fr";
import { parseMyLaunchPlan } from "@menao/validation";
import { demoOnboarding, getOnboarding } from "@/lib/commercial/onboarding";
import { getCommercialSpace } from "@/lib/commercial/space";
import { hotContactCount, parseChallenge } from "@/lib/commercial/team";

const t = fr.commercialField.tools;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

type Item = keyof typeof t.items;
type Tone = "blue" | "amber" | "violet" | "green" | "red";

const TONES: Record<Tone, string> = {
  blue: "bg-primary-soft text-primary-strong",
  amber: "bg-warning-soft text-warning",
  violet: "bg-[#ede9fe] text-[#6d28d9]",
  green: "bg-success-soft text-success",
  red: "bg-danger-soft text-danger",
};

const ME: readonly [Item, string, LucideIcon][] = [
  ["start", "/commercial/demarrer", Award],
  ["billing", "/commercial/facturation", ReceiptText],
  ["notifications", "/commercial/notifications", Bell],
  ["account", "/compte", UserRound],
  ["help", "/commercial/aide", LifeBuoy],
];

const SELL: readonly [Item, string, LucideIcon, Tone][] = [
  ["objection", "/commercial/objection", MessageSquare, "amber"],
  ["training", "/commercial/guide/entrainement", Mic, "violet"],
  ["guide", "/commercial/guide", BookOpen, "green"],
  ["cards", "/commercial/cartes", Printer, "blue"],
];
const TEAM: readonly [Item, string, LucideIcon, Tone][] = [
  ["hot", "/commercial/contacts-chauds", Flame, "green"],
  ["announcements", "/commercial/annonces", Megaphone, "red"],
  ["challenge", "/commercial/defi", Trophy, "amber"],
  ["planning", "/commercial/planning", CalendarDays, "blue"],
];

function Tile({
  item,
  href,
  Icon,
  tone,
  wide = false,
}: {
  item: Item;
  href: string;
  Icon: LucideIcon;
  tone: Tone;
  wide?: boolean;
}) {
  return (
    <Link
      href={href as Route}
      className={`flex h-full gap-3 rounded-[1.25rem] bg-surface p-4 shadow-card transition-shadow hover:shadow-[0_8px_24px_rgb(17_23_40/0.08)] focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${wide ? "items-center" : "flex-col"}`}
    >
      <span
        className={`flex size-11 shrink-0 items-center justify-center rounded-2xl ${TONES[tone]}`}
      >
        <Icon aria-hidden="true" className="size-[1.375rem]" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="text-[0.96875rem] leading-snug">{t.items[item].title}</b>
        <span className="text-[0.78125rem] leading-snug text-muted-foreground">
          {t.items[item].hint}
        </span>
      </span>
      {wide && (
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      )}
    </Link>
  );
}

const groupTitle = "pt-1 text-xs font-bold tracking-[0.08em] text-muted-foreground uppercase";

/**
 * Rubrique « Outils » de l'espace commercial (F-229, ADR 0427 ; allégée au lot 106, ADR 0453) :
 * pour vendre, l'équipe (seulement ce qui existe : contacts chauds, annonces, défi en cours,
 * planning), et « Moi » avec l'état de « Bien démarrer » et de la facturation.
 */
export default async function CommercialToolsPage() {
  const space = await getCommercialSpace();
  const [{ data: hotRows }, { data: announcements }, { data: challenge }, plan, onboarding] =
    space.active
      ? await Promise.all([
          space.supabase.rpc("commercial_hot_contacts"),
          space.supabase.rpc("commercial_announcements"),
          space.supabase.rpc("commercial_current_challenge"),
          space.supabase.rpc("my_launch_plan"),
          space.demo ? Promise.resolve(demoOnboarding()) : getOnboarding(space.supabase),
        ])
      : [{ data: null }, { data: null }, { data: null }, null, null];
  const parsedPlan = plan && !plan.error ? parseMyLaunchPlan(plan.data) : null;
  // L'équipe : une tuile n'apparaît que si elle a quelque chose à montrer.
  const shown: Record<string, boolean> = {
    hot: hotContactCount(hotRows) > 0,
    announcements: Array.isArray(announcements) && announcements.length > 0,
    challenge: parseChallenge(challenge) !== null,
    planning: Boolean(parsedPlan?.member),
  };
  const team = TEAM.filter(([key]) => shown[key]);
  const status: Partial<Record<Item, { text: string; tone: "todo" | "done" }>> = onboarding
    ? {
        start: onboarding.ready
          ? { text: t.status.startReady, tone: "done" }
          : {
              text: t.status.startCount(onboarding.progress.done, onboarding.progress.total),
              tone: "todo",
            },
        billing: onboarding.raw.billingDone
          ? { text: t.status.billingDone, tone: "done" }
          : { text: t.status.billingTodo, tone: "todo" },
      }
    : {};

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6 sm:px-6 sm:py-10">
        <h1 className="font-display text-[1.875rem] leading-[1.05] font-extrabold tracking-[-0.035em] sm:text-[2.5rem]">
          {t.title}
        </h1>
        <h2 className={groupTitle}>{t.groups.sell}</h2>
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <li className="col-span-2 lg:col-span-4">
            <Tile item="show" href="/commercial/montrer" Icon={Eye} tone="blue" wide />
          </li>
          {/* Fiches de mes artisans (F-328, ADR 0511) : leur activité, leur essai, mes primes. */}
          <li className="col-span-2 lg:col-span-4">
            <Tile item="artisans" href="/commercial/artisans" Icon={UsersRound} tone="green" wide />
          </li>
          {SELL.map(([key, href, Icon, tone]) => (
            <li key={key}>
              <Tile item={key} href={href} Icon={Icon} tone={tone} />
            </li>
          ))}
        </ul>
        {team.length > 0 && (
          <>
            <h2 className={groupTitle}>{t.groups.team}</h2>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {team.map(([key, href, Icon, tone]) => (
                <li key={key}>
                  <Tile item={key} href={href} Icon={Icon} tone={tone} wide />
                </li>
              ))}
            </ul>
          </>
        )}
        <h2 className={groupTitle}>{t.groups.me}</h2>
        <ul className="overflow-hidden rounded-[1.25rem] bg-surface shadow-card">
          {ME.map(([key, href, Icon]) => {
            const state = status[key];
            return (
              <li key={key} className="border-t border-border first:border-t-0">
                <Link
                  href={href as Route}
                  className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none focus-visible:ring-inset"
                >
                  <Icon aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b className="text-[0.9375rem] font-semibold">{t.items[key].title}</b>
                    <span className="truncate text-[0.78125rem] text-muted-foreground">
                      {t.items[key].hint}
                    </span>
                  </span>
                  {state && (
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${
                        state.tone === "done"
                          ? "bg-success-soft text-success"
                          : "bg-warning-soft text-warning"
                      }`}
                    >
                      {state.text}
                    </span>
                  )}
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
}
