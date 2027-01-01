"use client";

import { skyMoment, type SkyMoment } from "@menao/core";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import scooter from "./assets/scooter.webp";
import { FACADES, STREETS } from "./facades";
import "./street.css";

/** Un atelier : sa façade, et son rideau, de 0 (baissé) à 1 (levé). */
export type StreetShop = { facade: number; lift: number };

/** Un garage de la journée ou d'une tournée : son nom sur l'enseigne, son heure, sa suite. */
export type DayShop = StreetShop & {
  id: string;
  name: string;
  hour?: string;
  /** Suite déjà notée, en pastille sur le rideau. */
  note?: string | null;
};

/** Ateliers toujours visibles d'un bout à l'autre, même pour un petit objectif. */
const WIDE = 5;
const SLIM = 7;
/** Au-delà, les premiers rideaux sont déjà levés à l'arrivée. */
const LIFTED_AT_ONCE = 6;

const image = (file: { src: string }) => `url(${file.src})`;

function streetStyle(moment: SkyMoment, count: number, at: number) {
  const { closed, closedSmall, open, openSmall } = STREETS[moment];
  return {
    "--closed": image(closed),
    "--closed-s": image(closedSmall),
    "--open": image(open),
    "--open-s": image(openSmall),
    "--count": String(count),
    "--at": String(at),
  } as CSSProperties;
}

/** Rideau d'un atelier et ce qu'il y a derrière : posés au pixel près sur la photo de la rue. */
function Shop({
  shop,
  index,
  order = null,
  sign,
}: {
  shop: StreetShop;
  index: number;
  /** Rang d'ouverture à l'arrivée ; null : déjà ouvert, ou ouvert par un geste. */
  order?: number | null;
  /** Nom sur l'enseigne ; sans lui, le logo MENAO. */
  sign?: ReactNode;
}) {
  return (
    <span
      className="st-shop"
      data-lit={shop.lift > 0 ? "" : undefined}
      data-new={order === null ? undefined : ""}
      style={
        {
          "--i": String(index),
          "--k": String(shop.facade),
          "--lift": String(shop.lift),
          "--o": String(order ?? 0),
        } as CSSProperties
      }
    >
      <span className="st-lit" />
      <span className="st-gap">
        <span className="st-shutter" />
      </span>
      <span className="st-sign">{sign ?? <Logo tone="white" className="st-logo" />}</span>
    </span>
  );
}

function Scooter() {
  return (
    <span className="st-scooter">
      {/* eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4) */}
      <img src={scooter.src} alt="" />
    </span>
  );
}

// Rideaux déjà levés sous les yeux du conseiller : en revenant sur l'accueil, seuls les nouveaux
// ateliers s'ouvrent.
let shownBefore = 0;

/**
 * La rue des ateliers (F-356, ADR 0538) : un atelier par artisan validé, rideau levé, vitrine
 * allumée ; le scooter attend devant le prochain. Décor à l'heure de Nice : le texte dit les chiffres.
 */
export function GoalStreet({
  done,
  target,
  moment,
  slim = false,
}: {
  done: number;
  target: number | null;
  moment: SkyMoment;
  /** Rue basse de l'accueil (F-514) : sept garages au téléphone, treize à l'ordinateur. */
  slim?: boolean;
}) {
  const [before] = useState(() => Math.min(shownBefore, done));
  useEffect(() => {
    shownBefore = done;
  }, [done]);
  const count = Math.max(
    slim ? SLIM : WIDE,
    target ?? 0,
    done + (target !== null && done >= target ? 0 : 1),
  );
  const first = Math.max(before, done - LIFTED_AT_ONCE);
  const reached = target !== null && target > 0 && done >= target;
  return (
    <span
      aria-hidden="true"
      className="st"
      data-moment={moment}
      data-slim={slim ? "" : undefined}
      data-calm={before > 0 && before === done ? "" : undefined}
      style={streetStyle(moment, count, Math.min(done, count - 1))}
    >
      <span className="st-view">
        <span className="st-lane">
          {Array.from({ length: done }, (_, index) => (
            <Shop
              key={index}
              index={index}
              shop={{ facade: index % FACADES, lift: 1 }}
              order={index >= first ? index - first : null}
            />
          ))}
          <Scooter />
        </span>
        {reached && <Pennants />}
      </span>
    </span>
  );
}

/** La rue, et la chaussée dessous, où s'écrit la légende. `now` : heure donnée par le serveur. */
export function StreetCard({
  done,
  target,
  now,
  label,
  children,
}: {
  done: number;
  target: number | null;
  now: string;
  /** Ce que montre la rue, quand le texte ne le dit pas déjà. */
  label?: string;
  children: ReactNode;
}) {
  const moment = skyMoment(new Date(now));
  return (
    <span className="st-card" data-moment={moment}>
      <span role={label ? "img" : undefined} aria-label={label} className="block">
        <GoalStreet done={done} target={target} moment={moment} />
      </span>
      {children}
    </span>
  );
}

/** Objectif atteint : la guirlande de la rue en fête. */
function Pennants() {
  return (
    <svg className="st-pennants" viewBox="0 0 1000 90" preserveAspectRatio="none">
      <path d="M-10 8C240 70 760 70 1010 8" />
      {PENNANTS.map(([x, y], i) => (
        <path key={x} data-c={i % 3} d={`M${x - 15} ${y}L${x + 15} ${y}L${x} ${y + 34}Z`} />
      ))}
    </svg>
  );
}
/** Points de la corde (courbe ci-dessus), arrondis : mêmes valeurs au serveur et au navigateur. */
const PENNANTS = Array.from({ length: 21 }, (_, i) => {
  const x = 25 + i * 47.5;
  const u = (x - 500) / 510;
  return [Math.round(x), Math.round(54.5 - 46.5 * u * u)] as const;
});

