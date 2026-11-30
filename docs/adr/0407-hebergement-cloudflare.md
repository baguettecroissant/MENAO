# ADR 0407 — Hébergement du site web sur Cloudflare Workers

- Statut : accepté le 29/11/2026 (« tu peux migrer, ça fonctionne bien »), après un essai en ligne
  sur `menao-web.menao.workers.dev`.
- Fonctionnalité : F-208. Applique la règle 13 (« déployable sur Cloudflare via OpenNext »).

## Constat

- Sur Vercel, la facture suit le trafic, robots compris : requêtes CDN, bande passante,
  transfert depuis l'origine, appels de fonctions. Les 52 sites voisins du même propriétaire
  coûtent environ 91 $/mois, surtout à cause des robots. Pour MENAO, l'estimation est de
  25 à 45 $/mois au lancement et de 700 à 900 $/mois avec 5 M de pages vues.
- Sur Cloudflare Workers : 5 $/mois avec 10 M de requêtes incluses, et les fichiers fixes et la
  bande passante sont gratuits. Le DNS est déjà chez Cloudflare.

## Décision

1. **Site web sur Cloudflare Workers**, avec l'adaptateur OpenNext (`@opennextjs/cloudflare`),
   dans un compte Cloudflare dédié à MENAO. La base, les fichiers et les fonctions restent chez
   Supabase.
2. **Pages publiques en cache** : cache des pages dans R2, avec une copie proche du visiteur ;
   relecture en arrière-plan par une file (Durable Object) ; `revalidatePath` partagé entre
   instances grâce à D1. Sans ce cache, chaque page était recalculée (0,3 à 4,6 s) ; avec lui,
   5 à 20 ms.
3. **Calcul placé près de la base** (`placement: smart`) : une page de l'espace pro fait
   plusieurs lectures dans Supabase.
4. **Environnement de déploiement indépendant de l'hébergeur** (`MENAO_DEPLOY_ENV`, lu par
   `lib/deploy-env.ts`) pour l'indexation, la mesure d'audience, les brouillons et la CSP.
   `VERCEL_ENV` reste lu pendant la transition.
5. **Vidéos de plus de 25 Mo** (taille maximale d'un fichier sur Workers) servies depuis R2
   (`menao-media`) sur `media.menao.fr`, sans frais de bande passante :
   - la construction Cloudflare pose `NEXT_PUBLIC_MEDIA_ORIGIN` ;
   - `public/.assetsignore` évite d'envoyer ces fichiers au Worker ;
   - Vercel les sert encore depuis `public/` pendant la transition ; on les retirera après la
     bascule.
6. **Déploiement à chaque fusion sur main** (GitHub Actions, `deploy-cloudflare.yml`), inactif
   tant que le jeton Cloudflare n'est pas dans les secrets du dépôt. Les variables publiques
   sont des variables du dépôt ; le code des testeurs est un secret, posé aussi dans le Worker.
7. **Aucun secret côté serveur** dans le site : tout ce qui est sensible reste dans les
   fonctions Supabase.

## Bascule (faite le 30/11/2026)

État :
- zone menao.fr déplacée dans le compte MENAO, serveurs OVH changés pour alec et hattie, sans DNSSEC ;
- routes `menao.fr/*` et `www.menao.fr/*` vers le Worker, avec les enregistrements proxifiés (retour à Vercel : les repasser en « DNS only ») ;
- redirection 301 de www vers menao.fr (règle Cloudflare) ;
- media.menao.fr branché sur R2 ;
- adresse workers.dev coupée.

Étapes prévues :

1. Déployer depuis GitHub sur l'adresse de test, puis vérifier.
2. Ajouter menao.fr au compte MENAO, vérifier un par un les enregistrements recopiés (Google
   Workspace : MX, DKIM, SPF, DMARC ; Resend ; Vapi…), puis changer les serveurs DNS chez OVH
   (DNSSEC coupé avant).
3. Brancher menao.fr, www et media.menao.fr sur le Worker et le stockage, puis couper
   l'adresse workers.dev.
4. Garder le projet Vercel deux semaines pour pouvoir revenir en arrière, puis le fermer.

## Conséquences

- Proxy de Next 16 (sous Node) : pris en charge par OpenNext, encore marqué « expérimental ».
  À surveiller à chaque mise à jour.
- Taille du code serveur : 36,8 Mo sur 64 Mo autorisés. Leviers si besoin : alléger les
  dépendances, déplacer vers les fonctions Supabase, couper en deux Workers.
- Offre Workers payante (5 $/mois) nécessaire en production : l'offre gratuite limite le calcul
  à 10 ms par page.
- Nouvelles dépendances de développement : `@opennextjs/cloudflare` 1.20.16 et `wrangler`
  4.160.1, épinglées et publiées depuis plus de deux semaines. Ce sont les outils officiels
  pour Next.js sur Workers.
