# ADR 0552 : ce que le contrat promet, le site le fait (F-382)

Date : 26 décembre 2026. Suite de l'ADR 0550.

## Contexte

Le contrat définitif du cabinet d'avocats, signé par l'artisan à l'inscription, annonce deux choses que
MENAO faisait autrement :

- article 12.3 : avant chaque envoi d'un devis, l'artisan coche « Les prix et quantités proposés par MENAO
  sont estimatifs. J'ai vérifié ce devis et j'en suis seul responsable. » ;
- article 3.7 : les mois offerts par le parrainage se cumulent dans la limite de dix par année civile. Le site,
  l'appli, un e-mail et le guide des conseillers disaient douze.

## Décision

- La case est affichée à l'étape « Envoi », sur le site et dans l'appli, jamais cochée d'avance. Le bouton
  « Envoyer le devis » attend la case. Le serveur la contrôle aussi (`sendQuoteSchema.verified`). Le texte est
  dans `packages/core/src/legal.ts` (`QUOTE_SEND_STATEMENT`), mot pour mot celui du contrat.
- Le plafond du parrainage passe à dix (`REFERRAL_MONTHS_PER_YEAR`, et `record_subscription_payment` en base).
  Aucun mois n'avait encore été offert.

- Montants annoncés par les rappels (migration `20270110130000`) : une année payée d'avance vaut onze mois et
  non dix ; la reconduction annonce le prix de la deuxième année, au mois. Le revenu mensuel du back-office
  suit la même règle.

## Conséquences

- La preuve de la case est l'envoi lui-même : le site ne peut pas envoyer un devis sans elle. Une appli déjà
  installée sur un téléphone envoie sans la case jusqu'à sa mise à jour ; la base ne refuse donc pas l'envoi.
- Le mois offert est posé sur la facture suivante du parrain, plus tôt que ce que prévoit le contrat (à la fin
  de sa première année). C'est à son avantage ; rien n'est changé sans décision des associés.

## Encore à construire

Formule Ultimate payée d'avance en deux prélèvements, prix de deuxième année posé automatiquement chez Stripe
(première échéance possible en 2028).
