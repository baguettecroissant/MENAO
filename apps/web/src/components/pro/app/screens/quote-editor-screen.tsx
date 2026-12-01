"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Route } from "next";
import { notFound, redirect } from "next/navigation";
import { useState } from "react";
import { PageLoading } from "@/components/page-loading";
import { LogoPrompt } from "@/components/pro/logo-prompt";
import { QuoteEditor, editorContent } from "@/components/pro/quote-editor";
import { QuoteHeader } from "@/components/pro/quote-header";
import { fr } from "@/i18n/fr";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import { MONEY_KEY } from "@/lib/artisan/money-data";
import type { QuoteEditorView } from "@/lib/artisan/quote-editor-view";
import { quoteEditorQuery } from "@/lib/artisan/quote-editor-queries";
import type { ScreenProps } from "./registry";

const t = fr.pro.quote;

type EditorView = Extract<QuoteEditorView, { kind: "editor" }>;

const contentOf = (view: EditorView) =>
  editorContent(view.editor.initialLines, view.editor.initialCosts);

/**
 * Éditeur de devis (F-19, ADR 0411), affiché par le navigateur (navigation sans serveur,
 * ADR 0415) : préchargé depuis la fiche du chantier, il s'ouvre sans attendre, puis prend les
 * données fraîches. Jamais de relecture au retour sur l'onglet : c'est un écran de saisie.
 */
export function QuoteEditorScreen({ params }: ScreenProps) {
  const id = params.id ?? "";
  const { data: view } = useQuery({ ...quoteEditorQuery(id), refetchOnWindowFocus: false });
  if (!view) return <PageLoading />;
  if (view.kind === "absent") notFound();
  if (view.kind === "closed") redirect(`/pro/chantiers/${id}` as Route);
  return <EditorScreen id={id} view={view} />;
}

function EditorScreen({ id, view }: { id: string; view: EditorView }) {
  const queryClient = useQueryClient();
  // Les données fraîches servent tout de suite (TVA, formule…), mais l'éditeur ne repart de leurs
  // lignes que si elles diffèrent de ce qu'il montre et qu'aucune modification n'est en cours :
  // rien de saisi n'est jamais effacé.
  const [shown, setShown] = useState({ view, version: 0 });
  const [editor, setEditor] = useState(() => ({ dirty: false, content: contentOf(view) }));
  if (view !== shown.view) {
    const fresh = contentOf(view);
    const newVoiceDraft =
      Boolean(view.editor.voiceDraft?.length) &&
      JSON.stringify(view.editor.voiceDraft) !== JSON.stringify(shown.view.editor.voiceDraft);
    const restart = !editor.dirty && (fresh !== editor.content || newVoiceDraft);
    setShown({ view, version: shown.version + (restart ? 1 : 0) });
    if (restart) setEditor({ dirty: false, content: fresh });
  }

  function onSaved() {
    // Brouillon présent sur la fiche, liste des devis : relus à la prochaine visite.
    void queryClient.invalidateQueries({ queryKey: [...PRO_KEY, "chantier", id] });
    void queryClient.invalidateQueries({ queryKey: MONEY_KEY });
    // Aperçu et envoi lus d'avance : périmés, relus à l'ouverture (ADR 0416).
    queryClient.removeQueries({ queryKey: [...PRO_KEY, "devis-apercu", id] });
    queryClient.removeQueries({ queryKey: [...PRO_KEY, "devis-envoi", id] });
  }

  return (
    <main className="flex flex-1 flex-col">
      <QuoteHeader
        backHref={`/pro/chantiers/${id}`}
        backLabel={t.back}
        title={t.title}
        {...view.header}
        step="lignes"
        chantierId={id}
        wide
      />
      {view.logoUserId && (
        <div className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6 lg:px-10">
          <LogoPrompt userId={view.logoUserId} />
        </div>
      )}
      <QuoteEditor
        key={shown.version}
        chantierId={id}
        {...view.editor}
        onStateChange={setEditor}
        onSaved={onSaved}
      />
    </main>
  );
}
