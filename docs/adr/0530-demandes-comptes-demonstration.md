# 0530 — Demandes ouvertes aux seuls comptes de démonstration (F-346)

Date : 24/12/2026

## Contexte

Google et Apple essaient l'application avec deux comptes de démonstration, sur la base de production.
Les demandes de devis ouvrent le 1er avril 2027 (ADR 0501) : la demande d'un examinateur s'arrêtait
donc sur « Votre projet est gardé ». C'est voulu pour le public, mais un examinateur peut y voir une
fonction inachevée et refuser l'application.

## Décision

- **Une session de démonstration peut envoyer une demande avant l'ouverture**, sans code SMS : son
  numéro est fictif. Le drapeau `demo` vit dans `app_metadata` (ADR 0456), jamais dans
  `user_metadata`. L'application lit déjà `requests_opening()` : aucune nouvelle version nécessaire.
- **Jamais vers un vrai artisan.** Une session de démonstration ne voit que les artisans de
  démonstration (`app.artisan_is_visible`), et le verrou de la table `requests` refuse toute autre
  demande, quel que soit le chemin.
- **`app.requests_open()` ne change pas** : alertes du jour J, début des essais gratuits et tâches
  planifiées suivent toujours la seule date réglée par l'équipe.
- **Pas de ticket « Demande sans réponse »** pour une demande de démonstration.
- **Le site ne change pas** : il lit l'ouverture sans session, il reste fermé pour tous.

L'ADR 0456 réservait le drapeau à staging, parce qu'il rouvrait les paiements. Ils sont ouverts à
tous depuis le 22/12/2026 : le drapeau n'y ajoute plus rien, et ces deux comptes sont en production.

## Dans la même PR

- **TVA d'un devis sans réglage : 20 %** (site et application). `quoteVatBp` prenait le premier taux
  permis, donc 5,5 %, réservé à la rénovation énergétique. Un taux réduit se choisit, il ne
  s'applique jamais tout seul. Le réglage de l'artisan et les lignes déjà saisies restent
  prioritaires.
- Android : marges des champs de saisie, fond de « Ma formule », rappel des notifications dans une
  conversation. Compte à rebours en jours au-delà de 99 heures.

## Tests

`268_demandes_demonstration.test.sql` et `packages/core/test/quote.test.ts`.
