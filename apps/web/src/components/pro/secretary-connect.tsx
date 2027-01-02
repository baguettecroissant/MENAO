"use client";

import {
  SECRETARY_CHECK,
  forwardingCodes,
  forwardingSteps,
  lineCheckOutcome,
  phoneToE164,
  secretaryVoice,
  secretaryWords,
  telHref,
  type ForwardMode,
  type SecretaryLine,
} from "@menao/core";
import { Check, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandQr } from "@/components/brand/brand-qr";
import { CodeCard, useDevice } from "@/components/pro/secretary-code-card";
import { VoiceAvatar } from "@/components/pro/secretary-voice-avatar";
import { Alert, Field } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { solidHyphens } from "@/lib/site/typography";
import {
  disconnectSecretaryLine,
  readSecretaryLine,
  refreshSecretaryLine,
  setupSecretaryLine,
  startSecretaryLineCheck,
} from "@/lib/artisan/secretary-actions";
import { formatPhone } from "@/lib/format";
import type { QrData } from "@/lib/qr";
import type { AnyRoute } from "@/lib/route";

const tl = fr.pro.secretaryPage.line;
const primary =
  "inline-flex min-h-[3.375rem] w-full items-center justify-center gap-2.5 rounded-pill bg-primary px-5 text-base font-bold text-primary-foreground hover:bg-primary-hover focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none disabled:opacity-60";
const quiet =
  "inline-flex min-h-11 items-center justify-center rounded-pill px-4 text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

type Step = 1 | 2 | 3 | "fini" | "debrancher";

type Check_ = { phase: "idle" } | { phase: "running" } | { phase: "failed"; message: string };

/**
 * « Brancher ma ligne » (F-275, ADR 0471, maquette « Brancher ») : 1. quand la secrétaire
 * décroche, 2. la ligne à renvoyer, 3. le code de renvoi (lien `tel:` sur téléphone, code en grand
 * sur ordinateur) puis la vérification par un court appel ; enfin « C'est branché ». Aussi :
 * « Débrancher », avec le code d'annulation à composer d'abord.
 */
