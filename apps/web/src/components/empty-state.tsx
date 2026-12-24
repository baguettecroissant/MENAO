import type { IllustrationName } from "@menao/ui-tokens";
import type { ReactNode } from "react";
import { RealObject, type ObjectName } from "@/components/objects/objects";

/** L'objet réel posé sur chaque liste vide (F-353) : il dit ce qu'on y trouvera. */
const EMPTY_OBJECTS: Record<IllustrationName, ObjectName> = {
  chantiers: "casque",
  demandes: "planchette",
  messages: "lettre",
  documents: "chemise",
  agenda: "ephemeride",
  avis: "etoile",
  devis: "signature",
  notifications: "sonnette",
};

/**
 * Cadre en pointillés d'une liste vide : objet réel, titre éventuel, texte, puis une action
 * facultative (bouton ou lien).
 */
export function EmptyState({
  illustration,
  title,
  children,
  action,
  className = "py-10",
}: {
  illustration: IllustrationName;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  /** Classes ajoutées au cadre ; par défaut, sa marge intérieure verticale. */
  className?: string;
}) {
  return (
    <section
      className={`flex flex-col items-center gap-3 rounded-card border border-dashed border-border-strong bg-surface px-6 text-center ${className}`}
    >
      <RealObject name={EMPTY_OBJECTS[illustration]} className="mb-1 h-24 w-28" />
      {title && <p className="text-lg font-medium">{title}</p>}
      {children && <p className="max-w-md text-sm text-muted-foreground">{children}</p>}
      {action}
    </section>
  );
}
