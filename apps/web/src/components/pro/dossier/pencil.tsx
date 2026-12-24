/** Coche tracée au crayon, qui déborde de sa case. */
export function PencilCheck() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 22" className="ob-check">
      <path pathLength={1} d="M3 12.4c2 1.8 3.7 3.8 5.1 6.1C11.3 11.8 15.5 6.6 21 3.2" />
    </svg>
  );
}

/** Cadre tracé au crayon autour de ce qu'il faut faire maintenant ; caché hors du dossier. */
export function PencilFrame() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="ob-frame hidden"
    >
      <path d="M2.2 7C24 3.4 72 2.6 98.2 5.4C99.4 34 99 68 97.8 95C70 97.6 28 97.4 2 94.6C.9 66 1 34 3 4.6" />
    </svg>
  );
}
