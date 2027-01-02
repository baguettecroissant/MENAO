"use client";

import { MapPin } from "lucide-react";
import { useActionState, useCallback, useState } from "react";
import { Drawer } from "@/components/drawer";
import { Alert, Button, ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { formatDay } from "@/lib/format";
import { deleteDraftProject } from "@/lib/project/space-actions";
import { reachAction } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";
import { useActionSuccess } from "@/lib/use-action-success";

const t = fr.myChantiers.drafts;
/** Recherches montrées d'emblée ; les suivantes au clic. */
const SHOWN = 10;

export type DraftSearch = {
  id: string;
  status: string;
  summary: string | null;
  description: string;
  ville_nom: string | null;
  created_at: string;
  trades: { label: string } | null;
};

/** Titre lisible d'une recherche : résumé de l'analyse, sinon début de la description. */
function titleOf(draft: DraftSearch): string {
  const text = (draft.summary ?? draft.description).trim();
  if (!text) return t.untitled;
  return text.length > 90 ? `${text.slice(0, 88).trimEnd()}…` : text;
}

/**
 * Recherches commencées sans demande envoyée (F-12, ADR 0040) : reprise à la bonne étape
 * (critères à valider, ou choix des artisans), ou suppression avec les photos.
 */
export function DraftSearches({ drafts }: { drafts: readonly DraftSearch[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? drafts : drafts.slice(0, SHOWN);
  const more = drafts.length - shown.length;
  return (
    <section aria-labelledby="recherches" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="recherches" className="text-lg font-medium">
          {t.title}
        </h2>
        <p className="text-sm text-muted-foreground">{t.intro}</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 3xl:grid-cols-3 4xl:grid-cols-4">
        {shown.map((draft) => {
          const title = titleOf(draft);
          const href =
            draft.status === "criteres_valides"
              ? `/recherche/${draft.id}/artisans`
              : `/recherche/${draft.id}`;
          return (
            <li
              key={draft.id}
              className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-card"
            >
              <div className="flex flex-col gap-1">
                {draft.trades?.label && (
                  <p className="text-xs font-medium text-primary-strong">{draft.trades.label}</p>
                )}
                <h3 className="text-sm font-medium">{title}</h3>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  {draft.ville_nom && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin aria-hidden="true" className="size-3.5" />
                      {draft.ville_nom}
                    </span>
                  )}
                  <span>{t.started(formatDay(draft.created_at))}</span>
                </p>
              </div>
              <div className="mt-auto flex items-center gap-3">
                <ButtonLink href={href as AnyRoute} size="sm">
                  {t.resume}
                </ButtonLink>
                <DeleteDraft id={draft.id} title={title} />
              </div>
            </li>
          );
        })}
      </ul>
      {more > 0 && (
        <Button
          type="button"
          variant="outline"
          block={false}
          className="self-start"
          onClick={() => setAll(true)}
        >
          {t.more(more)}
        </Button>
      )}
    </section>
  );
}

/** « Supprimer » : confirmée dans un tiroir, avec l'attente et l'erreur dites (F-491). */
function DeleteDraft({ id, title }: { id: string; title: string }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const [state, formAction, pending] = useActionState(
    reachAction(deleteDraftProject.bind(null, id)),
    initialFormState,
  );
  useActionSuccess(state, close);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t.deleteLabel(title)}
        className="min-h-touch text-sm font-medium text-danger underline-offset-2 hover:underline"
      >
        {t.delete}
      </button>
      <Drawer open={open} onClose={close} title={t.deleteTitle} backLabel={t.deleteCancel}>
        <form action={formAction} className="flex flex-col gap-4">
          <p className="text-sm text-label">{t.deleteText(title)}</p>
          {state.error && <Alert tone="error">{state.error}</Alert>}
          <div className="flex flex-col gap-2">
            <Button type="submit" variant="danger" size="lg" disabled={pending}>
              {pending ? t.deleting : t.delete}
            </Button>
            <Button type="button" variant="ghost" size="lg" disabled={pending} onClick={close}>
              {t.deleteCancel}
            </Button>
          </div>
        </form>
      </Drawer>
    </>
  );
}
