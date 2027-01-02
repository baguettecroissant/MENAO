"use client";

import {
  SOFTWARE_SIGNUP_MAX_TRADES,
  firstOpenSignupStep,
  signupStepDone,
  signupSteps,
  type ArtisanSignupDraft,
  type ArtisanSignupStep,
  type OAuthProvider,
  type SignupOffer,
  type SentSignup,
} from "@menao/core";
import { ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { PencilTick } from "@/components/pro-landing/plans/pencil";
import { Button, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { useSignupDraft } from "@/lib/artisan/signup-draft";
import { frenchSpacing } from "@/lib/site/typography";
import { AccountStep, type AccountEntry, type OAuthIdentity } from "./account-step";
import { CodeStep } from "./code-step";
import { CompanyStep } from "./company-step";
import { ElsewhereStep, InsideStep, PlaceStep, afterPlace } from "./place-step";
import { SignupScene, isSunny, type SceneName } from "./signup-scene";
import { SizeStep } from "./size-step";
import { TradesStep, type SignupTrade } from "./trades-step";
import { ZoneStep } from "./zone-step";
import "./signup.css";

const t = fr.pro.signUp;

/** Avant les étapes : l'accueil, la commune, et ce qu'elle change (F-515). */
type Door = "intro" | "commune" | "ailleurs" | "dedans";
type Screen = Door | ArtisanSignupStep | "code";

/** La photo de chaque écran (F-348). */
const SCENE_OF: Record<Screen, SceneName> = {
  intro: "bag",
  commune: "bag",
  ailleurs: "bag",
  dedans: "bag",
  metiers: "tools",
  taille: "tools",
  entreprise: "plate",
  zone: "map",
  compte: "key",
  code: "letter",
};

const isDoor = (screen: Screen): screen is Exclude<Door, "intro"> =>
  screen === "commune" || screen === "ailleurs" || screen === "dedans";

const noSubscribe = () => () => {};
/**
 * Après un changement d'écran, le nouvel écran ignore les clics pendant ce délai : un double clic
 * (ou double toucher) sur « Continuer » ne valide pas aussi l'écran suivant, souvent déjà rempli
 * (la zone part du siège choisi, ADR 0371).
 */
const SETTLE_MS = 600;

/**
 * Inscription artisan en un seul parcours (ADR 0110) : une question par écran, bouton principal
 * toujours visible, choix gardés dans le navigateur. Depuis Google ou Apple (`oauth`), le parcours
 * reprend à la première étape non terminée et se termine par la finalisation du compte. Avec l'offre
 * « logiciel » (F-515), il est plus court : la commune, l'entreprise, les métiers, le compte.
 */
export function ArtisanSignupFlow({
  trades,
  providers,
  oauth,
  maxTrades = null,
  offer: pageOffer = null,
}: {
  trades: SignupTrade[];
  /** Métiers au plus avec la formule de Base (ADR 0290), lu dans plans.limites. */
  maxTrades?: number | null;
  providers: readonly OAuthProvider[];
  oauth?: OAuthIdentity;
  /** Offre de la page ; au retour de Google ou Apple, celle du brouillon. */
  offer?: SignupOffer | null;
}) {
  const { draft, update, ready } = useSignupDraft();
  const [chosen, setChosen] = useState<Screen | null>(null);
  // Compte tapé et dernier envoi du code : en mémoire seulement (mot de passe, ADR 0529).
  const [entry, setEntry] = useState<AccountEntry | null>(null);
  const [sent, setSent] = useState<SentSignup | null>(null);
  const [fixingEmail, setFixingEmail] = useState(false);
  const focusTarget = useRef<HTMLDivElement>(null);
  // Arrivée depuis la page d'atterrissage des campagnes, métier déjà choisi (`?reprendre=1`,
  // ADR 0266) : le parcours reprend à la première étape non terminée, sans l'écran d'accueil.
  const resume = useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).has("reprendre"),
    () => false,
  );
  // Envoyé par un conseiller après « j'ai déjà trop de chantiers » (`?direct=1`) : la commune ne lui
  // propose pas de nouveau les demandes.
  const direct = useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).has("direct"),
    () => false,
  );
  const offer = oauth ? draft.offer : pageOffer;
  const software = offer === "logiciel";
  const started = signupStepDone(software ? "entreprise" : "metiers", draft);
  const openSoftware = (): Screen =>
    started || direct
      ? firstOpenSignupStep({ ...draft, offer })
      : draft.place
        ? (afterPlace(draft.place, offer) ?? "entreprise")
        : "commune";
  const opening: Screen | null = !ready
    ? null
    : oauth || (resume && started)
      ? firstOpenSignupStep({ ...draft, offer })
      : software
        ? openSoftware()
        : null;
  // L'étape d'ouverture se fige : sinon la dernière réponse d'une étape ferait déjà passer à la
  // suivante, et « Continuer », encore sous le doigt, sauterait celle d'après.
  const [opened, setOpened] = useState<Screen | null>(null);
  if (opened === null && opening !== null) setOpened(opening);
  // Le retour de Google ou Apple et l'envoi du compte lisent l'offre dans le brouillon.
  useEffect(() => {
    if (ready && !oauth && draft.offer !== pageOffer) update({ offer: pageOffer });
  }, [ready, oauth, draft.offer, pageOffer, update]);
  const screen: Screen = chosen ?? opened ?? opening ?? "intro";
  const steps: Screen[] = oauth ? [...signupSteps(offer)] : [...signupSteps(offer), "code"];
  const index = steps.indexOf(screen);
  const previous: Screen | null =
    index > 0 ? (steps[index - 1] ?? null) : oauth || direct ? null : "commune";

  // Nouvel écran : le lecteur d'écran et le clavier repartent du titre ; après « Modifier
  // l'adresse », de l'adresse à corriger.
  useEffect(() => {
    if (chosen === null) return;
    const email = fixingEmail ? document.getElementById("email") : null;
    if (email) email.scrollIntoView({ block: "center" });
    else window.scrollTo({ top: 0 });
    (email ?? focusTarget.current)?.focus({ preventScroll: true });
  }, [chosen, fixingEmail]);

  const [settling, setSettling] = useState(false);
  useEffect(() => {
    if (!settling) return;
    const timer = window.setTimeout(() => setSettling(false), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [settling, chosen]);
  const [back, setBack] = useState(false);
  const go = (next: Screen, fixEmail = false) => {
    setSettling(true);
    setBack(steps.indexOf(next) < index);
    setFixingEmail(fixEmail);
    setChosen(next);
  };
  const goNext = () => {
    const next = steps[index + 1];
    if (next) go(next);
  };

  // Depuis Google ou Apple, et pour le logiciel, le brouillon n'est connu qu'une fois la page chargée.
  if ((oauth || software) && !ready)
    return (
      <main className="ac-page su-page">
        <div className="ac-sheet" />
      </main>
    );

  const scene = SCENE_OF[screen];
  const following: Screen | undefined = steps[index + 1];
  return (
    <main
      className="ac-page su-page"
      data-screen={screen}
      data-scene={scene}
      data-tone={isSunny(scene) ? "ink" : undefined}
    >
      <SignupScene
        scene={scene}
        near={[previous, following].flatMap((near) => (near ? [SCENE_OF[near]] : []))}
        draft={draft}
        tradeLabel={(code) => trades.find((trade) => trade.code === code)?.label}
      />
      <div className="ac-sheet">
        {screen === "intro" ? (
          <Intro
            started={ready && started}
            onStart={() => go(started ? firstOpenSignupStep({ ...draft, offer }) : "commune")}
          />
        ) : isDoor(screen) ? (
          <div ref={focusTarget} tabIndex={-1} className="ac-form su-form su-step">
            <div key={screen} className="su-panel">
              {screen === "commune" || !draft.place ? (
                <PlaceStep
                  place={draft.place}
                  offer={offer}
                  onPick={(place) => {
                    update({ place });
                    // Siège introuvable : la commune remplace son adresse, la suite reprend où il en était.
                    go(
                      software && started
                        ? firstOpenSignupStep({ ...draft, place, offer })
                        : (afterPlace(place, offer) ?? steps[0]!),
                    );
                  }}
                />
              ) : screen === "ailleurs" ? (
                <ElsewhereStep
                  place={draft.place}
                  onChange={() => go("commune")}
                  onJobsAnyway={() => go("metiers")}
                />
              ) : (
                <InsideStep
                  place={draft.place}
                  onChange={() => go("commune")}
                  onSoftware={() => go("entreprise")}
                />
              )}
            </div>
          </div>
        ) : (
          <div className="ac-form su-form">
            <div className="su-bar">
              {previous && (
                <button
                  type="button"
                  onClick={() => go(previous)}
                  aria-label={t.back}
                  className="su-back"
                >
                  <ArrowLeft aria-hidden="true" className="size-5" />
                </button>
              )}
              <span>{t.progressLabel}</span>
              <span>{t.progress(index + 1, steps.length)}</span>
            </div>
            <div
              role="progressbar"
              aria-label={t.progressLabel}
              aria-valuemin={1}
              aria-valuemax={steps.length}
              aria-valuenow={index + 1}
              className="su-tape"
              style={{ "--done": String((index + 1) / steps.length) } as CSSProperties}
            >
              <span />
            </div>
            <div
              ref={focusTarget}
              tabIndex={-1}
              className={`su-step ${settling ? "pointer-events-none" : ""}`}
            >
              <div key={screen} className="su-panel" data-back={back ? "" : undefined}>
                {screen === "metiers" && (
                  <TradesStep
                    trades={trades}
                    selected={draft.tradeCodes}
                    onChange={(tradeCodes) => update({ tradeCodes })}
                    onNext={goNext}
                    maxTrades={software ? SOFTWARE_SIGNUP_MAX_TRADES : maxTrades}
                    software={software}
                  />
                )}
                {screen === "taille" && (
                  <SizeStep
                    range={draft.jobRange}
                    onChange={(jobRange) => update({ jobRange })}
                    onNext={goNext}
                  />
                )}
                {screen === "entreprise" && (
                  <CompanyStep
                    draft={draft}
                    update={update}
                    onNext={() => {
                      if (software && !draft.base && !draft.place) go("commune");
                      else goNext();
                    }}
                  />
                )}
                {screen === "zone" && <ZoneStep draft={draft} update={update} onNext={goNext} />}
                {screen === "compte" && (
                  <AccountStep
                    draft={draft}
                    providers={providers}
                    oauth={oauth}
                    entry={entry}
                    onEntry={setEntry}
                    sent={sent}
                    onCodeSent={(signup) => {
                      setSent(signup);
                      go("code");
                    }}
                    onProfileInvalid={() => go(firstOpenSignupStep({ ...draft, offer }))}
                  />
                )}
                {screen === "code" && sent && (
                  <CodeStep
                    email={sent.email}
                    password={sent.password}
                    offer={offer}
                    onChangeEmail={() => go("compte", true)}
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      {screen === "intro" ? (
        <Phases />
      ) : (
        !isDoor(screen) && <WorkCard screen={screen} draft={draft} offer={offer} />
      )}
    </main>
  );
}

/** L'accueil du parcours : la sacoche de l'artisan devant la porte bleue, comme à la connexion. */
function Intro({ started, onStart }: { started: boolean; onStart: () => void }) {
  return (
    <div className="ac-form">
      <div className="flex flex-col gap-3">
        <p className="text-sm font-semibold text-primary-strong">{t.intro.eyebrow}</p>
        <h1 className="ac-title">{t.intro.title}</h1>
        <p className="text-[1.0625rem] leading-relaxed text-label">{t.intro.lead}</p>
      </div>
      <Button size="lg" onClick={onStart} className="rounded-full">
        {started ? t.intro.resume : t.intro.start}
        <ArrowRight aria-hidden="true" className="size-5" />
      </Button>
      <div className="flex flex-col gap-2 text-[0.9375rem]">
        <p>
          {t.intro.haveAccount} <TextLink href="/connexion">{t.intro.signIn}</TextLink>
        </p>
        <p className="text-muted-foreground">
          {t.intro.isParticulier} <TextLink href="/inscription">{t.intro.particulierLink}</TextLink>
        </p>
      </div>
      <p className="flex items-start gap-3 border-t border-border pt-5 text-[0.9375rem] leading-relaxed text-label">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success" />
        {frenchSpacing(t.intro.trust)}
      </p>
    </div>
  );
}

/** Les trois temps de l'inscription, écrits sur la porte ; sous la fiche, sur téléphone. */
function Phases() {
  return (
    <section aria-labelledby="signup-steps" className="ac-words" data-steps="">
      <h2 id="signup-steps">{t.title}</h2>
      <ol>
        {t.intro.phases.map((phase, i) => (
          <li key={phase.title} className="ac-step">
            <span aria-hidden="true">{i + 1}</span>
            <div>
              <b>{phase.title}</b>
              {phase.text}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Grand écran : la fiche de chantier punaisée sur la porte, cochée au crayon à chaque étape. */
function WorkCard({
  screen,
  draft,
  offer,
}: {
  screen: Screen;
  draft: ArtisanSignupDraft;
  offer: SignupOffer | null;
}) {
  return (
    <aside className="su-card">
      <p>{frenchSpacing(offer === "logiciel" ? t.place.card : t.intro.trust)}</p>
      <ol data-view="on">
        {signupSteps(offer).map((step, i) => (
          <li key={step} aria-current={screen === step ? "step" : undefined}>
            <span aria-hidden="true" className="su-box-hand">
              {signupStepDone(step, draft) && <PencilTick n={i} />}
            </span>
            {t.asideSteps[step]}
          </li>
        ))}
      </ol>
    </aside>
  );
}