export function SecretaryConnect({
  line,
  voiceKey,
  phone,
  start,
  hours,
  qrs,
  before,
}: {
  line: SecretaryLine;
  voiceKey: string;
  /** Portable du compte, pour préremplir la ligne. */
  phone: string | null;
  /** Horaires de rendez-vous renseignés. */
  hours: boolean;
  /**
   * QR code de cette étape, à ouvrir sur le téléphone : selon le mode à annuler avant (`aucun`,
   * `sans_reponse`, `toujours`).
   */
  qrs: Record<"aucun" | ForwardMode, QrData>;
  /** Ancien mode encore actif sur la ligne (arrivée par le QR code). */
  before: ForwardMode | null;
  /** `verifier` : reprise à la vérification ; `debrancher` : code d'annulation. */
  start: "verifier" | "debrancher" | null;
}) {
  const router = useRouter();
  const voice = secretaryVoice(voiceKey);
  const words = secretaryWords(voice.key);
  const connected = Boolean(line.line && line.mode && line.target);
  const [step, setStep] = useState<Step>(
    start === "debrancher" && connected ? "debrancher" : start === "verifier" && connected ? 3 : 1,
  );
  const [mode, setMode] = useState<ForwardMode>(line.mode ?? "sans_reponse");
  const [number, setNumber] = useState(
    line.line ? formatPhone(line.line) : phone ? formatPhone(phone) : "",
  );
  const [target, setTarget] = useState(line.target);
  const [saved, setSaved] = useState(line.line);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<Check_>({ phase: "idle" });
  const device = useDevice();
  // Renvoi en place avant ce passage : il s'annule d'abord (F-424).
  const [previous] = useState<{ line: string; mode: ForwardMode } | null>(() =>
    line.line && before
      ? { line: line.line, mode: before }
      : start !== "verifier" && line.line && line.mode
        ? { line: line.line, mode: line.mode }
        : null,
  );
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  useEffect(() => () => clearInterval(timer.current), []);

  const codes = target ? forwardingCodes(target, mode) : null;
  const steps = target && saved ? forwardingSteps(previous, { line: saved, mode }, target) : null;
  const cancel = steps?.cancel ?? null;
  // Code d'annulation : celui du mode enregistré (la ligne vient d'être branchée, ou l'était).
  const offCodes = saved && target ? forwardingCodes(target, mode) : null;
  const stepNumber = typeof step === "number" ? step : 3;

  async function saveLine() {
    setError(null);
    if (!phoneToE164(number)) {
      setError(tl.lineInvalid);
      return;
    }
    setBusy(true);
    const result = await setupSecretaryLine(number, mode);
    setBusy(false);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setTarget(result.target);
    setSaved(phoneToE164(number));
    setCheck({ phase: "idle" });
    setStep(3);
  }

  async function runCheck() {
    setCheck({ phase: "running" });
    const started = await startSecretaryLineCheck();
    if ("error" in started) {
      setCheck({ phase: "failed", message: started.error });
      return;
    }
    // Heure du serveur pour comparer à la vérification posée par la base ; délai compté ici.
    const startedAt = new Date(started.startedAt);
    const localStart = Date.now();
    clearInterval(timer.current);
    timer.current = setInterval(async () => {
      const current = await readSecretaryLine();
      const now = new Date(startedAt.getTime() + (Date.now() - localStart));
      const outcome = current ? lineCheckOutcome(current, startedAt, now) : "attente";
      if (outcome === "branchee") {
        clearInterval(timer.current);
        await refreshSecretaryLine();
        setCheck({ phase: "idle" });
        setStep("fini");
      } else if (outcome === "echec" || Date.now() - localStart >= SECRETARY_CHECK.timeoutMs) {
        clearInterval(timer.current);
        setCheck({ phase: "failed", message: tl.checkFailed });
      }
    }, SECRETARY_CHECK.pollMs);
  }

  async function disconnect() {
    setBusy(true);
    const result = await disconnectSecretaryLine();
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    router.push("/pro/secretaire");
  }

  function back() {
    setError(null);
    if (step === 2) setStep(1);
    else if (step === 3) setStep(2);
    else router.push("/pro/secretaire");
  }

  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-md flex-col gap-[1.125rem] px-4 pt-4 pb-8">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={back}
            aria-label={tl.back}
            className="flex size-11 items-center justify-center rounded-full border border-border bg-surface hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <ChevronLeft aria-hidden="true" className="size-[1.125rem]" />
          </button>
          <h1 className="flex-1 font-sans text-base font-semibold">
            {step === "debrancher" ? tl.offTitle : tl.connect}
          </h1>
          {step !== "debrancher" && (
            <span className="text-[0.8125rem] font-semibold text-muted-foreground">
              {tl.step(stepNumber)}
            </span>
          )}
        </div>
        {step !== "debrancher" && (
          <div aria-hidden="true" className="grid grid-cols-3 gap-1.5">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={`h-[5px] rounded-pill ${stepNumber >= n ? "bg-primary" : "bg-border-strong"}`}
              />
            ))}
          </div>
        )}

        {step === 1 && (
          <div className="flex flex-col gap-4">
            <VoiceAvatar voice={voice} className="size-[5.5rem] self-center" />
            <h2 className="text-center text-[1.75rem] leading-[1.1] font-extrabold">
              {solidHyphens(tl.modeTitle(voice.name, words.il))}
            </h2>
            <p className="text-center text-[0.9375rem] leading-normal text-muted-foreground">
              {tl.modeLead}
            </p>
            <div role="radiogroup" aria-label={tl.modeLabel} className="flex flex-col gap-4">
              <ModeCard
                selected={mode === "sans_reponse"}
                onSelect={() => setMode("sans_reponse")}
                title={tl.missTitle}
                badge={tl.recommended}
                text={tl.missText(voice.name)}
              />
              <ModeCard
                selected={mode === "toujours"}
                onSelect={() => setMode("toujours")}
                title={tl.allTitle}
                text={tl.allText(voice.name)}
              />
            </div>
            {target ? (
              <button type="button" onClick={() => setStep(2)} className={`${primary} mt-1`}>
                {tl.next}
              </button>
            ) : (
              // Dit avant les étapes, pas après avoir tapé son numéro (F-424).
              <div className="flex flex-col gap-1.5 rounded-[1.25rem] border border-warning/40 bg-warning-soft p-4">
                <strong className="text-sm">{tl.targetMissingTitle}</strong>
                <span className="text-sm leading-[1.45]">{tl.targetMissing}</span>
                <Link
                  href={"/contact" as AnyRoute}
                  className="text-sm font-semibold underline underline-offset-2 focus-visible:outline-none"
                >
                  {tl.helpLink}
                </Link>
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void saveLine();
            }}
          >
            <h2 className="text-[1.75rem] leading-[1.1] font-extrabold">{tl.lineTitle}</h2>
            <p className="text-[0.9375rem] leading-normal text-muted-foreground">{tl.lineLead}</p>
            <Field
              label={tl.lineLabel}
              name="line"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={number}
              onChange={(event) => setNumber(event.target.value)}
              hint={tl.lineHint}
              errors={error ? [error] : undefined}
              required
            />
            <button type="submit" disabled={busy} className={primary}>
              {tl.next}
            </button>
          </form>
        )}

        {step === 3 && codes && (
          <div className="flex flex-col gap-4">
            <h2 className="text-[1.75rem] leading-[1.1] font-extrabold">{tl.codeTitle}</h2>
            <p className="text-[0.9375rem] leading-normal text-muted-foreground">
              {tl.codeLead[device]}
            </p>
            {device === "ordinateur" && (
              <div className="flex items-center gap-4 rounded-[1.5rem] bg-surface p-4 shadow-card">
                <BrandQr
                  qr={qrs[cancel && steps?.sameLine && previous ? previous.mode : "aucun"]}
                  label={tl.scanLabel}
                  className="size-32 shrink-0"
                />
                <span className="flex flex-col gap-1">
                  <strong className="text-[0.9375rem]">{tl.scanTitle}</strong>
                  <span className="text-sm leading-[1.45] text-muted-foreground">
                    {tl.scanText}
                  </span>
                </span>
              </div>
            )}
            {cancel && previous && (
              <section
                aria-labelledby="annuler-titre"
                className="flex flex-col gap-3 rounded-[1.5rem] border border-warning/40 bg-warning-soft p-4"
              >
                <div className="flex flex-col gap-1">
                  <h3 id="annuler-titre" className="font-sans text-[0.9375rem] font-bold">
                    {tl.cancelTitle}
                  </h3>
                  <p className="text-sm leading-[1.45]">
                    {steps?.sameLine
                      ? tl.cancelText(previous.mode)
                      : tl.cancelOtherLine(formatPhone(previous.line).replaceAll(" ", "\u00a0"))}
                  </p>
                </div>
                <CodeCard
                  code={cancel}
                  href={telHref(cancel)}
                  device={steps?.sameLine ? device : "ordinateur"}
                  dialLabel={tl.offCall}
                />
              </section>
            )}
            {cancel && <h3 className="font-sans text-[0.9375rem] font-bold">{tl.thenTitle}</h3>}
            <CodeCard
              code={codes.activation}
              href={codes.activationHref}
              device={device}
              dialLabel={tl.activate}
              guide={!cancel}
              operators
            />
            <div className="flex flex-col gap-2.5 rounded-[1.25rem] bg-surface p-4">
              <strong className="text-sm">{tl.helpTitle}</strong>
              <span className="text-sm leading-[1.45] text-muted-foreground">{tl.helpText}</span>
              <Link
                href={"/contact" as AnyRoute}
                className="text-sm font-semibold text-primary-strong hover:underline focus-visible:underline focus-visible:outline-none"
              >
                {tl.helpLink}
              </Link>
            </div>
            <section
              aria-labelledby="verifier-titre"
              aria-live="polite"
              className="flex flex-col gap-3 rounded-[1.25rem] border border-border bg-surface p-4"
            >
              <h3 id="verifier-titre" className="font-sans text-[0.9375rem] font-bold">
                {tl.checkTitle}
              </h3>
              <p className="text-sm leading-[1.45] text-muted-foreground">{tl.checkLead(mode)}</p>
              {check.phase === "failed" && <Alert tone="error">{check.message}</Alert>}
              <button
                type="button"
                onClick={() => void runCheck()}
                disabled={check.phase === "running"}
                className="inline-flex min-h-11 items-center justify-center rounded-pill border border-border-strong bg-surface px-4 text-sm font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-60"
              >
                {check.phase === "running" ? tl.checking : tl.checkNow}
              </button>
              <Link href={"/pro/secretaire" as AnyRoute} className={quiet}>
                {tl.later}
              </Link>
            </section>
          </div>
        )}

        {step === "fini" && (
          <div className="flex flex-col items-center gap-4 text-center">
            <span
              aria-hidden="true"
              className="mt-3 flex size-24 items-center justify-center rounded-full bg-success-soft"
            >
              <Check strokeWidth={2.6} className="size-11 text-success" />
            </span>
            <h2 className="text-[1.75rem] leading-[1.1] font-extrabold">{tl.doneTitle}</h2>
            <p className="text-[0.9375rem] leading-normal text-muted-foreground">
              {tl.doneText(voice.name)}
            </p>
            <dl className="flex w-full flex-col gap-3 rounded-[1.25rem] bg-surface p-4 text-left text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{tl.doneLine}</dt>
                <dd className="font-bold">{saved ? formatPhone(saved) : ""}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{tl.doneWhen(voice.name)}</dt>
                <dd className="font-bold">{tl.doneModeShort(mode)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{tl.doneOff}</dt>
                <dd className="font-bold">
                  <button
                    type="button"
                    onClick={() => setStep("debrancher")}
                    className="font-bold hover:underline focus-visible:underline focus-visible:outline-none"
                  >
                    {tl.doneOffValue}
                  </button>
                </dd>
              </div>
            </dl>
            {hours ? (
              <Link href={"/pro/secretaire?vue=reglages" as AnyRoute} className={primary}>
                {tl.customize(voice.name)}
              </Link>
            ) : (
              <>
                <p className="rounded-[1.25rem] bg-warning-soft p-4 text-sm leading-[1.45]">
                  {tl.doneNoHours(words.il)}
                </p>
                <Link href={"/pro/secretaire" as AnyRoute} className={primary}>
                  {tl.doneHours}
                </Link>
              </>
            )}
            <button type="button" onClick={() => setStep(1)} className={quiet}>
              {tl.restart}
            </button>
          </div>
        )}

        {step === "debrancher" && (
          <div className="flex flex-col gap-4">
            <p className="text-[0.9375rem] leading-normal text-muted-foreground">{tl.offLead}</p>
            {offCodes && (
              <CodeCard
                code={offCodes.deactivation}
                href={offCodes.deactivationHref}
                device={device}
                dialLabel={tl.offCall}
              />
            )}
            <p className="text-sm leading-[1.45] text-muted-foreground">
              {tl.pausedHint(words.il)}
            </p>
            {error && <Alert tone="error">{error}</Alert>}
            <button
              type="button"
              onClick={() => void disconnect()}
              disabled={busy}
              className="inline-flex min-h-11 items-center justify-center rounded-pill border border-border-strong bg-surface px-4 text-sm font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-60"
            >
              {tl.offConfirm}
            </button>
            <Link href={"/pro/secretaire" as AnyRoute} className={quiet}>
              {tl.offCancel}
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}

function ModeCard({
  selected,
  onSelect,
  title,
  badge,
  text,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  badge?: string;
  text: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex flex-col gap-1 rounded-[1.25rem] border-2 bg-surface p-4 text-left focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${selected ? "border-primary" : "border-border"}`}
    >
      <span className="flex w-full items-center justify-between gap-2">
        <strong className="text-base">{title}</strong>
        {badge && (
          <span className="rounded-pill bg-primary-soft px-2 py-[3px] text-[0.6875rem] font-bold text-primary-strong">
            {badge}
          </span>
        )}
      </span>
      <span className="text-sm leading-[1.45] text-muted-foreground">{text}</span>
    </button>
  );
}
