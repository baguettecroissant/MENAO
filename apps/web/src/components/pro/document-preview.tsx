"use client";

import type { QuotePdfData } from "@menao/documents";
import type { PreviewLogo, PreviewPage } from "@menao/documents/preview";
import { Download, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { fr } from "@/i18n/fr";

const t = fr.pro.quoteSettings.preview;
const FONT = "Helvetica, Arial, 'Liberation Sans', sans-serif";
/** Largeur d'une page A4 à 100 % : 210 mm à 96 points par pouce. */
const A4_CSS_WIDTH = 794;

/** Moteur de dessin (pdf-lib), chargé seulement quand un aperçu est affiché. */
const engine = () => import("@menao/documents/preview");

export type PreviewLogoSource = { url: string } & PreviewLogo;

/** Dimensions du logo de Mon entreprise, lues sur l'image (le PDF les lit dans le fichier). */
export function usePreviewLogo(url: string | null): PreviewLogoSource | null {
  const [logo, setLogo] = useState<PreviewLogoSource | null>(null);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    const image = new Image();
    image.onload = () => {
      if (alive) setLogo({ url, width: image.naturalWidth, height: image.naturalHeight });
    };
    image.src = url;
    return () => {
      alive = false;
    };
  }, [url]);
  return url && logo?.url === url ? logo : null;
}

