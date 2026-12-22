# 0519 — Prélèvement bancaire dès l'inscription, dans MENAO (F-336)

Date : 22/12/2026

## Contexte

L'artisan enregistrait une carte sur la page de Stripe, hors de MENAO. Une carte expire et coûte plus
cher en frais qu'un prélèvement SEPA. La page de Stripe affichait aussi « 365 jours gratuits » (fin
d'essai provisoire, ADR 0383), ce qui contredit l'offre de 2 mois.

## Décision (maquette du lot 125, validée le 22/12/2026)

- **Encadré « 2 mois gratuits. 0 € prélevé. »** au choix de la formule et au-dessus du formulaire de
  Stripe ; le même rappel est écrit dans le formulaire (`checkoutNotice`).
- **Prélèvement déjà choisi**, carte en dessous. Au-dessus de 10 000 € TTC en une fois (maximum d'un
  prélèvement chez Stripe : Ultimate payé d'avance), la carte seulement.
- **Formulaire de Stripe dans la page** : session Checkout `mode: "setup"`, `ui_mode:
  "embedded_page"`. Elle n'enregistre que le moyen de paiement ; MENAO ne voit ni IBAN ni carte.
- **Abonnement créé par `stripe-webhook`** (`_shared/subscription-setup.ts`) quand la session est
  terminée, avec l'essai provisoire d'un an. Rejouable : un abonnement déjà ouvert est repris, et la
  clé d'idempotence est liée à la session. Un échec renvoie une erreur, donc Stripe réessaie.
- **Page dédiée** `…/formule/reglement`, chargée en entier : elle seule reçoit les en-têtes qui
  autorisent Stripe (même principe que l'ADR 0215). Stripe.js est chargé depuis Stripe, sans nouvelle
  dépendance.
- **« J'ai un code »** : code promotionnel vérifié avant la saisie, appliqué à l'abonnement.
- **Dates** : la gratuité ne commence jamais avant l'ouverture aux particuliers
  (`subscription_trial_start_candidates`), et dure 2 mois de date à date au lieu de 60 jours (CGV,
  article 5). Ouverture le 1er avril 2027 : premier paiement le 1er juin au plus tôt.

## Écarté

- Session `mode: "subscription"` : elle affiche la durée de l'essai provisoire.
- Élargir les en-têtes de sécurité à tout l'espace pro.

## Reste à faire

- `TODO(legal)` : signature électronique du contrat avant l'IBAN, prix de la deuxième année, offre
  d'un mois pour les paiements d'avance, Ultimate d'avance en deux prélèvements. Ces points attendent
  le contrat définitif.
- L'écran reste fermé tant que `PAYMENTS_OPEN` est faux (ADR 0387).
