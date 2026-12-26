import { useEffect, type RefObject } from "react";

/**
 * Envoi refusé : aller droit au premier champ en erreur. Sur téléphone il est souvent plus haut que
 * le bouton, et l'écran semble alors ne pas répondre. `refused` : les erreurs du dernier envoi (un
 * nouvel objet à chaque envoi), rien sinon.
 */
export function useFirstError(form: RefObject<HTMLFormElement | null>, refused: unknown) {
  useEffect(() => {
    if (!refused) return;
    const field = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center" });
  }, [form, refused]);
}
