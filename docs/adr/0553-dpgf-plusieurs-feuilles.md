# ADR 0553 : DPGF à plusieurs feuilles, lu depuis le navigateur (F-384)

Date : 26/12/2026. Statut : accepté.

## Contexte

Un audit des appels d'offres a montré quatre défauts :

- un DPGF Excel réparti sur plusieurs feuilles (une par lot) : seule la feuille la plus fournie était
  lue, sans le dire ;
- un DPGF en PDF était lu par le serveur du site, que Cloudflare coupe à 100 s, alors que la lecture
  s'autorise 140 s ;
- un DPGF non lu affichait « Réessayez » sans bouton pour le faire ;
- le poids total des plans (20 Mo) n'était contrôlé qu'après l'envoi des fichiers.

La liste des appels d'offres additionnait aussi 1 000 lignes au plus, tous dossiers confondus.

## Décision

- `mergeDpgfSheets` (`packages/core`) reprend toutes les feuilles visibles qui ont des postes, dans
  l'ordre du classeur. Le récapitulatif et une feuille en double sont écartés. L'artisan est prévenu
  dès qu'il y a plus d'une feuille, à cause des variantes et des options.
- `sheet_row` porte la feuille et la ligne (rang de la feuille × 100 000 + ligne) ; `tenders.sheet`
  garde la liste des feuilles. Aucune migration ; les dossiers déjà importés se lisent comme avant.
- La lecture d'un DPGF part du navigateur, comme celle des plans (F-264) ; les prix sont ensuite
  proposés par une action du serveur. Le même chemin sert au bouton « Relire le DPGF ».
- `MAX_PLAN_BYTES` est partagé entre la fonction et le formulaire, qui refuse avant l'envoi.
- La liste lit les lignes par pages de 1 000.

## Conséquences

- La fonction `tender-sheet` est à redéployer. Le site fonctionne avec l'ancienne version en
  attendant (une seule feuille lue).
- Une variante sur sa propre feuille est reprise avec le reste : l'artisan la retire lui-même.
