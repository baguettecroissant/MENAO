# ADR 0600 : une seule Manon, au téléphone et dans MENAO (F-432)

- Statut : accepté (accord de l'utilisateur le 27/12/2026)
- Date : 2026-12-27

## Contexte

Manon était « votre secrétaire » sur le site et dans le comparatif des formules, « Claire » par défaut quand elle décrochait au téléphone, et « votre assistante » dans l'espace de l'artisan depuis la F-422. Trois présentations pour un même service. L'utilisateur a demandé le 27/12/2026 que l'offre soit clarifiée : la secrétaire qui répond au téléphone et l'agent à qui l'artisan demande tout sont la même personne.

## Décision

1. **Un nom, un titre** : Manon, « votre assistante personnelle ». Répondre au téléphone est une de ses missions.
2. **Dans MENAO pour toutes les formules, au téléphone avec Premium et Ultimate.** Aucun prix, plafond ni droit ne change : l'assistante écrite est déjà ouverte à toutes les formules (ADR 0590).
3. **Comparatif et cartes** (migration `20270130100000_manon_assistante.sql`) : rubrique « Manon, votre assistante personnelle », ligne « Manon dans MENAO » cochée partout, « Manon au téléphone », « Lignes téléphoniques » ; la carte de Base cite Manon.
4. **Sa page** (`/pro/secretaire-telephonique`, adresse gardée pour les moteurs de recherche) : une section « Dans MENAO, vous lui demandez, elle le fait », qui dit qu'elle est une intelligence artificielle, ce qu'elle fait aussitôt et ce qui attend l'accord de l'artisan.
5. **Voix par défaut renommée** : « Claire » devient « Manon ». La clé `claire` ne change pas (enregistrée en base, nom de l'extrait) ; l'extrait ne dit aucun prénom. Lucie, Marcel et Alexandre restent au choix.

## Conséquences

- La migration passe **avant** le site : la page de Manon lit ses lignes par leur libellé.
- Ces textes ne vont en ligne qu'une fois l'assistante en service en production (migrations 0590 et suivantes) : ne pas annoncer ce que l'artisan ne trouve pas encore (faite le 27/12/2026).
- `voice-assistant` et `voice-session` sont à redéployer après la fusion : le prénom de la voix par défaut est dit dans la première phrase.
- Reste à décider : montrer dans l'espace le prénom de la voix choisie (Lucie, Marcel, Alexandre) à la place de Manon.
