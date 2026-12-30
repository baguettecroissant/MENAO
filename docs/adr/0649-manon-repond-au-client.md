# 0649 — L'assistante de l'artisan répond à son client

- Date : 2026-12-31
- Statut : acceptée
- Fonctionnalité : F-488 (suite de F-483 à F-487)

## Contexte

« Vous venez quel jour ? », « Il me reste combien à payer ? » : le client appelle l'artisan sur un
chantier pour lire ce qui est déjà écrit dans son espace.

## Décision

- Sur la page de son chantier, le client pose sa question. L'assistante de l'artisan répond en une ou
  deux phrases, avec ce que le client voit déjà : devis envoyé, dates, nouvelles, paiements.
- Quand elle ne sait pas, elle le dit et propose « Envoyer la question » : le message part dans la
  conversation, écrit par le client lui-même.
- Éteint au départ. L'artisan l'allume dans les réglages de l'assistante, pour tous ses chantiers.
- L'artisan relit les questions et les réponses sur la fiche du chantier.

## Garde-fous

- Tout est lu avec le jeton du client : la base décide de ce qu'il peut voir. Ni note privée, ni marge,
  ni autre chantier ne peuvent sortir.
- Chaque chiffre, date ou jour d'une réponse doit se trouver dans les faits, avec la même unité
  (`packages/core/src/chantier-answer.ts`). Sinon la réponse n'est pas montrée et la question se
  transmet.
- Elle ne promet rien, ne négocie pas, ne déplace rien et ne donne aucun conseil de droit.
- « Réponse automatique » est écrit sous le champ.
- Quinze questions par chantier et par jour.

## Conséquences

- Table `chantier_questions`, colonne `assistant_settings.clients`, fonction `chantier-assistant`.
- Évaluation : `supabase/functions/chantier-assistant/eval/run.ts`, 32 questions, dont des pièges.
