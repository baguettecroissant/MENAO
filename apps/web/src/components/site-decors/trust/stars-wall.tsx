import etoiles from "../assets/etoiles.avif";
import vide from "../assets/etoiles-vide.avif";
import "./stars-wall.css";

/** Cinq carreaux étoilés posés un à un au défilement (F-03), en CSS seul. */
export function StarsWall() {
  return (
    <div aria-hidden="true" className="sw-frame">
      {[vide, etoiles].map((photo, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13)
        <img
          key={photo.src}
          src={photo.src}
          alt=""
          loading="lazy"
          decoding="async"
          className={i ? "sw-photo sw-laid" : "sw-photo"}
        />
      ))}
    </div>
  );
}
