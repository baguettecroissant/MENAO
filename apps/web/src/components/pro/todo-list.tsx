import { settingsHref } from "@/lib/artisan/settings-paths";
import type { TodoItem } from "@menao/core";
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
  /** Les travaux concernés, quand il y en a : mis en avant, le titre au-dessus. */
  subject?: string;
  detail: string;
  accessory: string;
  accessoryLabel?: string;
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
        subject: item.title,
        detail: place(item.title, item.place),
        accessory: t.todo.hoursLeft(item.hoursLeft),
        accessoryLabel: t.todo.hoursLeftLabel(item.hoursLeft),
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
        subject: item.title,
        detail: place(item.title, item.place),
        accessory: t.todo.today,
        href: `${base}/chantiers/${item.chantierId}`,
      };
    case "devis":
      return {
        key: `devis-${item.chantierId}`,
        object: "signature",
        title: t.todo.devis,
        subject: item.title,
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

/** Appels pris par l'assistant (`name`) et pas encore traités (ADR 0362), comme dans l'application. */
export const callsLine = (
  calls: { count: number; urgent: number },
  base: string,
  name: string,
): TodoLine => ({
  key: "appels",
  object: "combine",
  title: fr.proLive.home.calls.title(calls.count),
  detail: fr.proLive.home.calls.text(name, calls.urgent),
  accessory: fr.proLive.home.calls.action,
  href: `${base}/secretaire`,
});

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
