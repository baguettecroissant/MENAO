import type { Metadata } from "next";
import { AmbassadorsScreen } from "@/components/commercial/v3/screens/guestbook-screen";
import { fr } from "@/i18n/fr";
import { getCommercialSpace } from "@/lib/commercial/space";

export const metadata: Metadata = {
  title: `${fr.advisor.ambassadors.title} — MENAO`,
  robots: { index: false },
};

/** Artisans ambassadeurs (F-514) : une idée montrée, pas encore décidée. */
export default async function CommercialAmbassadorsPage() {
  await getCommercialSpace("/commercial/ambassadeurs");
  return <AmbassadorsScreen />;
}
