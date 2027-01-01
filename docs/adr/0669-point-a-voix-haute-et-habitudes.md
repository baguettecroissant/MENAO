# ADR 0669 — Le point à voix haute, les habitudes et Manon hors de MENAO (F-510)

Date : 1er janvier 2027. Statut : accepté (maquette validée le même jour).

## Contexte

L'assistante écrit déjà un point le matin et un point le soir. Beaucoup d'artisans ne les lisent pas :
le soir ils conduisent, le matin ils chargent. Or ce qu'ils racontent en deux minutes (fait, acheté,
promis) est ce qui manque pour écrire un devis, ranger une dépense ou prévenir un client.

## Décision

1. **Elle appelle dans MENAO, jamais par le réseau téléphonique.** Le point du soir et celui du matin ont
   chacun leur réglage : « Elle m'écrit » ou « Elle m'appelle ». Les appels sont éteints au départ. Les
   allumer dans ses réglages est le geste de l'artisan demandé par l'ADR 0667 : il est appelé à l'heure
   qu'il a choisie, sur son propre compte, et aucun client n'est concerné.
2. **Une seule sonnerie par moment et par jour**, en base (`unique (user_id, moment, jour)`). Refusé ou
   manqué, elle écrit le point comme avant. Elle ne sonne ni le week-end, ni un jour
   férié, ni pendant un rendez-vous ou une absence, ni s'il reste moins de trois minutes de voix.
3. **Le matin, elle n'appelle que s'il y a une décision à prendre** (temps qui empêche un chantier,
   demande qui expire, devis lu plusieurs fois). Sinon elle écrit la journée.
4. **Rien ne part pendant l'appel.** Elle range et prépare ; l'artisan valide ensuite dans « C'est prêt »,
   une carte à la fois. Vers un client, il reste le temps d'annuler. Un devis garde sa case « j'ai
   vérifié » (ADR 0552, 0663).
5. **Formule** : l'appel utilise les minutes de voix, donc dès Premium, pour le patron et les chefs
   d'équipe. Les habitudes sont dans les trois formules.
6. **Habitudes** : une consigne et un rythme (jours de la semaine, jour du mois, chaque jour de chantier,
   tant de mois après un chantier). Elle la fait à l'heure dite avec les mêmes outils et les mêmes
   interdits que dans la discussion.
   Pour la faire quand l'artisan n'est pas là, `artisan-prepare` ouvre une session au nom de la personne,
   sans e-mail envoyé, et `artisan-agent` travaille avec cette session : la base applique donc ses droits
   et ses politiques RLS, au lieu de la clé de service qui les ignore. Seule la base désigne l'habitude à
   faire. La session est notée dès l'ouverture, refermée à la fin, et fermée d'office après sept minutes.
   La dernière connexion affichée reste celle de la personne, et une réinitialisation de mot de passe
   demandée depuis moins d'une heure fait attendre l'habitude, pour ne pas annuler son lien.
7. **Ce dont elle parle est lu en base** au moment de sonner, jamais fourni par l'écran.
8. **Lui parler sans ouvrir MENAO** : widget d'écran d'accueil et d'écran verrouillé, bouton (écran
   verrouillé, centre de contrôle, bouton Action) et Siri sur iPhone ; tuile du volet sur Android. Un
   toucher ouvre l'application sur l'écoute. Le lien `menao://pro-assistante?parler=1` ne fait rien
   d'autre : il ne porte ni question ni consigne, car n'importe quelle page peut ouvrir un lien.
   En formule Base, il ouvre la dictée.

## Données

- Les appels sont effacés après 90 jours. Aucun son n'est gardé.
- Le widget ne reçoit que le prénom de l'assistante, son portrait et le nombre de choses prêtes. Ce
  nombre est mis à jour quand l'application est ouverte, et il disparaît après douze heures pour ne pas
  mentir. Tout est effacé à la déconnexion.

## Conséquences

- Rejouer `artisan-agent`, `artisan-prepare` et `notify` après la migration `20270303090000`.
- Le widget, le bouton et la tuile sont du code natif : ils demandent une nouvelle version de
  l'application. Sur une version plus ancienne, la carte d'aide n'apparaît pas.
- iOS et Android n'acceptent qu'un dessin d'une couleur sur un bouton ou une tuile : le visage de
  l'assistante n'est que sur les widgets.
- Hors de ce lot : l'écran de la voiture (CarPlay, accord d'Apple à demander), la sonnerie plein écran
  quand l'application est fermée, et une réponse de Siri sans ouvrir MENAO.
