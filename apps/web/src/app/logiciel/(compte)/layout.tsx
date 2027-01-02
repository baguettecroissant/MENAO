import type { ReactNode } from "react";
import ArtisanSignupLayout from "@/app/pro/(inscription)/layout";

/** Inscription au logiciel seul (F-515) : le cadre de l'inscription des artisans. */
export default function SoftwareSignupLayout({ children }: { children: ReactNode }) {
  return <ArtisanSignupLayout>{children}</ArtisanSignupLayout>;
}
