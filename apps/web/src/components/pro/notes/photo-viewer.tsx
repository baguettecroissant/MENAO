"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { fr } from "@/i18n/fr";

const t = fr.pro.notes;
const ROUND =
  "grid size-12 place-items-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/30 focus-visible:ring-4 focus-visible:ring-white/50 focus-visible:outline-none";

export type ViewedPhotos = { urls: string[]; at: number };

/** Photos d'une note en grand, l'une après l'autre (flèches du clavier comprises). */
export function PhotoViewer({ photos, onClose }: { photos: ViewedPhotos; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(photos.at);
  const count = photos.urls.length;
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  const move = (step: number) => setAt((v) => (v + step + count) % count);
  return (
    <dialog
      ref={ref}
      aria-label={t.seePhoto(at + 1)}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") move(1);
        if (event.key === "ArrowLeft") move(-1);
      }}
      className="m-0 h-dvh max-h-none w-dvw max-w-none bg-[#0b1230]/90 p-0 backdrop:bg-transparent"
    >
      <div className="pointer-events-none grid h-full place-items-center p-4 sm:p-10">
        {/* eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire, sans optimisation payante (règle 13) */}
        <img
          src={photos.urls[at]}
          alt={t.seePhoto(at + 1)}
          className="pointer-events-auto max-h-[calc(100dvh-8rem)] max-w-full rounded-2xl object-contain"
        />
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={fr.appShell.close}
        className={`${ROUND} absolute top-[max(1rem,env(safe-area-inset-top))] right-4`}
      >
        <X aria-hidden="true" className="size-6" />
      </button>
      {count > 1 && (
        <div className="absolute inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] flex items-center justify-center gap-5 text-white">
          <button type="button" onClick={() => move(-1)} aria-label={t.previous} className={ROUND}>
            <ChevronLeft aria-hidden="true" className="size-6" />
          </button>
          <span className="font-semibold tabular-nums">
            {at + 1} / {count}
          </span>
          <button type="button" onClick={() => move(1)} aria-label={t.next} className={ROUND}>
            <ChevronRight aria-hidden="true" className="size-6" />
          </button>
        </div>
      )}
    </dialog>
  );
}
