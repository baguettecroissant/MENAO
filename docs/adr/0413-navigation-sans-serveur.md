# ADR 0413 — Navigation sans serveur dans l'espace pro (essai)

- Statut : essai accepté le 30/11/2026 (« lance l'essai »), sur « Mon profil » et la rubrique
  Argent. À généraliser si les mesures le confirment.
- Fonctionnalité : F-214. Suite des ADR 0405 à 0412.

## Constat

- Mesures du 30/11/2026 sur menao.fr, compte connecté, depuis Maurice :

  | Écran        | Première ouverture | Retour sur l'écran     |
  | ------------ | ------------------ | ---------------------- |
  | Devis        | 1,4 s              | instantané             |
  | Factures     | 0,7 s              | instantané             |
  | Dépenses     | 0,55 s             | instantané             |
  | Bibliothèque | 1,15 s             | instantané             |
  | Mon profil   | 1,5 s              | 1,5 s après 30 s       |

- Le mode appli (ADR 0405 à 0412) met les données en cache, mais chaque clic demande encore la
  page au serveur : 1,4 à 2,4 s par requête, même quand l'écran s'affiche depuis le cache.
- L'application native et Nailsy (autre produit de l'entreprise) sont réactifs parce que leurs
  écrans tournent sur l'appareil : le clic ne demande rien au serveur.
- Les 303 actions serveur portent les règles et les contrôles : les réécrire pour une
  application séparée (Vite) coûterait des mois, sans gain de plus pour l'utilisateur.

## Décision

1. **Un registre d'écrans** (`components/pro/app/screens/registry.ts`) : adresse, titre, droit
   demandé, code chargé à part, lecture des données.
2. **Un aiguillage dans la coque de l'espace** (`ScreenSwitch`) : pour une adresse du registre,
   le navigateur affiche lui-même l'écran, depuis le cache. Les autres adresses gardent la page
   préparée par le serveur.
3. **Le clic ne passe plus par le serveur.** Un clic sur un lien vers un écran du registre change
   l'adresse sur place (`history.pushState`, que Next suit pour `usePathname` et
   `useSearchParams`). Aucun lien n'est modifié : l'aiguillage intercepte le clic avant le
   routeur.
4. **Code et données chargés d'avance**, une fois l'espace affiché : la première ouverture d'un
   écran est aussi rapide que les suivantes.
5. **La page du serveur ne dessine plus rien pour ces adresses** : elle vérifie les droits et
   envoie les données au cache (`Seed`). Elle sert au premier chargement et après chaque
   enregistrement (`revalidatePath` relit la page, donc ses données). Les actions serveur sont
   inchangées.
6. **Lectures** : directement dans Supabase quand la lecture existe côté navigateur (devis,
   factures, dépenses, suivi, échéancier), sinon par une action serveur qui rend la vue
   (Bibliothèque, Mon profil).

## Sécurité

- Les droits restent vérifiés par la base (RLS) et par les actions serveur, comme pour
  l'application native.
- Un écran refusé à la place dans l'équipe n'est pas dans l'aiguillage de ce compte : le lien
  repasse par le serveur, qui redirige.

## Conséquences

- Au premier chargement d'une adresse du registre, le contenu arrive après le démarrage du code
  du navigateur (squelette d'abord), et non plus dans la page elle-même.
- Le titre de l'onglet est posé par l'aiguillage pendant la navigation sur place.
- Les onglets d'Argent sont affichés par les écrans, plus par la mise en page du serveur.
- Si l'essai est concluant : mêmes écrans pour le reste de l'espace pro, puis les espaces client,
  commercial et back-office. Les adresses à paramètre (`/pro/chantiers/[id]`) demanderont une
  correspondance par motif dans le registre.
