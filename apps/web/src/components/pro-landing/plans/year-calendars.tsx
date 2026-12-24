import type { CSSProperties } from "react";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import { InView } from "../in-view";
import ephemeride from "./assets/ephemeride.webp";
import "./plans.css";
import "./year-calendars.css";

const t = fr.pro.landing.engagement;
/** Feuilles qui se détachent avant de laisser voir le numéro. */
const LEAVES = [0, 1, 2];

/**
 * L'abonnement d'un an en quatre temps (ADR 0383, F-348) : quatre éphémérides au mur, dont les
 * feuilles tombent à l'arrivée à l'écran, puis deux notes punaisées dessous.
 */
export function YearCalendars() {
  return (
    <section aria-labelledby="abonnement-titre" className="yc-year">
      <h2 id="abonnement-titre" className="fo-title">
        {t.title}
      </h2>
      <ol className="yc-list">
        {t.steps.map((step, i) => (
          <li key={step.title}>
            <InView amount={0.5} className="yc-item" style={{ "--i": i } as CSSProperties}>
              <span
                aria-hidden="true"
                className="yc-block"
                style={{ "--page": `url(${ephemeride.src})` } as CSSProperties}
              >
                <b>{i + 1}</b>
                {LEAVES.map((n) => (
                  <span key={n} className="yc-leaf" style={{ "--n": n } as CSSProperties} />
                ))}
              </span>
              <div>
                <p className="yc-name">{step.title}</p>
                <p className="yc-text">{frenchSpacing(step.text)}</p>
              </div>
            </InView>
          </li>
        ))}
      </ol>
      <div className="yc-notes">
        {[t.stop, t.year].map((note) => (
          <div key={note.title} className="yc-note">
            <p className="yc-name">{note.title}</p>
            <p className="yc-text">{frenchSpacing(note.text)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
