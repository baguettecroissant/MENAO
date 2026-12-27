# ADR 0596 : la consigne pour l'équipe ne se lit pas dans « Mes échanges » (F-428)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Un dossier (`tickets`) est lisible par la personne à qui il est rattaché : c'est ce qui permet « Mes échanges avec MENAO ». Certains dossiers sont ouverts automatiquement au nom de cette personne : demande restée sans artisan, levée des réserves non confirmée, nouvel artisan à accompagner, demande à vérifier.

Leur texte d'origine était écrit pour l'équipe. Le client lisait donc, sous le titre « Votre message » : « 2 artisans contactés : aucune réponse dans les 72 h. Proposer d'autres artisans au client, ou élargir la zone. » Après une annulation, il lisait aussi le motif donné par l'artisan.

Dans l'application, seuls les messages de la page Contact s'ouvraient. La notification d'une réponse sur un autre dossier menait à une erreur.

## Décision

- **En base** : le dossier ne garde que des faits, qui peuvent être lus par la personne. La consigne et le motif de l'artisan passent dans `ticket_notes`, réservées à l'équipe (RLS). Le téléphone d'un artisan à accompagner va dans `contact_phone` : l'équipe appelle d'un toucher et il s'efface avec le compte. Les dossiers déjà ouverts sont repris de la même façon.
- **À l'écran** : le texte d'un dossier ouvert par MENAO ne s'affiche jamais, ni dans la liste ni dans le détail. La règle est dans `packages/core/src/exchanges.ts`, commune au site et à l'application. Le site est donc juste même avant la migration.
- **Demande restée sans artisan** : l'échange propose « Choisir d'autres artisans », comme l'e-mail.
- **Dossiers internes** (réserves, accompagnement, vérification, rappel, demande signalée) : absents de la liste, sauf quand l'équipe y a répondu, sinon la réponse serait introuvable.
- **Application** : mêmes dossiers que le site ; un signalement sur un chantier garde son écran.

## Conséquences

- L'équipe trouve la consigne dans « Notes internes », à côté du dossier.
- Une future alerte automatique doit écrire sa consigne dans `ticket_notes`, jamais dans `tickets.message`.
