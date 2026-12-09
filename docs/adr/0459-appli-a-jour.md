# ADR 0459 — Appli à jour sans tirer pour actualiser (F-263, lot 2 du test de A à Z)

Date : 09/12/2026 · Statut : accepté

## Contexte

La première passe du test de A à Z a relevé seize points où l'appli (artisan comme particulier)
montrait un état périmé : demande acceptée restée « Nouvelle », fiche figée après la signature du
client, cloche sans pastille, agenda resté sur l'ancien jour, frise sur « Signé » après
l'acompte, pastille des avis fausse, et sur le site le chat « Demander à MENAO » qui attendait
plus d'une minute une réponse déjà prête (points 19, 25, 28, 52, 54, 55, 57, 58, 64, 67, 83, 85,
93, 97, 111 et 122).

## Décisions

1. **Signal « en direct » unique** (`live-signal.ts`, `LiveProvider`) : un canal Supabase Realtime
   par utilisateur écoute les tables déjà publiées, plus `notifications`, `invoices` et `reviews`
   (migration `20261209120000_appli_en_direct`) ; la RLS filtre ce que chacun reçoit. Chaque
   changement, et chaque retour de l'appli au premier plan, émet un signal regroupé (400 ms).
   L'écran affiché (`useFocusData`) se relit, les pastilles aussi, et les préchargements récents
   sont oubliés pour ne pas réafficher une donnée d'avant le changement.
2. **Tirer pour actualiser partout** : la fiche de suivi passe enfin `onRefresh` ; la comparaison
   « mêmes données » lit le contenu des `Map` (elles s'écrivaient `{}` en JSON, d'où des écrans
   jamais redessinés).
3. **Agenda** : un rendez-vous ou un créneau enregistré à une autre date, l'agenda y va au retour
   (`agenda-jump.ts`, valable une minute).
4. **Devis envoyé depuis le site** : l'aperçu et l'envoi de l'appli reviennent à la fiche au lieu
   d'ouvrir un brouillon vide ; la carte du devis apparaît dans le fil de la conversation de
   l'appli, comme sur le site (« Lire et signer » côté client, « Voir le devis » côté artisan).
5. **Libellés qui suivent l'état** : carte « Devis signé / refusé », étape de la frise nommée
   « Acompte reçu » ou « Date fixée » ; notifications au nom d'affichage de l'artisan partout.
6. **Chantier du jour** : quand deux éléments se chevauchent, le dernier commencé est « en
   cours » et devient le chantier du jour (core, `artisanDay`).
7. **« Déclarer le chantier terminé »** : le bouton disparaît aussitôt, un message confirme ; une
   photo ajoutée depuis la feuille ne la ferme plus.
8. **Chat des plans (site)** : plus de `revalidatePath` dans la réponse ; pendant l'attente la
   conversation enregistrée est relue toutes les 6 s et la réponse s'affiche dès qu'elle est en
   base, même si l'appel tarde ou se coupe.

## Conséquences

- Plus de connexions Realtime (une par appli ouverte) : volume faible, compris dans l'offre
  Supabase actuelle.
- Les écrans se relisent plus souvent ; la comparaison des données évite de les redessiner quand
  rien n'a changé.
