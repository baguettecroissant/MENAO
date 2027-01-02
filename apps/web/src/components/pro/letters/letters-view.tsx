"use client";

import { letterExcerpt, matchLetters, type Letter } from "@menao/core";
import { letterModel } from "@menao/documents";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, FileText, Pencil, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { callAgent } from "@/components/pro/agent/agent";
import { useProSpace } from "@/components/pro/app/space-context";
import { Alert, Button, buttonClasses, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  deleteLetter,
  letterPdfHref,
  lettersKey,
  type LetterBox,
} from "@/lib/artisan/letters-data";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/client";
import { useArrival } from "@/lib/use-arrival";
import { LetterForm } from "./letter-form";
import { LetterPaper } from "./letter-paper";

const t = fr.pro.letters;
/** En dessous, chercher prend plus de temps que lire. */
const SEARCH_FROM = 6;
const day = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/**
 * « Mes courriers » (F-489, ADR 0650) : la pile à gauche, le courrier ouvert à droite, tel qu'il
 * s'imprimera. Au téléphone, l'un après l'autre.
 */
export function LettersView({ box }: { box: LetterBox }) {
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Letter | "nouveau" | null>(null);
  // Carte de l'assistante : le courrier qu'elle vient d'écrire.
  useArrival("courrier", setOpenId);

  const { letters } = box;
  const shown = matchLetters(letters, query);
  const chosen = letters.find((l) => l.id === openId) ?? null;
  // Grand écran : le dernier courrier est déjà ouvert.
  const open = chosen ?? shown[0] ?? null;

  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
        <div
          className={`flex-wrap items-end gap-x-5 gap-y-4 ${chosen ? "hidden lg:flex" : "flex"}`}
        >
          <div className="mr-auto flex flex-col gap-1.5">
            <h1 className="text-[1.9375rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
            <p className="text-muted-foreground">{t.intro}</p>
          </div>
          <div className="flex flex-wrap gap-2.5 max-sm:w-full max-sm:[&>button]:flex-1">
            {/* Téléphone : elle est déjà au milieu de la barre du bas. */}
            <Button
              type="button"
              variant="secondary"
              block={false}
              className="max-sm:hidden"
              onClick={() => callAgent()}
            >
              {t.askManon}
            </Button>
            <Button type="button" block={false} onClick={() => setEditing("nouveau")}>
              <Plus aria-hidden="true" className="size-5" />
              {t.write}
            </Button>
          </div>
        </div>
        {letters.length === 0 ? (
          <p className="max-w-3xl rounded-card border border-dashed border-border-strong px-5 py-8 text-center text-balance text-muted-foreground">
            {t.empty}
          </p>
        ) : (
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(17rem,23rem)_minmax(0,1fr)] 3xl:grid-cols-[36rem_minmax(0,1fr)] 3xl:gap-14">
            <div className={`flex-col gap-3 ${chosen ? "hidden lg:flex" : "flex"}`}>
              {letters.length >= SEARCH_FROM && (
                <label className="flex h-12 items-center gap-2.5 rounded-pill border border-border bg-surface px-5 focus-within:ring-4 focus-within:ring-primary/20">
                  <Search aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
                  <span className="sr-only">{t.search}</span>
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t.search}
                    className="min-w-0 flex-1 bg-transparent text-base text-ellipsis outline-none placeholder:text-muted-foreground"
                  />
                </label>
              )}
              {shown.length === 0 && (
                <p className="rounded-card border border-dashed border-border-strong px-5 py-8 text-center text-muted-foreground">
                  {t.noMatch}
                </p>
              )}
              <ul aria-label={t.title} className="flex flex-col gap-2.5">
                {shown.map((letter) => (
                  <li key={letter.id}>
                    <button
                      type="button"
                      aria-current={letter.id === open?.id ? "true" : undefined}
                      onClick={() => {
                        setOpenId(letter.id);
                        window.scrollTo({ top: 0 });
                      }}
                      className={`flex w-full flex-col gap-1 rounded-card border border-border bg-surface px-4.5 py-4 text-left transition-colors hover:border-border-strong lg:aria-[current]:border-primary lg:aria-[current]:bg-primary-softer ${focusRing}`}
                    >
                      <span className="flex w-full items-baseline justify-between gap-3">
                        <span className="truncate font-semibold">{letter.recipient}</span>
                        <span className="shrink-0 text-sm text-muted-foreground">
                          {day.format(new Date(letter.dated))}
                        </span>
                      </span>
                      <span className="line-clamp-1 text-[0.9375rem]">{letter.subject}</span>
                      <span className="line-clamp-2 text-sm text-muted-foreground">
                        {letterExcerpt(letter.body)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            {open && (
              <div className={chosen ? "" : "hidden lg:block"}>
                <OpenLetter
                  key={open.id}
                  letter={open}
                  box={box}
                  onBack={() => setOpenId(null)}
                  onEdit={() => setEditing(open)}
                />
              </div>
            )}
          </div>
        )}
      </div>
      {editing && (
        <LetterForm
          letter={editing === "nouveau" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(id) => {
            setEditing(null);
            setQuery("");
            setOpenId(id);
          }}
        />
      )}
    </main>
  );
}

function OpenLetter({
  letter,
  box,
  onBack,
  onEdit,
}: {
  letter: Letter;
  box: LetterBox;
  onBack: () => void;
  onEdit: () => void;
}) {
  const { artisanId } = useProSpace();
  const queryClient = useQueryClient();
  const [supabase] = useState(createClient);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    const refused = await deleteLetter(supabase, letter.id).catch(() => fr.errors.generic);
    if (refused) return setError(refused);
    onBack();
    await queryClient.invalidateQueries({ queryKey: lettersKey(artisanId) });
  }
  return (
    <section
      aria-label={t.paper(letter.recipient)}
      className="mx-auto flex max-w-[52rem] flex-col gap-5 3xl:mx-0 3xl:max-w-[56rem]"
    >
      <button
        type="button"
        onClick={onBack}
        className={`-ml-1 inline-flex min-h-11 items-center gap-1 self-start rounded-button pr-3 font-semibold lg:hidden ${focusRing}`}
      >
        <ChevronLeft aria-hidden="true" className="size-5" />
        {t.back}
      </button>
      <div className="flex flex-wrap items-center gap-2.5">
        <a
          href={letterPdfHref(letter.id)}
          target="_blank"
          rel="noopener"
          className={buttonClasses({ block: false })}
        >
          <FileText aria-hidden="true" className="size-5" />
          {t.pdf}
        </a>
        <Button type="button" variant="secondary" block={false} onClick={onEdit}>
          <Pencil aria-hidden="true" className="size-4.5" />
          {t.edit}
        </Button>
        {letter.chantierId && (
          <Link
            href={`/pro/chantiers/${letter.chantierId}` as AnyRoute}
            className={buttonClasses({ variant: "ghost", block: false })}
          >
            {t.openChantier}
          </Link>
        )}
        {asking ? (
          <span className="ml-auto flex flex-wrap items-center gap-2">
            <span className="font-semibold">{t.deleteAsk}</span>
            <Button type="button" variant="outline" block={false} onClick={() => setAsking(false)}>
              {t.keep}
            </Button>
            <Button type="button" variant="danger" block={false} onClick={() => void remove()}>
              {t.deleteConfirm}
            </Button>
          </span>
        ) : (
          <Button
            type="button"
            variant="danger-text"
            block={false}
            className="sm:ml-auto"
            onClick={() => setAsking(true)}
          >
            {t.delete}
          </Button>
        )}
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      {letter.address.length === 0 && <Alert tone="info">{t.noAddress}</Alert>}
      <LetterPaper
        model={letterModel({ letter, issuer: box.issuer, signataire: box.signataire })}
        logoUrl={box.logoUrl}
      />
    </section>
  );
}
