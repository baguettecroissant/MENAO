# 0648 — L'équipe du jour, les consignes et la météo des chantiers

- Date : 2026-12-30
- Statut : acceptée
- Fonctionnalité : F-487 (suite de F-483, F-485 et F-486)

## Contexte

Le patron répète chaque matin au téléphone qui va où et quoi prendre. L'ouvrier, lui, ouvrait MENAO sur
une liste de chantiers sans heure ni adresse. Et la pluie se découvrait le jour même.

## Décision

- **Ma journée** pour l'ouvrier : l'heure, le chantier, l'adresse, l'itinéraire, la photo, ce qu'il a à
  faire. Le soir, demain passe devant.
- **Consignes** : une phrase, une personne, un jour, un chantier au besoin. Elle arrive sur le téléphone,
  se coche, et se renvoie avec un mot. Donnée depuis l'accueil, le chantier, ou en parlant à l'assistante.
- **Votre équipe** pour le patron et les chefs : qui est où aujourd'hui et demain, ce qui est fait. Le
  point du matin et celui du soir en parlent aussi.
- **Météo** : prévisions ouvertes du Deutscher Wetterdienst (MOSMIX, CC BY 4.0, source affichée), lues
  trois fois par jour pour les seules stations utiles, gratuites et sans compte. Elles sont ramenées aux
  heures de chantier : pluie, vent, gel.
- **Chantier dehors menacé** : l'assistante prévient deux jours avant et propose le premier jour sec et
  libre. Le titre et le métier disent si un chantier est dehors ; dans le doute, elle se tait.

## Garde-fous

- Rien ne se décale seul : l'artisan ouvre, choisit et prévient son client.
- Un ouvrier ne voit que sa journée et ses consignes, sans montant (RLS et fonctions). Seul
  l'encadrement donne ou retire une consigne.
- Une consigne ne part pas la nuit : l'avis attend le matin.
- Aucune adresse ne sort de MENAO : la station la plus proche se choisit en base.
- Une prévision de plus de 36 heures ne déclenche plus d'avis.

## Conséquences

- Tables `weather_stations`, `weather_days`, `team_instructions` ; fonction `weather-sync` et tâche
  planifiée `menao-meteo`.
- Caps et îles sont écartés des stations : le vent y est bien plus fort que dans les villes voisines.
