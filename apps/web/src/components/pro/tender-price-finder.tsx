"use client";

import { dpgfUnit } from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useMemo } from "react";
import { Drawer } from "@/components/drawer";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { quoteArticlesQuery } from "@/lib/artisan/quote-articles-query";
import type { TenderLine } from "@/lib/artisan/tenders";
import { ArticlePicker } from "./quote-articles-panel";
import { money } from "./quote-ui";
import { useQuoteShelf } from "./use-menao-catalogue";

const t = fr.pro.tenders.finder;

/** « Trouver un prix », sous un poste à chiffrer. */
export function FindPrice({
  post,
  label = t.open,
  onOpen,
}: {
  post: TenderLine;
  label?: string;
  onOpen: (post: TenderLine) => void;
}) {
  return (
    <button
      type="button"
      aria-label={t.openFor(post.designation)}
      onClick={() => onOpen(post)}
      className="mt-1 inline-flex min-h-7 items-center gap-1.5 text-xs font-semibold text-primary-strong hover:underline focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none max-md:min-h-9 max-md:text-sm"
    >
      <Search aria-hidden="true" className="size-3.5" />
      {label}
    </button>
  );
}

/**
 * Prix d'un poste pris dans les bibliothèques (F-400, ADR 0569) : les ouvrages qui s'en approchent
 * d'abord, puis une recherche. Plusieurs ouvrages s'additionnent pour une unité du poste.
 */
export function TenderPriceFinder({
  post,
  trades,
  onClose,
  onPrice,
}: {
  post: TenderLine | null;
  /** Métiers de son lot. */
  trades: readonly string[];
  onClose: () => void;
  onPrice: (post: TenderLine, cents: number) => void;
}) {
  return (
    <Drawer open={post !== null} onClose={onClose} title={t.open} backLabel={t.back} side>
      {post && (
        <Finder
          key={post.id}
          post={post}
          trades={trades}
          onPrice={(cents) => onPrice(post, cents)}
        />
      )}
    </Drawer>
  );
}

function Finder({
  post,
  trades,
  onPrice,
}: {
  post: TenderLine;
  trades: readonly string[];
  onPrice: (cents: number) => void;
}) {
  const { data: articles, isError } = useQuery(quoteArticlesQuery);
  const menao = useQuoteShelf(articles?.menao, trades);
  const near = useMemo(
    () => ({
      designation: post.designation,
      unit: dpgfUnit(post.unit_label),
      unitLabel: post.unit_label ?? "",
      trades,
    }),
    [post, trades],
  );
  return (
    <>
      <p className="mb-3 text-[0.9375rem] leading-snug font-semibold">{post.designation}</p>
      {isError ? (
        <Alert tone="error">{t.failed}</Alert>
      ) : articles ? (
        <ArticlePicker
          works={articles.works}
          past={articles.past}
          menao={menao}
          near={near}
          onPick={(_, totalCents) => onPrice(totalCents)}
          submitLabel={(count, totalCents) => t.submit(count > 0 ? money(totalCents) : null)}
        />
      ) : (
        <p className="py-8 text-center text-[0.9375rem] text-muted-foreground">
          {fr.pro.library.catalogue.loading}
        </p>
      )}
    </>
  );
}
