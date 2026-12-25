# 0547 — Devis, avenants et factures : une saisie plus rapide, une mise en page reprise (F-377)

Date : 25/12/2026 · Complète les ADR 0479 (éditeur « élite »), 0480 (carnet de clients), 0482 (facture libre et
avoir), 0488 (avenant) et 0499 (modèles de document).

## Contexte

Tout existait déjà : dictée, brouillon automatique, bibliothèque, marge, avenants, factures libres, situations. Mais
faire un devis demandait trop de gestes : un formulaire complet pour chaque ligne, plusieurs chemins pour aller
chercher un article, l'ordre des lignes mêlé à la lecture, des réglages rares au milieu de la page. Sur la
facture libre, un nouveau client obligeait à quitter l'écran et à perdre sa saisie. Sur le PDF, la facture n'avait
pas les colonnes du devis, un retour à la ligne dans le détail d'un ouvrage s'imprimait « ? », un montant pouvait
être coupé en deux, et un titre de partie rester seul en bas de page.

## Décision

**Écrire une ligne d'une traite.** « 3 prises Legrand à 22,50 € » remplit la quantité, la désignation et le prix ;
« 12 m² de faïence » choisit l'unité. La lecture est faite sur place (`parseQuickLine`), sans IA ni réseau. Une
quantité accepte un calcul (« 2 × 3,5 + 1 »). Sous le champ, au plus cinq propositions : la bibliothèque et les
lignes des derniers devis, les plus utilisées d'abord.

Un nombre qui peut être autre chose qu'une quantité (« 2 couches », « benne 8 m³ », « BA13 ») n'est jamais deviné :
la ligne s'ouvre, la quantité reste à confirmer. Mieux vaut une question qu'un devis faux.

**Une seule feuille de saisie, un seul panneau d'articles.** La même pour le devis, l'avenant et la facture libre.
Toucher une ligne l'ouvre. On la déplace par sa poignée ou son menu sur le site, dans un mode à part dans
l'application. « Annuler » reste proposé quelques secondes après une suppression, plutôt qu'une question avant.

**Le total reste visible**, avec « il manque un prix » tant qu'une ligne est à chiffrer. La marge, les coûts, la
remise, la retenue et la note se rangent dessous, ouverts seulement s'ils servent.

**Dictée** : les lignes entendues s'ajoutent tout de suite, une ligne sans prix arrive « À chiffrer » et bloque
l'envoi. Le texte dicté est gardé si l'on ferme la feuille.

**Facture libre** : on tape un nom ; s'il n'est pas dans le carnet, le client se crée sur place. Une fois émise, la
facture propose aussitôt son PDF (aucun e-mail ne part au client).

**Rien ne se perd** : devis et avenant s'enregistrent une seconde après la dernière modification, et avant de
quitter l'écran ; revenir en arrière ne montre plus une ancienne copie. Quand le réseau manque :

- l'écran garde ce qu'il montre et l'enregistrement repart tout seul toutes les cinq secondes ; sur le site, une
  action qui n'atteint pas le serveur devient un message (`reachServer`), plus la page d'erreur ;
- un avenant dont l'enregistrement a échoué ne part ni à l'envoi ni à la signature ;
- un premier envoi resté sans réponse retrouve le brouillon qu'il avait peut-être créé, au lieu d'en créer un second ;
- les coûts et l'origine « À chiffrer » font partie de l'enregistrement : s'ils échouent, le devis n'est pas dit
  « Enregistré ».

**Le même devis sur deux appareils** : au retour sur l'écran, l'éditeur relit le devis. S'il a été complété ailleurs,
il repart de ces lignes, sauf si quelque chose est en train d'être saisi. Une lecture partie avant un enregistrement
ne compte pas : elle ramènerait les lignes d'avant.

**Documents PDF** (devis, factures, avoirs, avenants ; trois modèles, six couleurs) :

- la facture libre et la facture de solde ont les colonnes du devis (quantité, unité, prix unitaire, TVA), avec les
  parties, leurs sous-totaux et les avenants signés ;
- les colonnes de chiffres prennent la place de leur contenu, la désignation tout le reste ;
- l'échéancier (ou le règlement) se place à côté des totaux, les notes et les mentions à côté de « Bon pour accord » :
  un devis courant tient plus souvent sur une page ;
- les coordonnées de l'entreprise sont regroupées, un logo carré se place à gauche du nom ;
- à partir de la page 2, le nom de l'entreprise et le numéro du document sont rappelés en haut, avec les colonnes ;
- un titre de partie ne reste pas seul en bas d'une page, ni un sous-total ou le total seul en haut de la suivante ;
  un détail très long continue sur la page d'après ;
- un montant et un IBAN ne sont jamais coupés ; les retours à la ligne d'un détail sont gardés ; « 1er janvier » et
  non « 1 janvier » (aussi dans les e-mails et les SMS) ; les signes courants absents de la police du PDF (≥, ⌀, −…)
  ont leur équivalent.

Mêmes mots, mêmes mentions, même ordre de lecture qu'avant. « Classique bleu » n'est donc plus identique au dessin
d'avant l'ADR 0499, qui le garantissait. Les documents déjà envoyés sont figés : ils ne changent pas.

## Technique

- `packages/core` : `quote-entry.ts` (saisie d'une traite, propositions, ordre et parties), `person-name.ts` (client
  tapé d'une traite), quantités calculées dans `quote.ts`.
- `packages/documents` : `pdf-table.ts` (tableau et totaux : des morceaux de hauteur connue, liés entre eux par
  `keep`), `pdf-theme.ts` (en-têtes, encadré, rappel), `pdf-ending.ts` (accord, pied de page), `pdf-recording.ts`
  (dessin enregistré, pour l'aperçu et les essais).
- `test/document-layout.test.ts` relit la place de chaque texte : aucun chevauchement, rien hors des marges, dans les
  trois modèles, avec des textes très longs et des premières parties de 1 à 46 lignes.
- Site : les articles arrivent par `GET /pro/bibliotheque/articles` après l'affichage de l'éditeur, jamais avant.
- Aucune migration, aucune dépendance, aucune règle de calcul modifiée.

Quatre comportements ne se voient que sur un vrai iPhone (vérifiés dans le simulateur, à garder en tête) :

- `KeyboardAvoidingView` fait sauter une feuille déjà animée par Reanimated : `BottomSheet` suit le clavier avec
  `useKeyboardHeight` ;
- en quittant un champ, iOS valide la correction du mot commencé : un article choisi pendant la frappe serait
  réécrit (« pose »). `quote-line-sheet.tsx` ignore ce texte jusqu'au retour dans le champ (Safari n'a pas ce défaut) ;
- remplacer le texte d'un champ entièrement sélectionné laisse le curseur au mauvais endroit : `setSelection` après
  le rendu ;
- `react-native-svg` garde l'inclinaison d'un texte dont `transform` disparaît : le filigrane a sa propre clé.

## Limites

- Deux personnes qui modifient le même devis au même instant : la dernière enregistrée l'emporte, sans avertissement.
- Les PDF sont fabriqués par les Edge Functions (`generate-pdf`, `signature-create`, `accountant-export` et celles
  qui utilisent `_shared/quote-pdf.ts` ou `_shared/invoice-pdf.ts`) : la nouvelle mise en page n'arrive en
  production qu'une fois ces fonctions redéployées.
- Dans l'application, visible à la prochaine version envoyée aux magasins d'applications.
- Les cadres de signature gardent leur place exacte dans « Bon pour accord » (essai réel, ADR 0022).
- `TODO(legal)` inchangés (mentions, retenue de garantie, présentation du solde après avenants).
