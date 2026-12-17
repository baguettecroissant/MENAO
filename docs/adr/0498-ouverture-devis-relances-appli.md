# ADR 0498 — Ouverture des devis MENAO, relances de devis dans l'appli (F-306)

Date : 16/12/2026 · Statut : accepté · Complète l'ADR 0480 (« Mon client », lien du devis, suivi
d'ouverture, relances réglables) et l'ADR 0241 (places dans l'entreprise)

## Contexte

Le suivi d'ouverture (première et dernière ouverture, nombre) n'existait que pour les devis envoyés
par lien à un client du carnet (`quote_links`, ADR 0480), affiché sur la carte « Mon client ».
L'artisan ne savait pas si le particulier d'une demande MENAO avait ouvert son devis. Les relances
de devis se réglaient sur le site seulement (« Mes réglages de devis », onglet Présentation).

## Décisions (lot validé, sans maquette)

1. **Ouverture dans l'espace du particulier** : quand le particulier connecté ouvre le devis (site
   `/mon-espace/devis/[id]`, appli `devis/[id]`), `particulier_quote_opened(p_quote_id)` enregistre
   la première et la dernière ouverture et le nombre, dans `quote_space_opens` (une ligne par
   devis, rien d'autre : ni appareil, ni adresse IP). Ne comptent pas : l'entreprise du devis
   (patron et équipe, `app.my_artisan_id()`), le support et l'admin (`app.is_staff()`), tout autre
   compte, un brouillon.
2. **Lu par l'entreprise seule** : RLS en lecture pour le patron (`app.my_owned_artisan_id()`) et
   l'équipe MENAO, comme `quote_links` ; aucune écriture directe. Le particulier ne voit rien de
   neuf.
3. **Une seule source** : `app.quote_opening(quote_id)` additionne le lien et l'espace (première =
   la plus ancienne, dernière = la plus récente, nombre = somme). Elle alimente la clé `liens` de
   `artisan_chantier_detail` (les deux origines ; `client_chantier_request` ne la calcule plus) et
   deux nouvelles colonnes de `artisan_quotes` (`last_opened_at`, `open_count`).
4. **Affichage** : mêmes textes que la carte « Mon client » (« Ouvert N fois, la dernière le … » /
   « Pas encore ouvert », « Devis pas encore ouvert » dans l'appli), dans le bloc du devis envoyé de
   la fiche du chantier MENAO (site et appli) et dans la liste des devis (site et appli). « Pas
   encore ouvert » seulement tant qu'une réponse est attendue. Règle dans `@menao/core`
   (`quoteOpeningState`).
5. **Relances de devis dans l'appli** : écran « Relances des devis sans réponse »
   (`pro-relances-devis`), patron seul, depuis Argent › Devis ; mêmes champs et textes que la carte
   du site, même fonction `artisan_set_quote_reminders`.

## Choix faits en codant

- **Une incrémentation par affichage** : l'écran appelle la fonction une fois à l'affichage (site :
  au montage ; appli : une fois le devis chargé, une seule fois par écran). La base écarte en plus
  un second appel à moins de 30 secondes (écran rechargé deux fois de suite, double montage en
  développement). Pas de limite à une par jour : comme pour le lien, chaque visite compte.
- **Devis MENAO envoyés avant le suivi** : sans suivi (ni « Ouvert », ni « Pas encore ouvert »),
  pour ne pas dire « pas encore ouvert » d'un devis peut-être déjà lu. La date de début est figée
  au passage de la migration (`app.quote_space_opens_since()`).
- **Chantier « client »** : l'ouverture reste sur la carte « Mon client », pas répétée dans le bloc
  du devis envoyé.
- **Place du réglage dans l'appli** : l'appli n'a pas d'écran « réglages de devis » ; le lien est
  rangé dans Argent › Devis, sous « Nouveau devis » et « Mes ouvrages ».
- **Défauts des relances** (3 jours, avant la fin de validité) partagés par le site et l'appli
  (`QUOTE_REMINDER_DEFAULTS`, `@menao/validation`).

## Points ouverts

- TODO(legal) : le suivi d'ouverture du devis par le particulier peut demander une mention dans la
  politique de confidentialité (finalité, destinataire : l'artisan). Textes juridiques inchangés.
