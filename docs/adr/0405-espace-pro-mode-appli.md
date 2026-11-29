# ADR 0405 — Espace pro en mode appli (lot R1 : socle et agenda)

- Statut : accepté. Demande du 29/11/2026 : « fais en sorte que MENAO soit comme tous ceux-là et
  Nailsy », après l'ADR 0404 et la comparaison avec les grands logiciels du secteur.
- Fonctionnalité : F-206. Lots suivants : R2 accueil et demandes, R3 chantiers et messages,
  R4 argent.

## Constat

- Après l'ADR 0404, chaque changement de vue de l'agenda (jour, semaine, mois, période suivante)
  redemandait encore la page au serveur : écran de chargement, puis tout l'agenda relu.
- Les logiciels les plus réactifs (et l'application MENAO) gardent les données dans l'appareil :
  l'écran change tout de suite, la mise à jour se fait en arrière-plan.
- Chaque page de l'espace pro faisait quatre allers-retours à la suite pour lire le compte (place
  dans l'équipe, fiche, charte, puis profil, abonnement, documents et absences).

## Décision

1. **Une seule lecture du compte** : la fonction `pro_space_context` (security definer, réservée
   aux comptes connectés) rend en un appel tout ce que `requireProSpace` lisait.
2. **Cache de données partagé** dans l'espace pro : TanStack Query (`QueryProvider` dans la mise
   en page). Ce qui a été lu une fois s'affiche aussitôt, puis se met à jour en arrière-plan ;
   frais 30 s, relu au retour sur l'onglet.
3. **Agenda en mode appli** (`AgendaApp`) :
   - le serveur prépare toujours le premier affichage (rapide, partageable, sans écran blanc) ;
   - changer de vue ou de période met l'adresse à jour dans le navigateur (`history.pushState`,
     reconnu par Next) sans redemander la page ; précédent/suivant et l'historique marchent ;
   - les périodes voisines sont lues d'avance, demandes et chantiers une seule fois ;
   - un déplacement s'affiche tout de suite et revient en arrière si l'enregistrement échoue ;
   - **en direct** : un changement de visite, de jour de travaux ou de créneau (téléphone, équipe,
     client) relit l'agenda (Supabase Realtime, tables ajoutées à la publication ; les règles
     d'accès filtrent ce que chacun reçoit).
4. **Lecture de l'agenda commune** (`agenda-data.ts`) au serveur et au navigateur, avec le client
   Supabase de chacun ; la période lue selon la vue est calculée dans `@menao/core`
   (`agendaLoadRange`).
5. Les liens de l'agenda ne sont plus préchargés par Next côté serveur en mode appli (moins
   d'appels de fonctions Vercel, spec §4.4). Les pages d'exemple gardent la navigation classique.

## Nouvelle dépendance

- `@tanstack/react-query` 5.107.1 (épinglée, publiée il y a plus de trois semaines) : la référence
  pour le cache de données côté navigateur, maintenue, ~13 ko compressés, sans service tiers. La
  réécrire à la main (déduplication, préchargement, invalidation, données précédentes pendant la
  lecture) coûterait plus cher et serait moins sûr. Elle servira aux lots R2 à R4.

## Conséquences

- Les données lues dans le navigateur passent par les règles d'accès (RLS), comme dans
  l'application ; aucune clé serveur côté navigateur.
- Après un enregistrement, la page est toujours relue par le serveur (`revalidatePath`) et ses
  données remplacent celles du cache : pas deux vérités.
- Hébergement : rien de propre à Vercel ; Realtime est un service Supabase déjà utilisé par les
  messages.
