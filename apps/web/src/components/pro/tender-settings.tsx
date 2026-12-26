"use client";

import { Pencil } from "lucide-react";
import { useState, useTransition } from "react";
import { Drawer } from "@/components/drawer";
import { Button, Field, buttonClasses, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { deleteTender, updateTender } from "@/lib/artisan/tender-actions";

const t = fr.pro.tenders;
const STATUSES = ["en_cours", "envoye", "retenu", "perdu"] as const;

/**
 * « Modifier » dans l'en-tête d'un appel d'offres (F-389) : nom, architecte, date de remise, suivi
 * de l'offre et suppression, rangés dans un tiroir plutôt qu'au bas de chaque étape.
 */
export function TenderSettings({
  tender,
}: {
  tender: {
    id: string;
    name: string;
    client_name: string | null;
    due_on: string | null;
    status: string;
  };
}) {
  const [open, setOpen] = useState(false);
  const [saving, save] = useTransition();
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`${buttonClasses({ variant: "secondary", block: false })} gap-2 max-sm:min-h-11 max-sm:px-3.5`}
      >
        <Pencil aria-hidden="true" className="size-4" />
        <span className="max-sm:sr-only">{t.edit}</span>
      </button>
      <Drawer open={open} onClose={() => setOpen(false)} title={t.editTitle} backLabel={t.close}>
        {/* Monté à l'ouverture : le formulaire repart toujours des valeurs enregistrées. */}
        {open && (
          <>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                save(async () => {
                  await updateTender(data);
                  setOpen(false);
                });
              }}
              className="flex flex-col gap-4"
            >
              <input type="hidden" name="tenderId" value={tender.id} />
              <label className="flex flex-col gap-1.5 text-sm font-semibold">
                {t.columns.status}
                <select name="status" defaultValue={tender.status} className={inputClasses}>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {t.status[s]}
                    </option>
                  ))}
                </select>
              </label>
              <Field
                label={t.fields.name}
                name="name"
                required
                maxLength={160}
                defaultValue={tender.name}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label={t.fields.client}
                  name="client"
                  maxLength={160}
                  defaultValue={tender.client_name ?? ""}
                />
                <Field
                  label={t.fields.due}
                  name="due"
                  type="date"
                  defaultValue={tender.due_on ?? ""}
                />
              </div>
              <Button type="submit" disabled={saving}>
                {t.followSave}
              </Button>
            </form>
            <details className="border-t border-border pt-4">
              <summary className="cursor-pointer text-sm font-semibold text-danger">
                {t.deleteTitle}
              </summary>
              <form action={deleteTender} className="mt-3 flex flex-col gap-3">
                <input type="hidden" name="tenderId" value={tender.id} />
                <p className="text-sm text-label">{t.deleteConfirm}</p>
                <Button
                  type="submit"
                  variant="danger"
                  size="sm"
                  block={false}
                  className="self-start"
                >
                  {t.deleteYes}
                </Button>
              </form>
            </details>
          </>
        )}
      </Drawer>
    </>
  );
}
