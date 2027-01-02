"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";
import { Overlay, useScrolled } from "./kit";

/** « Inscrire », posé en bas à droite au téléphone ; rond dès qu'on lit la page. */
export function SignupButton() {
  const small = useScrolled();
  return (
    <Overlay>
      <Link
        href={"/commercial/inscrire" as AnyRoute}
        className={`fab only-p ${small ? "sm" : ""}`}
        aria-label={fr.advisor.tabs.signupLong}
      >
        <Plus aria-hidden="true" className="i" />
        {fr.advisor.tabs.signup}
      </Link>
    </Overlay>
  );
}
