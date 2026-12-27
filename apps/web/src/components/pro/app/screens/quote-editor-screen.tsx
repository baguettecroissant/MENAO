"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Route } from "next";
import { notFound, redirect, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PageLoading } from "@/components/page-loading";
import { LogoPrompt } from "@/components/pro/logo-prompt";
import { QuoteEditor, type StoredQuote, editorContent } from "@/components/pro/quote-editor";
import { QuoteHeader } from "@/components/pro/quote-header";
import { useQuoteShelf } from "@/components/pro/use-menao-catalogue";
import { fr } from "@/i18n/fr";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import { ficheKey, ficheQuery } from "@/lib/artisan/fiche-queries";
import { MONEY_KEY } from "@/lib/artisan/money-data";
import { quoteArticlesQuery } from "@/lib/artisan/quote-articles-query";
import type { QuoteEditorView } from "@/lib/artisan/quote-editor-view";
import { quoteEditorKey, quoteEditorQuery } from "@/lib/artisan/quote-editor-queries";
import type { ScreenProps } from "./registry";

const t = fr.pro.quote;

type EditorView = Extract<QuoteEditorView, { kind: "editor" }>;

const contentOf = (view: EditorView) =>
  editorContent(view.editor.initialLines, view.editor.initialCosts, view.editor.initialTerms);

/**
 * Éditeur de devis (F-19, ADR 0411), affiché par le navigateur (navigation sans serveur,
 * ADR 0415) : préchargé depuis la fiche du chantier, il s'ouvre sans attendre, puis prend les
 * données fraîches. Relu à chaque retour sur l'onglet (F-377) : complété entre-temps sur le
 * téléphone, le devis ne doit pas être réécrit par la version restée ouverte ici.
 */
export function QuoteEditorScreen({ params }: ScreenProps) {
  const id = params.id ?? "";
  const { data: view } = useQuery({ ...quoteEditorQuery(id), refetchOnWindowFocus: "always" });
  if (!view) return <PageLoading />;
  if (view.kind === "absent") notFound();
  if (view.kind === "closed") redirect(`/pro/chantiers/${id}` as Route);
  return <EditorScreen id={id} view={view} />;
}

function EditorScreen({ id, view }: { id: string; view: EditorView }) {
  const queryClient = useQueryClient();
  // Bibliothèque et lignes d'anciens devis : lues d'avance, proposées dès la première lettre.
  const { data: articles } = useQuery(quoteArticlesQuery);
  const menao = useQuoteShelf(articles?.menao);
  // Les données fraîches servent tout de suite (TVA, formule…), mais l'éditeur ne repart de leurs
  // lignes que si elles diffèrent de ce qu'il montre, et une fois libre (aucune modification à
  // enregistrer, ni ligne ni tiroir ouverts) : rien de saisi n'est jamais effacé.
  const [shown, setShown] = useState({ view, version: 0 });
  const [editor, setEditor] = useState(() => ({ busy: false, content: contentOf(view) }));
  /** Contenu que l'éditeur a lui-même rangé dans le cache : il n'a pas à en repartir. */
  const [own, setOwn] = useState<string | null>(null);
  // Venu d'un appel d'offres (F-415) : l'éditeur, s'il est vide, reprend ses postes.
  const fromTender = useSearchParams().get("dpgf");
  // Rappel du logo : il reste à l'écran après l'envoi, le temps de le dire.
  const [logoUserId] = useState(view.logoUserId);
  if (view !== shown.view && !editor.busy) {
    const fresh = contentOf(view);
    const newVoiceDraft =
      Boolean(view.editor.voiceDraft?.length) &&
      JSON.stringify(view.editor.voiceDraft) !== JSON.stringify(shown.view.editor.voiceDraft);
    const restart = (fresh !== editor.content && fresh !== own) || newVoiceDraft;
    setShown({ view, version: shown.version + (restart ? 1 : 0) });
    if (restart) setEditor({ busy: false, content: fresh });
  }

  /** Aperçu et envoi lus d'avance : périmés ; l'aperçu est relu tout de suite (ADR 0416). */
  function refreshPreview() {
    queryClient.removeQueries({ queryKey: ficheKey("devis-apercu", id) });
    queryClient.removeQueries({ queryKey: ficheKey("devis-envoi", id) });
    void queryClient.prefetchQuery(ficheQuery(queryClient, "devis-apercu", id));
  }

  function onSaved() {
    // Brouillon présent sur la fiche, liste des devis : relus à la prochaine visite.
    void queryClient.invalidateQueries({ queryKey: [...PRO_KEY, "chantier", id] });
    void queryClient.invalidateQueries({ queryKey: MONEY_KEY });
    refreshPreview();
  }

  /**
   * Ce que l'éditeur vient d'enregistrer ou d'écarter, rangé aussi dans le cache : quitté puis
   * rouvert dans la foulée, il repart de là et non de sa première lecture (F-377).
   */
  function onStored(stored: Partial<StoredQuote>) {
    // Relecture partie avant l'enregistrement : elle ramènerait les lignes d'avant.
    void queryClient.cancelQueries({ queryKey: quoteEditorKey(id) });
    const next = queryClient.setQueryData<QuoteEditorView>(quoteEditorKey(id), (old) =>
      old?.kind === "editor" ? { ...old, editor: { ...old.editor, ...stored } } : old,
    );
    if (next?.kind === "editor") setOwn(contentOf(next));
  }

  // Brouillon déjà enregistré : son aperçu est lu d'avance, « Générer le devis » l'ouvre aussitôt.
  const saved = view.editor.saved;
  useEffect(() => {
    if (saved) void queryClient.prefetchQuery(ficheQuery(queryClient, "devis-apercu", id));
  }, [saved, id, queryClient]);

  /** Aperçu affiché par le navigateur, sans page du serveur (ADR 0416). */
  function openPreview(href: string) {
    window.history.pushState(null, "", href);
    window.scrollTo(0, 0);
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
      {logoUserId && (
        <div className="mx-auto w-full max-w-app px-4 pt-5 sm:px-6 lg:px-10">
          <LogoPrompt
            userId={logoUserId}
            onSent={() => {
              void queryClient.invalidateQueries({ queryKey: quoteEditorKey(id) });
              if (saved) refreshPreview();
            }}
          />
        </div>
      )}
      <QuoteEditor
        key={shown.version}
        chantierId={id}
        {...view.editor}
        fromTender={fromTender}
        works={articles?.works}
        menao={menao}
        onStateChange={setEditor}
        onSaved={onSaved}
        onStored={onStored}
        onPreview={openPreview}
      />
    </main>
  );
}
