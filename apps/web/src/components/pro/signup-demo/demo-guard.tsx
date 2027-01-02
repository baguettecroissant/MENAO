"use client";

import type { GuideStepKey } from "@menao/core";
import { PenLine, WandSparkles } from "lucide-react";
import { unstable_rethrow, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { HelpWindow } from "@/components/pro/help/help-window";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { guideKeyFromPath } from "@/lib/artisan/guide-path";
import {
  chooseDemoPlan,
  chooseDemoRate,
  continueDemoStep,
  fillDemoStep,
} from "@/lib/artisan/signup-demo-actions";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.signupDemo;

const CONTRACT = "/pro/onboarding/formule/contrat";
const BANK = "/pro/onboarding/formule/reglement";
const STRIPE = "/pro/onboarding/paiements/stripe";
const CODE = ["4", "1", "8", "2", "7", "3"];

/** Étapes où un document se dépose : toucher « Photo » ou « Fichier » pose l'exemple. */
const DEPOSIT_STEPS: ReadonlySet<GuideStepKey> = new Set(["kbis", "identite", "attestations"]);

/**
 * Ce que fait un bouton marqué `data-signup-demo` à la place de sa vraie action : passer à la suite,
 * remplir l'étape, garder la formule choisie, signer, ouvrir l'exemple de Stripe. `free` : le
 * bouton n'écrit rien, il marche normalement.
 */
type DemoMark = "next" | "fill" | "plan" | "sign" | "stripe" | "free";

const signForm = () => document.querySelector<HTMLFormElement>('form[data-signup-demo="sign"]');

/**
 * Inscription de démonstration (F-339, ADR 0522) : les vrais écrans, dont aucun bouton n'enregistre.
 * Les envois et les dépôts de fichiers sont arrêtés avant d'agir, puis remplacés par l'exemple. Le
 * bouton « Remplir avec l'exemple » remplit l'étape affichée. De toute façon rien ne pourrait
 * s'écrire : le contexte de la démonstration n'a ni compte ni base.
 */
export function SignupDemoGuard({ filled }: { filled: readonly GuideStepKey[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const step = guideKeyFromPath(pathname, useSearchParams().get("type"));
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const [signing, setSigning] = useState(false);
  const [checked, setChecked] = useState(false);
  const contract = pathname.startsWith(CONTRACT);
  // De retour sur le contrat : ses cases sont de nouveau vides.
  if (!contract && checked) setChecked(false);

  const act = useCallback((work: () => Promise<void>) => {
    setNotice(null);
    startTransition(async () => {
      try {
        await work();
      } catch (error) {
        // Une redirection passe aussi par une erreur : Next la traite.
        unstable_rethrow(error);
        setNotice(t.failed);
      }
    });
  }, []);

  const fill = useCallback(
    (key: GuideStepKey) =>
      act(async () => {
        await fillDemoStep(key);
        window.scrollTo({ top: 0 });
      }),
    [act],
  );

  const run = useCallback(
    (mark: DemoMark | undefined, form: HTMLFormElement | null) => {
      if (mark === "sign") setSigning(true);
      else if (mark === "stripe") router.push(STRIPE as AnyRoute);
      else if (mark === "plan" && form) {
        const data = new FormData(form);
        const value = (name: string) => data.get(name)?.toString() ?? null;
        act(() =>
          (step === "tarifs" ? chooseDemoRate : chooseDemoPlan)({
            plan: value("plan"),
            period: value("periodicite"),
            method: value("moyen"),
          }),
        );
      } else if (mark === "next" && step) act(() => continueDemoStep(step));
      else if (mark === "fill" && step) fill(step);
      else setNotice(t.nothingSaved);
    },
    [act, fill, router, step],
  );

  useEffect(() => {
    // Phase de capture sur le document : avant les gestionnaires de React et l'envoi du formulaire.
    const stop = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    const deposit = () => run(step && DEPOSIT_STEPS.has(step) ? "fill" : undefined, null);
    const onSubmit = (event: SubmitEvent) => {
      const form = event.target instanceof HTMLFormElement ? event.target : null;
      const mark = form?.dataset.signupDemo as DemoMark | undefined;
      if (mark === "free") return;
      stop(event);
      run(mark, form);
    };
    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      if (target.closest('input[type="file"]')) {
        stop(event);
        return deposit();
      }
      const button = target.closest<HTMLButtonElement>("button[data-signup-demo]");
      if (button) {
        stop(event);
        return run(button.dataset.signupDemo as DemoMark, null);
      }
      // Le PDF du contrat est celui d'un vrai dossier ; un message partirait vraiment.
      const href = target.closest("a[href]")?.getAttribute("href") ?? "";
      if (/^(\/pro\/contrat|mailto:|sms:|tel:)/.test(href)) {
        stop(event);
        setNotice(t.nothingSaved);
      }
    };
    const onDrop = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      stop(event);
      deposit();
    };
    document.addEventListener("submit", onSubmit, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("drop", onDrop, true);
    return () => {
      document.removeEventListener("submit", onSubmit, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("drop", onDrop, true);
    };
  }, [run, step]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Ce que remplit le bouton à cet écran ; null : rien à remplir (tarifs, formule déjà choisie, IBAN et
  // Stripe déjà remplis, étape faite).
  const action = contract
    ? checked
      ? null
      : () => {
          const form = signForm();
          for (const box of form?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]') ??
            [])
            box.checked = true;
          form?.scrollIntoView({ block: "center" });
          setChecked(true);
        }
    : !step ||
        step === "tarifs" ||
        step === "formule" ||
        pathname.startsWith(STRIPE) ||
        filled.includes(step)
      ? null
      : step === "paiements"
        ? () => router.push(STRIPE as AnyRoute)
        : () => fill(step);

  return (
    <>
      {(action || notice) && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-20 flex flex-col items-center gap-3 px-4 group-has-data-guide-bar/inscription:bottom-[calc(8.5rem+env(safe-area-inset-bottom))] sm:group-has-data-guide-bar/inscription:bottom-24">
          {notice && (
            <p
              role="status"
              className="pointer-events-auto rounded-pill bg-ink px-4 py-2.5 text-sm font-semibold text-surface shadow-raised"
            >
              {notice}
            </p>
          )}
          {action && (
            <button
              type="button"
              disabled={pending}
              onClick={action}
              className="pointer-events-auto inline-flex h-[3.125rem] items-center gap-2 rounded-pill bg-example px-5.5 text-[0.96875rem] font-bold text-primary-foreground shadow-[0_18px_34px_-12px_rgba(154,52,18,0.75)] hover:bg-example-strong focus-visible:ring-4 focus-visible:ring-example/30 focus-visible:outline-none disabled:opacity-70"
            >
              <WandSparkles aria-hidden="true" className="size-[1.125rem]" />
              {t.fill}
            </button>
          )}
        </div>
      )}
      {signing && (
        <HelpWindow
          title={t.code.title}
          lead={t.code.lead}
          placement="center"
          onClose={() => setSigning(false)}
        >
          <div role="img" aria-label={t.code.label(CODE.join(" "))} className="flex gap-2">
            {CODE.map((digit) => (
              <span
                key={digit}
                className="flex h-[3.375rem] flex-1 items-center justify-center rounded-[0.875rem] border-[1.5px] border-primary bg-primary-softer text-[1.375rem] font-bold"
              >
                {digit}
              </span>
            ))}
          </div>
          <Button
            size="lg"
            onClick={() => {
              setSigning(false);
              router.push(BANK as AnyRoute);
            }}
          >
            <PenLine aria-hidden="true" className="size-5" />
            {t.code.sign}
          </Button>
        </HelpWindow>
      )}
    </>
  );
}
