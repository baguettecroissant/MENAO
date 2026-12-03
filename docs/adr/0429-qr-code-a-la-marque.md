# ADR 0429 — QR code à la marque

- Statut : accepté le 03/12/2026 (maquette du lot 92, variante B : « go pour B avec le nouveau
  générateur »).
- Fonctionnalité : F-231.

## Contexte

Tous les QR codes du site sortent de `apps/web/src/lib/qr.ts` : code du conseiller, écran
« Montrer à l'artisan », cartes de visite, mémo, fiche de l'artisan, parrainage, codes de suivi,
lien vers l'application. Ils étaient dessinés en carrés noirs, comme partout ailleurs. Demande :
des QR codes qui « sortent du lot ».

L'ancien générateur (`toqr`) ne règle pas la correction d'erreur (niveau bas). Un symbole au centre
y consommait toute la marge : lisible à 5 modules dégagés sur 25, illisible à 7.

## Décision

- **Style** (`BrandQr`, `components/brand/brand-qr.tsx`) : modules bleu nuit liés entre voisins
  (seuls les coins libres sont arrondis, le code garde toute sa matière), trois yeux arrondis au
  bleu MENAO, symbole MENAO au centre dans une pastille blanche, fond blanc compris.
- **Générateur** : `uqr` 0.1.2 (sans dépendance, correction d'erreur réglable) remplace `toqr`.
  Correction haute (H, 30 %) ; le carré central fait environ 22 % du côté, soit moins de 6 % de la
  surface.
- **Très petit format** : le QR code de 12 mm au dos des cartes de visite utilise une version dense
  (`qrSvg(url, { withCompact: true })`, correction basse, sans symbole) pour garder des modules
  aussi gros qu'avant. Même style, sans le centre.
- La marge de 4 modules autour du code est conservée.

## Vérifications

Lecture par le décodeur d'Apple (Vision, le moteur de l'appareil photo de l'iPhone) sur quatre
adresses (33 à 53 modules) : pleine taille, 300 px, 124 px, flou et incliné, et abîmé (une bande
masquée et une zone effacée). Tout est lu. En image de 62 px, les codes de 41 modules et plus ne
sont pas lus : d'où la version dense pour ce format.

## Conséquences

- Une dépendance remplacée par une autre, de même poids.
- Les QR codes déjà imprimés restent valables : seules les adresses comptent, elles ne changent pas.
- Les codes ont plus de modules qu'avant (33 au lieu de 25 pour le lien d'un conseiller) : à taille
  égale, les modules sont plus petits. Sans effet aux tailles utilisées, hors le format de 12 mm
  traité ci-dessus.
