"use client";

import {
  articleFamily,
  type CctpArticle,
  cctpArticles,
  cctpForPosts,
  cctpReminders,
  cctpWithoutPost,
  searchCctp,
} from "@menao/core";
import { BookOpenText, ChevronDown, CircleAlert, ExternalLink, Search, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState } from "react";
import { Drawer } from "@/components/drawer";
import { Alert, Button, StatusBadge, buttonClasses, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { TenderDocument } from "@/lib/artisan/tender-documents";
import type { TenderLine } from "@/lib/artisan/tenders";
import { createClient } from "@/lib/supabase/client";
import { readWrittenDocument } from "@/lib/upload/written-document";

const t = fr.pro.tenders.cctp;
const TONES = { impose: "primary", compris: "success", exclu: "warning" } as const;
const MIMES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;
/** Taille du seau tender-files. */
const MAX_BYTES = 15 * 1024 * 1024;
const FOUND = 12;

type Found = { document: TenderDocument; article: CctpArticle; at: number; all: CctpArticle[] };
type Match = Found & { sure: boolean };
/** Ce que montre le volet : un article, ou la recherche dans tout le document. */
export type CctpView = { title: string; match: Match } | "search" | null;

/** Page du document, sauf pour Word : sa mise en page change d'un ordinateur à l'autre. */
const pageOf = ({ document, article }: Pick<Found, "document" | "article">) =>
  document.kind === "pdf" ? article.page : null;
const articleName = (article: CctpArticle) =>
  [article.code, article.title].filter(Boolean).join(" ") || t.page(article.page);

/**
 * Texte des pièces écrites, lu une fois la page affichée (un CCTP pèse plus que tout le DPGF), et
 * l'article qui décrit chaque poste. Rien ne passe par un modèle d'IA (ADR 0560).
 */
export function useTenderCctp(documents: readonly TenderDocument[], lines: readonly TenderLine[]) {
  const [texts, setTexts] = useState<ReadonlyMap<string, string[]>>(new Map());
  const [failed, setFailed] = useState(false);
  const wanted = documents
    .filter((d) => !texts.has(d.id))
    .map((d) => d.id)
    .join(",");
  useEffect(() => {
    if (!wanted) return;
    let alive = true;
    void createClient()
      .from("tender_documents")
      .select("id, pages")
      .in("id", wanted.split(","))
      .then(({ data, error }) => {
        if (!alive) return;
        setFailed(!!error);
        if (data)
          setTexts((all) => new Map([...all, ...data.map((d) => [d.id, d.pages] as const)]));
      });
    return () => {
      alive = false;
    };
  }, [wanted]);

  const found = useMemo(
    () =>
      documents.flatMap((document): Found[] => {
        const all = cctpArticles(texts.get(document.id) ?? []);
        return all.map((article, at) => ({ document, article, at, all }));
      }),
    [documents, texts],
  );
  const { matches, alone } = useMemo(() => {
    const articles = found.map((f) => f.article);
    const byPost = cctpForPosts(
      lines.filter((l) => l.kind === "poste"),
      articles,
    );
    const matches = new Map(
      [...byPost].flatMap(([id, { at, sure }]): [string, Match][] => {
        const hit = found[at];
        return hit ? [[id, { ...hit, sure }]] : [];
      }),
    );
    const alone = cctpWithoutPost(articles, byPost).flatMap((at) => found[at] ?? []);
    return { matches, alone };
  }, [lines, found]);
  return { found, matches, alone, loading: wanted !== "" && !failed, failed };
}
export type TenderCctp = ReturnType<typeof useTenderCctp>;

/** Dépôt d'une pièce écrite : lue ici, puis gardée avec son texte. */
function useAddDocument(tenderId: string, artisanId: string) {
  const router = useRouter();
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({
    busy: false,
    error: null,
  });
  const add = async (file: File) => {
    const fail = (error: string) => setState({ busy: false, error });
    if (file.size > MAX_BYTES) return fail(t.errors.tooLarge);
    setState({ busy: true, error: null });
    const read = await readWrittenDocument(file);
    if ("error" in read) return fail(t.errors[read.error]);
    const supabase = createClient();
    const path = `${artisanId}/${crypto.randomUUID()}.${read.kind}`;
    const sent = await supabase.storage
      .from("tender-files")
      .upload(path, file, { contentType: MIMES[read.kind], upsert: false });
    if (sent.error) return fail(t.errors.upload);
    const { error } = await supabase.rpc("artisan_add_tender_document", {
      p_tender_id: tenderId,
      p_name: file.name,
      p_path: path,
      p_pages: read.pages,
    });
    if (error) {
      await supabase.storage.from("tender-files").remove([path]);
      return fail(t.errors.upload);
    }
    setState({ busy: false, error: null });
    router.refresh();
  };
  return { ...state, add };
}

function AddDocument({
  upload,
  label,
  variant = "secondary",
}: {
  upload: ReturnType<typeof useAddDocument>;
  label: string;
  variant?: "primary" | "secondary";
}) {
  const id = useId();
  return (
    <>
      <input
        id={id}
        type="file"
        accept=".pdf,.docx"
        disabled={upload.busy}
        className="peer sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void upload.add(file);
        }}
      />
      <label
        htmlFor={id}
        className={`${buttonClasses({ variant, block: false })} cursor-pointer gap-2 peer-focus-visible:ring-4 peer-focus-visible:ring-primary/20 ${upload.busy ? "pointer-events-none opacity-60" : ""}`}
      >
        <Upload aria-hidden="true" className="size-4" />
        {upload.busy ? t.reading : label}
      </label>
    </>
  );
}

