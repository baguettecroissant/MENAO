import { InView } from "../../pro-landing/in-view";
import bulle from "./assets/chantier-bulle.webp";
import niveau from "./assets/chantier-reseau.webp";
import traits from "./assets/chantier-traits.webp";
import "./level-photo.css";

/** Niveau à bulle : le niveau se redresse, la bulle vient se caler entre ses deux traits. */
export function LevelPhoto() {
  return (
    <InView amount={0.55} className="wn-frame relative isolate overflow-hidden rounded-[2rem]">
      <div className="wn-level absolute inset-0">
        {[
          { image: niveau, place: "wn-photo" },
          { image: bulle, place: "wn-bubble" },
          { image: traits, place: "wn-marks" },
        ].map(({ image, place }) => (
          // eslint-disable-next-line @next/next/no-img-element -- photo déjà compressée (règle 13)
          <img
            key={place}
            src={image.src}
            alt=""
            loading="lazy"
            decoding="async"
            className={`absolute h-auto max-w-none ${place}`}
          />
        ))}
      </div>
    </InView>
  );
}
