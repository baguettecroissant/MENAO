import { Plus } from "lucide-react";
import { OBJECTS, type ObjectName } from "@/components/objects/objects";
import { fr } from "@/i18n/fr";
import { taskDelay } from "@/lib/admin/task-text";

/** Initiales d'un membre de l'équipe ; rond en pointillé quand personne ne s'en occupe. */
export function Face({ name, size = "s" }: { name: string | null; size?: "s" | "m" }) {
  if (!name) {
    return (
      <span title={fr.admin.tasks.nobody} data-empty="" data-size={size} className="ad-face">
        <Plus aria-hidden="true" className="size-3.5" />
        <span className="sr-only">{fr.admin.tasks.nobody}</span>
      </span>
    );
  }
  const initials = name
    .split(/\s+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span title={name} data-size={size} className="ad-face">
      <span aria-hidden="true">{initials}</span>
      <span className="sr-only">{name}</span>
    </span>
  );
}

/** Objet réel d'une ligne de l'administration ; décor seul. */
export function RowObject({ name }: { name: ObjectName }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4)
    <img src={OBJECTS[name].src} alt="" className="ad-object" />
  );
}

/** Délai d'un élément : rouge en retard, orange quand il presse. */
export function Due({ dueAt, now }: { dueAt: string | null; now: Date }) {
  const delay = taskDelay(dueAt, now);
  if (!delay) return null;
  return (
    <span className="ad-due" data-urgency={delay.urgency}>
      {delay.text}
    </span>
  );
}
