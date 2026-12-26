import type { ReactNode } from "react";

/** Sur téléphone, le bouton d'une pièce est un rond avec son icône : tout tient sur une ligne. */
export const pieceButton = "max-sm:size-11 max-sm:shrink-0 max-sm:!px-0";
export const pieceLabel = "max-sm:sr-only";

/** Une pièce du dossier (plans, cahier des charges) : ce qu'elle apporte, en une ligne (F-395). */
export function TenderPiece({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3 sm:basis-64">
      <span
        aria-hidden="true"
        className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary-strong"
      >
        {icon}
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <h2 className="text-lg leading-tight font-semibold max-sm:text-base">{title}</h2>
        <p className="text-sm text-label max-sm:text-[0.8125rem] max-sm:leading-snug">{children}</p>
      </div>
    </div>
  );
}
