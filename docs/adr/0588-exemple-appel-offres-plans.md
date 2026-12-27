# ADR 0588 : l'appel d'offres d'exemple passe par les vrais écrans (F-420)

- Statut : accepté
- Date : 2026-12-27

## Contexte

La lecture de plans, le DPGF chiffré et le chat « Demander à MENAO » sont réservés à la formule
Ultimate. Un artisan Base ou Premium ne voyait qu'une carte grise, et l'espace d'exemples
(`/pro/decouvrir`), que les commerciaux montrent en rendez-vous, n'avait qu'un DPGF reçu en Excel.
Impossible de voir ce que la formule apporte avant de la prendre.

## Décision

1. **Un dossier d'exemple complet**, un appartement fictif de trois pièces, décrit dans
   `packages/core/src/plan-example-data.ts` : murs, portes, fenêtres, symboles. Les deux planches
   (`plan-projet.svg`, `plan-electricite.svg`) sont dessinées depuis ces données par
   `apps/web/scripts/plan-exemple.mjs` : le plan et les chiffres ne peuvent pas se contredire.
2. **Rien d'écrit à la main dans les résultats.** Pièces, quantités, DPGF, prix et réponses du chat
   sortent des mêmes fonctions que les vrais dossiers (`planTakeoff`, `priceChatWorks`,
   `resolveChatActions`…). L'exemple suit donc le produit, et ses essais le vérifient.
3. **Les mêmes écrans.** Le calcul de la page (`planView`, `planStage`) et son affichage
   (`PlanWorkspace`) sont séparés de la lecture en base ; la vraie page et l'exemple les partagent.
   `ExampleTenderPlace` donne aux composants l'adresse de l'exemple et remplace les enregistrements :
   `useTenderAction` ouvre l'étape suivante, ou dit que rien n'est gardé.
4. **Les choix sont dans l'adresse** (`?choix=4100.p10500`) : un revêtement changé ou une hausse de
   prix demandée au chat recalcule vraiment le DPGF, sans base, sans cookie et sans appel à l'IA. Un
   lien se partage et le bouton « Retour » du navigateur annule.
5. **Le chat d'exemple** propose six questions. La saisie libre est masquée, avec une phrase qui dit
   que l'artisan écrit la sienne sur ses propres plans : on ne fait pas passer des réponses prêtes
   pour une conversation.
6. L'écran verrouillé montre un aperçu du vrai écran et ouvre l'exemple. Prix et noms des formules
   n'y figurent pas plus qu'avant.

## Conséquences

- Un changement des écrans de plans se voit aussitôt dans l'exemple, et l'essai de bout en bout le
  parcourt.
- Les ouvrages écrits de l'électricien rejoignent ses symboles dans un seul onglet « Électricité » :
  deux onglets se disputaient le même lot.
- L'export Excel, le PDF, le mémoire et le plan métré restent désactivés dans l'exemple.
