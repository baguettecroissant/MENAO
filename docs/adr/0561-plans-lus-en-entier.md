# ADR 0561 : plans lus en entier, et dossier de plans qui se complète (F-392)

- Statut : accepté
- Date : 2026-12-26

## Contexte

La lecture de plans (F-140, F-159) tenait dans un seul appel de 150 s. Trois conséquences :

- sur un dossier de plus de six pages, seules les six premières étaient lues en détail (ouvrages
  écrits, symboles, tracés). Les autres n'étaient ni comptées ni signalées ;
- ajouter un plan oublié, ou la nouvelle version d'un plan, obligeait à tout relire, donc à perdre
  les corrections de l'artisan ;
- portes et appareils sanitaires venaient d'un seul comptage pour tout le projet.

Un appel d'offres d'architecte fait couramment 10 à 30 pages, et ses plans changent d'indice en route.

## Décision

1. **Plusieurs passages, lancés par le navigateur.** La première lecture donne les pièces et les six
   premières pages en détail ; `tender-sheet` avec l'action `plan-suite` lit ensuite six pages par
   appel, jusqu'à 30 par dossier. L'écran dit les pages en cours, et « Continuer sans attendre »
   ouvre le relevé : la page propose la suite tant qu'il reste des pages.
2. **« Ajouter un plan ».** Les fichiers s'ajoutent à la fin de `plan_files` ; `plan_files_read` dit
   combien sont lus. La lecture reçoit la liste des pièces connues, et `packages/core`
   (`plan-additions.ts`) rapproche le résultat du relevé, par nom, étage et surface.
3. **Rien n'est remplacé.** Une pièce ou un ouvrage nouveau s'ajoute, une valeur absente se remplit.
   Une mesure différente, ou une pièce qui n'est plus sur la nouvelle version, va dans la colonne
   `revision` et devient un point à vérifier, que l'artisan tranche d'un toucher.
4. **Les étages s'additionnent, deux plans d'un même étage jamais.** Les éléments sont gardés page
   par page (`plan_page_labels.counts`) ; un compte corrigé par l'artisan ne bouge plus.
5. **Un passage, un enregistrement.** `artisan_add_plan_reading` et `artisan_add_plan_details`
   refusent (erreur 40001) un passage parti d'un état dépassé : deux onglets ne comptent pas deux
   fois les mêmes pages.

## Conséquences

- Un plan ajouté compte comme une lecture du mois ; les pages suivantes d'un même dossier, non.
- Une page lue en détail coûte un appel de plus par type de lecture. Le plafond de 30 pages borne la
  dépense ; les pages au-delà sont dites dans « Détails de la lecture ».
- Le site fonctionne sans la migration : `getPlanDossier` rend `null` et rien de nouveau ne
  s'affiche. La migration passe avant la fonction, qui lit `plan_files_read`.
- La comparaison ligne à ligne de deux DPGF reste à faire.
