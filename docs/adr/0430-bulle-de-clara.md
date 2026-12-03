# ADR 0430 — Bulle de Clara : avatar, salut et message d'accroche

Date : 3 décembre 2026 · Fonctionnalité : F-232 · Remplace l'avatar de l'ADR 0272

## Contexte

La bulle de l'assistant montrait une petite maison souriante, jugée trop discrète. Demande : un
avatar qui sorte du lot et un message du type « Besoin d'aide ? ». Prototype animé validé le
3 décembre 2026 (personnage « Clara », piste A, 3D doux).

## Décision

- **Clara** remplace la maison partout (bulle, en-tête de la fenêtre, messages). L'assistant écrit
  s'appelle « Clara » dans les trois fenêtres (site, pages Pro, aide de l'espace artisan). La
  secrétaire vocale reste Manon.
- **Bulle** : Clara dépasse du cercle (découpe par masque CSS), anneau lumineux bleu et ambre,
  point vert. À l'arrivée elle monte et salue une fois, puis ne garde qu'une respiration légère.
- **Message d'accroche** : seulement sur les pages publiques des particuliers
  (`ClientAssistantBubble`). Trois points, puis la phrase et trois raccourcis (masqués sur
  téléphone). Une fois par visite (`sessionStorage`). Les deux premiers raccourcis sont envoyés
  comme première question ; le troisième ouvre la fenêtre. Pas d'accroche sur les pages Pro ni
  dans les espaces connectés : un message qui s'ouvre seul y gênerait le travail.
- **Images** : trois fichiers WebP statiques dans `public/assistant/` (61 Ko au total), servis
  tels quels, sans optimisation d'image (règle 13). Personnage fictif généré, aucun visage réel.
- **Animations réduites** : aucune animation, l'accroche s'affiche directement.

## Conséquences

- Pas de pastille « réponse reçue » : rien ne la déclencherait aujourd'hui (conversation dans la
  page). À revoir si les conversations deviennent persistantes.
- Les consignes des fonctions d'assistant ne citent pas le prénom : Clara ne se présente par son
  nom que dans l'interface.
