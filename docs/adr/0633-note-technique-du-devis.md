# ADR 0633 — Note technique du devis

- Statut : accepté
- Date : 29 décembre 2026
- F-470. Complète les ADR 0466 (argent réservé au patron), 0616 (fiche chantier) et la chaîne du devis écrit par Manon (F-458, F-460).

## Contexte
- Le devis dit au client ce qui sera fait. L'artisan, lui, doit savoir quoi acheter, en quelle quantité, où, avec quel matériel et combien de temps prévoir. Il le refaisait de tête ou sur un papier.

## Décision
- Chaque devis a une note interne : par poste, le calcul, les gestes, les fournitures en conditionnements entiers, le matériel, le temps, les séchages et les points d'attention ; en haut, le temps total, les achats par fournisseur et le matériel à charger.
- L'IA ne propose que ce qui relève du métier (gestes, fournitures, durées). Les totaux, les conditionnements, l'ordre complet et la rentabilité sont calculés dans `packages/core` (`quote-note.ts`). Un ouvrage de la bibliothèque de l'artisan passe avant l'IA.
- Aucun prix ni stock de magasin n'est annoncé : seulement ses fournisseurs et ses derniers prix payés, sinon un type de magasin et une recherche sur la carte.
- La fonction `quote-note` la prépare en arrière-plan quand Manon écrit un devis, quand un devis part, ou à l'ouverture de l'écran. Un devis changé ne fait réécrire que ses lignes nouvelles ; un prix changé ne fait rien réécrire. Un poste corrigé par l'artisan n'est plus jamais réécrit.
- Deux tables : la note, et ses montants à part (patron seul). L'équipe voit la note d'un devis signé, sans aucun montant. Le client n'y a aucun accès, ni dans son espace ni dans le PDF.
- Le bénéfice ne s'affiche que si le coût d'au moins la moitié des lignes et du prix est connu.
- Manon écrit des lignes qui se suffisent (dimensions, gamme, type de pose), garde le calcul des quantités, et lit la note quand on lui parle d'achats, de temps ou de matériel (`voir_note_technique`).
- Application : `expo-print`, module officiel d'Expo, pour imprimer depuis le téléphone. Il demande une nouvelle version de l'application.

## Conséquences
- Environ 30 secondes et quelques centimes d'IA par devis, plafonnés à 40 préparations par heure et par entreprise.
- Les quantités sont des estimations : l'écran demande de les vérifier avant de commander.
- Les avenants n'ont pas encore de note.
