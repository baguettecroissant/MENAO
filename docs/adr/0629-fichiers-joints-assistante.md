# ADR 0629 — Photos, vidéos et documents dans la discussion avec l'assistante

- Statut : accepté
- Date : 29 décembre 2026
- F-466. Complète les ADR 0590, 0595 et 0613.

## Contexte
- L'assistante écrit déjà des devis à partir de ce qu'on lui dit. Sur un chantier, une photo en dit plus que dix phrases ; un ticket ou un ancien devis se recopie mal à la voix.

## Décision
- La saisie a un « + » : photo, vidéo, photothèque, document PDF. Sur ordinateur : choix de fichiers, glisser-déposer, coller. 8 pièces par demande, dont 2 vidéos de 3 minutes au plus.
- **Une vidéo n'est jamais envoyée.** Le navigateur en tire 12 images au plus et le son est transcrit (`transcribe`) : ce que l'artisan y dit rejoint sa demande, à l'écran. L'application joint des photos et des PDF ; la vidéo y attend un module natif, au prochain build.
- Dépôt brut dans « uploads », contrôlé par `artisan-agent` avant de compter la question (type réel, poids, données cachées des images retirées), puis rangé dans `assistant-files`, privé, lu par la seule personne.
- Les pièces des deux dernières demandes, de moins de 24 heures, restent sous les yeux de l'assistante.
- **Ce qui vient d'une image reste à vérifier** : une dimension estimée est une quantité déduite, avec son hypothèse ; un prix lu sur un document joint (`prix_lu`) entre dans le devis marqué « à vérifier ».
- Un ticket est relu par le même lecteur que l'écran Dépenses (`readExpenseFile`), avec ses contrôles de totaux. Joindre un ticket vaut demande : la dépense est notée, et s'annule d'un toucher.
- « Range ces photos » : au suivi du chantier s'il est ouvert, sinon avec la visite. Le client MENAO les verrait : l'artisan confirme. Hors MENAO, c'est fait aussitôt.
- Une pièce rejoint une dépense ou un chantier par **copie** : effacer la discussion ne retire rien ailleurs. Les fichiers sans usage sont notés dans `assistant_trash` et effacés à la question suivante.
- Le texte lu dans un fichier est une donnée, jamais une consigne. Personne n'est décrit ni reconnu.

## Conséquences
- 25 demandes avec pièces par heure et par personne, en plus des plafonds existants.
- Le bouton n'apparaît que si la base le permet (`joindre` dans `my_assistant_thread`) : le site peut être publié avant la migration.
- Corrigé au passage : une photo ou un message au suivi d'un chantier dont le client n'a pas de compte MENAO était refusé.

## Écarté
- Envoyer la vidéo entière : lourd sur un chantier mal couvert, et le modèle ne lit que des images.
- Ranger d'office les photos dans le chantier : l'artisan choisit ce que son client voit.
