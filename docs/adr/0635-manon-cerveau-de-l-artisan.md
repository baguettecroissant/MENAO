# ADR 0635 — Manon, cerveau de l'artisan : mémoire, missions, points du jour

- Statut : accepté
- Date : 29 décembre 2026
- F-472. Complète les ADR 0590 (assistante), 0620 (devis, factures, réglages) et 0623 (un seul assistant).

## Contexte
- L'assistante répondait bien, mais oubliait ses habitudes d'un jour à l'autre, s'arrêtait en route sur une longue demande et attendait toujours qu'on lui parle.

## Décision
- **Mémoire** : habitudes, prix, horaires, fournisseurs, façon d'écrire, et une fiche par client et par chantier. Elle retient ce que l'artisan lui dit et ce qu'il corrige après elle. Un texte venu d'un client n'est jamais retenu. Tout se voit, se corrige, s'efface, et l'apprentissage se coupe. L'équipe MENAO ne la lit pas.
- **Missions** : une longue demande devient une liste d'étapes affichée dans le fil. Elle avance en plusieurs passages, même l'écran fermé, et prévient quand c'est fini.
- **Points du matin et du soir** : écrits par la base, sans IA, donc sans coût. Le matin à l'heure choisie (7 h par défaut), le soir vers 18 h 30, jamais le dimanche. Les relances y sont prêtes à confirmer.
- **Web** : elle cherche une fiche technique, une norme ou un prix public, sans jamais écrire le nom d'un client dans la recherche.
- **Une page de réglages derrière son portrait**, sur le site comme dans l'application. Ceux des appels (voix, première phrase, rendez-vous, urgences) gardent leur écran, à un toucher : rien n'est réglable à deux endroits.
- **Un seul modèle, Sonnet 5.6**, devis complets compris : aux essais, il fait aussi bien qu'Opus 5.6 pour moitié moins cher. L'apprentissage passe par Haiku 5.5.

## Ce qui ne change pas
- Elle ne signe pour personne, n'encaisse pas, ne rembourse pas, ne change ni la formule, ni l'assurance, ni la banque. Ce qui part chez un client attend la confirmation de l'artisan.

## Conséquences
- 135 demandes d'essai et 12 de mémoire se rejouent avec le vrai modèle (`eval/run.ts`, `eval/memoire.ts`).
- Les plafonds par formule restent à décider avec les coûts mesurés.
