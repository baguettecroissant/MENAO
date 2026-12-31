# ADR 0663 : la vérification de l'artisan, datée, pour les devis et les avenants (F-504)

Date : 31 décembre 2026. Suite de l'ADR 0552.

## Contexte

Avant chaque envoi d'un devis, l'artisan coche « J'ai vérifié ce devis et j'en suis seul responsable »
(contrat, article 12.3). Deux manques : un avenant partait sans cette case, et rien ne gardait la date
à laquelle elle avait été cochée.

## Décision

- Même case avant l'envoi d'un avenant et avant « Faire signer sur place », sur le site, dans l'appli et
  sur la carte de l'assistante (`AMENDMENT_SEND_STATEMENT`). Un « oui » à l'assistante ne suffit pas.
- Dans l'éditeur d'avenant, la case vaut pour ce qui est à l'écran : une ligne, un prix, un délai ou un
  acompte changé ensuite la décoche.
- `quotes.verified_at` et `quote_amendments.verified_at` : heure de la base, posée dans la même écriture
  que l'envoi (`p_verified`). Aucune écriture directe n'est possible. L'auteur de l'envoi est dans
  `chantier_events`.
- La fiche d'un chantier, côté équipe MENAO, montre cette date ; elle liste maintenant aussi les avenants.

## Conséquences

- La base ne refuse pas un envoi sans la case : une appli déjà installée ne la transmet pas. La colonne
  reste alors vide, comme pour les envois d'avant ce jour, et la fiche le dit. Rien n'est inventé.
- `artisan_send_quote` et `artisan_send_amendment` gagnent un paramètre facultatif : l'ancien site et
  l'ancienne appli continuent de marcher pendant la mise en ligne. La migration passe avant le site.
