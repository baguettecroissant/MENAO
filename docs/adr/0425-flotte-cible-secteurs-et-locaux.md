# ADR 0425 — Flotte cible, présence par secteur et artisans locaux d'abord

- Statut : accepté le 02/12/2026 (« go pour 1, 2 et 3, et le point 4 aussi »). Suite de la tour de
  contrôle (ADR 0420) et de la zone par territoire (ADR 0213).
- Fonctionnalité : F-226.

## Contexte

L'étude de la flotte cible du 06 a montré quatre défauts :

1. **Secteurs incomplets.** Onze codes postaux (64 000 habitants environ) n'appartenaient à aucun
   des cinq secteurs, et 06140 (Vence) figurait dans deux.
2. **Flotte calculée sur 11 familles** de métiers, alors que la tour et la base en connaissent 15.
3. **Un artisan = une case.** La tour rangeait chaque artisan dans le secteur de son siège, alors
   que le classement le propose partout où sa zone couvre le chantier. Un plombier de Nice qui
   couvre tout le département comptait pour 1 à Nice et 0 ailleurs.
4. **Grandes zones à égalité avec les locaux.** Seules les zones « région » et « France » passaient
   après les autres. Un artisan qui couvre le département, ou un rayon de 100 km, était classé comme
   l'artisan du quartier ; la distance n'était que le sixième critère.

## Décision

### 1. Secteurs complets

Chaque code postal des Alpes-Maritimes appartient à un secteur et à un seul
(`packages/core/src/commercial-sectors.ts`). Le haut pays niçois rejoint le secteur 1 ; 06140 reste
dans le secteur 3 ; Mougins et l'arrière-pays grassois complètent le secteur 5. Les zones des
commerciaux qui reprenaient un ancien secteur sont mises à jour par la migration.

### 2. Flotte cible sur les 15 métiers

`packages/core/src/fleet-target.ts` donne, par métier et par secteur, le nombre d'artisans visés :
587 artisans sur 75 cases. La part d'un métier suit la demande estimée (75 %) et son poids parmi les
entreprises actives du département (25 %) ; elle est répartie entre les secteurs selon leur
population et leurs entreprises, avec au moins 3 artisans par case. **C'est une hypothèse de
départ** : seule la part des recherches « plombier » est mesurée ; les autres poids sont estimés. Le
calcul (hors dépôt, `medias/flotte-06/flotte15.py`) est à refaire dès que les demandes réelles sont
connues. La tour affiche, dans chaque case, la présence face à la cible.

### 3. Un artisan compte dans chaque secteur qu'il couvre

`sectorShares()` répartit la présence d'un artisan entre les secteurs au prorata de la population que
sa zone y couvre (référentiel des 163 communes, `alpes-maritimes.ts`). Un secteur dont il couvre
moins d'un dixième est ignoré ; le total fait toujours 1, pour ne compter personne deux fois.
Exemples : 10 km autour de Nice → Nice 87 %, Cagnes-Antibes 11 %, Menton 3 % ; tout le département →
Nice 45 %, Antibes 18 %, Cannes 15 %, Grasse 14 %, Menton 8 %. Les objectifs, les demandes reçues et
le budget conseillé d'une case suivent ces parts. `admin_control_tower()` renvoie la zone de chaque
artisan ; sans zone connue, l'artisan reste dans le secteur de son siège.

### 4. Artisans locaux d'abord

À disponibilité égale, un artisan **local** passe devant un artisan qui vient de plus loin. Est
local : l'artisan installé à moins de 15 km du chantier, ou celui qui a choisi la commune du
chantier dans sa zone (mode « communes », sans adresse de départ). Le rayon est un réglage
(`classement_rayon_local_km`, modifiable dans les réglages de la tour ; 0 coupe la règle).

Ordre complet : zones région/France en dernier, puis disponibilité, **puis local**, puis priorité au
moins servi, Score MENAO, date de disponibilité, distance, tirage. La disponibilité reste devant :
un local indisponible ne passe jamais devant un artisan disponible.

Même règle dans `packages/core/src/matching.ts` (`isLocal`, `LOCAL_RADIUS_KM`) et dans
`app.match_artisans_core()`.

### 5. État d'une case, en équivalents d'artisans (ajout du 02/12/2026, F-227)

Depuis le point 3, une case compte aussi des artisans de passage, qui ne couvrent qu'un bout du
secteur. L'ancienne règle (« un seul artisan en retard met la case en retard ») rendait alors toutes
les cases en retard. L'état se calcule désormais en parts de secteur : une case est en retard dès que
l'équivalent d'un demi-artisan, et d'au moins un dixième de ses artisans suivis, est en retard ;
critique à partir de la moitié. Pour une case d'artisans d'un seul secteur, jusqu'à dix artisans,
rien ne change.

Les données de démonstration de l'administration (ADR 0423) reprennent la flotte cible : 15 métiers,
environ 540 artisans fictifs avec leur zone, objectif de lancement à 587.


- La page publique « Critères de classement » décrit la nouvelle règle. `TODO(legal)` : à faire
  valider avec le reste de la page (art. L111-7 du Code de la consommation).
- Un artisan à grande zone garde toutes ses demandes possibles, mais ne prend plus la place d'un
  local disponible. S'il n'y a pas de local, rien ne change pour lui.
- Les cases de Menton et des petits métiers reposent en partie sur des artisans venus d'ailleurs :
  la tour le montre (« Présent sur : … ») au lieu de les afficher vides.
- Le référentiel des communes est figé dans le code (163 lignes). À régénérer si MENAO ouvre un
  autre département : la présence par secteur ne vaut aujourd'hui que pour le 06.
- Points laissés ouverts : deux conseillers sur Nice (512 000 habitants, 5,8 fois Menton) ; métiers
  absents de la base (rénovation générale, vitrier, cuisiniste).
