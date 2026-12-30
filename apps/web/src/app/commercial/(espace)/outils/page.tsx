import {
  Award,
  Bell,
  ChevronRight,
  LifeBuoy,
  ReceiptText,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { parseMyLaunchPlan } from "@menao/validation";
import { RealObject, type ObjectName } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";
import { demoOnboarding, getOnboarding } from "@/lib/commercial/onboarding";
import { getCommercialSpace } from "@/lib/commercial/space";
import { hotContactCount, parseChallenge } from "@/lib/commercial/team";
import { frenchSpacing } from "@/lib/site/typography";

const t = fr.commercialField.tools;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

type Item = keyof typeof t.items;
const ME: readonly [Item, string, LucideIcon][] = [
  ["start", "/commercial/demarrer", Award],
  ["billing", "/commercial/facturation", ReceiptText],
  ["notifications", "/commercial/notifications", Bell],
  ["account", "/compte", UserRound],
  ["help", "/commercial/aide", LifeBuoy],
];

/** Chaque outil a son objet : celui qu'on a en main quand on s'en sert (F-356, ADR 0538). */
const SELL: readonly [Item, string, ObjectName][] = [
  ["calls", "/commercial/guide/scripts", "combine"],
  ["checklist", "/commercial/guide/demo#inscription-accompagnee", "planchette"],
  ["cards", "/commercial/cartes", "cartes"],
  ["memo", "/commercial/memo", "chemise"],
];
const LEARN: readonly [Item, string, ObjectName][] = [
  ["guide", "/commercial/guide", "carnet"],
  ["training", "/commercial/guide/entrainement", "casque"],
];
const TEAM: readonly [Item, string, ObjectName][] = [
  ["hot", "/commercial/contacts-chauds", "cafe"],
  ["announcements", "/commercial/annonces", "megaphone"],
  ["challenge", "/commercial/defi", "coupe"],
  ["planning", "/commercial/planning", "ephemeride"],
];

const tile =
  "group flex h-full rounded-card bg-surface shadow-card transition-shadow hover:shadow-[0_8px_24px_rgb(17_23_40/0.08)] focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

/** `hero` : les deux grands outils de la visite ; `wide` : une ligne ; sinon, une carte. */
function Tile({
  item,
  href,
  object,
  shape = "card",
  hint = t.items[item].hint,
}: {
  item: Item;
  href: string;
  object: ObjectName;
  shape?: "hero" | "wide" | "card";
  hint?: string;
}) {
  const { title } = t.items[item];
  return (
    <Link
      href={href as Route}
      className={`${tile} ${
        shape === "card"
          ? "flex-col gap-3 p-4 sm:p-5"
          : shape === "wide"
            ? "items-center gap-4 p-4 sm:px-6 xl:flex-col xl:items-start xl:gap-2 xl:px-5 3xl:flex-row 3xl:items-center 3xl:gap-5 3xl:px-6"
            : "items-center gap-4 p-4 sm:px-6"
      }`}
    >
      <RealObject
        name={object}
        className={
          shape === "hero"
            ? "size-20 sm:size-32"
            : shape === "wide"
              ? "size-14 sm:size-16 xl:size-14 3xl:size-20"
              : "size-16 sm:size-20"
        }
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b
          className={`leading-snug ${shape === "hero" ? "font-display text-[1.1875rem] tracking-tight sm:text-[1.625rem]" : "text-[1rem] sm:text-[1.0625rem]"}`}
        >
          {title}
        </b>
        <span
          className={`leading-snug text-muted-foreground ${shape === "hero" ? "text-[0.875rem] sm:text-[0.9375rem]" : "text-[0.8125rem]"}`}
        >
          {frenchSpacing(hint)}
        </span>
      </span>
      {shape !== "card" && (
        <ChevronRight
          aria-hidden="true"
          className={`size-4 shrink-0 text-muted-foreground ${shape === "wide" ? "xl:max-3xl:hidden" : ""}`}
        />
      )}
    </Link>
  );
}

const groupTitle = "font-display text-[1.25rem] font-bold tracking-[-0.02em]";

/**
 * Rubrique « Outils » de l'espace commercial (F-229, ADR 0427 ; rangée par moment, ADR 0627) :
 * devant l'artisan, suivre et progresser, l'équipe (seulement ce qui existe : contacts chauds, annonces, défi en cours,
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
  // Salarié (ADR 0645) : ni facturation, ni primes, ni statut d'agent.
  const me = space.employee ? ME.filter(([key]) => key !== "billing") : ME;
  const hints: Partial<Record<Item, string>> = space.employee ? t.hintsEmployee : {};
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
      <div className="mx-auto flex w-full max-w-app flex-col gap-4 px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
        <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
        <h2 className={groupTitle}>{t.groups.sell}</h2>
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <li className="col-span-2">
            <Tile item="show" href="/commercial/montrer" object="tablette" shape="hero" />
          </li>
          <li className="col-span-2">
            <Tile item="objection" href="/commercial/objection" object="micro" shape="hero" />
          </li>
          {SELL.map(([key, href, object]) => (
            <li key={key}>
              <Tile item={key} href={href} object={object} />
            </li>
          ))}
        </ul>
        <h2 className={`${groupTitle} pt-3`}>{t.groups.learn}</h2>
        <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          {/* Fiches de mes artisans (F-328, ADR 0511) : leur activité, leur essai, mes primes. */}
          <li className="col-span-2">
            <Tile
              item="artisans"
              href="/commercial/artisans"
              object="attestation"
              shape="hero"
              hint={hints.artisans}
            />
          </li>
          {LEARN.map(([key, href, object]) => (
            <li key={key}>
              <Tile item={key} href={href} object={object} />
            </li>
          ))}
        </ul>
        <div
          className={`grid grid-cols-1 gap-x-4 gap-y-6 pt-3 ${team.length > 0 ? "xl:grid-cols-2" : ""}`}
        >
          {team.length > 0 && (
            <section className="flex flex-col gap-4">
              <h2 className={groupTitle}>{t.groups.team}</h2>
              <ul className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:gap-4">
                {team.map(([key, href, object]) => (
                  <li key={key}>
                    <Tile item={key} href={href} object={object} shape="wide" />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="flex flex-col gap-4">
            <h2 className={groupTitle}>{t.groups.me}</h2>
            <ul className="overflow-hidden rounded-card bg-surface shadow-card">
              {me.map(([key, href, Icon]) => {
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
                          {hints[key] ?? t.items[key].hint}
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
          </section>
        </div>
      </div>
    </main>
  );
}
