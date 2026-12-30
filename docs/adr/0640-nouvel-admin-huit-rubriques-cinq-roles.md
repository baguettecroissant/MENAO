# 0640 — Nouvel admin : huit rubriques, cinq rôles, droits réglables (F-479)

Date : 30/12/2026

## Contexte

L'administration avait grandi à une vingtaine de rubriques. Ce qu'il y avait à faire était dispersé
(tickets, appels, conformité, demandes, technique), et trois rôles seulement existaient, écrits en dur
dans la base. L'équipe grandit : la direction, la relation clients, puis d'autres métiers.

## Décision

- **Huit rubriques** : Accueil, À traiter, Artisans, Clients, Croissance, Commerciaux, Argent,
  Réglages. Les anciennes pages gardent leur adresse et deviennent des onglets
  (`components/admin/sections.ts`) : aucun lien d'e-mail ne casse, aucune fonction ne disparaît.
- **« À traiter » : une seule file.** `team_tasks()` réunit messages, litiges, appels, dossiers,
  documents, demandes sans réponse, impayés, commissions, candidatures et notifications bloquées, avec
  leur délai. Chacun n'y voit que ce qu'il peut faire. « Je m'en occupe » s'enregistre dans le ticket ou
  la demande d'aide, sinon dans `team_task_claims`. Le tri et l'urgence sont dans `packages/core`.
- **Cinq rôles** dans `app_metadata` : direction (`admin`), relation clients (`support`), responsable
  commercial, marketing, comptabilité. `verification` (ADR 0286) reste reconnu mais n'est plus proposé.
- **Des droits en base, pas dans le code** : `team_rights` donne à chaque rôle un niveau par rubrique
  (rien, voir, agir) et cinq gestes graves (valider un dossier, trancher un litige, retirer un artisan,
  bloquer ou effacer un compte, voir les coordonnées bancaires). La direction les change d'un clic dans
  Réglages, « Équipe et rôles » ; chaque changement est au journal. La direction a tout, toujours.
- **La base décide.** Politiques RLS et fonctions passent par `app.can_view()` et `app.can_act()`, qui
  exigent la double authentification pour toute l'équipe. Les fonctions Edge utilisent
  `_shared/team.ts`. Les gardes du site (`requireView`, `requireAct`) ne sont qu'un confort.
- **Les gardes des fonctions existantes sont remplacées en place** : la migration relit leur définition
  et n'échange que la condition d'accès, au lieu de recopier des milliers de lignes.
- **Données d'exemple** (ADR 0423) : l'interrupteur du menu sert à toute l'équipe, chacun selon ses
  droits. Rien n'est lu ni écrit dans la base pendant ce temps.

## Conséquences

- La relation clients ne voit plus les paiements ni les coordonnées bancaires, et décide des dossiers.
- Une nouvelle fonction de l'administration appelle `app.can_view` ou `app.can_act`, jamais
  `app.is_admin()`, sauf ce qui reste à la direction (équipe et droits).
- L'accueil résumé (ADR 0422) et la vue d'ensemble deviennent l'accueil et l'activité.

## Tests

`290_droits_equipe_menao.test.sql`, `team-rights.test.ts`, `team-tasks.test.ts`.
