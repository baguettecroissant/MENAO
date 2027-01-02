import { Check, Eye, RotateCcw } from "lucide-react";
import { redirect } from "next/navigation";
import { ButtonLink, Card, buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { getOnboardingContext } from "@/lib/artisan/context";
import { SIGNUP_DEMO_PATH } from "@/lib/artisan/signup-demo";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.signupDemo.end;

/** Dernier écran de l'inscription de démonstration (F-339, ADR 0522), puis l'espace de l'artisan. */
export default async function SignupDemoEndPage() {
  const { demo } = await getOnboardingContext();
  if (!demo) redirect("/pro/onboarding" as AnyRoute);
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-7 pt-4 sm:pt-8">
      <div className="flex flex-col items-center gap-3.5 text-center">
        <span className="flex size-[4.875rem] items-center justify-center rounded-full bg-success-soft text-success">
          <Check aria-hidden="true" className="size-9" strokeWidth={3} />
        </span>
        <h1 className="text-[2rem] leading-[1.1]">{t.title}</h1>
        <p className="text-[0.96875rem] leading-normal text-label">{t.lead}</p>
      </div>
      <Card>
        <ul className="flex flex-col divide-y divide-border">
          {t.items.map((item) => (
            <li key={item} className="flex items-center gap-2.5 py-3 text-[0.9375rem]">
              <Check
                aria-hidden="true"
                className="size-[1.125rem] shrink-0 text-success"
                strokeWidth={2.6}
              />
              {item}
            </li>
          ))}
        </ul>
      </Card>
      <div className="flex flex-col gap-3">
        <ButtonLink href="/pro/decouvrir/tableau-de-bord" size="lg" block>
          <Eye aria-hidden="true" className="size-5" />
          {t.space}
        </ButtonLink>
        {/* Route qui repose le cookie : la page se recharge en entier. */}
        <a href={SIGNUP_DEMO_PATH} className={buttonClasses({ variant: "secondary", size: "lg" })}>
          <RotateCcw aria-hidden="true" className="size-5" />
          {fr.pro.signupDemo.restartShort}
        </a>
      </div>
    </div>
  );
}
