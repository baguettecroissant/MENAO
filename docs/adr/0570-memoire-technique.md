# ADR 0570 : mémoire technique en Word (F-401)

- Statut : accepté
- Date : 2026-12-27

## Contexte

Un appel d'offres se gagne aussi sur le mémoire technique : qui vient, avec quel matériel, dans quel
ordre, avec quels produits. L'artisan y passe une soirée, ou n'en rend pas. MENAO connaît déjà presque
tout : les lots et les postes, les ouvrages retenus et leur temps de pose, le cahier des charges, la
fiche de l'entreprise, ses assurances vérifiées et ses chantiers.

## Décision

- « Mémoire technique en Word », dans la carte « Rendre », à côté de l'Excel et du PDF, avec les mêmes
  conditions : DPGF enregistré, quantités vérifiées.
- Le tiroir ne demande que ce qui change d'un chantier à l'autre, rempli d'avance : personnes, début,
  lots et durées, matériel, équipe, références. Ces réglages reviennent au dossier suivant
  (`artisan_memo_settings`, RLS : le patron et les chefs).
- Sans IA. Les étapes, contrôles et matériels de 14 métiers et de la démolition sont écrits une fois
  (`packages/core/src/memo-trades.ts`) ; le reste vient du dossier.
- Un document Word, pas un PDF : l'artisan le finit et le signe. Ce que MENAO ignore est écrit
  « [À compléter : …] » en jaune, jamais inventé. Le nombre de passages restants s'affiche.
- Aucun prix dans le document : beaucoup de consultations séparent l'offre technique et l'offre de prix.
  Aucun nom de client particulier dans les références : travaux, ville, année.
- La réponse au cahier des charges recopie les phrases qui fixent une marque, une performance ou un
  échantillon, et laisse le produit proposé à l'artisan. MENAO n'affirme aucune conformité.
- Les normes citées viennent d'une liste relue (numéros vérifiés dans les listes professionnelles) ;
  celles que nomme le cahier des charges sont signalées.
- Durée d'un lot : temps de pose de l'ouvrage retenu, sinon de l'ouvrage MENAO qui répond au poste, pour
  7 heures par jour et par personne. Les postes sans temps connu sont comptés à l'écran.
- Le fichier est fabriqué dans le navigateur (`packages/documents/src/docx.ts`), avec `fflate` déjà
  présent : aucune dépendance nouvelle, aucun fichier gardé par MENAO.

## Conséquences

- Les étapes et le matériel doivent être relus par un artisan de chaque métier.
- Un lot après l'autre : le planning ne chevauche pas les lots et le dit.
- Le site seulement, comme le reste des appels d'offres.
- Tant que la migration `20270117100000` n'est pas passée, le document se télécharge mais les réglages
  ne sont pas gardés.
