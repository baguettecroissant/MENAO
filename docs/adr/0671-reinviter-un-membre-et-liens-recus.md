# ADR 0671 — Liens reçus par e-mail et membres de l'équipe invités à nouveau (F-512)

Date : 1er janvier 2027. Statut : accepté.

## Contexte

Deux défauts sont apparus en invitant l'équipe dans l'administration.

- Une personne invitée a ouvert son lien dans un navigateur déjà connecté à un autre compte MENAO. Elle
  est restée sur l'ancien compte, et son nouveau mot de passe a été refusé.
- Une personne retirée de l'équipe ne pouvait plus être invitée : son adresse était « déjà prise ».

## Décision

1. **Le lien reçu ouvre toujours le compte du lien.** Le proxy rafraîchit la session à chaque page. Chez
   Cloudflare, OpenNext pose par défaut les cookies du proxy après ceux de la page : la session
   rafraîchie de l'ancien compte écrasait celle du lien. Next.js seul fait l'inverse, d'où un défaut
   invisible en local et en CI. Deux corrections :
   - le proxy ne touche plus à `/auth/confirm`, qui ouvre elle-même la session ;
   - `headersAndCookiesPriority` (`open-next.config.ts`) fait gagner la page pour les actions et les
     routes `/auth/`. La même cause laissait une session dans le navigateur après « Se déconnecter »,
     quand la dernière visite datait de plus d'une heure.

   La page du mot de passe dit pour quel compte il est choisi, et un refus dû à une ancienne session
   explique quoi faire.
2. **Une personne retirée peut être invitée de nouveau.** `staff_invite_state` (rôle service seulement)
   dit si l'adresse est libre, en attente, retirée ou prise par un autre compte. Retirée ou en attente :
   la fonction `staff-invite` lève le blocage, pose le rôle choisi et renvoie un lien. Si une étape
   échoue, le compte revient à son état d'avant.
3. **« Renvoyer l'invitation »** sur la ligne d'un membre qui ne s'est jamais connecté.
4. **Une adresse déjà utilisée** par un particulier, un artisan ou un membre actif reste refusée.
5. Chaque invitation, première ou renvoyée, est au journal.

## Conséquences

- La migration et la fonction `staff-invite` passent en production avant le site, qui s'appuie dessus.
- `secure_password_change` (ADR 0039) ne change pas : il n'était pas la cause.
