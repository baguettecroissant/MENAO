import { isValidDate } from "@menao/core";
import { useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { AgendaApp } from "@/components/pro/agenda/agenda-app";
import { fr } from "@/i18n/fr";
import { toast } from "@/ui";

/**
 * Agenda de l'artisan (F-44, F-451), ouvert depuis l'accueil et « Actions rapides ». `vue` : mois
 * ou chantiers, le planning sinon ; `date` (ou l'ancien `semaine`) : le jour à afficher ;
 * `bloque` : créneau tout juste bloqué.
 */
export default function Agenda() {
  const { vue, date, semaine, bloque } = useLocalSearchParams<{
    vue?: string;
    date?: string;
    semaine?: string;
    bloque?: string;
  }>();
  const day =
    [date, semaine].find((d): d is string => typeof d === "string" && isValidDate(d)) ?? null;
  useEffect(() => {
    if (bloque === "1") toast.success(fr.proAgenda.block.added);
  }, [bloque]);
  return (
    <AgendaApp
      key={`${vue ?? ""}-${day ?? ""}`}
      initialView={vue === "mois" || vue === "chantiers" ? vue : "planning"}
      initialDate={day}
    />
  );
}
