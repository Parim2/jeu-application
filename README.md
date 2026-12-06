# Atelier : l'application de pilotage du jeu

Une page web qui affiche l'état du projet : les tâches, les questions en attente, les sessions de Claude, les fusions à relire, les notes de passation.

Ce dépôt ne contient que le code de l'application. Les données du projet restent dans le dépôt privé `jeu-conception-pilotage`, que l'application lit avec un jeton de lecture.

## Première version : lecture seule

- Elle lit GitHub et n'y écrit jamais.
- Le jeton est gardé dans le navigateur de chaque appareil, et n'est envoyé qu'à `api.github.com`.
- L'état d'une session arrive à chaque fin de tour, pas en direct.
- La branche principale fait foi : une branche n'ajoute que les fichiers qui n'y sont pas encore.

## Les fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | La page |
| `style.css` | L'apparence |
| `lib.js` | La lecture des fichiers du dépôt (tâches, questions). Sans page ni réseau, donc facile à tester |
| `app.js` | Les appels à GitHub et l'affichage |

Aucune installation, aucune étape de construction : GitHub Pages sert les fichiers tels quels.

## Ce qu'elle lit dans le dépôt de pilotage

| Chemin | Affiché dans |
|---|---|
| `pilotage/taches.md` (branche principale) | Tâches |
| `pilotage/decisions-en-attente/*.md` (toutes les branches) | À décider |
| `pilotage/etat/<branche>.json` (chaque branche) | Sessions |
| Les demandes de fusion ouvertes | Fusions |
| `pilotage/passations/*.md` (toutes les branches) | Passations |
| `pilotage/lecons/*.md` (branche principale) | Leçons |

## La suite prévue

1. Lecture seule. C'est cette version.
2. Modules déplaçables et dispositions enregistrées.
3. Écrire : répondre à une question, noter une idée, modifier une tâche.
4. Lancer des sessions depuis l'application.
5. Piloter aussi les sessions du PC.

## Ce qui a été vérifié

- Les fonctions de lecture, sur le vrai fichier des tâches et sur une question d'exemple.
- La page entière dans un navigateur simulé, face à un faux GitHub : toutes les rubriques s'affichent sans erreur.

## Ce qui n'a pas été vérifié

- L'affichage dans un vrai navigateur et sur un téléphone.
- Les appels au vrai GitHub avec un vrai jeton.
