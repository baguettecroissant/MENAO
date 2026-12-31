"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  deleteExpense,
  setExpensePaid,
  type ExpenseActionResult,
} from "@/lib/artisan/expense-actions";
import { MONEY_KEY } from "@/lib/artisan/money-data";
import { reachServer } from "@/lib/reach-server";

const d = fr.pro.expenses.detail;

/** Un geste sur la dépense : bouton en attente, échec dit à l'écran (F-491). */
function useExpenseAction(call: () => Promise<ExpenseActionResult>) {
  const queryClient = useQueryClient();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = () =>
    startTransition(async () => {
      setError(null);
      const result = await reachServer(call());
      if (result && !result.ok) {
        setError(result.error);
        return;
      }
      void queryClient.invalidateQueries({ queryKey: MONEY_KEY });
    });
  return { pending, error, run };
}

/** « Marquer comme payée » ou « Marquer comme non payée ». */
export function ExpensePaidButton({ expenseId, paid }: { expenseId: string; paid: boolean }) {
  const { pending, error, run } = useExpenseAction(() => setExpensePaid(expenseId, !paid));
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant={paid ? "secondary" : "primary"}
        block={false}
        disabled={pending}
        aria-busy={pending}
        onClick={run}
      >
        {!paid && <Check aria-hidden="true" className="size-4" />}
        {pending ? d.saving : paid ? d.markUnpaid : d.markPaid}
      </Button>
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}

/** « Supprimer définitivement » : la page ne change qu'une fois la dépense supprimée. */
export function ExpenseDeleteButton({ expenseId }: { expenseId: string }) {
  const { pending, error, run } = useExpenseAction(() => deleteExpense(expenseId));
  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        type="button"
        variant="danger"
        block={false}
        disabled={pending}
        aria-busy={pending}
        onClick={run}
      >
        {pending ? d.deleting : d.deleteSubmit}
      </Button>
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}
