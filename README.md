# Atelier : l'application de pilotage du jeu

Une page web qui affiche l'état du projet : les tâches, les questions en attente, les sessions de Claude, les fusions à relire, les notes de passation.

Ce dépôt ne contient que le code de l'application. Les données du projet restent dans le dépôt privé `jeu-conception-pilotage`, que l'application lit et écrit avec un jeton.

## Ce qu'elle fait

- Elle lit GitHub : tâches, questions, sessions, fusions, passations, leçons, idées.
- L'accueil est fait de modules, rangés en dispositions : Aujourd'hui, Conception, Construction, Revue de la semaine, Téléphone.
  - « Modifier la disposition » permet de déplacer un module (en le glissant, ou avec « Avancer » et « Reculer »), de changer sa largeur, sa hauteur, son thème et sa luminosité, d'en ajouter ou d'en retirer.
  - « Détacher » ouvre un module seul dans sa propre fenêtre, pour le second écran.
  - Les dispositions sont gardées dans le navigateur de chaque appareil, jamais dans le dépôt.
  - Sur le téléphone, la disposition « Téléphone » est choisie d'office, avec une barre d'onglets en bas.
- Avec un jeton d'écriture, elle écrit aussi :
  - la réponse à une question (une option, une note, ou « garder en réflexion »), dans le fichier de la question, sur la branche où il se trouve ;
  - une idée, à la fin de `pilotage/idees.md`, sur la branche principale ;
  - l'état d'une tâche, dans `pilotage/taches.md`, sur la branche principale ;
  - la fiche d'une tâche (« Préciser… ») : un texte et des pièces jointes pour la session, dans `pilotage/fiches/`, sur la branche principale. Le produit de la tâche s'y change aussi, et son nom tant qu'elle n'a jamais été lancée ;
  - l'acceptation d'une fusion, après une confirmation à chaque fois, avec la suppression de la branche si la case reste cochée.
- Avec le même jeton, elle lance une session Claude pour une tâche : « Lancer… », choix du profil (modèle et effort), puis « Lancer la session ». Elle démarre le programme GitHub « Lancer une session » du dépôt de pilotage, qui appelle Claude. Le jeton de Claude reste dans un secret GitHub et ne passe jamais par le navigateur. Quand la session est créée, « Ouvrir dans Claude » l'ouvre dans sa propre fenêtre.
- Elle n'écrase jamais un fichier changé entre-temps : elle envoie à GitHub l'empreinte de la version lue, et GitHub refuse si le fichier a bougé.
- Les jetons sont gardés dans le navigateur de chaque appareil, et ne sont envoyés qu'à `api.github.com`.
- Elle prépare une session sur le PC : « Lancer sur le PC… » montre la demande pour une tâche et la copie dans le presse-papiers. Lucas la colle dans une nouvelle session de l'application de bureau Claude, case « Worktree » cochée. Aucune page ne peut démarrer elle-même une session sur le PC.
- « Sessions » montre les sessions du nuage et du PC, avec « Ouvrir dans Claude » quand le fichier d'état porte l'adresse de la session. Sur le PC, il faut que la session soit reliée par Remote Control.
- L'état d'une session arrive à chaque fin de tour, pas en direct.
- La branche principale fait foi : une branche n'ajoute que les fichiers qui n'y sont pas encore.

## Créer le jeton d'écriture

À faire par Lucas, une fois. Le même jeton peut servir sur chaque appareil.

1. Sur GitHub : photo du profil, Settings, Developer settings, Personal access tokens, Fine-grained tokens, Generate new token.
2. Resource owner : `Parim2`. Repository access : Only select repositories, puis `jeu-conception-pilotage` seulement.
3. Permissions, Repository permissions : Contents en Read and write, Pull requests en Read and write, Actions en Read and write (pour lancer une session). Metadata en lecture s'ajoute tout seul. Un jeton déjà créé se modifie au même endroit, sans changer sa valeur.
4. Generate token, puis copie-le.
5. Dans l'application, Réglages, champ « Jeton d'écriture », puis « Enregistrer et charger ». Le jeton de lecture devient facultatif : celui-ci sait lire aussi.

Quiconque obtient ce jeton peut modifier le dépôt de pilotage. Sur un appareil prêté ou perdu : « Oublier les jetons », ou supprime le jeton sur GitHub.

