import {
  Award,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Eye,
  FileText,
  Flame,
  LifeBuoy,
  Megaphone,
  MessageSquare,
  Mic,
  Printer,
  ReceiptText,
  Trophy,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { fr } from "@/i18n/fr";
import { getCommercialSpace } from "@/lib/commercial/space";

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

const SELL: readonly [Item, string, LucideIcon, Tone][] = [
  ["show", "/commercial/montrer", Eye, "blue"],
  ["objection", "/commercial/objection", MessageSquare, "amber"],
  ["training", "/commercial/guide/entrainement", Mic, "violet"],
  ["guide", "/commercial/guide", BookOpen, "green"],
  ["cards", "/commercial/cartes", Printer, "blue"],
  ["memo", "/commercial/memo", FileText, "amber"],
];
const TEAM: readonly [Item, string, LucideIcon, Tone][] = [
  ["hot", "/commercial/contacts-chauds", Flame, "green"],
  ["announcements", "/commercial/annonces", Megaphone, "red"],
  ["challenge", "/commercial/defi", Trophy, "amber"],
  ["planning", "/commercial/planning", CalendarDays, "blue"],
];
const ME: readonly [Item, string, LucideIcon][] = [
  ["start", "/commercial/demarrer", Award],
  ["billing", "/commercial/facturation", ReceiptText],
  ["notifications", "/commercial/notifications", Bell],
  ["account", "/compte", UserRound],
  ["help", "/contact", LifeBuoy],
];

function Tiles({ items }: { items: readonly [Item, string, LucideIcon, Tone][] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      {items.map(([key, href, Icon, tone]) => (
        <li key={key}>
          <Link
            href={href as Route}
            className="flex h-full flex-col gap-2.5 rounded-[1.25rem] border border-border bg-surface p-4 transition-shadow hover:shadow-[0_8px_24px_rgb(17_23_40/0.08)] focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <span className={`flex size-11 items-center justify-center rounded-2xl ${TONES[tone]}`}>
              <Icon aria-hidden="true" className="size-[1.375rem]" />
            </span>
            <span className="flex flex-col gap-0.5">
              <b className="text-[0.96875rem] leading-snug">{t.items[key].title}</b>
              <span className="text-[0.78125rem] leading-snug text-muted-foreground">
                {t.items[key].hint}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const groupTitle = "pt-1 text-xs font-bold tracking-[0.08em] text-muted-foreground uppercase";

/**
 * Rubrique « Outils » de l'espace commercial (F-229, ADR 0427) : tout ce qui n'est pas la journée
 * (pour vendre, l'équipe, mon compte), rangé par usage au lieu d'un menu à dix entrées.
 */
export default async function CommercialToolsPage() {
  await getCommercialSpace();
  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-6 sm:px-6 sm:py-10">
        <h1 className="font-display text-[1.875rem] leading-[1.05] font-extrabold tracking-[-0.035em] sm:text-[2.5rem]">
          {t.title}
        </h1>
        <h2 className={groupTitle}>{t.groups.sell}</h2>
        <Tiles items={SELL} />
        <h2 className={groupTitle}>{t.groups.team}</h2>
        <Tiles items={TEAM} />
        <h2 className={groupTitle}>{t.groups.me}</h2>
        <ul className="overflow-hidden rounded-[1.25rem] border border-border bg-surface">
          {ME.map(([key, href, Icon]) => (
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
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground"
                />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
