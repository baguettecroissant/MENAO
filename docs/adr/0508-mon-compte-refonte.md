# 0508 — Mon compte refait, appareils connectés (F-322)

Date : 19/12/2026 · Statut : accepté (maquette lot 124 validée)

## Contexte

« Mon compte » sur le site était le dernier écran à l'ancienne : formulaires toujours ouverts, colonne
d'ancres, carte « Communications » qui ne faisait que renvoyer vers Notifications, sécurité réduite à
« déconnecter tous mes appareils ». L'appli l'appelait « Identité et connexion » côté artisan et
gardait un interrupteur des actualités en double de Notifications.

## Décision

- Même nom partout : « Mon compte ». Même organisation sur le site et dans l'appli : en-tête
  d'identité, puis trois blocs **Identité**, **Connexion et sécurité**, **Données et confidentialité**.
- Site : chaque réglage est une ligne ; « Modifier » ouvre un tiroir latéral (composant `Drawer`).
  « Me déconnecter » et « Supprimer mon compte » tout en bas, à part.
- Photo : celle de la fiche pour l'artisan (lien « Ma fiche »), modifiable ici pour le particulier.
- Plus aucun réglage d'e-mail dans Mon compte pour le particulier et l'artisan : un lien vers
  Notifications (ADR 0446). L'interrupteur des actualités de l'appli disparaît (déjà dans
  Notifications).
- **Appareils connectés** : `public.my_sessions()` lit `auth.sessions` du compte (user agent et
  dernière activité ; ni IP ni lieu), `public.revoke_my_session()` ferme une autre session ;
  « Déconnecter tous les autres » = `signOut({ scope: "others" })`. Le nom lisible de l'appareil
  vient de `deviceLabel()` (`packages/core`). La session courante se ferme par « Me déconnecter ».
- La validation en deux étapes pour les artisans et les particuliers n'est **pas** dans ce lot : elle
  demande un défi à la connexion sur le site et dans l'appli, et reste à valider avec l'associé.

## Conséquences

- Une session fermée perd ses jetons de renouvellement ; l'accès en cours expire au plus tard une
  heure après (durée du jeton).
- Tests : pgTAP 254, `device-label.test.ts`, Playwright `compte.spec.ts` réécrit sur les tiroirs.
