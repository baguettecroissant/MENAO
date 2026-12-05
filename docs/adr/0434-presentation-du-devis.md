# ADR 0434 — Présentation du devis : TVA, validité, note, devis expiré

Date : 5 décembre 2026 · Fonctionnalité : F-236 · Complète les ADR 0157, 0294 et 0433

## Contexte

La validité des devis était fixée à 30 jours en base (`artisan_send_quote`), la TVA se choisissait
ligne par ligne et un devis expiré ne pouvait plus être renvoyé. Maquette du lot 95 validée le
5 décembre 2026 (« ok validé, code-le ») : « Mes réglages de devis » en trois onglets, TVA
proposée, validité, rappel de l'échéancier, note en bas des devis, « TVA du devis » en tête de
l'éditeur, validité modifiable à l'envoi, renvoi d'un devis expiré, et la même chose dans
l'application (sans les réglages).

## Décision

- **Réglages de l'entreprise** (`artisan_pricing_settings`) : `default_vat_bp` (10 %, 5,5 %,
  20 % ou aucun), `validity_days` (15, 30, 60 ou 90 jours, 30 par défaut), `quote_note`
  (500 caractères au plus). Écriture par `artisan_set_quote_presentation` (patron et chef
  d'équipe, comme les autres réglages de devis). Sur le site, onglet « Présentation » de
  « Mes réglages de devis », avec un aperçu du devis fictif et des pastilles 1 à 4 qui relient
  chaque réglage à sa place sur le devis. L'échéancier reste réglé dans « Mes paiements ».
- **TVA du devis** : `quoteVatBp` (`@menao/core`) prend le taux le plus fréquent des lignes,
  sinon le taux proposé, sinon le premier taux permis. Le changer passe au nouveau taux les lignes
  qui étaient au taux du devis ; les autres (fourniture sans pose, partie énergétique…) gardent
  le leur (`changeQuoteVat`). Message « N lignes passées à X %… » avec « Annuler » sur le site ;
  ligne et feuille de choix dans l'application. Une nouvelle ligne prend la TVA du devis. Le
  brouillon préparé par MENAO (`resolveDraftLines`, option `defaultVatBp`) part du taux proposé.
  En franchise de TVA, aucun choix de taux n'est affiché.
- **Validité** : `artisan_send_quote` prend un `p_valid_until` facultatif (demain à 6 mois) ;
  sans lui, la validité des réglages. Retouchée en place (`pg_get_functiondef`), car des
  migrations plus récentes l'ont déjà modifiée ainsi. `quote_live_document` donne la note et la
  durée de validité à l'aperçu ; la note est figée dans le document à l'envoi, comme le reste.
- **Devis expiré** : nouvel événement `renouvellement_devis` (`devis_envoye` →
  `devis_en_revision`), journalisé dans `chantier_events`. `artisan_renew_quote` crée la
  version suivante en brouillon avec les mêmes lignes et les mêmes coûts privés ; l'envoi suit
  le parcours habituel (numéro « -v2 », ancienne version « remplacée »). Deux boutons sur la fiche
  du chantier : « Renvoyer avec une nouvelle date » (écran d'envoi) et « Revoir le devis »
  (éditeur).
- Le statut `devis_en_revision` couvre désormais aussi une reprise par l'artisan : ses libellés
  deviennent neutres (« Nouvelle version du devis en préparation » pour le client, « Devis à
  revoir » pour l'artisan).

## Conséquences

- Aucune règle juridique n'est tranchée : `TODO(legal)` sur la note (rien ne doit contredire les
  mentions obligatoires) et sur la mention du taux réduit, inchangée.
- Les devis déjà envoyés ne changent pas : un nouveau réglage s'applique aux prochains devis.
- Pas de réglages de présentation dans l'application ; ils se font sur le site.

## Correctifs après l'essai du 5 décembre 2026

- Le message « N lignes passées à X % · Annuler » s'affiche sous la barre « TVA du devis », là où
  l'on vient de cliquer (il était sous toutes les lignes, hors de l'écran).
- L'écran d'envoi est soumis à la main (`startTransition`) : avec `action`, React remettait le
  formulaire à zéro après un envoi refusé, ce qui décochait en silence l'échéancier choisi.
- Devis expiré (`quoteExpired`, `@menao/core`) : plus de carte « Prochaine étape » qui dit au
  client de signer ; la carte « Devis expiré » suffit.
- Nouvelle version d'un devis (renvoi ou révision) : la date de début et la durée de la version
  précédente sont reprises à l'envoi, sur le site et dans l'application, sauf une date de début
  déjà passée.
