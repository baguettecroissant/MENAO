# ADR 0468 — Liste des métiers (F-272)

Date : 11/12/2026 · Statut : accepté

## Contexte

La liste des métiers (table `trades`) comptait 15 codes. Demande de l'utilisateur : ajouter
l'étancheur, réunir couvreur et charpentier, réunir plombier et chauffagiste, et renommer le
plaquiste, le paysagiste et le menuisier. Résultat : 14 métiers.

## Décisions

1. **Intitulés.** « Plombier / chauffagiste », « Couvreur / charpentier », « Plaquiste /
   staffeur », « Jardinier / paysagiste », « Menuisier / fermetures », « Étancheur » (base,
   migration `20261211110000_liste_des_metiers`). Au féminin (`TRADE_FEMININE`, packages/core) :
   « Plombière / chauffagiste », « Couvreuse / charpentière », « Plaquiste / staffeuse »,
   « Jardinière / paysagiste », « Menuisière / fermetures », « Étancheuse ».
2. **Fusions : le code le plus courant est gardé.** `chauffagiste` → `plombier`, `charpentier` →
   `couvreur`. La fonction `app.merge_trade(ancien, gardé)` (réservée aux migrations, aucun rôle de
   l'application ne peut l'appeler) reporte l'ancien code partout où un code métier est enregistré :
   - `work_types` (rangés après ceux du métier gardé) ;
   - `artisan_trades` (un artisan qui avait les deux n'en garde qu'un), `artisans.metier_principal` ;
   - `artisan_documents.covered_trades` (décennale) ;
   - `projects.trade_code`, `lot_trades`, `lot_dates` (clés), `suggested_lots` (sans doublon ni
     métier principal) ;
   - `artisan_invitations`, `tenders.plan_trades` et `plan_lots_idle`, `tender_works`,
     `menao_supplies`, `menao_works` (positions décalées), `ad_campaigns` ;
   - `prepared_signups.draft.tradeCodes`.
   L'ancien code est **désactivé, pas supprimé** : il reste lisible par l'équipe et garde les clés
   étrangères d'un cas limite (deux lots d'un même chantier, l'un chauffagiste et l'autre plombier :
   le second lot garde l'ancien code plutôt que de toucher à ses demandes et devis).
   `projects.ai_analysis` (sortie brute du modèle, historique) n'est pas réécrit. Les champs libres
   (`commercial_appointments.trade`, `commercial_hot_contacts.trade`) restent tels quels.
3. **Anciens liens.** `MERGED_TRADES` / `currentTradeCode` (packages/core) ramènent un ancien code
   au métier gardé : brouillon d'inscription, `?metier=` de la recherche et du widget partenaire.
   Redirections permanentes (308, `next.config.ts`) : `/chauffagiste`, `/chauffagiste/:ville`,
   `/pro/chauffagiste` vers le plombier ; idem du charpentier vers le couvreur. Les slugs des codes
   gardés ne changent pas ; plan du site et maillage suivent la table (métiers actifs).
4. **Étancheur.** Types de travaux : toit-terrasse, terrasse ou balcon, fondations et murs enterrés,
   recherche d'infiltrations, toiture végétalisée. Pièces : celles de la liste commune (toiture,
   terrasse / balcon, cave / sous-sol). Pages métier et métier × ville au même gabarit, sans chiffre
   ajouté ; photo générée (toit-terrasse sur la Côte d'Azur, sans visage) et image de partage.
   Icône `Umbrella` (site et appli), couleur indigo de l'espace du particulier, demandes types,
   lot du DPGF (« Étanchéité des toitures-terrasses », « Relevés d'étanchéité »), APE 43.99A
   (copilote et tournées des conseillers, où il quitte les couvreurs).
5. **Nouveaux types de travaux des métiers renommés.** « Staff et moulures » (plaquiste), « Volets,
   stores et portails » (menuisier), « Entretien de jardin » (paysagiste).
6. **Textes.** Domaines des pastilles (forme courte, la même sur le site, l'appli et l'espace du
   particulier) : « Plomberie, chauffage », « Toiture, charpente », « Plâtrerie, staff »,
   « Menuiserie, fermetures », « Jardin, paysage », « Étanchéité ». Les phrases au pluriel passent
   par `tradePlural` (« des artisans plombiers / chauffagistes »).
7. **IA d'analyse.** Les prompts lisent la liste dans la base ; une règle précise couvreur /
   étancheur / plombier pour le chauffage. Cas d'évaluation mis à jour, quatre cas étancheur
   ajoutés à `analyze-need` et un à `suggest-need` (évaluation non relancée).
8. **DPGF.** Le lot du plombier reprend les postes de chauffage, celui du couvreur la charpente.
9. **Flotte cible.** Cases du chauffagiste et du charpentier ajoutées à celles du plombier et du
   couvreur ; l'étancheur part du minimum de 3 artisans par case : 602 artisans sur 70 cases.

## Conséquences

- Déployer la migration avant le site : les pages de l'étancheur sont générées au build à partir de
  la table.
- `supabase/scripts/demo-artisans-06.sql` (hors PR) cite encore les anciens codes : la migration
  les reporte, mais le script devra être mis à jour avant d'être relancé.
- TODO(legal) : une attestation décennale déclarée pour le seul chauffage ou la seule charpente
  couvre désormais, dans `covered_trades`, le métier réuni ; l'équipe vérifie déjà les activités
  couvertes à la validation du dossier, à confirmer pour les dossiers existants.