/** Voisins gardés de chaque côté de l'atelier d'un artisan. */
const NEIGHBOURS = 5;

/**
 * L'atelier d'un artisan précis, dans sa rue : son nom peint sur l'enseigne, son rideau levé à
 * mesure que son inscription avance. Le scooter y va quand le métier change.
 */
export function ShopFront({
  name,
  typing = false,
  facade,
  lift,
  moment,
}: {
  name: string;
  /** Nom encore en train d'être tapé : il suit la frappe, sans être repeint à chaque lettre. */
  typing?: boolean;
  facade: number;
  lift: number;
  moment: SkyMoment;
}) {
  // La rue commence cinq façades plus tôt : il y a toujours des voisins de chaque côté.
  const at = facade + NEIGHBOURS;
  return (
    <span
      aria-hidden="true"
      className="st st-one"
      data-moment={moment}
      style={
        {
          ...streetStyle(moment, FACADES + 2 * NEIGHBOURS, at),
          "--from": String(FACADES - NEIGHBOURS),
        } as CSSProperties
      }
    >
      <span className="st-view">
        <span className="st-lane">
          <Shop
            key={facade}
            index={at}
            shop={{ facade, lift }}
            sign={
              <span
                key={typing ? "frappe" : name}
                className="st-name"
                data-paint={typing || !name ? undefined : ""}
                data-text={name}
                style={{ "--c": String(Math.max(9, name.length)) } as CSSProperties}
              />
            }
          />
          <Scooter />
        </span>
      </span>
    </span>
  );
}

const NamePlate = ({ name }: { name: string }) => (
  <span
    className="st-name"
    data-text={name}
    style={{ "--c": String(Math.max(9, name.length)) } as CSSProperties}
  />
);

/**
 * La rue d'une journée (F-514) : un garage par visite, dans l'ordre des heures ; le scooter attend
 * devant la prochaine. On la fait glisser du doigt, et on touche un garage pour l'ouvrir.
 */
export function DayStreet({
  shops,
  at,
  moment,
  label,
  onPick,
}: {
  shops: DayShop[];
  /** Rang du garage devant lequel attend le scooter. */
  at: number;
  moment: SkyMoment;
  label: (shop: DayShop) => string;
  onPick: (id: string) => void;
}) {
  return (
    <div className="day">
      <div className="st" data-moment={moment} style={streetStyle(moment, shops.length, at)}>
        <div className="st-view">
          <div className="st-lane">
            {shops.map((shop, index) => (
              <button
                key={shop.id}
                type="button"
                className="st-shop"
                data-lit={shop.lift > 0 ? "" : undefined}
                aria-label={label(shop)}
                onClick={() => onPick(shop.id)}
                style={
                  {
                    "--i": String(index),
                    "--k": String(shop.facade),
                    "--lift": String(shop.lift),
                  } as CSSProperties
                }
              >
                <span className="st-base" />
                <span className="st-lit" />
                <span className="st-gap">
                  <span className="st-shutter" />
                </span>
                <span className="st-sign">
                  <NamePlate name={shop.name} />
                </span>
                {shop.hour && <span className="hr">{shop.hour}</span>}
                {shop.note && <span className="ok">{shop.note}</span>}
              </button>
            ))}
            <Scooter />
          </div>
        </div>
      </div>
    </div>
  );
}

/** En tournée (F-514) : un garage à la fois au milieu de l'écran, le scooter roule au suivant. */
export function RideStreet({
  shops,
  at,
  moment,
}: {
  shops: DayShop[];
  at: number;
  moment: SkyMoment;
}) {
  const first = shops[0]?.facade ?? 0;
  const last = shops.at(-1)?.facade ?? 0;
  // Des voisins de chaque côté : la rue ne s'arrête jamais au bord de l'écran.
  const all: (StreetShop & { name?: string })[] = [
    ...Array.from({ length: FACADES }, (_, i) => ({ facade: (first + i) % FACADES, lift: 0 })),
    ...shops,
    ...Array.from({ length: FACADES }, (_, i) => ({ facade: (last + 1 + i) % FACADES, lift: 0 })),
  ];
  return (
    <span
      aria-hidden="true"
      className="st one"
      data-moment={moment}
      style={streetStyle(moment, all.length, at + FACADES)}
    >
      <span className="st-view">
        <span className="st-lane">
          {all.map((shop, index) => (
            <span
              key={index}
              className="st-shop"
              data-lit={shop.lift > 0 ? "" : undefined}
              style={
                {
                  "--i": String(index),
                  "--k": String(shop.facade),
                  "--lift": String(shop.lift),
                } as CSSProperties
              }
            >
              <span className="st-base" />
              <span className="st-lit" />
              <span className="st-gap">
                <span className="st-shutter" />
              </span>
              <span className="st-sign">{shop.name && <NamePlate name={shop.name} />}</span>
            </span>
          ))}
          <Scooter />
        </span>
      </span>
    </span>
  );
}

/** Petite rue d'un conseiller, chez son responsable : un garage par artisan validé. */
export function MiniStreet({
  done,
  target,
  moment,
  label,
}: {
  done: number;
  target: number;
  moment: SkyMoment;
  label: string;
}) {
  const count = Math.max(7, target, done);
  return (
    <span className="gar" role="img" aria-label={label}>
      <span className="st" data-moment={moment} style={streetStyle(moment, count, 0)}>
        <span className="st-view">
          <span className="st-lane">
            {Array.from({ length: done }, (_, index) => (
              <Shop key={index} index={index} shop={{ facade: index % FACADES, lift: 1 }} />
            ))}
          </span>
        </span>
      </span>
    </span>
  );
}
