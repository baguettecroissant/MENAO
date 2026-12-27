# ADR 0599 : L'assistante sur le terrain : dépense, équipe, itinéraire, appel (F-431)

- Statut : accepté
- Date : 2026-12-27

## Contexte

L'assistante (ADR 0590) tient l'agenda, les messages et les devis, mais quatre phrases dites tous les jours sur un chantier restaient sans suite : « j'ai pris 45 € de gasoil », « mets Léa avec Karim chez Camille », « emmène-moi chez Fabre », « appelle Camille ».

## Décision

- **Dépense (`noter_depense`)** : notée aussitôt et annulable, comme les autres gestes internes, si la demande de l'artisan en parle (sinon elle attend son accord). Le montant est celui payé, TVA comprise. **Le taux de TVA ne se devine jamais** : s'il n'est pas dit, la dépense est notée sans TVA, avec « TVA à compléter avec le ticket ». Rien n'est récupéré à tort. Patron seul, comme tout l'argent (ADR 0466).
- **Équipe (`affecter_equipe`)** : préparée, à confirmer, car les personnes ajoutées sont prévenues. L'équipe se lit avec le chantier (`voir_chantier`), chaque membre a un repère `E-…`. Patron et chef d'équipe.
- **Itinéraire** : un écran « itineraire » de plus dans les liens de la réponse. Le serveur y joint l'adresse du chantier ; le site ouvre Google Maps à côté de la discussion, l'application la carte du téléphone (Plans sur iPhone, Google Maps sur Android). Sans adresse, le lien mène à la fiche du chantier.
- **Appeler** : l'assistante ne téléphone pas. Elle donne le numéro, déjà cliquable.
- En base, `app.assistant_run` et `app.assistant_undo` gardent leur nom ; l'ancienne version devient `…_first` et reçoit tous les genres d'avant. Pas de recopie de trois cents lignes.
- Annuler ne détruit pas un travail fait depuis : une dépense qui a reçu sa pièce, ou une équipe changée à la main, ne bouge plus.

## Conséquences

- Migration `20270127100000_assistante_terrain.sql`, à installer avant de déployer `artisan-agent`.
- Neuf demandes de plus au banc d'essai (68) ; aperçu gratuit vert, pas encore jouées avec le vrai modèle.
- L'espace d'exemples montre la dépense dictée.
- Le bouton « Itinéraire » de l'agenda de l'application suit la même règle : Google Maps sur Android.
