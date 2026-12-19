import { Redirect, useLocalSearchParams } from "expo-router";

/**
 * Ancienne adresse de « Bloquer un créneau » (F-44) : un seul formulaire depuis F-323, celui de
 * l'agenda (« Perso / bureau »). Le jour et les heures touchés suivent.
 */
export default function BlockSlotRedirect() {
  const { date, debut, fin } = useLocalSearchParams<{
    date?: string;
    debut?: string;
    fin?: string;
  }>();
  return (
    <Redirect
      href={{
        pathname: "/pro-agenda/nouveau",
        params: {
          type: "creneau",
          ...(date ? { date } : {}),
          ...(debut ? { debut } : {}),
          ...(fin ? { fin } : {}),
        },
      }}
    />
  );
}
