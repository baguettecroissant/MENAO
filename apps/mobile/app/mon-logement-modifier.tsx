import { Redirect, useLocalSearchParams } from "expo-router";
import { LogementEditScreen } from "@/components/logement-edit";
import { LOGEMENT_ROWS, type LogementRow } from "@/components/logement-screen";
import { useSession } from "@/lib/session";

const isRow = (value: string | undefined): value is LogementRow =>
  LOGEMENT_ROWS.includes(value as LogementRow);

/** Modification d'une rubrique d'un logement (F-237, F-477) : `rubrique`, et `bien` s'il existe. */
export default function MonLogementModifier() {
  const { signedIn } = useSession();
  const { bien, rubrique } = useLocalSearchParams<{ bien?: string; rubrique?: string }>();
  if (!signedIn || !isRow(rubrique)) return <Redirect href="/mon-logement" />;
  return <LogementEditScreen homeId={bien ?? null} row={rubrique} />;
}
