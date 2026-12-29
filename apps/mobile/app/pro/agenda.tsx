import { AgendaApp } from "@/components/pro/agenda/agenda-app";

/**
 * Onglet « Agenda » du chef d'équipe et de l'ouvrier, qui n'ont pas l'argent (F-455, comme la barre
 * du site) ; le patron l'ouvre depuis l'accueil et le menu (`/pro-agenda`).
 */
export default function ProAgendaTab() {
  return <AgendaApp initialView="planning" initialDate={null} />;
}
