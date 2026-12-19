# 0512 — Demande de travaux par téléphone : réponse immédiate (F-329)

Date : 19/12/2026

## Contexte

Lors d'un appel d'essai (19/12/2026), l'outil `preparer_demande_travaux` a mis près d'une minute à
aboutir. Manon a annoncé « quelques secondes », le particulier a raccroché au bout de vingt
secondes ; le projet a été noté après la fin de l'appel, sans que la personne le sache. On ne
savait pas non plus quelle étape était lente : l'analyse du besoin, elle, n'avait pris que deux
secondes.

## Décision

- `prepareWorkRequest` ne garde avant la réponse que les contrôles rapides : description et
  commune, numéro, adresse e-mail, prénom, une seule demande par appel d'outil, limites d'envoi.
- Manon répond tout de suite (`workRequestQueuedResult` dans `packages/core`) : avant
  l'ouverture des demandes, « projet noté, e-mail le jour de l'ouverture » ; après, « e-mail dans
  quelques minutes ». Aucun artisan ni nombre d'artisans annoncé.
- La suite (session anonyme, `analyze-need`, critères, note pour l'ouverture ou jeton + e-mail)
  continue après la réponse (`afterResponse`, `EdgeRuntime.waitUntil`).
- Chaque étape est chronométrée et journalisée en une ligne (« demande envoyée en … ms (session …,
  analyse …) »), sans donnée personnelle.

## Conséquences

- Un raccrochage pendant la préparation ne fait plus rien perdre.
- Manon ne peut plus dire pendant l'appel que la commune ou le métier n'a pas été reconnu, ni
  combien d'artisans sont disponibles : l'e-mail et la page du lien le disent.
- Un échec après la réponse (analyse, limite de trois demandes par numéro) n'est plus annoncé
  au téléphone ; il reste visible dans les journaux de la fonction.
