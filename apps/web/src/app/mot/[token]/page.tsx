import { sireneDisplayName } from "@menao/core";
import type { Metadata } from "next";
import { z } from "zod";
import { WordForm } from "@/components/commercial/v3/word-form";
import { LinkShell } from "@/components/project/link-shell";
import { fr } from "@/i18n/fr";
import { createPublicClient } from "@/lib/supabase/public";
import { mustRead } from "@/lib/supabase/must-read";

const t = fr.advisor.guestbook.public;

// Lien personnel : jamais indexé, jamais mis en cache.
export const metadata: Metadata = {
  title: `${fr.advisor.guestbook.title} — MENAO`,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

const schema = z.object({
  author: z.string().nullable(),
  company: z.string().nullable(),
  advisor: z.string(),
  answered: z.boolean(),
});

/** Le mot d'un artisan dans le livre d'or de son conseiller (F-514, ADR 0673), sans compte. */
export default async function WordPage({ params }: PageProps<"/mot/[token]">) {
  const { token } = await params;
  const data = /^[a-f0-9]{24}$/.test(token)
    ? await mustRead(() => createPublicClient().rpc("commercial_word_request", { p_token: token }))
    : null;
  const parsed = schema.safeParse(data);
  return (
    <LinkShell>
      {parsed.success ? (
        <WordForm
          token={token}
          advisor={parsed.data.advisor}
          author={
            [parsed.data.author, sireneDisplayName(parsed.data.company)]
              .filter(Boolean)
              .join(", ") || ""
          }
          answered={parsed.data.answered}
        />
      ) : (
        <div className="mx-auto flex max-w-xl flex-col gap-4 py-10">
          <h1 className="text-[2rem] leading-[1.05]">{t.goneTitle}</h1>
          <p className="text-label">{t.goneText}</p>
        </div>
      )}
    </LinkShell>
  );
}
