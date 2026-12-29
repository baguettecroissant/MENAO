import { AgendaApp } from "@/components/pro/agenda/agenda-app";

/**
 * Onglet « Agenda » (F-456, ADR 0619). Un lien vers un jour ou une vue l'ouvre par-dessus les
 * onglets (`/pro-agenda`).
 */
export default function ProAgendaTab() {
  return <AgendaApp initialView="planning" initialDate={null} />;
}