## Les fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | La page |
| `style.css` | L'apparence |
| `lib.js` | La lecture des fichiers du dépôt (tâches, questions), et les règles des dispositions : modules connus, dispositions d'origine, réparation d'une mémoire abîmée, couleurs d'un thème. Sans page ni réseau, donc facile à tester |
| `app.js` | Les appels à GitHub, l'écriture et l'affichage |
| `tests/test-lib.js` | Les essais de `lib.js`, avec Node : `node tests/test-lib.js` |
| `tests/test-page.js` | Les essais de la page entière dans Chromium piloté par Playwright, face à un faux GitHub : `node tests/test-page.js` |

Les essais n'utilisent que des données inventées : ce dépôt est public.

Aucune installation, aucune étape de construction : GitHub Pages sert les fichiers tels quels.

## Ce qu'elle lit dans le dépôt de pilotage

| Chemin | Affiché dans |
|---|---|
| `pilotage/taches.md` (branche principale) | Tâches |
| `pilotage/decisions-en-attente/*.md` (toutes les branches) | À décider |
| `pilotage/etat/<branche>.json` (chaque branche) | Sessions, du nuage et du PC |
| Les demandes de fusion ouvertes | Fusions |
| `pilotage/passations/*.md` (toutes les branches) | Passations |
| `pilotage/lecons/*.md` (branche principale) | Leçons |
| `pilotage/idees.md` (branche principale) | Idées |
| `pilotage/profils.md` (branche principale) | Les profils proposés par « Lancer… » |
| `pilotage/lancements.md` (branche principale) | « Ouvrir dans Claude », ou l'échec d'un lancement, sur chaque tâche |
| `pilotage/fiches/` (branche principale) | La fiche de chaque tâche et ses pièces jointes |

## La suite prévue

Le détail est dans `CAHIER-DES-CHARGES.md`. Toutes les parties sont construites. Restent les essais de Lucas, dont la première session du PC (partie 6).

La reprise après une fusion ne passe pas par l'application : c'est le programme GitHub « Reprendre après une fusion » du dépôt de pilotage. L'application montre la session lancée comme un lancement fait à la main.

## Ce qui a été vérifié

- La lecture, par Lucas dans son navigateur, sur le vrai dépôt.
- L'écriture, dans Chromium face à un faux GitHub : répondre, garder en réflexion, noter une idée, changer un état, accepter une fusion, et les refus quand un fichier ou une branche a changé entre-temps. Aussi sur un écran de téléphone simulé et en thème sombre.
- Les fonctions d'écriture de `lib.js`, sur le modèle de question et le fichier des tâches du vrai dépôt.

- Sur le vrai dépôt, par Lucas : noter une idée (ordinateur et téléphone), changer l'état d'une tâche (téléphone), accepter une fusion, et lancer une session puis l'ouvrir dans Claude (le 15 décembre 2026, profil `sonnet-moyen`).

- La fiche d'une tâche, dans Chromium face à un faux GitHub : le texte, les pièces jointes (envoi, réduction des photos, refus d'un fichier trop lourd, retrait), le renommage en un seul enregistrement, les refus quand la fiche ou la tâche a changé entre-temps. Aussi sur un téléphone simulé et en thème sombre.

- Le lancement d'une session, dans Chromium face à un faux GitHub : le choix du profil, la demande envoyée à GitHub Actions, « Ouvrir dans Claude », un refus de GitHub, un échec écrit par le programme. Aussi sur un téléphone simulé.

- Les modules et les dispositions, dans Chromium face à un faux GitHub : changer de disposition, ajouter, retirer, élargir et déplacer un module (à la souris et par les boutons), renommer, copier et supprimer une disposition, le thème d'un module, une fenêtre détachée qui lit GitHub, suit les réglages et se ferme. Aussi sur un téléphone simulé et en thème sombre.

- Les sessions du PC, dans Chromium face à un faux GitHub : « Sur le PC », « Ouvrir dans Claude », une adresse piégée ignorée, « Lancer sur le PC… » (copie, refus de copie, lecture seule). Aussi sur un téléphone simulé, en clair et en sombre. Le script d'état, face à un faux dépôt Git, dans le dépôt de pilotage.

## Ce qui n'a pas été vérifié

- Les modules et les dispositions dans le navigateur de Lucas : la fenêtre détachée dans Opera GX et sur le second écran, et le glisser au doigt sur un vrai téléphone.

- Sur le vrai dépôt : répondre à une question.
- Sur le vrai dépôt : la fiche d'une tâche (écrire, envoyer une photo, retirer, renommer), et une session qui la lit.
- Un lancement avec les profils autres que `sonnet-moyen` : ils sont prêts, mais aucun n'a encore servi.
- Une vraie session du PC : son fichier d'état, et l'adresse tirée de Remote Control.
