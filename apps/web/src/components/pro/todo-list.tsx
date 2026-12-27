import { settingsHref } from "@/lib/artisan/settings-paths";
import type { TodoItem } from "@menao/core";
import { ChevronRight, Clock } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { DayLeaf, PencilTick, RealObject, type ObjectName } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";
import { formatTime } from "@/lib/format";

const t = fr.pro.dashboard;

export type TodoLine = {
  key: string;
  object: ObjectName;
  /** Rendez-vous : la feuille d'éphéméride de ce jour, à la place de l'objet. */
  day?: string;
  title: string;
  detail: string;
  accessory: string;
  accessoryLabel?: string;
  clock?: boolean;
  urgent?: boolean;
  href: string;
};

const place = (...parts: string[]) => parts.filter(Boolean).join(" · ");

/** Ligne affichée pour chaque élément de `artisanTodo` (@menao/core), comme dans l'application. */
export function todoLine(item: TodoItem, base: string): TodoLine {
  switch (item.kind) {
    case "demande":
      return {
        key: `demande-${item.id}`,
        object: "lettre",
        title: t.todo.demande,
        detail: place(item.title, item.place),
        accessory: t.todo.hoursLeft(item.hoursLeft),
        accessoryLabel: t.todo.hoursLeftLabel(item.hoursLeft),
        clock: true,
        urgent: item.urgent,
        href: `${base}/demandes/${item.id}`,
      };
    case "rdv":
      return {
        key: `rdv-${item.appointment}-${item.chantierId}`,
        object: "ephemeride",
        day: item.at,
        title:
          item.appointment === "visite"
            ? t.todo.visite(formatTime(item.at))
            : t.todo.demarrage(formatTime(item.at)),
        detail: place(item.title, item.place),
        accessory: t.todo.today,
        href: `${base}/chantiers/${item.chantierId}`,
      };
    case "devis":
      return {
        key: `devis-${item.chantierId}`,
        object: "signature",
        title: t.todo.devis,
        detail: place(item.title, item.place),
        accessory: t.todo.devisAction,
        href: `${base}/chantiers/${item.chantierId}/devis`,
      };
    case "documents":
      return {
        key: "documents",
        object: "chemise",
        title: t.todo.documents,
        detail: item.types.map((type) => fr.pro.onboarding.documents.types[type]).join(", "),
        accessory: t.todo.renew,
        href: settingsHref("documents"),
      };
    case "urssaf":
      return {
        key: "urssaf",
        object: "chemise",
        title: t.todo.urssaf,
        detail: t.todo.urssafHint,
        accessory: t.todo.add,
        href: settingsHref("documents"),
      };
    case "paiements":
      return {
        key: "paiements",
        object: "terminal",
        title: t.todo.paiements,
        detail: t.todo.paiementsHint,
        accessory: t.todo.activate,
        href: settingsHref("paiements"),
      };
    case "avis":
      return {
        key: "avis",
        object: "etoile",
        title: t.todo.avis(item.count),
        detail: t.todo.avisHint,
        accessory: t.todo.respond,
        href: "/pro/avis",
      };
    case "cadeau":
      return {
        key: "cadeau",
        object: "colis",
        title: t.todo.cadeau,
        detail: t.todo.cadeauHint,
        accessory: t.todo.choose,
        href: "/pro/entreprise",
      };
  }
}

/** Objet réel de l'action (F-354) : la lettre d'une demande, le stylo du devis, le terminal… */
export function TodoObject({ line, className }: { line: TodoLine; className: string }) {
  return line.day ? (
    <span aria-hidden="true" className={`flex shrink-0 justify-center ${className}`}>
      <DayLeaf iso={line.day} className="h-full" />
    </span>
  ) : (
    <RealObject name={line.object} className={className} />
  );
}

/** Plus rien à faire : coche au crayon. */
export function AllDone() {
  return (
    <div className="flex items-center gap-4 rounded-card border border-border bg-surface p-4 shadow-card">
      <span className="grid size-12 shrink-0 place-items-center">
        <PencilTick className="w-9" />
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="font-semibold">{t.allDone}</span>
        <span className="text-sm text-muted-foreground">{t.allDoneHint}</span>
      </span>
    </div>
  );
}

/**
 * « À faire maintenant » (ADR 0131), comme l'accueil de l'application (ADR 0130) : une liste par
 * urgence, chaque ligne mène à l'action ; « Tout est à jour » quand il ne reste rien.
 */
export function TodoList({
  items,
  base = "/pro",
}: {
  items: TodoItem[];
  /** Début des liens vers les demandes et chantiers (pages d'exemples, ADR 0184). */
  base?: string;
}) {
  if (items.length === 0) {
    return <AllDone />;
  }
  // Refonte « Nette » (ADR 0245) : titre et nombre en pastille, grandes lignes ; en grand écran,
  // l'action en bouton (le premier en bleu), sur téléphone une flèche.
  return (
    <section aria-labelledby="todo-title" className="flex flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <h2 id="todo-title" className="text-xl">
          {t.todoTitle}
        </h2>
        <span
          aria-hidden="true"
          className="rounded-pill bg-foreground px-2.5 py-0.5 text-[0.8125rem] font-bold text-surface tabular-nums"
        >
          {items.length}
        </span>
      </div>
      <ul className="overflow-hidden rounded-card border border-border bg-surface shadow-card">
        {items.map((item, index) => {
          const l = todoLine(item, base);
          const button = !l.clock;
          return (
            <li key={l.key} className="border-t border-border first:border-t-0">
              <Link
                href={l.href as Route}
                aria-label={[l.title, l.detail, l.accessoryLabel ?? l.accessory]
                  .filter(Boolean)
                  .join(", ")}
                className="group flex min-h-[4.5rem] items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-background focus-visible:bg-background focus-visible:outline-none sm:px-5"
              >
                <TodoObject line={l} className="size-12" />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="line-clamp-2 text-base font-semibold text-pretty">
                    {l.title}
                  </span>
                  {l.detail && (
                    <span className="line-clamp-2 text-sm text-muted-foreground">{l.detail}</span>
                  )}
                </span>
                {button ? (
                  <span
                    aria-hidden="true"
                    className={`hidden h-9 shrink-0 items-center rounded-pill px-4 text-sm font-semibold sm:inline-flex ${
                      index === 0
                        ? "bg-primary text-primary-foreground group-hover:bg-primary-hover"
                        : "border border-border-strong bg-surface text-foreground"
                    }`}
                  >
                    {l.accessory}
                  </span>
                ) : (
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 text-sm font-semibold ${
                      l.urgent ? "text-danger" : "text-muted-foreground"
                    }`}
                  >
                    <Clock aria-hidden="true" className="size-3.5" />
                    {l.accessory}
                  </span>
                )}
                <ChevronRight
                  aria-hidden="true"
                  className={`size-5 shrink-0 text-muted-foreground ${button ? "sm:hidden" : ""}`}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
