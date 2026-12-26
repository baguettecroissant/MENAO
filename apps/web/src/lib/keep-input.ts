import { startTransition, type FormEvent } from "react";

/**
 * `onSubmit` d'un formulaire à `useActionState` dont les champs ne sont pas tenus par l'état : après
 * un `action`, React vide tous les champs, même quand l'envoi est refusé. Lancée à la main, l'action
 * laisse la saisie en place ; on ne corrige que le champ en erreur.
 */
export function keepInput(action: (data: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    // Envoi déjà arrêté (inscription de démonstration) : l'action ne part pas non plus.
    if (event.defaultPrevented) return;
    event.preventDefault();
    const { submitter } = event.nativeEvent as SubmitEvent;
    const data = new FormData(event.currentTarget, submitter);
    startTransition(() => action(data));
  };
}
