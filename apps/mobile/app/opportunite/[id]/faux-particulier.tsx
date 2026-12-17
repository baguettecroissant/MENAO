import { Redirect, useLocalSearchParams } from "expo-router";

/**
 * Ancienne adresse du signalement « faux particulier » (ADR 0157), remplacé par « Signaler cette
 * demande » (lot 117, ADR 0501) : renvoie vers le nouvel écran.
 */
export default function FakeClientRedirect() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={`/opportunite/${id}/signaler`} />;
}
