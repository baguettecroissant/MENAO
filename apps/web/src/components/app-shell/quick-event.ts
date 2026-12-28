/** Bouton « + » de la barre du bas et « Nouveau » de l'accueil : ouvrent le même menu (F-454). */
export const QUICK_EVENT = "menao:nouveau";

/** `from` : le bouton touché ; sur ordinateur, le menu se pose dessous. */
export const openQuickActions = (from: HTMLElement) =>
  window.dispatchEvent(new CustomEvent(QUICK_EVENT, { detail: from.getBoundingClientRect() }));
