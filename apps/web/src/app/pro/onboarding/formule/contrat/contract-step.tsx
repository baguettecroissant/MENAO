import {
  contractEngagement,
  contractEssentials,
  contractVariables,
  fillContract,
  parseContractBody,
  parseContractCompany,
  parseContractTerms,
} from "@menao/documents";
import { Check, Download, FileText } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HelpVideo } from "@/components/pro/help-video";
import { ButtonLink, Card, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { checkContractSignature } from "@/lib/artisan/actions";
import { getOnboardingContext } from "@/lib/artisan/context";
import { stepHref } from "@/lib/artisan/settings-paths";
import { getFreeMonthsCalendar, paymentsOpen } from "@/lib/launch";
import { AutoRefresh } from "../auto-refresh";
import { CheckoutSteps, FreeMonthsBanner } from "../free-months";
import { BankDetailsForm, SignContractForm } from "./contract-forms";
import { ContractText } from "./contract-text";

const t = fr.pro.onboarding.plans.contract;
const parisDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" });

/** Contrat signé ou aperçu avant signature, en PDF. */
const PDF_HREF = "/pro/contrat" as Route;

/**
 * Le contrat, entre la formule et l'IBAN (F-337, ADR 0520, maquette du lot 125) : à gauche le texte
 * complet, à droite l'essentiel, les deux cases et la signature. Une fois signé, l'artisan passe à
 * ses coordonnées bancaires.
 */
export async function ContractStep({
  params,
  settings,
}: {
  params: Record<string, string | string[] | undefined>;
  settings: boolean;
}) {
  const { supabase, artisan, subscription } = await getOnboardingContext();
  const back = stepHref("formule", settings);
  if (subscription || !paymentsOpen) redirect(back);
  const read = async () => {
    const { data } = await supabase
      .from("subscription_contracts")
      .select("status, conditions, entreprise, template_version")
      .eq("artisan_id", artisan.id)
      .in("status", ["brouillon", "en_attente", "signe"])
      .order("created_at", { ascending: false });
    return data?.find((c) => c.status !== "signe") ?? data?.[0] ?? null;
  };
  let contract = await read();
  const returned = params.signature === "terminee";
  // Retour de la signature : l'événement du prestataire peut tarder de quelques secondes.
  if (returned && contract?.status === "en_attente") {
    await checkContractSignature();
    contract = await read();
  }
  const terms = parseContractTerms(contract?.conditions);
  if (!contract || !terms) redirect(back);
  const calendar = await getFreeMonthsCalendar();
  const changePlan = (
    <Link
      href={back}
      className={`self-start rounded-sm text-sm font-semibold text-muted-foreground underline hover:text-foreground ${focusRing}`}
    >
      {fr.pro.onboarding.plans.checkout.changePlan}
    </Link>
  );

  if (contract.status === "signe") {
    return (
      <div className="flex flex-col gap-6">
        {/* Signé : la suite est l'IBAN. */}
        {!settings && (
          <div className="max-w-md">
            <HelpVideo id="v14-iban" />
          </div>
        )}
        <CheckoutSteps current={2} />
        <Card className="mx-auto flex w-full max-w-2xl flex-col items-start gap-4">
          <span className="flex size-12 items-center justify-center rounded-full bg-success-soft text-success">
            <Check aria-hidden="true" className="size-6" strokeWidth={3} />
          </span>
          <div className="flex flex-col gap-1.5">
            <h2 className="font-display text-2xl font-bold tracking-tight">{t.signedTitle}</h2>
            <p className="text-label">{terms.method === "carte" ? t.signedCard : t.signedDebit}</p>
          </div>
          <BankDetailsForm byCard={terms.method === "carte"} />
          <ButtonLink href={PDF_HREF} variant="outline" prefetch={false} target="_blank">
            <Download aria-hidden="true" className="size-4" />
            {t.downloadSigned}
          </ButtonLink>
          {changePlan}
        </Card>
      </div>
    );
  }

  if (returned && contract.status === "en_attente") {
    return (
      <div className="flex flex-col gap-6">
        <CheckoutSteps current={2} />
        <Card className="mx-auto flex w-full max-w-2xl flex-col items-start gap-3">
          <div role="status" className="flex flex-col gap-1.5">
            <h2 className="font-display text-2xl font-bold tracking-tight">{t.waitingTitle}</h2>
            <p className="text-label">{t.waitingText}</p>
          </div>
          <AutoRefresh />
          <Link
            href={stepHref("formule", settings, "/contrat")}
            className={`rounded-sm text-sm font-semibold text-primary-strong underline ${focusRing}`}
          >
            {t.backToContract}
          </Link>
        </Card>
      </div>
    );
  }

  const { data: template } = await supabase
    .from("subscription_contract_templates")
    .select("titre, corps")
    .eq("version", contract.template_version)
    .maybeSingle();
  const body = parseContractBody(template?.corps);
  if (!template || !body) redirect(back);
  const company = parseContractCompany(contract.entreprise);
  const filled = fillContract(body, contractVariables(terms, company, parisDay.format(new Date())));
  return (
    <div className="flex flex-col gap-6">
      {/* Pendant l'inscription, ce titre est celui de la page (OnboardingHeader). */}
      <div className="flex flex-col gap-1">
        {settings && (
          <h2 className="font-display text-[1.75rem] leading-tight font-bold tracking-tight">
            {t.title}
          </h2>
        )}
        <p className="text-label">{t.lead}</p>
      </div>
      {!settings && (
        <div className="max-w-md">
          <HelpVideo id="v13-contrat" />
        </div>
      )}
      <CheckoutSteps current={2} />
      <FreeMonthsBanner opening={calendar?.opening ?? null} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_27rem]">
        <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-[calc(6rem+var(--demo-bar,0rem))] lg:order-2">
          <Card>
            <section aria-labelledby="essentiel" className="flex flex-col gap-1">
              <h3 id="essentiel" className="text-lg font-bold tracking-tight">
                {t.essentials}
              </h3>
              <dl className="flex flex-col text-sm">
                {contractEssentials(terms).map(([label, value], i) => (
                  <div
                    key={label}
                    className={`flex justify-between gap-4 py-2.5 ${i > 0 ? "border-t border-border" : ""}`}
                  >
                    <dt className="shrink-0 text-label">{label}</dt>
                    <dd className="text-right font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
              <a
                href="#contrat"
                className={`flex min-h-touch items-center gap-2 self-start rounded-sm text-sm font-bold text-primary-strong lg:hidden ${focusRing}`}
              >
                <FileText aria-hidden="true" className="size-4" />
                {t.read}
              </a>
            </section>
          </Card>
          <SignContractForm
            engagement={contractEngagement(terms)}
            annexes={filled.annexes.length}
          />
          {changePlan}
        </div>
        <section
          id="contrat"
          aria-labelledby="titre-contrat"
          className="flex min-w-0 scroll-mt-20 flex-col overflow-hidden rounded-3xl border border-border bg-border/50 lg:order-1"
        >
          <div
            role="region"
            aria-labelledby="titre-contrat"
            tabIndex={0}
            className={`h-[26rem] overflow-y-auto p-3 sm:p-6 lg:h-[46rem] ${focusRing}`}
          >
            <div className="bg-surface px-5 py-6 shadow-card sm:px-9 sm:py-9">
              <ContractText title={template.titre} body={filled} />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-border bg-surface px-5 py-3">
            <span className="text-sm text-label">{t.document}</span>
            <ButtonLink
              href={PDF_HREF}
              variant="outline"
              size="sm"
              block={false}
              prefetch={false}
              target="_blank"
            >
              <Download aria-hidden="true" className="size-4" />
              {t.download}
            </ButtonLink>
          </div>
        </section>
      </div>
    </div>
  );
}
