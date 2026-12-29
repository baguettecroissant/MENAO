# ADR 0623 : une seule personne, partout, dans l'espace artisan

Date : 29/12/2026. Fonctionnalité : F-459. Remplace le troisième point de l'ADR 0618 (le nom de
l'assistante ne dépendait pas de la voix au téléphone).

## Contexte

L'artisan avait deux personnages : « votre secrétaire », dont il choisissait la voix (Manon, Marine, Max
ou Jules), et « Manon », l'assistante écrite, toujours la même. Qui avait choisi Jules au téléphone
parlait à Manon dans son espace. Rien ne disait que c'était la même aide.

## Décision

- **Un choix, partout.** La personne choisie a le même prénom, le même visage et la même voix à l'écrit,
  dans l'appel « devis » et au téléphone, sur le site et dans l'appli. Aucun choix : Manon.
- **Une source.** Le choix reste `secretary_settings.voice`. `my_team_context()` le donne à toute
  l'entreprise, ouvrier compris ; `assistantOf(clé)` (`packages/core`) en tire le prénom, le genre et les
  accords. Les écrans le lisent par `useAssistant()`, jamais autrement.
- **Dans toutes les formules.** `save_assistant_voice` n'écrit que ce choix : la formule Base, sans
  réponse au téléphone, choisit aussi sa personne, sur la page des appels. Patron ou chef d'équipe.
- **Les mots.** « Secrétaire » disparaît de l'espace artisan. La rubrique s'appelle « Appels », la
  fonction « la réponse au téléphone », la personne par son prénom, « votre assistant(e) » dessous.
- **Ce que l'artisan fait retenir** et qui compte au téléphone s'ajoute aussi aux consignes d'appel, avec
  son accord. Les notes privées de l'assistant ne sont jamais données telles quelles à la voix qui parle
  aux appelants.
- **E-mails, notifications et transfert d'urgence** : ni prénom ni « secrétaire ». L'envoi ne connaît pas
  le choix ; une phrase neutre est juste pour tout le monde.

## Ce qui ne change pas

Le site public et les formules (« Manon au téléphone »), l'équipe MENAO, les adresses des pages
(`/pro/secretaire`), les noms des tables et des fonctions.

## Conséquences

- La migration `20270201130000` passe avant ou avec le site. Sans elle, le site montre Manon et le choix
  en formule Base échoue proprement.
- Les pages intégrées à l'appli (appel d'essai, appel « devis ») reconnaissent la personne à la voix que
  `voice-session` renvoie.
- La consigne de l'assistante Vapi « Devis artisan » se nomme encore Manon. La voix, les premiers mots et
  les variables `prenom`, `assistant_e` et `genre` partent déjà avec l'appel : il reste à les utiliser
  dans la consigne, chez Vapi.
