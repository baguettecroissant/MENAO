import type { Metadata } from "next";
import { LegalPage } from "@/components/site/content-page";
import { LegalBody } from "@/components/site/legal-body";
import { cgu } from "@/content/legal";

export const metadata: Metadata = {
  title: `${cgu.title} — MENAO`,
  alternates: { canonical: "/cgu" },
};

// TODO(legal) : texte provisoire. La version du cabinet est prête ; elle attend l'adhésion de MENAO à
// un médiateur de la consommation, obligatoire avant sa mise en ligne (ADR 0550).
export default function Page() {
  return (
    <LegalPage path="/cgu" title={cgu.title} intro={cgu.intro} draft>
      <LegalBody document={cgu} />
    </LegalPage>
  );
}
