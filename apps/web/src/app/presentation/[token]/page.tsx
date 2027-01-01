import Link from "next/link";
import { partnerLinks, sireneDisplayName } from "@menao/core";
import type { Metadata } from "next";
import { z } from "zod";
import { BookletPage } from "@/components/commercial/v3/booklet-page";
import { tradeCodeOf } from "@/components/commercial/street/facades";
import { LinkShell } from "@/components/project/link-shell";
import { buttonClasses } from "@/components/ui";
import { env } from "@/env";
import { fr } from "@/i18n/fr";
import { createPublicClient } from "@/lib/supabase/public";
import { mustRead } from "@/lib/supabase/must-read";

const t = fr.advisor.booklet;

// Lien personnel : jamais indexé, jamais mis en cache.
export const metadata: Metadata = {
  title: `${t.subject}`,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

const schema = z.object({
  company: z.string(),
  contact: z.string().nullable(),
  trade: z.string().nullable(),
  advisor: z.string(),
  phone: z.string().nullable(),
  code: z.string(),
});

/** La présentation préparée par un conseiller (F-514, ADR 0673), ouverte par l'artisan sans compte. */
export default async function PresentationPage({ params }: PageProps<"/presentation/[token]">) {
  const { token } = await params;
  const data = /^[a-f0-9]{24}$/.test(token)
    ? await mustRead(() => createPublicClient().rpc("commercial_booklet", { p_token: token }))
    : null;
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    return (
      <LinkShell>
        <div className="mx-auto flex max-w-xl flex-col items-start gap-4 py-10">
          <h1 className="text-[2rem] leading-[1.05]">{t.public.goneTitle}</h1>
          <p className="text-label">{t.public.goneText}</p>
          <Link href="/pro" className={buttonClasses({ block: false })}>
            {t.public.goneCta}
          </Link>
        </div>
      </LinkShell>
    );
  }
  const b = parsed.data;
  return (
    <LinkShell>
      <BookletPage
        token={token}
        to={{
          company: sireneDisplayName(b.company),
          contact: b.contact ?? "",
          trade: tradeCodeOf(b.trade),
          advisor: b.advisor,
          phone: b.phone,
          signup: partnerLinks(env.NEXT_PUBLIC_SITE_URL, b.code).pros,
        }}
      />
    </LinkShell>
  );
}
