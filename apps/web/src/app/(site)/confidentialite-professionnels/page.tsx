import type { Metadata } from "next";
import { LegalPage } from "@/components/site/content-page";
import { LegalBody } from "@/components/site/legal-body";
import { confidentialiteProfessionnels } from "@/content/legal";

export const metadata: Metadata = {
  title: `${confidentialiteProfessionnels.title} — MENAO`,
  alternates: { canonical: "/confidentialite-professionnels" },
};

export default function Page() {
  return (
    <LegalPage
      path="/confidentialite-professionnels"
      title={confidentialiteProfessionnels.title}
      intro={confidentialiteProfessionnels.intro}
    >
      <LegalBody document={confidentialiteProfessionnels} />
    </LegalPage>
  );
}
