/** Adresse de l'itinéraire vers un lieu (Google Maps, qui ouvre l'application sur téléphone). */
export const routeHref = (where: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(where)}`;
