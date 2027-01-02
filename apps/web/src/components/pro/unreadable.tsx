"use client";

import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";

/** Rien à montrer et lecture impossible (F-491) : le dire, avec « Réessayer ». */
export function Unreadable({ onRetry }: { onRetry: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-app flex-1 flex-col items-start gap-3 px-4 pt-6 sm:px-6">
      <Alert tone="error">{fr.pro.lists.unreadable}</Alert>
      <Button type="button" variant="secondary" size="sm" block={false} onClick={onRetry}>
        {fr.pro.lists.retry}
      </Button>
    </main>
  );
}
