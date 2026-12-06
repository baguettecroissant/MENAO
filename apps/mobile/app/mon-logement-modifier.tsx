import { Redirect, useLocalSearchParams } from "expo-router";
import { LogementEditScreen } from "@/components/logement-edit";
import { LOGEMENT_ROWS, type LogementRow } from "@/components/logement-screen";
import { useSession } from "@/lib/session";

const isRow = (value: string | undefined): value is LogementRow =>
  LOGEMENT_ROWS.includes(value as LogementRow);

/** Modification d'une rubrique de « Mon logement » (F-237) : `kind` et `rubrique`. */
export default function MonLogementModifier() {
  const { signedIn } = useSession();
  const { kind, rubrique } = useLocalSearchParams<{ kind?: string; rubrique?: string }>();
  if (!signedIn || !isRow(rubrique)) return <Redirect href="/mon-logement" />;
  return (
    <LogementEditScreen kind={kind === "secondaire" ? "secondaire" : "principale"} row={rubrique} />
  );
}
