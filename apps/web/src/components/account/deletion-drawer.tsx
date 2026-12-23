"use client";

import { useState } from "react";
import { DeletionForm } from "@/components/account/account-forms";
import { Drawer } from "@/components/drawer";
import { fr } from "@/i18n/fr";

const t = fr.account;

/**
 * « Supprimer mon compte » (F-322) : tout en bas, à part ; la demande s'écrit dans un tiroir.
 * `initiallyOpen` : arrivée depuis la page publique « Supprimer mon compte » (ADR 0526).
 */
export function DeletionDrawer({ initiallyOpen = false }: { initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-touch text-sm font-semibold text-danger underline-offset-2 hover:underline"
      >
        {t.deletion.title}
      </button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={t.deletion.title}
        backLabel={t.close}
        side
      >
        {open && (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">{t.deletion.intro}</p>
            {/* TODO(legal) : durées de conservation et anonymisation à valider avant tout effacement automatique. */}
            <DeletionForm initiallyOpen />
          </div>
        )}
      </Drawer>
    </>
  );
}
