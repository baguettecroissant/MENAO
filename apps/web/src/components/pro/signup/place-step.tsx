"use client";

import {
  SOFTWARE_PATH,
  aLieu,
  jobsOpenIn,
  type ArtisanSignupBase,
  type SignupOffer,
} from "@menao/core";
import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Autocomplete } from "@/components/autocomplete";
import { Alert, Button, Field } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { searchCommunes, type CommuneSuggestion } from "@/lib/geo/geoplateforme";
import { reachServer } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";
import { subscribeAreaAlert } from "@/lib/site/area-alert-actions";
import { LinkButton, StepTitle } from "./signup-ui";

const t = fr.pro.signUp.place;

/** « Où travaillez-vous ? » (F-515) : la commune choisie ouvre la suite, sans autre bouton. */
export function PlaceStep({
  place,
  offer,
  onPick,
}: {
  place: ArtisanSignupBase | null;
  offer: SignupOffer | null;
  onPick: (place: ArtisanSignupBase) => void;
}) {
  return (
    <>
      <StepTitle title={t.title} lead={offer === "logiciel" ? undefined : t.lead} />
      <Autocomplete<CommuneSuggestion>
        label={t.label}
        search={searchCommunes}
        getKey={(c) => c.code}
        getLabel={(c) => (c.postcode ? `${c.nom} (${c.postcode})` : c.nom)}
        onSelect={(c) => onPick({ label: c.nom, citycode: c.code, lon: c.lon, lat: c.lat })}
        minChars={2}
        searchIcon
      />
      {/* Commune déjà répondue : on repart sans la retaper. */}
      {place && (
        <Button size="lg" onClick={() => onPick(place)} className="rounded-full">
          {t.keep(aLieu(place.label))}
          <ArrowRight aria-hidden="true" className="size-5" />
        </Button>
      )}
    </>
  );
}

/** Hors des départements ouverts : le dire, prévenir, et montrer le logiciel. */
export function ElsewhereStep({
  place,
  onChange,
  onJobsAnyway,
}: {
  place: ArtisanSignupBase;
  onChange: () => void;
  onJobsAnyway: () => void;
}) {
  const router = useRouter();
  const at = aLieu(place.label);
  return (
    <>
      <LinkButton onClick={onChange}>{t.change}</LinkButton>
      <StepTitle title={t.elsewhere.title(at)} />
      <div className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5 shadow-card">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg">{t.elsewhere.softwareTitle}</h2>
          <p className="text-[0.9375rem] leading-relaxed text-label">{t.elsewhere.softwareText}</p>
        </div>
        <Button
          size="lg"
          className="rounded-full"
          // Un code de parrain ou de conseiller dans l'adresse suit jusqu'au logiciel.
          onClick={() => router.push((SOFTWARE_PATH + window.location.search) as AnyRoute)}
        >
          {t.elsewhere.discover}
          <ArrowRight aria-hidden="true" className="size-5" />
        </Button>
      </div>
      <AreaAlert place={place} at={at} />
      <LinkButton onClick={onJobsAnyway}>{t.elsewhere.alsoHere}</LinkButton>
    </>
  );
}

function AreaAlert({ place, at }: { place: ArtisanSignupBase; at: string }) {
  const [state, setState] = useState<{ done?: boolean; error?: string }>({});
  const [pending, start] = useTransition();
  if (state.done) return <Alert tone="success">{t.alert.done(at)}</Alert>;
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const email = String(new FormData(e.currentTarget).get("email") ?? "");
    start(async () => {
      setState(
        await reachServer(
          subscribeAreaAlert({ email, citycode: place.citycode, commune: place.label }),
        ),
      );
    });
  }
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <Field
        label={t.alert.label(at)}
        name="email"
        type="email"
        autoComplete="email"
        required
        hint={t.alert.hint}
        errors={state.error ? [state.error] : undefined}
      />
      <Button type="submit" variant="outline" disabled={pending} className="rounded-full">
        {t.alert.submit}
      </Button>
    </form>
  );
}

/** Logiciel demandé depuis un département ouvert : les chantiers d'abord, le logiciel s'il insiste. */
export function InsideStep({
  place,
  onChange,
  onSoftware,
}: {
  place: ArtisanSignupBase;
  onChange: () => void;
  onSoftware: () => void;
}) {
  const router = useRouter();
  return (
    <>
      <LinkButton onClick={onChange}>{t.change}</LinkButton>
      <StepTitle title={t.inside.title(aLieu(place.label))} lead={t.inside.lead} />
      <Button
        size="lg"
        className="rounded-full"
        onClick={() => router.push(`/pro/inscription${window.location.search}` as AnyRoute)}
      >
        {t.inside.jobs}
        <ArrowRight aria-hidden="true" className="size-5" />
      </Button>
      <LinkButton onClick={onSoftware} className="self-center">
        {t.inside.software}
      </LinkButton>
    </>
  );
}

/** Écran qui suit la commune, selon l'offre et le département. */
export function afterPlace(
  place: ArtisanSignupBase,
  offer: SignupOffer | null,
): "ailleurs" | "dedans" | null {
  const open = jobsOpenIn(place.citycode);
  if (offer === "logiciel") return open ? "dedans" : null;
  return open ? null : "ailleurs";
}
