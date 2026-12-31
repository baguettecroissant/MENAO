# ADR 0662 — Un seul prix sur le site public, les trois tarifs dès le compte créé (F-503)

- Date : 31/12/2026
- Statut : accepté (maquette validée le 31/12/2026)

## Contexte

Les prix des trois formules étaient écrits partout sur le site : `/pro`, `/pro/formules`, pages
métiers et outils, questions fréquentes, page des campagnes, assistant du site. Le fondateur et son
associé ne veulent plus les montrer en public. Sans aucun prix, en revanche, un artisan sérieux
s'en va ou appelle pour rien, et il ne doit jamais découvrir le montant à la fin d'un dossier.

## Décision

1. **Site public : un prix d'entrée, « À partir de 150 € HT / mois »** (formule Base, lu en base).
   Deux suites : « Voir les tarifs » (créer son compte) et « Être rappelé ». Les trois formules
   gardent tout leur contenu et leur comparatif, sans montant. Le calculateur porte sur Base.
2. **Rien dans ce que le navigateur reçoit** : `publicPlan` retire les montants côté serveur, ils ne
   sont donc ni à l'écran, ni dans le code de la page. L'assistant du site et `/assistant-pro.txt`
   ne connaissent que le prix d'entrée et disent où lire les autres.
3. **Inscription : une étape « Vos tarifs »**, la première après la création du compte et avant tout
   document (`/pro/onboarding/tarifs`). Le compte suppose un e-mail validé par un code et un
   téléphone obligatoire : qui lit les prix peut être rappelé. Trois prix, au mois ou à l'année, et « Ce que vous payez, et
   quand », deuxième année comprise. Rien ne s'y paie. « Choisir plus tard » et « En parler avec un
   conseiller » restent possibles.
4. **Le choix suit** : la formule est gardée par `artisan_choose_plan()` (déjà en base, aucune
   migration) ; le rythme par `menao_rythme`, cookie de session limité à l'inscription et déclaré
   dans la politique cookies. L'étape « formule » les reprend cochés et reste celle qui engage.
5. L'étape n'existe pas quand les paiements sont fermés, ni pour un artisan déjà abonné ou validé.
   Elle est comptée faite dès qu'une formule est choisie, ou que l'étape « formule » ou la charte est faite :
   les dossiers en cours ne reculent pas.

## Limites

- Un concurrent peut créer un compte et lire les prix ; la table `plans` reste lisible par l'API
  publique. Le but est de ne plus les afficher, pas de les tenir secrets.
- Les supports des conseillers (espace commercial, démonstration) gardent leurs prix.
- Application native : aucun prix ni achat (règle 10) ; l'étape renvoie vers l'espace.
- `TODO(legal)` : information précontractuelle des professionnels, à confirmer avec l'avocate.

## Contrôles

- `packages/core` : ordre des étapes, reprise des dossiers en cours, durée.
- `e2e/site.spec.ts` : aucune page publique ne contient le prix de Premium ou d'Ultimate.
- `e2e/artisan.spec.ts` et `inscription-demonstration.spec.ts` : choix, choix remis à plus tard, reprise.
- `functions/pro-assistant/eval` : 9 cas de prix, dont une question qui tend le montant.
