import type { ReactNode } from "react";
import { Headline } from "../pro-landing/headline";
import { FaqJsonLd, FaqList, type FaqItem } from "../site/faq-list";

/** Questions fréquentes d'une page du site : le titre reste à gauche pendant la lecture. */
export function FaqSection({
  id,
  title,
  items,
  structured = true,
  children,
}: {
  id: string;
  title: string;
  items: readonly FaqItem[];
  /** Données structurées FAQPage ; sans, sur les pages dont les questions se répètent. */
  structured?: boolean;
  /** Lien ou phrase sous le titre. */
  children?: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="py-24 lg:py-40">
      <div className="sd-wrap grid gap-9 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:gap-20">
        <div className="flex flex-col items-start gap-6 lg:sticky lg:top-32 lg:self-start">
          <Headline id={id} title={title} />
          {/* Au-dessus du titre, qui glisse encore quand le lien arrive à l'écran. */}
          {children && <div className="relative z-10">{children}</div>}
        </div>
        <FaqList items={items} />
      </div>
      {structured && <FaqJsonLd items={items} />}
    </section>
  );
}
