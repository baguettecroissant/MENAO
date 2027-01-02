"use client";

import { SOFTWARE_SIGNUP_PATH, softwareMonthlyCents } from "@menao/core";
import phone from "@/components/objects/assets/combine-claire.webp";
import clipboard from "@/components/objects/assets/planchette.webp";
import { SOFTWARE_PAGE } from "@/content/logiciel";
import { formatEuros } from "@/lib/format";
import { useCounted } from "./motion";
import { SoftwareLink } from "./software-link";
import { useWishedOptions, wishOption } from "./wished-options";

/* eslint-disable @next/next/no-img-element -- images précompressées (spec §4.4) */

const t = SOFTWARE_PAGE.price;
const OBJECTS = { manon: phone, etudes: clipboard };

/** La plaque du prix et ses deux options : le mois se recompose à chaque choix. */
export function Price() {
  const wished = useWishedOptions();
  const options = t.options.map((o) => ({ ...o, chosen: wished.includes(o.code) }));
  const month = softwareMonthlyCents({
    priceCents: t.cents,
    options: options.map(({ chosen, cents }) => ({ chosen, priceCents: cents })),
  });
  const shown = useCounted(month);
  return (
    <>
      <div className="email">
        <p className="prix">
          <b>{formatEuros(shown)}</b>
          <span>{t.unit}</span>
        </p>
        <p>{t.terms}</p>
      </div>
      <div className="leviers">
        {options.map((option) => (
          <label key={option.code}>
            <img src={OBJECTS[option.code].src} alt="" loading="lazy" />
            <span>
              <b>{option.name}</b>
              {option.detail}
            </span>
            <em>+ {formatEuros(option.cents)}</em>
            <input
              type="checkbox"
              checked={option.chosen}
              onChange={(event) => wishOption(option.code, event.target.checked)}
            />
            <i aria-hidden="true" />
          </label>
        ))}
      </div>
      <SoftwareLink href={SOFTWARE_SIGNUP_PATH} className="btn btn-n">
        {SOFTWARE_PAGE.try}
      </SoftwareLink>
    </>
  );
}
