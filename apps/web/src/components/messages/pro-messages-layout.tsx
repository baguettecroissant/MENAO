import type { Database } from "@menao/db";
import { ArrowLeft, Phone } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { RealObject } from "@/components/objects/objects";
import { ArtisanPhoto } from "@/components/project/artisan-photo";
import { fr } from "@/i18n/fr";
import { ConversationBrowser } from "./conversation-browser";

const t = fr.messages;
type ConversationRow = Database["public"]["Functions"]["my_conversations"]["Returns"][number];

/**
 * Messages de l'artisan (F-40), refonte « Nette » (ADR 0249). Grand écran : la liste des
 * conversations à gauche et la conversation ouverte à droite, dans un même cadre. Téléphone : la
 * liste seule sur /pro/messages, la conversation seule sur /pro/messages/[id].
 */
export function ProMessagesLayout({
  rows,
  avatarUrls,
  now,
  activeId,
  empty,
  children,
  base = "/pro/messages",
  subtitle,
  tradeCodes,
}: {
  /** Pages d'exemples (ADR 0184) : /pro/decouvrir/messages ; particulier (ADR 0256). */
  base?: "/pro/messages" | "/pro/decouvrir/messages" | "/mon-espace/messages";
  subtitle?: string;
  rows: readonly ConversationRow[];
  avatarUrls: ReadonlyMap<string, string>;
  now: Date;
  activeId?: string;
  /** État vide (aucune conversation), à la place du cadre. */
  empty?: ReactNode;
  /** Conversation ouverte. */
  children?: ReactNode;
  /** Métier de chaque conversation (particulier, F-237). */
  tradeCodes?: Readonly<Record<string, string>>;
}) {
  const open = Boolean(activeId);
  return (
    <main className="flex-1">
      <div
        className={`mx-auto flex w-full max-w-app flex-col gap-6 sm:px-6 lg:px-10 lg:py-10 ${open ? "max-lg:px-0 max-lg:py-0" : "px-4 py-6 sm:py-10"}`}
      >
        <div className={`flex flex-col gap-1.5 ${open ? "max-lg:sr-only" : ""}`}>
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
          {subtitle && <p className="text-[0.9375rem] text-label sm:text-base">{subtitle}</p>}
        </div>
        {/* Cadre « clip » et colonnes « min-w-0 » (P2-11) : le défilement vers le dernier message
            ne décale plus le cadre vers la gauche (overflow-hidden se laisse défiler par le script). */}
        {empty ?? (
          <div
            className={`${base === "/mon-espace/messages" ? "lg:h-[calc(100dvh-15rem)]" : "lg:h-[calc(100dvh-14rem)]"} lg:grid lg:min-h-[34rem] lg:grid-cols-[17.5rem_minmax(0,1fr)] xl:grid-cols-[22rem_minmax(0,1fr)] 3xl:grid-cols-[26rem_minmax(0,1fr)] lg:overflow-clip lg:rounded-card lg:border lg:border-border lg:bg-surface lg:shadow-card`}
          >
            <div
              className={`flex min-h-0 min-w-0 flex-col lg:border-r lg:border-border ${open ? "max-lg:hidden" : ""}`}
            >
              <ConversationBrowser
                rows={rows}
                avatarUrls={avatarUrls}
                now={now}
                activeId={activeId}
                base={base}
                tradeCodes={tradeCodes}
              />
            </div>
            <div
              className={`flex min-h-0 min-w-0 flex-col bg-background ${open ? "" : "max-lg:hidden"}`}
            >
              {children ?? (
                <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center text-[0.9375rem] text-label">
                  <RealObject name="lettre" className="h-24 w-28" />
                  {t.pick}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

/**
 * Conversation ouverte : en-tête (retour sur téléphone, interlocuteur, lien vers le chantier,
 * « Appeler » si le numéro est connu), puis les messages qui défilent et la zone d'écriture.
 */
export function ProConversationPane({
  backHref = "/pro/messages",
  chantierHref,
  title,
  otherName,
  avatar,
  phone,
  badge,
  chantierButton,
  menu,
  children,
}: {
  /** Menu « ⋯ » à droite de l'en-tête (bloquer, F-344). */
  menu?: ReactNode;
  /** Pastille à côté du nom (métier du chantier, F-237). */
  badge?: ReactNode;
  /** Bouton « Voir le chantier » en plus du lien (espace du particulier, F-237). */
  chantierButton?: string;
  chantierHref: string;
  title: string;
  otherName: string;
  avatar: string | null;
  phone: string | null;
  children: ReactNode;
  backHref?: string;
}) {
  return (
    <section
      aria-labelledby="conversation-title"
      // Téléphone : tout l'écran, la saisie reste en bas (F-454) ; sous l'en-tête côté artisan, sans
      // en-tête côté particulier (F-461).
      className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-x-clip ${backHref === "/mon-espace/messages" ? "max-lg:min-h-dvh" : "max-lg:in-[.wk]:min-h-[calc(100dvh-3.875rem)]"}`}
    >
      <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-border bg-surface px-3 py-3 sm:px-5">
        <Link
          href={backHref as Route}
          aria-label={t.back}
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none lg:hidden"
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
        </Link>
        <ArtisanPhoto
          url={avatar}
          name={otherName}
          className="size-11 shrink-0 rounded-full"
          initialsClassName="text-sm"
        />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex min-w-0 items-center gap-2">
            <h2 id="conversation-title" className="truncate font-sans text-base font-bold">
              {otherName}
            </h2>
            {/* Téléphone : le nom entier d'abord, le métier se lit dans la liste. */}
            {badge && <span className="flex max-sm:hidden lg:max-xl:hidden">{badge}</span>}
          </div>
          <Link
            href={chantierHref as Route}
            className="truncate text-[0.8125rem] font-semibold text-primary-strong hover:underline"
          >
            {title} ›<span className="sr-only"> — {t.seeChantier}</span>
          </Link>
        </div>
        {chantierButton && (
          <Link
            href={chantierHref as Route}
            className="hidden min-h-10 shrink-0 items-center rounded-full border border-border bg-surface px-4 text-sm font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none sm:inline-flex lg:max-xl:hidden"
          >
            {chantierButton}
          </Link>
        )}
        {phone && (
          <a
            href={`tel:${phone}`}
            aria-label={t.call(otherName)}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <Phone aria-hidden="true" className="size-5" />
          </a>
        )}
        {menu}
      </header>
      <div className="flex min-h-0 flex-1 flex-col lg:overflow-y-auto">{children}</div>
    </section>
  );
}