/** Ligne « Cahier des charges » : le déposer, ou l'ouvrir. */
export function TenderCctpBar({
  tenderId,
  artisanId,
  documents,
  cctp,
  posts,
  onOpen,
}: {
  tenderId: string;
  artisanId: string;
  documents: readonly TenderDocument[];
  cctp: TenderCctp;
  /** Nombre de postes du DPGF. */
  posts: number;
  onOpen: (view: CctpView) => void;
}) {
  const upload = useAddDocument(tenderId, artisanId);
  const some = documents.length > 0;
  return (
    <section
      aria-label={t.title}
      className="overflow-hidden rounded-[1.375rem] border border-border bg-surface shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4">
        <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary-strong"
          >
            <BookOpenText className="size-5" />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-lg leading-tight font-semibold">{t.title}</h2>
            <p className="text-sm text-label">
              {!some
                ? t.invite
                : cctp.failed
                  ? t.errors.load
                  : cctp.loading
                    ? t.loading
                    : t.found(cctp.matches.size, posts)}
            </p>
          </div>
        </div>
        {some ? (
          <Button type="button" variant="secondary" block={false} onClick={() => onOpen("search")}>
            <Search aria-hidden="true" className="size-4" />
            {t.open}
          </Button>
        ) : (
          <AddDocument upload={upload} label={t.add} />
        )}
      </div>
      {upload.error && (
        <div className="px-5 pb-4">
          <Alert tone="error">{upload.error}</Alert>
        </div>
      )}
      {cctp.alone.length > 0 && (
        <details className="group border-t border-border">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-sm [&::-webkit-details-marker]:hidden">
            <CircleAlert aria-hidden="true" className="size-4 shrink-0 text-[#c2410c]" />
            <span className="min-w-0 flex-1 font-semibold">{t.alone(cctp.alone.length)}</span>
            <ChevronDown
              aria-hidden="true"
              className="size-4 shrink-0 text-primary-strong transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="flex flex-col gap-2 px-5 pb-4">
            <p className="text-sm text-label">{t.aloneHint}</p>
            <ul className="flex flex-col divide-y divide-border">
              {cctp.alone.map((found) => (
                <li key={`${found.document.id}-${found.at}`}>
                  <button
                    type="button"
                    onClick={() =>
                      onOpen({ title: articleName(found.article), match: { ...found, sure: true } })
                    }
                    className="flex w-full items-baseline justify-between gap-3 py-2.5 text-left text-[0.9375rem] font-medium hover:text-primary-strong"
                  >
                    {articleName(found.article)}
                    {pageOf(found) !== null && (
                      <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                        {t.page(found.article.page)}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}
    </section>
  );
}

/** « CCTP 5.2 · p. 14 », sous un poste. */
export function CctpLink({
  match,
  post,
  onOpen,
}: {
  match: Match | undefined;
  post: TenderLine;
  onOpen: (view: CctpView) => void;
}) {
  if (!match) return null;
  const page = pageOf(match);
  return (
    <button
      type="button"
      onClick={() => onOpen({ title: post.designation, match })}
      aria-label={t.linkOf(post.designation)}
      className="mt-1 inline-flex shrink-0 items-center gap-1 py-0.5 text-xs font-semibold text-primary-strong underline-offset-2 hover:underline"
    >
      <BookOpenText aria-hidden="true" className="size-3.5" />
      {[t.short, match.article.code].filter(Boolean).join(" ")}
      {page !== null && ` · ${t.page(page)}`}
    </button>
  );
}

function Article({ article }: { article: CctpArticle }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="font-semibold">{articleName(article)}</p>
      {article.text && (
        <p className="text-[0.9375rem] leading-relaxed whitespace-pre-line text-label">
          {article.text}
        </p>
      )}
    </div>
  );
}

const OpenFile = ({ found }: { found: Pick<Found, "document" | "article"> }) => {
  const page = pageOf(found);
  if (!found.document.url) return null;
  return (
    <a
      href={page === null ? found.document.url : `${found.document.url}#page=${page}`}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-primary-strong underline-offset-2 hover:underline"
    >
      <ExternalLink aria-hidden="true" className="size-4" />
      {page === null ? t.openWord : t.openPdf(page)}
    </a>
  );
};

/** Volet : l'article d'un poste avec ce qui change son prix, ou tout le document. */
export function CctpDrawer({
  tenderId,
  artisanId,
  documents,
  cctp,
  view,
  onView,
}: {
  tenderId: string;
  artisanId: string;
  documents: readonly TenderDocument[];
  cctp: TenderCctp;
  view: CctpView;
  onView: (view: CctpView) => void;
}) {
  const one = view !== null && view !== "search" ? view : null;
  return (
    <Drawer
      open={view !== null}
      onClose={() => onView(null)}
      title={one ? one.title : t.title}
      backLabel={t.close}
      side="wide"
    >
      {one && <PostArticle match={one.match} onSearch={() => onView("search")} />}
      {view === "search" && (
        <WholeDocument
          tenderId={tenderId}
          artisanId={artisanId}
          documents={documents}
          cctp={cctp}
          onEmpty={() => onView(null)}
        />
      )}
    </Drawer>
  );
}

function PostArticle({ match, onSearch }: { match: Match; onSearch: () => void }) {
  const family = articleFamily(match.all, match.at);
  const reminders = family.flatMap((article) => cctpReminders(article.text)).slice(0, 6);
  return (
    <>
      {!match.sure && <Alert tone="info">{t.unsure}</Alert>}
      {reminders.length > 0 && (
        <section
          aria-label={t.reminders}
          className="flex flex-col gap-3 rounded-2xl bg-background px-4 py-4"
        >
          <p className="font-semibold">{t.reminders}</p>
          <ul className="flex flex-col gap-3">
            {reminders.map((r) => (
              <li key={r.text} className="flex flex-col items-start gap-1 text-sm">
                <StatusBadge tone={TONES[r.kind]}>{t.kinds[r.kind]}</StatusBadge>
                {r.text}
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="flex flex-col gap-5">
        {match.article.lot && (
          <p className="text-sm font-semibold text-muted-foreground">{match.article.lot}</p>
        )}
        {family.map((article, i) => (
          <Article key={`${i}-${article.code}`} article={article} />
        ))}
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <OpenFile found={match} />
        <button
          type="button"
          onClick={onSearch}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-strong underline-offset-2 hover:underline"
        >
          <Search aria-hidden="true" className="size-4" />
          {t.searchAll}
        </button>
      </div>
    </>
  );
}

function WholeDocument({
  tenderId,
  artisanId,
  documents,
  cctp,
  onEmpty,
}: {
  tenderId: string;
  artisanId: string;
  documents: readonly TenderDocument[];
  cctp: TenderCctp;
  onEmpty: () => void;
}) {
  const router = useRouter();
  const upload = useAddDocument(tenderId, artisanId);
  const [query, setQuery] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState(false);
  const results = useMemo(() => {
    if (!query.trim()) return null;
    const best = searchCctp(
      cctp.found.map((f) => f.article),
      query,
      FOUND,
    );
    return best.flatMap((article) => cctp.found.find((f) => f.article === article) ?? []);
  }, [query, cctp.found]);

  const remove = async (id: string) => {
    if (removing !== id) return setRemoving(id);
    const supabase = createClient();
    const { data: path, error } = await supabase.rpc("artisan_remove_tender_document", {
      p_document_id: id,
    });
    setRemoving(null);
    setRemoveError(!!error);
    if (error) return;
    if (path) await supabase.storage.from("tender-files").remove([path]);
    if (documents.length === 1) onEmpty();
    router.refresh();
  };

  return (
    <>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t.placeholder}
        aria-label={t.search}
        className={inputClasses}
      />
      {results?.length === 0 && (
        <p className="text-sm text-muted-foreground">{t.nothing(query.trim())}</p>
      )}
      <ul className="flex flex-col divide-y divide-border">
        {(results ?? cctp.found).map((found, i) => (
          <li key={`${found.document.id}-${found.at}-${i}`}>
            <details className="group">
              <summary className="flex cursor-pointer list-none items-baseline justify-between gap-3 py-2.5 text-[0.9375rem] [&::-webkit-details-marker]:hidden">
                <span className="font-medium group-open:font-semibold">
                  {articleName(found.article)}
                </span>
                {pageOf(found) !== null && found.article.title && (
                  <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
                    {t.page(found.article.page)}
                  </span>
                )}
              </summary>
              <div className="flex flex-col gap-3 pb-4">
                {articleFamily(found.all, found.at).map((article, at) =>
                  at === 0 ? (
                    article.text && (
                      <p
                        key={at}
                        className="text-[0.9375rem] leading-relaxed whitespace-pre-line text-label"
                      >
                        {article.text}
                      </p>
                    )
                  ) : (
                    <Article key={at} article={article} />
                  ),
                )}
                <OpenFile found={found} />
              </div>
            </details>
          </li>
        ))}
      </ul>
      <section
        aria-label={t.files}
        className="mt-auto flex flex-col gap-3 border-t border-border pt-4"
      >
        <ul className="flex flex-col gap-2">
          {documents.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 text-sm">
              {d.url ? (
                <a
                  href={d.url}
                  target="_blank"
                  rel="noreferrer"
                  className="min-w-0 truncate font-semibold text-primary-strong underline-offset-2 hover:underline"
                >
                  {d.name}
                </a>
              ) : (
                <span className="min-w-0 truncate font-semibold">{d.name}</span>
              )}
              {d.own && (
                <button
                  type="button"
                  onClick={() => void remove(d.id)}
                  className={`shrink-0 py-1 font-semibold underline-offset-2 hover:underline ${removing === d.id ? "text-danger" : "text-muted-foreground"}`}
                >
                  {removing === d.id ? t.confirmRemove : t.remove}
                </button>
              )}
            </li>
          ))}
        </ul>
        {removeError && <Alert tone="error">{t.errors.remove}</Alert>}
        <div>
          <AddDocument upload={upload} label={t.addOther} />
        </div>
        {upload.error && <Alert tone="error">{upload.error}</Alert>}
      </section>
    </>
  );
}
