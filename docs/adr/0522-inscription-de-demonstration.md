# 0522 — L'inscription de démonstration, montrée par les commerciaux (F-339)

Date : 22/12/2026

## Contexte

Les commerciaux doivent connaître et montrer l'inscription entière. Avec un vrai compte, il faut un
SIRET, un Kbis, une pièce d'identité, trois attestations, un IBAN et un code reçu par e-mail : rien de
tout cela n'est sous la main pendant une formation, et un essai créerait un faux dossier, un contrat et
un compte Stripe.

## Décision (maquette du lot 127)

- **Les vrais écrans**, pas des copies : quand un écran de l'inscription change, la démonstration
  change avec lui. Seules quatre vues sont propres à la démonstration, car la vraie appelle un service
  externe ou lit un fichier : les documents (« SPÉCIMEN »), l'IBAN, le formulaire Stripe et la fin.
- **Entreprise fictive** (`DEMO_COMPANY`) : Lenoir Plomberie, SIRET inexistant, numéro de téléphone
  réservé à la fiction, IBAN d'exemple public. Formule Premium.
- **L'état tient dans un cookie de session** (`packages/core/src/signup-demo.ts`) : les étapes
  remplies et la formule choisie, sans donnée personnelle, limité à `/pro/onboarding`.
- **Aucune écriture, à deux niveaux.** Dans la page, une garde arrête les envois, les dépôts et les
  liens de message avant React. Sur le serveur, le contexte de la démonstration porte un client qui lit
  les référentiels publics et refuse toute écriture.
- **Commerciaux actifs et équipe seulement** (`signupDemoAllowed`). Le rôle est revérifié à chaque
  page : le cookie seul n'ouvre rien, un artisan garde son vrai dossier. Aucun lien public.
- **Le vrai texte du contrat** s'affiche : la lecture du modèle s'ouvre aux commerciaux actifs et à
  l'équipe (migration `inscription_demonstration`). Les contrats signés gardent leurs droits.
- **Suite naturelle** : l'espace d'exemples (ADR 0184) s'ouvre au nom de la même entreprise pour les
  commerciaux et l'équipe, qui y a maintenant accès (barème du grade compris, `grade_scale`).

## Écarté

- **Un compte artisan de démonstration en base** : il se remplit au premier essai, il faut le remettre
  à zéro, et le drapeau `demo` rouvrirait les paiements en production (ADR 0456).
- **Le compte d'essai** (F-192) : il écrit en base et envoie des e-mails.
- **Un lien public** pour qu'un artisan essaie seul : non demandé.

## Conséquences

- Un nouveau bouton qui enregistre, dans l'inscription, est arrêté par défaut et affiche
  « Démonstration : rien n'est enregistré ici. » Pour qu'il avance, lui poser `data-signup-demo`.
- Au passage, chaque étape de l'inscription, la vraie comprise, s'ouvre sur son titre : il restait
  parfois caché sous la barre du haut.
