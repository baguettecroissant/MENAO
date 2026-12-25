/**
 * Image affichée avant l'animation, avec son cadrage en pixels de cette image : focale `f` et
 * hauteur de l'horizon `cy`. La scène part exactement de là, puis glisse vers sa place (F-348).
 */
export type Poster = { src: string; w: number; h: number; f: number; cy: number };
/** Une vue par forme d'écran : téléphone, tablette debout, écran couché. */
type Shapes<T> = { phone: T; tablet: T; wide: T };
export type Posters = Shapes<Poster>;
/** Vue fixe d'un temps du récit. */
export type Still = Shapes<string>;

/** Téléphone, puis tablette debout ; l'image large partout ailleurs. */
export const POSTER_MEDIA = {
  phone: "(max-aspect-ratio: 3/5), (max-aspect-ratio: 43/50) and (max-width: 36rem)",
  tablet: "(max-aspect-ratio: 43/50)",
};

/** La vue qui convient à cet écran. */
export function shapeShown<T>({ phone, tablet, wide }: Shapes<T>): T {
  if (matchMedia(POSTER_MEDIA.phone).matches) return phone;
  return matchMedia(POSTER_MEDIA.tablet).matches ? tablet : wide;
}

/** Écran étroit (téléphone, tablette debout) : la composition resserrée. */
export const isTall = (w: number, h: number) => w / h < 0.86;
