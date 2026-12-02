# ADR 0426 — Connexion en deux colonnes et en deux temps

- Statut : accepté le 02/12/2026 (maquette du lot 90 validée : « ok validé, go pour le code »).
- Fonctionnalité : F-228.

## Contexte

La page de connexion était une carte seule au milieu d'un écran vide, sous l'en-tête complet du
site. Quatre façons de se connecter y figuraient au même niveau (Google, Apple, mot de passe, lien
par e-mail), le lien de connexion étant relégué en bas de page. Rien ne disait où l'on arrivait.

## Décision

1. **Coque propre aux pages de connexion** (`AuthPage`) : les pages quittent la coque du site
   (`app/(auth)/`, mêmes adresses). En-tête réduit au logo et à « Retour au site ». Sur ordinateur,
   un panneau bleu nuit illustré à droite dit ce qui attend derrière ; sur téléphone, le formulaire
   seul. S'applique à la connexion, à l'inscription, au mot de passe oublié, au nouveau mot de
   passe, à la vérification de l'e-mail et à la fin d'inscription Google / Apple.
2. **Message selon l'origine** : `authAudience(next)` choisit la pastille (« Pour retrouver votre
   espace client », « Pour suivre votre demande », « Pour retrouver votre espace pro ») et le
   panneau. Présentation seulement : aucun droit n'en dépend.
3. **Connexion en deux temps** : Google et Apple côte à côte, puis l'adresse e-mail seule ; à
   l'étape suivante, le mot de passe ou « Recevoir un lien de connexion ». L'étape 1 ne consulte
   pas le serveur : la page ne dit jamais si un compte existe (pas de prénom affiché, même message
   pour le lien que l'adresse soit connue ou non). L'adresse reste dans le formulaire du mot de
   passe, pour les gestionnaires de mots de passe.
4. **Artisans** : ils se connectent sur la même page. La ligne du bas le dit et renvoie vers la
   présentation de l'espace pro. Depuis une page de l'espace pro, le panneau et le bouton « Créer
   un compte » sont ceux des artisans.

## Conséquences

- La page `/connexion/lien-magique` reste (liens existants), dans la nouvelle coque.
- Les actions serveur (`signIn`, `sendMagicLink`) ne changent pas.
- Le formulaire d'inscription garde ses champs (prénom, nom, téléphone, acceptation des CGU) : la
  maquette le montrait plus court, mais il sert aussi à l'envoi d'une demande.
- Illustration statique dans `public/images/connexion/`, servie telle quelle (règle 13).
- Tous les tests de bout en bout qui se connectent passent par « Continuer ».
