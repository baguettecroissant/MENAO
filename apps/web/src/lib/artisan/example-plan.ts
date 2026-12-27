import "server-only";
import {
  EXAMPLE_HOUSE_TRADES,
  EXAMPLE_PLAN_TRADES,
  exampleHouseBuilding,
  exampleHouseChoices,
  exampleHouseLines,
  exampleHouseRooms,
  exampleHouseTender,
  exampleHouseWorks,
  examplePlanChoices,
  examplePlanChoicesText,
  examplePlanLines,
  examplePlanRooms,
  examplePlanTender,
  examplePlanWorks,
  savedBuildingRow,
  tenderCardProgress,
  type ExampleTenderLine,
} from "@menao/core";
import type { PlanFileLink } from "@/components/pro/plan-viewer";
import { planView } from "./plan-view";

/** Planches du dossier d'exemple, dessinées par `scripts/plan-exemple.mjs`. */
const FILES: PlanFileLink[] = [
  { name: "Plan projet.dwg", kind: "png", url: "/images/exemples/plan-projet.svg" },
  { name: "Électricité.dwg", kind: "png", url: "/images/exemples/plan-electricite.svg" },
];
const HOUSE_FILES: PlanFileLink[] = [
  { name: "Plan RDC.dwg", kind: "png", url: "/images/exemples/plan-maison.svg" },
];

/** Avancement d'un dossier d'exemple, comme sur sa carte dans la liste. */
export const exampleProgress = (lines: readonly ExampleTenderLine[]) =>
  tenderCardProgress(
    lines.map((l) => ({
      kind: l.kind,
      lot: l.lot,
      code: l.code,
      designation: l.designation,
      quantityMilli: l.quantity_milli,
      architectQuantityMilli: l.architect_quantity_milli,
      unitPriceHtCents: l.unit_price_ht_cents,
      option: "option" in l && l.option === true ? true : undefined,
    })),
    1000,
  );

/**
 * Dossier de plans de l'espace d'exemples (F-420, ADR 0588), dans la forme des vrais dossiers.
 * `asked` : choix lus dans l'adresse (revêtements changés, prix de peinture).
 */
export function examplePlanDossier(asked: string | undefined) {
  const choices = examplePlanChoices(asked);
  const tender = examplePlanTender();
  const plan = planView({
    tender,
    rooms: examplePlanRooms(choices),
    works: examplePlanWorks(),
    dossier: null,
    files: FILES,
    trades: [...EXAMPLE_PLAN_TRADES],
    building: null,
  });
  return {
    tender,
    choices: examplePlanChoicesText(choices),
    // Plan métré à télécharger : seulement pour un vrai dossier.
    plan: { ...plan, hasSheet: false },
    lines: examplePlanLines(choices),
  };
}

/**
 * Maison de l'espace d'exemples (F-436, ADR 0603) : le bâtiment est déjà tracé. `asked` : ses
 * mesures changées pendant la démonstration, lues dans l'adresse.
 */
export function exampleHouseDossier(asked: string | undefined) {
  const building = exampleHouseBuilding(asked);
  const row = savedBuildingRow(building);
  const tender = exampleHouseTender();
  const plan = planView({
    tender,
    rooms: exampleHouseRooms(),
    works: exampleHouseWorks(building),
    dossier: null,
    files: HOUSE_FILES,
    trades: [...EXAMPLE_HOUSE_TRADES],
    building: row,
  });
  return {
    tender,
    choices: exampleHouseChoices(row),
    plan: { ...plan, hasSheet: false },
    lines: exampleHouseLines(building),
  };
}
