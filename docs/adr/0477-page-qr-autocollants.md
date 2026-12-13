# 0477 — Page du QR code des autocollants (/go)

- Statut : accepté
- Date : 13/12/2026
- Fonctionnalité : F-281

## Contexte

Les autocollants MENAO (lot 109), collés à l'arrière des voitures des artisans et des
commerciaux, portent un seul QR code, imprimé en série. La personne qui le scanne peut être un
artisan ou un particulier : il faut une page qui les aiguille d'un geste. Maquette « Nuit »
validée le 13/12/2026.

## Décision

- Page statique `/go`, hors en-tête et pied du site : fond bleu nuit, « Bienvenue chez MENAO »,
  « Vous êtes… », deux grandes cartes avec photo. **Artisan** → `/pro` ; **Particulier** →
  accueil. Non indexée (`noindex`), mesure d'audience Umami comme le site public.
- Le QR code encode **`HTTPS://MENAO.FR/GO`** en majuscules : mode alphanumérique, version 2
  (25 × 25 modules) au lieu de 33 × 33 en minuscules, donc des carrés plus gros et un scan de
  plus loin. Les redirections de `next.config` ignorent la casse (une règle `/GO` → `/go`
  boucle) : la variante `/GO` est renvoyée en 308 par `proxy.ts`, avant toute lecture de session.
- Photos générées pour la page (artisan de dos devant son fourgon, appartement en travaux), sans
  visage, en WebP précompressé dans `public/images/go`.

## Conséquences

- Un seul fichier d'impression pour tous les autocollants ; l'origine (autocollant, commercial)
  n'est pas distinguée pour l'instant. Si besoin plus tard : d'autres chemins courts en
  majuscules (`/GO/A`…) gérés de la même façon.
- Changer la destination des cartes ne demande pas de réimprimer les autocollants.

## Complément (13/12/2026) : version ordinateur

À partir de `lg`, la page affiche deux grandes cartes photo côte à côte (WebP 800 × 1200 dans
`public/images/go/*-grand.webp`, chargées seulement sur ordinateur). La version téléphone est
inchangée (même balisage, masquée à partir de `lg`).
