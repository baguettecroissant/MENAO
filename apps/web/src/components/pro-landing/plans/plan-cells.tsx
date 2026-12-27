import type { PlanFeatureCell } from "@menao/core";
import {
  ArrowRight,
  Euro,
  FileCheck,
  Inbox,
  LayoutGrid,
  ConciergeBell,
  Users,
  type LucideIcon,
} from "lucide-react";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { ComparedPlan } from "../plan-comparison";
import { PencilTick } from "./pencil";

const t = fr.pro.landing;
const c = t.compare;

/** Icône de chaque rubrique du comparatif (ADR 0368) ; une rubrique nouvelle prend la grille. */
const GROUP_ICONS: Record<string, LucideIcon> = {
  "Demandes de chantier": Inbox,
  "Manon, votre assistante personnelle": ConciergeBell,
  "Devis et plans": FileCheck,
  "Votre argent": Euro,
  "Chantiers, équipe et visibilité": Users,
};

/** Nom d'une rubrique, écrit sur un bout de ruban de masquage bleu. */
export function GroupTape({ name }: { name: string }) {
  const Icon = GROUP_ICONS[name] ?? LayoutGrid;
  return (
    <span className="pt-tape">
      <Icon aria-hidden="true" />
      <b>{name}</b>
    </span>
  );
}

/** Valeur d'une cellule, cochée ou écrite au crayon ; la formule recommandée en plein. */
export function CellValue({
  cell,
  strong,
  n = 0,
}: {
  cell: PlanFeatureCell;
  strong: boolean;
  /** Rang de la ligne : les coches ne se ressemblent pas toutes. */
  n?: number;
}) {
  if (cell.kind === "inclus") {
    return (
      <span className="pt-value" data-strong={strong || undefined}>
        <PencilTick n={n} className="pt-tick" />
        <span className="sr-only">{c.included}</span>
      </span>
    );
  }
  if (cell.kind === "absent") {
    return (
      <span className="pt-value pt-absent">
        <span aria-hidden="true">—</span>
        <span className="sr-only">{c.notIncluded}</span>
      </span>
    );
  }
  return (
    <span className="pt-value" data-strong={strong || undefined}>
      {cell.text}
    </span>
  );
}

export function PlanButton({ plan, strong }: { plan: ComparedPlan; strong: boolean }) {
  if (!plan.ouverte) return <span className="pt-soon">{t.soon}</span>;
  return (
    <ButtonLink href="/pro/inscription" variant={strong ? "primary" : "secondary"} block>
      {strong ? c.tryShort(plan.nom) : c.choose(plan.nom)}
      {strong && <ArrowRight aria-hidden="true" className="size-4" strokeWidth={2.4} />}
    </ButtonLink>
  );
}
