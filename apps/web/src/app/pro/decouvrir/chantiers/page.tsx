import { exampleChantierRows, exampleInbox } from "@menao/core";
import type { Metadata } from "next";
import { ChantiersView } from "@/components/pro/chantiers-view";
import { fr } from "@/i18n/fr";
import { EXAMPLES_BASE, requireExampleViewer } from "@/lib/artisan/examples";

const t = fr.pro.chantiers;

export const metadata: Metadata = { title: `${t.title} — MENAO` };

/** Chantiers d'exemple (ADR 0184) : rendez-vous, devis envoyé, travaux en cours. */
export default async function ExampleChantiersPage() {
  await requireExampleViewer();
  const now = new Date();
  return (
    <ChantiersView
      rows={exampleChantierRows()}
      requests={exampleInbox(now).map((r) => ({ ...r, thumbUrl: null }))}
      now={now}
      base={EXAMPLES_BASE}
      example
    />
  );
}
