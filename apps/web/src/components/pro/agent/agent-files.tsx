"use client";

import {
  agentFileTiles,
  type AgentAttachment,
  type AgentFile,
  type AgentFileTile,
} from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  FileText,
  Images,
  LoaderCircle,
  Play,
  TriangleAlert,
  Video,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { signedFiles } from "@/lib/artisan/agent-files";

const t = fr.pro.agent.files;

/** Ce que les écrans acceptent, au choix d'un fichier. */
const PHOTOS = "image/*";
const VIDEOS = "video/*";
const PDF = "application/pdf";
export const ANY_FILE = [PHOTOS, VIDEOS, PDF].join(",");

const TILE = "size-[4.25rem] shrink-0 overflow-hidden rounded-[0.875rem] border border-border";

function DocumentTile({ name }: { name: string }) {
  return (
    <span className="flex h-full flex-col justify-between bg-surface p-2 text-left">
      <FileText aria-hidden="true" className="size-5 text-primary" />
      <span className="line-clamp-2 text-[0.6875rem] leading-tight font-semibold break-all text-foreground">
        {name}
      </span>
    </span>
  );
}

/** Pièces en préparation au-dessus de la saisie : aperçu, envoi, retrait. */
export function PendingFiles({
  list,
  onRemove,
}: {
  list: readonly AgentAttachment[];
  onRemove: (id: string) => void;
}) {
  if (list.length === 0) return null;
  return (
    <ul aria-label={t.list} className="flex gap-2.5 overflow-x-auto pt-2 pr-2 pb-1">
      {list.map((a) => (
        <li key={a.id} className="relative shrink-0">
          <span
            className={`relative block bg-background ${TILE} ${a.status === "echec" ? "border-danger" : ""}`}
          >
            {a.kind === "document" ? (
              <DocumentTile name={a.name} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- aperçu local
              a.url && <img src={a.url} alt={a.name} className="size-full object-cover" />
            )}
            {a.kind === "video" && a.status === "prete" && <PlayMark />}
            {a.status === "envoi" && (
              <span className="absolute inset-0 grid place-items-center bg-ink/45 text-white">
                <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
                <span role="status" className="sr-only">
                  {t.sending(a.name)}
                </span>
              </span>
            )}
            {a.status === "echec" && (
              <span className="absolute inset-0 grid place-items-center bg-surface/85 text-danger">
                <TriangleAlert aria-hidden="true" className="size-5" />
              </span>
            )}
          </span>
          <button
            type="button"
            onClick={() => onRemove(a.id)}
            aria-label={t.remove(a.name)}
            // Toucher large autour d'une petite croix.
            className={`absolute -top-2 -right-2 grid size-6 place-items-center rounded-full border-2 border-surface bg-ink text-white after:absolute after:-inset-2.5 ${focusRing}`}
          >
            <X aria-hidden="true" className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}

const PlayMark = () => (
  <span className="absolute inset-0 grid place-items-center">
    <span className="grid size-7 place-items-center rounded-full bg-ink/70 text-white">
      <Play aria-hidden="true" className="ml-0.5 size-3.5 fill-current" />
    </span>
  </span>
);

/** Choix de la pièce sur téléphone : l'appareil photo d'abord, sur un chantier. */
export function FileMenu({ onPick }: { onPick: (files: File[]) => void }) {
  const item = (
    label: string,
    icon: ReactNode,
    input: { accept: string; capture?: "environment"; multiple?: boolean },
  ) => (
    <label
      className={`flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[1rem] bg-background px-1 text-[0.8125rem] font-semibold active:bg-primary-soft has-focus-visible:outline-2 has-focus-visible:outline-primary`}
    >
      <span className="text-primary" aria-hidden="true">
        {icon}
      </span>
      {label}
      <input
        type="file"
        {...input}
        className="sr-only"
        onChange={(event) => {
          onPick([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
    </label>
  );
  return (
    <div className="animate-menao-fade-up grid grid-cols-4 gap-2">
      {item(t.photo, <Camera className="size-6" />, { accept: PHOTOS, capture: "environment" })}
      {item(t.film, <Video className="size-6" />, { accept: VIDEOS, capture: "environment" })}
      {item(t.library, <Images className="size-6" />, {
        accept: `${PHOTOS},${VIDEOS}`,
        multiple: true,
      })}
      {item(t.document, <FileText className="size-6" />, { accept: PDF, multiple: true })}
    </div>
  );
}

/** Pièces d'un message, sous le texte ; un toucher les agrandit. */
export function SentFiles({ files }: { files: readonly AgentFile[] }) {
  const [shown, setShown] = useState<AgentFileTile | null>(null);
  // Pas encore enregistrée : la pièce n'est lisible que sur cet appareil.
  const missing = files.flatMap((f) => (f.url || !f.mime ? [] : [f.path]));
  const { data: links } = useQuery({
    queryKey: ["agent-files", ...missing],
    queryFn: () => signedFiles(missing),
    enabled: missing.length > 0,
    staleTime: 50 * 60_000,
    gcTime: 55 * 60_000,
  });
  const urlOf = (f: AgentFile | undefined) => f && (f.url ?? links?.[f.path]);
  return (
    <div className="flex max-w-[85%] flex-wrap justify-end gap-2 self-end">
      {agentFileTiles(files).map((tile) => {
        const url = urlOf(tile.files[0]);
        if (tile.kind === "document") {
          return (
            <a
              key={tile.key}
              href={url}
              target="_blank"
              rel="noreferrer"
              aria-label={t.read(tile.name)}
              className={`${TILE} hover:border-primary ${focusRing}`}
            >
              <DocumentTile name={tile.name} />
            </a>
          );
        }
        return (
          <button
            key={tile.key}
            type="button"
            onClick={() => setShown(tile)}
            aria-label={t.view(tile.name)}
            className={`relative bg-surface ${TILE} size-24 ${focusRing}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- lien signé, privé */}
            {url && <img src={url} alt="" className="size-full object-cover" />}
            {tile.kind === "video" && <PlayMark />}
          </button>
        );
      })}
      {shown && (
        <Viewer urls={shown.files.map(urlOf)} label={shown.name} onClose={() => setShown(null)} />
      )}
    </div>
  );
}

/** Photo en grand, ou images d'une vidéo l'une après l'autre. */
function Viewer({
  urls,
  label,
  onClose,
}: {
  urls: readonly (string | undefined)[];
  label: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(0);
  useEffect(() => ref.current?.showModal(), []);
  const go = (step: number) => setAt((now) => Math.min(urls.length - 1, Math.max(0, now + step)));
  const round = `grid size-11 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25 disabled:opacity-30 ${focusRing}`;
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) ref.current?.close();
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") go(-1);
        if (event.key === "ArrowRight") go(1);
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-transparent backdrop:bg-ink/90"
    >
      <div className="pointer-events-none flex h-full flex-col items-center justify-center gap-4 p-4">
        {urls[at] && (
          // eslint-disable-next-line @next/next/no-img-element -- lien signé, privé
          <img
            src={urls[at]}
            alt={label}
            className="pointer-events-auto max-h-[calc(100dvh-8rem)] max-w-full rounded-card object-contain"
          />
        )}
        {urls.length > 1 && (
          <div className="pointer-events-auto flex items-center gap-4 text-white">
            <button
              type="button"
              onClick={() => go(-1)}
              disabled={at === 0}
              aria-label={t.previous}
              className={round}
            >
              <ChevronLeft aria-hidden="true" className="size-5" />
            </button>
            <span className="text-sm font-semibold tabular-nums">
              {at + 1} / {urls.length}
            </span>
            <button
              type="button"
              onClick={() => go(1)}
              disabled={at === urls.length - 1}
              aria-label={t.next}
              className={round}
            >
              <ChevronRight aria-hidden="true" className="size-5" />
            </button>
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => ref.current?.close()}
        aria-label={t.close}
        className={`absolute top-[max(1rem,env(safe-area-inset-top))] right-4 ${round}`}
      >
        <X aria-hidden="true" className="size-5" />
      </button>
    </dialog>
  );
}
