"use client";

import { useEffect, type ComponentProps } from "react";
import { signOut } from "@/lib/auth/actions";
import { markSigningOut } from "@/lib/auth/signing-out";
import { forgetSaved } from "@/lib/query/saved";

/**
 * « Me déconnecter », partout sur le site : arrête les lectures automatiques de l'onglet (F-326) et
 * efface la mémoire des écrans de cet appareil (F-506, ADR 0665), puis ferme la session.
 */
export function SignOutForm(props: Omit<ComponentProps<"form">, "action" | "onSubmit">) {
  return (
    <form
      {...props}
      action={signOut}
      onSubmit={() => {
        markSigningOut();
        forgetSaved();
      }}
      data-sign-out
    />
  );
}

/** Page de connexion : la session est finie, la mémoire des écrans de l'appareil aussi. */
export function ForgetSavedReads() {
  useEffect(forgetSaved, []);
  return null;
}
