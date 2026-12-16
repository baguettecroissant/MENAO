import {
  defaultExpenseChantier,
  expensePieceChantier,
  expensePiecePrefill,
  expensePieceTitle,
  expensePrefillValues,
  parisToday,
} from "@menao/core";
import { useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { ExpenseFormView } from "@/components/pro/expense-form";
import { FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { loadExpensePieceView } from "@/lib/expense-inbox";
import { loadNewExpenseChantiers } from "@/lib/pro-expenses";
import { useFocusData } from "@/lib/use-focus-data";
import { withTeamPermission } from "@/components/team-gate";
import { Notice } from "@/ui";

/**
 * Nouvelle dépense (F-62), comme sur le site ; `?chantier=` pré-choisit le chantier, sinon le
 * chantier du jour (F-269) ; `?photo=1` (« Photo du ticket ») ouvre l'appareil photo dès l'arrivée ;
 * `?piece=` ouvre une pièce « À vérifier » pour la corriger (F-302, ADR 0495).
 */
function NewExpenseScreen() {
  const { piece } = useLocalSearchParams<{ piece?: string }>();
  return piece ? <PieceExpenseScreen pieceId={piece} /> : <ManualExpenseScreen />;
}

/**
 * Pièce « À vérifier » ouverte (F-302) : le formulaire d'une dépense rempli avec ce qui a été lu,
 * la photo au-dessus. L'enregistrer valide la pièce. Le chantier n'est jamais rangé tout seul :
 * celui du ticket est présélectionné, celui que désigne la pièce est proposé (ADR 0494).
 */
function PieceExpenseScreen({ pieceId }: { pieceId: string }) {
  const [view] = useFocusData(
    useCallback(() => loadExpensePieceView(pieceId), [pieceId]),
    undefined,
    `depense-piece:${pieceId}`,
  );
  const title = fr.proExpenses.form.newTitle;
  if (view === undefined) return <FicheSkeleton title={title} />;
  if (view === null) {
    return (
      <FicheScreen title={title}>
        <Notice tone="error">{fr.proExpenses.error}</Notice>
      </FicheScreen>
    );
  }
  const { piece, chantiers, documentUrl } = view;
  const { paid, ...prefill } = expensePrefillValues(expensePiecePrefill(piece));
  const place = expensePieceChantier(piece, chantiers);
  return (
    <ExpenseFormView
      title={title}
      expenseId={null}
      pieceId={piece.id}
      initial={{
        supplierName: "",
        reference: "",
        kind: "facture",
        category: "",
        issuedOn: parisToday(),
        dueOn: "",
        paidOn: "",
        totalHt: "",
        totalTva: "",
        ...prefill,
        title: expensePieceTitle(piece) ?? "",
        paid: paid === true,
        // Ticket : le chantier indiqué par l'ouvrier, que le patron confirme en enregistrant.
        chantierId: place.hint ? "" : (place.chantierId ?? ""),
        notes: piece.note ?? "",
      }}
      initialLines={piece.lines}
      hasDocument={documentUrl !== null}
      documentUrl={piece.document_mime?.startsWith("image/") ? documentUrl : null}
      chantiers={chantiers}
      initialProposal={
        place.hint && place.chantierId ? { chantierId: place.chantierId, hint: place.hint } : null
      }
    />
  );
}

function ManualExpenseScreen() {
  const { chantier, photo } = useLocalSearchParams<{ chantier?: string; photo?: string }>();
  const [chantiers] = useFocusData(loadNewExpenseChantiers);
  const title = fr.proExpenses.form.newTitle;
  if (chantiers === undefined) return <FicheSkeleton title={title} />;
  const list = chantiers?.options ?? [];
  return (
    <ExpenseFormView
      title={title}
      expenseId={null}
      initial={{
        title: "",
        supplierName: "",
        reference: "",
        kind: "facture",
        category: "",
        issuedOn: parisToday(),
        dueOn: "",
        paidOn: "",
        paid: false,
        chantierId: defaultExpenseChantier(list, chantier, chantiers?.today),
        totalHt: "",
        totalTva: "",
        notes: "",
      }}
      initialLines={[]}
      hasDocument={false}
      chantiers={list}
      takePhoto={photo === "1"}
    />
  );
}

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("money", NewExpenseScreen);
