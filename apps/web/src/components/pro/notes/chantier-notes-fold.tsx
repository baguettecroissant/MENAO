"use client";

import type { ArtisanNoteLink } from "@menao/core";
import { StickyNote } from "lucide-react";
import type { ReactNode } from "react";
import { ExampleLock } from "@/components/pro/examples";
import { Fold } from "@/components/pro/fold";
import { fr } from "@/i18n/fr";
import { LinkedNotes, useLinkedNotes } from "./linked-notes";

const t = fr.pro.notes;
const lines = fr.pro.sheet.lines;

type Props = {
  link: ArtisanNoteLink;
  /** Compte rendu de la visite, s'il y en a eu une (ADR 0106) : il garde sa place. */
  visitNotes: string | null;
  visitForm: ReactNode;
};

/**
 * « Mes notes » sur la fiche d'un chantier : celles de la visite, et celles du carnet rangées ici
 * (F-481). Un exemple n'a pas de carnet à lire.
 */
export function ChantierNotesFold({ example, ...props }: Props & { example: boolean }) {
  if (!example) return <OwnNotesFold {...props} />;
  if (!props.visitForm) return null;
  return (
    <Fold icon={StickyNote} title={lines.notes} detail={props.visitNotes || lines.noNotes} brief>
      <ExampleLock locked>{props.visitForm}</ExampleLock>
    </Fold>
  );
}

function OwnNotesFold({ link, visitNotes, visitForm }: Props) {
  const notebook = useLinkedNotes(link.id);
  const count = notebook?.notes.length ?? 0;
  return (
    <Fold
      icon={StickyNote}
      title={lines.notes}
      detail={
        [count > 0 ? t.count(count) : null, visitNotes].filter(Boolean).join(" · ") || lines.noNotes
      }
      brief
    >
      <LinkedNotes link={link} notebook={notebook} />
      {visitForm && (
        <section className="flex flex-col gap-2.5 border-t border-border pt-4">
          <h3 className="text-sm font-semibold text-muted-foreground">{t.visit}</h3>
          {visitForm}
        </section>
      )}
    </Fold>
  );
}
