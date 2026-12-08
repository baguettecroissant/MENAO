# ADR 0456 — Comptes de démonstration

- Statut : accepté le 08/12/2026 (« go, numéro fictif pour Nolwenn »).
- Fonctionnalité : F-260, préparation du test de A à Z et de la vidéo de présentation.

## Contexte

Le test de A à Z entre un particulier et un artisan (puis la vidéo de présentation) se fait sur
staging avec des comptes de démonstration. L'artisan de démonstration est retiré du site public
(`masque_public`, ADR 0387) : il n'apparaît donc pas dans les résultats de recherche, et aucun
autre artisan du métier n'est proposé. Une recherche qui ne propose qu'un artisan, ou aucun, ne
montre pas MENAO tel qu'il sera. Les paiements Stripe sont aussi fermés jusqu'au lancement
(ADR 0387), ce qui bloque l'acompte et le solde du scénario.

## Décision

1. **Drapeau `demo` dans `app_metadata`** (CLAUDE.md règle 7) : posé par l'équipe, jamais par
   l'utilisateur ; un drapeau dans `user_metadata` est ignoré.
2. **Visibilité** : `app.artisan_is_visible` accepte une fiche retirée du site public quand
   l'artisan est un compte de démonstration (`app.is_demo_account`, lu sur `auth.users`) **et**
   que la session courante est une session de démonstration (`app.is_demo_session`, lue dans le
   jeton signé). Toutes les autres conditions restent exigées (dossier validé, abonnement actif,
   compte de paiement capable d'encaisser). Le public, les pages pré-générées (clé anonyme), les
   tâches planifiées et les comptes ordinaires ne voient rien de plus : une fiche de démonstration
   n'est jamais indexée ni proposée à un vrai particulier.
3. **Paiements** : les fonctions Stripe (`deposit-checkout`, `billing-checkout`, `billing-topup`,
   `billing-portal`, `connect-onboarding`) restent fermées avant le lancement, sauf pour un compte
   de démonstration (`paymentsOpenFor`). Le contrôle se fait après l'identification de
   l'utilisateur. Sur staging, Stripe est en mode test : aucun argent réel ne circule. Le site
   garde son ouverture fixée à la compilation (`NEXT_PUBLIC_MENAO_FULL_ACCESS`) : les
   démonstrations se font sur une version d'essai qui l'active.
4. **Données** : les artisans fictifs, leurs photos et le compte du particulier de démonstration
   sont créés par des scripts hors du dépôt (`supabase/scripts/demo-*`, jamais commités), avec un
   script de nettoyage. Identités fictives, numéro de téléphone réservé à la fiction par l'ARCEP.

## Conséquences

- Le drapeau ne doit être posé qu'en staging. En production, il rouvrirait les paiements du
  compte concerné en mode réel : ne jamais le poser sur un compte de production.
- Retirer une démonstration : enlever le drapeau `demo` (ou lancer le script de nettoyage) ; la
  session suivante ne voit plus les fiches retirées.
- Tests pgTAP : `204_comptes_demonstration.test.sql`.
