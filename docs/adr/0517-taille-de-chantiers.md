# 0517 — Taille de chantiers (F-334)

Date : 20/12/2026

## Contexte

Idée de Mickaël, validée par les associés (« il faut que ce soit béton ») : une entreprise
importante ne veut pas recevoir la demande d'un particulier qui change son robinet, et un artisan
seul ne peut pas prendre un chantier de 100 000 €. Sinon l'artisan juge la plateforme inutile.

Jusqu'ici, le budget minimum de l'artisan (ADR 0164) ne filtrait que les demandes où le
particulier donnait un budget (facultatif, ADR 0163) ; sans budget, la demande allait à tous.
L'analyse du besoin (ADR 0172) ne donnait aucune taille. Les décisions ci-dessous ont été
validées par les associés.

## Décision

### 1. Curseur à deux poignées

- **Réglage de l'artisan** : `artisans.job_min_cents` et `job_max_cents` (null : sans limite),
  par `set_artisan_job_range` (patron seulement, comme le budget minimum).
- **Paliers** : 0, 300, 1 000, 3 000, 5 000, 10 000, 20 000, 50 000 et 100 000 €
  (`JOB_SIZE_STEPS_CENTS`), minimum strictement sous le maximum. Contrôlés en base.
- **Par défaut** : de 0 à sans limite.
- **Reprise** : l'ancien budget minimum devient le minimum (1 000, 5 000, 10 000 ou 50 000 €,
  `artisanJobRangeFromBudgetMinimum`). `set_artisan_budget_minimum` garde son comportement pour
  les applications installées et met le minimum à jour ; `set_artisan_job_range` tient l'ancien
  budget minimum à jour en retour.
- **Aperçu** (`artisan_job_range_preview`) : demandes des 90 derniers jours dans ses métiers et
  sa zone, et celles que la plage essayée aurait écartées (trop petites, trop grosses). Des
  nombres seulement ; l'application n'affiche la part qu'à partir de 20 demandes.

### 2. Estimation à trois sources, interne

Chaque demande reçoit une fourchette en centimes TTC (`estimateJobSize`, packages/core), jamais
montrée au particulier. L'artisan la lit dans le détail de la demande (patron et chef seulement,
comme le budget).

1. **Budget du particulier** : bornes de sa tranche, confiance haute. Prioritaire même s'il est
   donné après l'estimation (appliqué en base à chaque recherche, `app.project_size_range`).
   Pour un lot d'un chantier à plusieurs métiers : de 0 au haut de la tranche, le budget valant
   pour le chantier entier.
2. **Barème MENAO** (`job-size-catalog.ts`, prestations courantes, prix TTC fourniture et pose
   sourcés et datés, validés par les associés) : l'IA reconnaît les prestations de la
   description dans une liste fermée, avec la quantité dite (« 3 robinets », « 6 m² »). Le cœur
   additionne les prix bas et hauts multipliés par la quantité (dite, sinon déduite de la surface,
   sinon quantité courante ; plusieurs pièces élargissent seulement le haut).
3. **Taille donnée par l'IA** (dépannage, petits travaux, rénovation, gros chantier) et sa
   confiance. **L'IA ne donne jamais de prix.**

Recoupement : si le barème et la taille de l'IA n'ont aucun montant commun, union des deux et
confiance abaissée. À défaut de barème : la taille de l'IA ; puis les fourchettes des types de
travaux ; puis celle du métier ; sinon [0, sans limite].

### 3. Fourchette large quand c'est incertain

- Élargissement du barème selon la confiance : haute ×0,8 / ×1,25 ; moyenne ×0,6 / ×1,6 ;
  faible ×0,4 / ×2,5. Taille de l'IA seule avec une confiance faible : classes voisines incluses.
- Classes : dépannage sous 1 000 €, petits travaux sous 5 000 €, rénovation sous 30 000 €, gros
  chantier au-delà. Fourchettes larges des classes qui se recouvrent aux frontières.
- Bornes arrondies à deux chiffres significatifs (pas de 10 € au moins).

