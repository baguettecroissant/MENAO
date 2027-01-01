import type { HelpVideoId } from "@menao/core";
import type { ReactNode } from "react";
import { HelpVideo } from "@/components/pro/help-video";
import { CheckoutSteps } from "./free-months";

/**
 * Haut d'une étape de la formule : ce qu'on y fait, puis les trois temps. La vidéo d'aide de
 * l'inscription (ADR 0524) se range à droite sur ordinateur ; « Mon entreprise » n'en a pas.
 * Entre 1 024 et 1 280 px, les trois temps prennent toute la largeur pour tenir sur une ligne.
 */
export function CheckoutHead({
  current,
  video,
  videoFirst = false,
  videoWide = false,
  children,
}: {
  current: 1 | 2 | 3;
  video: HelpVideoId | null;
  /** Sur téléphone, la vidéo avant le texte. */
  videoFirst?: boolean;
  /** Vidéo ici sur ordinateur seulement ; sur téléphone, la page la met en bas (F-507). */
  videoWide?: boolean;
  children?: ReactNode;
}) {
  const film = video && (
    <div
      className={`w-full max-w-md xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:self-end ${
        children ? "lg:col-start-2 lg:row-start-1 lg:self-end" : ""
      } ${videoWide ? "max-lg:hidden" : ""}`}
    >
      <HelpVideo id={video} />
    </div>
  );
  return (
    <div
      className={`grid gap-6 ${film ? "xl:grid-cols-[minmax(0,1fr)_23.75rem] xl:gap-x-10" : ""} ${
        film && children ? "lg:grid-cols-[minmax(0,1fr)_23.75rem] lg:gap-x-10" : ""
      }`}
    >
      {videoFirst && film}
      {children && <div className="flex min-w-0 flex-col gap-1 lg:self-end">{children}</div>}
      {!videoFirst && film}
      <div className={film && children ? "lg:max-xl:col-span-2" : undefined}>
        <CheckoutSteps current={current} />
      </div>
    </div>
  );
}
