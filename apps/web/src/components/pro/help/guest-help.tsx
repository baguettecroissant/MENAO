"use client";

import { Phone } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CallbackFields } from "@/components/pro-landing/callback-form";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { HelpWindow } from "./help-window";
import { HelpDone, HelpPill, SignupHelp } from "./signup-help";

const t = fr.pro.signupHelp;

/**
 * « Besoin d'aide ? » avant la création du compte (ADR 0521) : le même bouton, au même endroit ;
 * sans compte, l'artisan laisse ses coordonnées pour être rappelé. Le compte créé
 * (« Votre profil est créé »), c'est la fenêtre habituelle.
 */
export function GuestHelp() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  if (pathname.startsWith("/pro/bienvenue")) return <SignupHelp />;
  const close = () => setOpen(false);
  return (
    <>
      <HelpPill label={t.button} icon="phone" onClick={() => setOpen(true)} />
      {open && (
        <HelpWindow title={t.title} lead={t.guest.lead} onClose={close}>
          <CallbackFields
            submitLabel={
              <>
                <Phone aria-hidden="true" className="size-[1.125rem]" />
                {t.submit}
              </>
            }
            sent={
              <>
                <HelpDone title={t.done.call} text={t.guest.sent} />
                <Button size="lg" onClick={close}>
                  {t.done.continue}
                </Button>
              </>
            }
          />
        </HelpWindow>
      )}
    </>
  );
}