### 4. Chevauchement

Une demande n'est proposée (`match_artisans`) et ne peut être envoyée (`send_project_requests`,
`send_chantier_requests`) qu'aux artisans dont la plage chevauche sa fourchette
(`app.job_ranges_overlap`, `jobRangesOverlap`) ; se toucher ne suffit pas (une demande de 1 000 à
5 000 € ne va pas à un artisan « à partir de 5 000 € », comme avec l'ancien minimum). Le reste du
classement ne change pas. Projets anciens sans estimation ni budget : [0, sans limite], comme
avant.

**Exception** : l'artisan choisi par le particulier (sa fiche, sa carte de visite, « Redemander un
devis », ADR 0173 et 0198) n'est pas écarté par la taille : c'est son client, et il peut refuser
avec le motif « trop petit » ou « trop gros ».

### 5. Estimation juste quand les critères changent

L'Edge Function analyze-need calcule les **variantes** de l'estimation (`jobSizeVariants`) : une
par métier (le métier principal avec la taille donnée par l'IA ; chaque lot proposé avec les
seules prestations de son métier, plafonné par le chantier entier) et par tranche de surface. Elle
les enregistre dans `projects.size_variants`. Le déclencheur `projects_apply_size` choisit, à
chaque enregistrement des critères (`save_project_criteria`, création des lots), la variante du
métier et de la surface du projet et remplit les colonnes `size_*`. Ainsi :

- **surface changée** : variante de la nouvelle surface, sans nouvel appel à l'IA ;
- **métier corrigé** : même description, même chantier, estimation du métier principal ;
- **lot ajouté sans estimation propre** : de 0 au plafond du chantier entier ;
- **budget donné ou changé** : prioritaire en base, à chaque recherche ;
- **description changée** : nouvelle analyse, nouvelles variantes (sans analyse : types de travaux
  et métier seulement).

Ce mécanisme ne dépend d'aucun appel réseau à l'enregistrement des critères : la base reste
seule juge au moment de la recherche et de l'envoi. Les colonnes `size_*` ne sont écrites que
côté serveur (aucune politique de modification de `projects` pour les particuliers ; aucun droit
de colonne sur `job_*` pour les artisans).

### 6. Aucun artisan inadapté montré, la tour de contrôle veille

Quand des artisans auraient correspondu sans le filtre de taille mais aucun avec
(`app.project_lacks_sized_match`), la demande apparaît dans « Aucun artisan à la bonne taille »
(`admin_job_size_stats.no_match`) pour que l'équipe trouve un artisan ou recrute.

### 7. Motifs de refus, suivi et correction par les devis réels

- Motifs de refus `trop_petit` et `trop_gros` (`refusal_reason`, `REFUSAL_REASONS`).
- `admin_job_size_stats(p_days)` (administrateurs) : demandes estimées, premier devis envoyé
  dans la fourchette (total TTC), erreurs graves (2 classes d'écart ou plus), refus pour la taille,
  et le détail par type de travaux et classe. Sans donnée personnelle (métier, commune, classe,
  date). Ces chiffres servent à corriger le barème et la consigne.
- Évaluation (`eval/run.ts`, `cases.json`) : 72 cas de taille ; classe de l'IA, classe finale,
  erreurs graves, montant plausible dans la fourchette. Objectif : 90 % de bonne classe, 0 erreur
  grave.

## Conséquences

- **Migrations** : `taille_chantiers_types` (motifs de refus), puis `taille_chantiers`. Tests
  pgTAP : `261_taille_chantiers` ; `87_budget_minimum_artisan`, `88_zone_elargie` et
  `130_droits_equipe` mis à jour.
- **Après la fusion** : pousser les migrations, redéployer `analyze-need` (barème dans la consigne,
  carte d'imports pour `job-size-catalog`).
- **Coût de l'analyse** : la consigne passe d'environ 13 000 à 25 000 caractères (liste du
  barème) ; elle est mise en cache chez le fournisseur.
- **Pas de nouvelle dépendance.**
