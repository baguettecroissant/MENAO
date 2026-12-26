import type { Metadata } from "next";
import { LegalPage } from "@/components/site/content-page";
import { LegalBody } from "@/components/site/legal-body";
import { cguProfessionnels } from "@/content/legal";

export const metadata: Metadata = {
  title: `${cguProfessionnels.title} — MENAO`,
  alternates: { canonical: "/cgu-professionnels" },
};

export default function Page() {
  return (
    <LegalPage
      path="/cgu-professionnels"
      title={cguProfessionnels.title}
      intro={cguProfessionnels.intro}
    >
      <LegalBody document={cguProfessionnels} />
    </LegalPage>
  );
}
