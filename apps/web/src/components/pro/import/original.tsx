"use client";

import { ExternalLink } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { reprise } from "@/i18n/reprise";
import type { ImportFile } from "@/lib/artisan/data-import";
import { originalUrl } from "@/lib/artisan/data-import-take";
import { importedFileHref } from "./archived-invoices";
import { useImport } from "./import-kit";

const t = reprise.review;
/** Un devis tient en quelques pages ; les suivantes s'ouvrent en grand. */
const MAX_PAGES = 8;

/** Le devis d'origine : ses pages, sa photo, ou le fichier Excel à ouvrir. */
export function Original({ file }: { file: ImportFile }) {
  const { ctx } = useImport();
  const [shown, setShown] = useState<{ id: string; url: string } | null>(null);
  /** Le fichier dont la première page est à l'écran, ou qui ne s'affiche pas ici. */
  const [settled, setSettled] = useState<string | null>(null);
  const pages = useRef<HTMLDivElement>(null);
  const sheet = /\.(xlsx|csv)$/.test(file.path);
  const pdf = file.path.endsWith(".pdf");
  const url = shown?.id === file.id ? shown.url : null;

  useEffect(() => {
    if (sheet) return;
    let stop = false;
    void originalUrl(ctx.supabase, file.path).then((signed) => {
      if (!stop && signed) setShown({ id: file.id, url: signed });
    });
    return () => {
      stop = true;
    };
  }, [ctx, file.id, file.path, sheet]);

  useEffect(() => {
    const box = pages.current;
    if (!pdf || !url || !box) return;
    let stop = false;
    void (async () => {
      const { openPdf, drawPage } = await import("@/lib/upload/plan-pdf");
      const { doc, close } = await openPdf(url);
      try {
        for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES) && !stop; n++) {
          const page = await doc.getPage(n);
          const canvas = await drawPage(page, 1400 / page.getViewport({ scale: 1 }).width);
          if (stop) break;
          box.append(canvas);
          setSettled(file.id);
        }
      } finally {
        await close();
      }
      // PDF qui ne s'affiche pas ici : « Ouvrir en grand » reste possible.
    })().catch(() => {
      if (!stop) setSettled(file.id);
    });
    return () => {
      stop = true;
      box.replaceChildren();
    };
  }, [pdf, url, file.id]);

  return (
    <div className="orig">
      {!sheet && (pdf ? settled !== file.id : !url) && <div className="blank" aria-hidden="true" />}
      {sheet && <p className="card wait">{t.originalSheet}</p>}
      {pdf && <div ref={pages} className="grp" role="img" aria-label={t.original} />}
      {!pdf && !sheet && url && (
        // eslint-disable-next-line @next/next/no-img-element -- adresse signée, fichier privé
        <img className="page-img" src={url} alt={t.original} />
      )}
      <a className="btn w" href={importedFileHref(file.id)} target="_blank" rel="noreferrer">
        <ExternalLink aria-hidden="true" size={18} />
        {sheet ? t.open : t.large}
      </a>
    </div>
  );
}