/** Pages du devis telles que le PDF les dessine, recalculées à chaque réglage. */
export function useQuotePreview(
  data: QuotePdfData,
  logo: PreviewLogoSource | null,
): PreviewPage[] | null {
  const [pages, setPages] = useState<PreviewPage[] | null>(null);
  const key = JSON.stringify(data);
  const logoKey = logo ? `${logo.width}x${logo.height}` : "";
  useEffect(() => {
    let alive = true;
    const parsed = JSON.parse(key) as QuotePdfData;
    const [width, height] = logoKey ? logoKey.split("x").map(Number) : [];
    // Courte pause : pendant la frappe, seul le dernier état est dessiné.
    const timer = setTimeout(() => {
      void engine()
        .then((m) => m.previewQuote(parsed, width && height ? { width, height } : null))
        .then((next) => {
          if (alive) setPages(next);
        });
    }, 120);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [key, logoKey]);
  return pages;
}

/** Une page A4 en SVG : mêmes tracés que le PDF (origine du PDF en bas à gauche). */
export function PreviewSvg({
  page,
  logoUrl,
  label,
  className,
}: {
  page: PreviewPage;
  logoUrl: string | null;
  label: string;
  className?: string;
}) {
  const h = page.height;
  return (
    <svg
      viewBox={`0 0 ${page.width} ${h}`}
      role="img"
      aria-label={label}
      className={className}
      style={{ fontFamily: FONT }}
    >
      <rect width={page.width} height={h} fill="#fff" />
      {page.ops.map((op, i) => {
        switch (op.kind) {
          case "rect":
            return (
              <rect
                key={i}
                x={op.x}
                y={h - op.y - op.height}
                width={op.width}
                height={op.height}
                fill={op.fill ?? "none"}
                stroke={op.stroke}
                strokeWidth={op.strokeWidth}
              />
            );
          case "line":
            return (
              <line
                key={i}
                x1={op.x1}
                y1={h - op.y1}
                x2={op.x2}
                y2={h - op.y2}
                stroke={op.color}
                strokeWidth={op.width}
              />
            );
          case "image":
            return logoUrl ? (
              <image
                key={i}
                href={logoUrl}
                x={op.x}
                y={h - op.y - op.height}
                width={op.width}
                height={op.height}
                preserveAspectRatio="none"
              />
            ) : null;
          case "text":
            return (
              <text
                key={i}
                x={op.x}
                y={h - op.y}
                fontSize={op.size}
                fontWeight={op.bold ? 700 : 400}
                fill={op.color}
                fillOpacity={op.opacity}
                transform={op.rotate ? `rotate(${-op.rotate} ${op.x} ${h - op.y})` : undefined}
                style={{ whiteSpace: "pre" }}
              >
                {op.text}
              </text>
            );
        }
      })}
    </svg>
  );
}

/** Page réduite, avec une ombre de feuille ; espace réservé tant que le dessin se prépare. */
export function PreviewSheet({
  pages,
  logoUrl,
  className = "",
}: {
  pages: PreviewPage[] | null;
  logoUrl: string | null;
  className?: string;
}) {
  const first = pages?.[0];
  return (
    <div
      className={`aspect-[595/842] w-full overflow-hidden rounded-[3px] bg-white shadow-[0_1px_2px_rgb(15_23_42/0.12),0_8px_24px_rgb(15_23_42/0.10)] ${className}`}
    >
      {first ? (
        <PreviewSvg
          page={first}
          logoUrl={logoUrl}
          label={t.pageLabel(1, pages.length)}
          className="block size-full"
        />
      ) : (
        <span role="status" className="sr-only">
          {t.loading}
        </span>
      )}
    </div>
  );
}

/** Le vrai PDF de l'exemple, produit dans le navigateur avec le logo de Mon entreprise. */
export async function downloadSamplePdf(data: QuotePdfData, logoUrl: string | null) {
  const m = await engine();
  let logo: { bytes: Uint8Array; type: "png" | "jpeg" } | null = null;
  if (logoUrl) {
    const response = await fetch(logoUrl).catch(() => null);
    if (response?.ok) {
      const type = response.headers.get("content-type")?.includes("png") ? "png" : "jpeg";
      logo = { bytes: new Uint8Array(await response.arrayBuffer()), type };
    }
  }
  const bytes = await m.renderQuotePdf(data, { logo });
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = t.filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Aperçu en grand (« Agrandir », « Voir l'aperçu ») : la page à sa taille réelle (100 %), toutes
 * les pages, téléchargement du PDF ; sur téléphone, pleine largeur et choix du modèle en bas.
 */
export function PreviewDialog({
  open,
  onClose,
  title,
  label,
  pages,
  logoUrl,
  onDownload,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  /** Nom accessible de la fenêtre. */
  label: string;
  pages: PreviewPage[] | null;
  logoUrl: string | null;
  onDownload: () => void;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={label}
      className="m-0 size-full max-h-none max-w-none bg-transparent p-0 backdrop:bg-[#1f2430]/80 sm:m-auto sm:h-[calc(100dvh-2rem)] sm:w-[min(58rem,calc(100vw-2rem))] sm:rounded-card"
    >
      {open && (
        <div className="flex size-full flex-col bg-[#232834] text-white sm:rounded-card">
          <div className="flex items-center gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-5">
            <button
              type="button"
              onClick={onClose}
              aria-label={t.close}
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-white/10 sm:order-last"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
            <h2 className="min-w-0 flex-1 truncate text-center text-[0.9375rem] font-bold sm:text-left">
              {title}
            </h2>
            <span className="hidden rounded-pill bg-white/10 px-2.5 py-1 text-xs font-bold sm:inline">
              {t.zoom}
            </span>
            <button
              type="button"
              onClick={onDownload}
              aria-label={t.download}
              className="inline-flex size-10 shrink-0 items-center justify-center gap-2 rounded-full text-sm font-bold hover:bg-white/10 sm:h-9 sm:w-auto sm:bg-white sm:px-4 sm:text-foreground sm:hover:bg-white/90"
            >
              <Download aria-hidden="true" className="size-4.5" />
              <span className="hidden sm:inline">{t.download}</span>
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto px-3 pb-4 sm:px-6">
            <div className="mx-auto flex w-full flex-col gap-4" style={{ maxWidth: A4_CSS_WIDTH }}>
              {pages ? (
                pages.map((page, i) => (
                  <PreviewSvg
                    key={i}
                    page={page}
                    logoUrl={logoUrl}
                    label={t.pageLabel(i + 1, pages.length)}
                    className="block h-auto w-full shrink-0 bg-white shadow-lg sm:w-[794px] sm:max-w-none"
                  />
                ))
              ) : (
                <p role="status" className="py-10 text-center text-sm text-white/70">
                  {t.loading}
                </p>
              )}
            </div>
          </div>
          {footer && (
            <div className="flex flex-col items-center gap-3 px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))] sm:hidden">
              {footer}
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}
