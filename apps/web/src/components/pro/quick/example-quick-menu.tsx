"use client";

import { CalendarX2, FileText, Share2 } from "lucide-react";
import { fr } from "@/i18n/fr";
import { EXAMPLES_BASE } from "@/lib/artisan/examples-base";
import { QuickMenu, type QuickAction } from "./quick-menu";

const t = fr.pro.quick;

/** Le menu « + » des exemples (ADR 0184) : ce qui a son écran d'exemple. */
const ACTIONS: readonly QuickAction[] = [
  {
    key: "devis",
    icon: FileText,
    title: t.quote,
    detail: t.quoteDetail,
    href: `${EXAMPLES_BASE}/devis`,
  },
  {
    key: "creneau",
    icon: CalendarX2,
    title: t.block,
    detail: t.blockDetail,
    href: `${EXAMPLES_BASE}/agenda`,
  },
  { key: "fiche", icon: Share2, title: t.share, href: `${EXAMPLES_BASE}/profil` },
];

export function ExampleQuickMenu() {
  return <QuickMenu actions={ACTIONS} />;
}
