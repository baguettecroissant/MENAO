/**
 * Image affichée avant l'animation, avec son cadrage en pixels de cette image : focale `f` et
 * hauteur de l'horizon `cy`. La scène part exactement de là, puis glisse vers sa place (F-348).
 */
export type Poster = { src: string; w: number; h: number; f: number; cy: number };
export type Posters = { phone: Poster; tablet: Poster; wide: Poster };

/** Téléphone, puis tablette debout ; l'image large partout ailleurs. */
export const POSTER_MEDIA = {
  phone: "(max-aspect-ratio: 3/5), (max-aspect-ratio: 43/50) and (max-width: 36rem)",
  tablet: "(max-aspect-ratio: 43/50)",
};

export function posterShown({ phone, tablet, wide }: Posters): Poster {
  if (matchMedia(POSTER_MEDIA.phone).matches) return phone;
  return matchMedia(POSTER_MEDIA.tablet).matches ? tablet : wide;
}
