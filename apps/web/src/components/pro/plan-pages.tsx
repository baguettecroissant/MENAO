"use client";

import { MAX_PDF_PAGE_IMAGES, PLAN_PDF_MAX_PAGES } from "@menao/core";
import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Drawer, DrawerFooter } from "@/components/drawer";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { drawPage, openPdf, type PlanPdfInfo } from "@/lib/upload/plan-pdf";

const t = fr.pro.tenders.drop.pdf;
/** Plus grand côté d'une vignette, en pixels. */
const THUMB_SIDE = 420;

type OpenedPdf = Awaited<ReturnType<typeof openPdf>>;

/**
 * Pages d'un gros PDF à garder (F-411, ADR 0580) : vignettes à toucher. Le fichier s'ouvre avec le
 * tiroir ; chaque vignette se dessine quand elle arrive à l'écran, l'une après l'autre.
 */
export function PlanPagesDrawer({
  file,
  info,
  onKeep,
  onClose,
}: {
  file: File;
  info: PlanPdfInfo;
  onKeep: (pages: number[]) => void;
  onClose: () => void;
}) {
  const [kept, setKept] = useState<ReadonlySet<number>>(() => new Set(info.kept));
  const [thumbs, setThumbs] = useState<ReadonlyMap<number, string>>(new Map());
  const list = useRef<HTMLUListElement>(null);
  const pages = Array.from({ length: info.pageCount }, (_, i) => i + 1);
  const full = kept.size >= PLAN_PDF_MAX_PAGES;

  useEffect(() => {
    let closed = false;
    const urls: string[] = [];
    const opened = openPdf(file).catch(() => null);
    const draw = async (pdf: OpenedPdf, number: number) => {
      const page = await pdf.doc.getPage(number);
      const { width, height } = page.getViewport({ scale: 1 });
      const canvas = await drawPage(page, THUMB_SIDE / Math.max(width, height));
      page.cleanup();
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.8));
      if (!blob || closed) return;
      const url = URL.createObjectURL(blob);
      urls.push(url);
      setThumbs((map) => new Map(map).set(number, url));
    };
    // Vignettes dessinées dans l'ordre où elles sont demandées, une à la fois.
    let queue: Promise<unknown> = opened;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.unobserve(entry.target);
          const number = Number((entry.target as HTMLElement).dataset.page);
          queue = queue.then(async () => {
            const pdf = await opened;
            if (pdf && !closed) await draw(pdf, number).catch(() => undefined);
          });
        }
      },
      { rootMargin: "300px" },
    );
    for (const item of list.current?.children ?? []) observer.observe(item);
    return () => {
      closed = true;
      observer.disconnect();
      for (const url of urls) URL.revokeObjectURL(url);
      void queue.then(async () => (await opened)?.close());
    };
  }, [file]);

  const toggle = (number: number) =>
    setKept((set) => {
      const next = new Set(set);
      if (!next.delete(number) && next.size < PLAN_PDF_MAX_PAGES) next.add(number);
      return next;
    });
  const left = info.pageCount - info.kept.length;

  return (
    <Drawer open onClose={onClose} title={t.title} backLabel={t.close} side="wide">
      <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
        <p>
          {info.suggested && left > 0 && `${t.textLeft(left)} `}
          {t.lead}
        </p>
        {kept.size > MAX_PDF_PAGE_IMAGES && <p>{t.traced(MAX_PDF_PAGE_IMAGES)}</p>}
        {full && <p className="font-semibold text-warning">{t.max(PLAN_PDF_MAX_PAGES)}</p>}
      </div>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          block={false}
          onClick={() => setKept(new Set(pages.slice(0, PLAN_PDF_MAX_PAGES)))}
        >
          {t.all}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          block={false}
          onClick={() => setKept(new Set())}
        >
          {t.none}
        </Button>
      </div>
      <ul ref={list} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {pages.map((number) => {
          const on = kept.has(number);
          const thumb = thumbs.get(number);
          return (
            <li key={number} data-page={number}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                aria-label={t.page(number)}
                disabled={!on && full}
                onClick={() => toggle(number)}
                className={`flex w-full flex-col gap-1.5 rounded-input border p-2 text-left transition-colors focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:cursor-not-allowed ${
                  on
                    ? "border-primary bg-primary-softer shadow-[inset_0_0_0_1px_var(--color-primary)]"
                    : "border-border bg-surface hover:bg-background"
                }`}
              >
                <span className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-background">
                  {thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element -- vignette fabriquée ici
                    <img
                      src={thumb}
                      alt=""
                      className={`max-h-full max-w-full object-contain ${on ? "" : "opacity-45"}`}
                    />
                  ) : (
                    <span aria-hidden="true" className="size-full animate-pulse bg-border/50" />
                  )}
                </span>
                <span className="flex items-center justify-between gap-2 text-xs font-semibold">
                  {t.page(number)}
                  <span
                    aria-hidden="true"
                    className={`flex size-5 items-center justify-center rounded-md ${
                      on
                        ? "bg-primary text-white"
                        : "border-[1.5px] border-border-strong bg-surface"
                    }`}
                  >
                    {on && <Check className="size-3.5" strokeWidth={3} />}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <DrawerFooter>
        <Button
          type="button"
          disabled={kept.size === 0}
          onClick={() => onKeep(pages.filter((number) => kept.has(number)))}
        >
          {kept.size ? t.keep(kept.size) : t.keepNone}
        </Button>
      </DrawerFooter>
    </Drawer>
  );
}
