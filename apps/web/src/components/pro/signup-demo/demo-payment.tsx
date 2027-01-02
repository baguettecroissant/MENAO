import type { SubscriptionPaymentMethod } from "@menao/core";
import {
  ArrowRight,
  Building2,
  Check,
  CircleCheck,
  Landmark,
  Smartphone,
  UserRound,
} from "lucide-react";
import { GuideBar, GuideBarSpace } from "@/components/pro/guide-bar";
import { Button, Card, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { continueDemoStep } from "@/lib/artisan/signup-demo-actions";
import { DEMO_ADDRESS, DEMO_COMPANY, DEMO_PERSON } from "@/lib/artisan/signup-demo-company";
import { formatPhone } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.signupDemo;
const g = fr.pro.onboarding.guide;

/**
 * IBAN ou carte d'exemple, à la place du formulaire de Stripe (F-339, ADR 0522). L'IBAN est celui
 * des exemples publics, la carte celle des essais de Stripe : aucun compte réel.
 */
export function DemoBankDetails({ method }: { method: SubscriptionPaymentMethod }) {
  const rows =
    method === "carte"
      ? [
          [t.bank.cardNumber, "4242 4242 4242 4242"],
          [t.bank.cardExpiry, "12 / 30"],
          [t.bank.holder, DEMO_PERSON],
        ]
      : [
          [t.bank.iban, DEMO_COMPANY.iban],
          [t.bank.holder, DEMO_COMPANY.name],
          [t.bank.address, DEMO_ADDRESS],
        ];
  return (
    <form
      action={continueDemoStep.bind(null, "formule")}
      data-signup-demo="free"
      className="flex max-w-2xl flex-col"
    >
      <Card>
        <section aria-labelledby="coordonnees" className="flex flex-col gap-3.5">
          <h2 id="coordonnees" className="text-[1.0625rem] font-bold tracking-tight">
            {t.bank.title}
          </h2>
          <dl className="flex flex-col gap-3.5">
            {rows.map(([label, value]) => (
              <div key={label} className="flex flex-col gap-1.5">
                <dt className="text-sm font-semibold">{label}</dt>
                <dd className="flex min-h-12 items-center rounded-input border border-border bg-background px-3.5 text-[0.96875rem]">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <p className="flex items-center gap-2.5 rounded-input bg-success-soft px-3.5 py-3 text-sm font-bold">
            <CircleCheck aria-hidden="true" className="size-5 shrink-0 text-success" />
            {t.bank.free}
          </p>
        </section>
      </Card>
      <GuideBarSpace />
      <GuideBar
        backHref={"/pro/onboarding/formule/contrat" as AnyRoute}
        note={g.next(g.nextNames.attestations)}
      >
        <Button type="submit" size="lg">
          {t.bank.submit}
          <ArrowRight aria-hidden="true" className="size-5" />
        </Button>
      </GuideBar>
    </form>
  );
}

/** Réponses au formulaire de Stripe, déjà remplies : aucun compte n'est ouvert. */
export function DemoStripe() {
  const rows = [
    { icon: Smartphone, label: t.stripe.phone, value: formatPhone(DEMO_COMPANY.phone) },
    { icon: UserRound, label: t.stripe.person, value: DEMO_PERSON },
    {
      icon: Building2,
      label: t.stripe.company,
      value: `${DEMO_COMPANY.name}, ${DEMO_COMPANY.activity}`,
    },
    { icon: Landmark, label: t.stripe.bank, value: DEMO_COMPANY.ibanShort },
  ];
  return (
    <form
      action={continueDemoStep.bind(null, "paiements")}
      data-signup-demo="free"
      className="flex max-w-2xl flex-col"
    >
      <Card>
        <section aria-labelledby="stripe" className="flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-3">
            <h2 id="stripe" className="text-[1.0625rem] font-bold tracking-tight">
              {t.stripe.title}
            </h2>
            <StatusBadge tone="example">{t.stripe.example}</StatusBadge>
          </div>
          <ul className="flex flex-col divide-y divide-border">
            {rows.map(({ icon: Icon, label, value }) => (
              <li key={label} className="flex items-center gap-3 py-3">
                <span className="flex size-[2.375rem] shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-strong">
                  <Icon aria-hidden="true" className="size-[1.125rem]" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col leading-snug">
                  <span className="text-[0.8125rem] text-label">{label}</span>
                  <b className="text-[0.9375rem]">{value}</b>
                </span>
                <Check
                  aria-hidden="true"
                  className="size-[1.125rem] shrink-0 text-success"
                  strokeWidth={2.6}
                />
              </li>
            ))}
          </ul>
        </section>
      </Card>
      <GuideBarSpace />
      <GuideBar backHref={"/pro/onboarding/paiements" as AnyRoute} note={t.stripe.next}>
        <Button type="submit" size="lg">
          {g.continue}
          <ArrowRight aria-hidden="true" className="size-5" />
        </Button>
      </GuideBar>
    </form>
  );
}
