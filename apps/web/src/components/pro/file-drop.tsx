"use client";

import { FolderOpen, X } from "lucide-react";
import { useState, type ReactNode } from "react";

/** Zone de dépôt en pointillés (maquette) : clic ou glisser-déposer. */
export function DropZone({
  id,
  label,
  multiple,
  accept,
  title,
  hint,
  onFiles,
}: {
  id: string;
  /** Nom du champ de fichier (lecteurs d'écran). */
  label: string;
  multiple: boolean;
  accept: string;
  title: string;
  hint: string;
  onFiles: (files: File[]) => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <label
      htmlFor={id}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onFiles([...e.dataTransfer.files]);
      }}
      className={`flex cursor-pointer items-center justify-center gap-2 rounded-input border-[1.5px] border-dashed px-4 py-4 text-sm text-muted-foreground transition-colors hover:border-primary/60 ${
        over ? "border-primary bg-primary-softer" : "border-border-strong"
      }`}
    >
      <FolderOpen aria-hidden="true" className="size-5 shrink-0" />
      <span>
        <span className="font-semibold text-primary-strong">{title}</span> · {hint}
      </span>
      <input
        id={id}
        type="file"
        aria-label={label}
        multiple={multiple}
        accept={accept}
        className="sr-only"
        onChange={(e) => {
          onFiles([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
    </label>
  );
}

/** Fichier choisi, avec ce qu'il contient, et la croix pour le retirer. */
export function FileItem({
  icon,
  name,
  info,
  warn = false,
  onRemove,
  removeLabel,
  action,
}: {
  icon: ReactNode;
  name: string;
  info: string;
  warn?: boolean;
  /** Absent : une ligne d'information. */
  onRemove?: () => void;
  removeLabel?: string;
  /** Lien sous le nom (« Choisir les pages »). */
  action?: ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 rounded-input border border-border bg-surface px-3.5 py-2.5">
      <span
        aria-hidden="true"
        className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${
          warn ? "bg-warning-soft text-warning" : "bg-primary-soft text-primary-strong"
        }`}
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-semibold">{name}</span>
        <span
          className={`text-xs ${warn ? "font-semibold text-warning" : "text-muted-foreground"}`}
        >
          {info}
        </span>
        {action}
      </span>
      {onRemove && (
        <button
          type="button"
          aria-label={removeLabel}
          onClick={onRemove}
          className="rounded-full p-1.5 text-muted-foreground hover:bg-background hover:text-foreground"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      )}
    </li>
  );
}

export const sizeLabel = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")}\u00a0Mo`
    : `${Math.max(1, Math.round(bytes / 1024))}\u00a0Ko`;
