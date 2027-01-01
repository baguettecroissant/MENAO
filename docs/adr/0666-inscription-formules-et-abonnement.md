# ADR 0666 — Inscription : « Les formules », puis « Votre abonnement » (F-507)

- Date : 01/01/2027
- Statut : accepté (maquette validée le 01/01/2027)

## Contexte

Depuis F-503 (ADR 0662), l'inscription montre les trois prix avant tout document. Deux lignes de la
liste se ressemblaient alors : « Vos tarifs » en deuxième, « Votre formule et votre paiement » plus
bas, qui reposait la même question. Et l'écran des prix ne disait presque rien de ce que chaque
formule comprend : un artisan qui découvre MENAO choisissait sur un nom et un montant.

## Décision

1. **« Les formules »** (`/pro/onboarding/tarifs`) : sous les trois cartes, « Tout ce que comprend
   Premium », par rubrique, avec une phrase simple par fonction. D'abord ce que la formule ajoute à
   la précédente, puis, replié, ce qu'elle en reprend. Le contenu vient de `plan_features`, comme le
   comparatif du site : `planGains()` dans `packages/core`. Les phrases pour débutant sont dans les
   textes de l'interface ; sans phrase, celle de la base.
2. **« Votre abonnement »** (`/pro/onboarding/formule`) : la formule et le rythme déjà choisis sont
   résumés en une ligne, avec « Changer de formule » et le même détail. L'écran passe au règlement et
   au contrat. Sans choix fait (« Choisir plus tard »), les trois formules s'y choisissent comme avant.
3. **Un seul compte d'étapes** : `guideProgress()`. L'entreprise, faite à l'inscription, a sa ligne
   dans la liste : elle compte partout comme une étape faite (« 3 étapes faites sur 8 », « Étape 6 sur
   8 »), sur l'écran de l'artisan, dans l'en-tête et dans « À appeler » de l'équipe.
4. L'ordre des étapes, les adresses, le contrat et le paiement ne changent pas. Ni migration ni
   fonction. « Mon entreprise » garde sa page « Ma formule ».

## Limites

- Le détail dit ce que dit `plan_features` : une fonction annoncée avant d'être en service s'y corrige
  en base, pas dans l'écran.
- Si la base ne répond pas, « Votre abonnement » s'affiche sans le détail : il n'empêche pas de signer.
- Application native : ni prix ni abonnement (règle 10), ces deux étapes n'y sont pas.
