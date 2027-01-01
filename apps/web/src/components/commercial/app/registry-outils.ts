import { lazy } from "react";
import { fr } from "@/i18n/fr";
import { titled, type CommercialScreenDef } from "./types";

const screens = () => import("@/components/commercial/v3/screens/tools-screen");
const booklet = () => import("@/components/commercial/v3/screens/booklet-screen");
const book = () => import("@/components/commercial/v3/screens/guestbook-screen");

/** « Outils » du menu de l'espace commercial (F-506), lu à l'ouverture. */
export const outilsScreens: readonly CommercialScreenDef[] = [
  {
    path: "/commercial/outils",
    title: titled(fr.advisor.tools.title),
    Screen: lazy(() => screens().then((m) => ({ default: m.ToolsScreen }))),
    load: screens,
    view: "outils",
  },
  {
    path: "/commercial/presentation",
    title: titled(fr.advisor.booklet.title),
    Screen: lazy(() => booklet().then((m) => ({ default: m.BookletScreen }))),
    load: booklet,
    view: "presentation",
    onSight: true,
  },
  {
    path: "/commercial/ambassadeurs",
    title: titled(fr.advisor.ambassadors.title),
    Screen: lazy(() => book().then((m) => ({ default: m.AmbassadorsScreen }))),
    load: book,
  },
];
