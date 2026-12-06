# Cahier des charges de l'application

Écrit le 6 décembre 2026, à la fin de la conversation de mise en place. Il dit ce qui reste à construire, dans quel ordre, et ce qui est sûr ou non.

## La décision de Lucas

On construit tout d'abord, et on teste ensuite. Chaque partie doit être écrite pour marcher du premier coup : pas de version à moitié faite, et tout ce qui n'a pas pu être vérifié est dit clairement.

## Le but

À terme, Lucas fait tout depuis l'application, ou le maximum faisable : voir, décider, noter, lancer le travail, accepter une fusion. Sur un écran, sur deux écrans, et en partie sur le téléphone. PC allumé ou non.

Ce qui restera hors de l'application :

- La conversation en direct avec une session, et ses demandes de permission. L'application ouvre la session dans Claude par un lien.
- Unreal, qui ne tourne que sur le PC.

## Ce qui existe

- La lecture du dépôt de pilotage : tâches, questions, sessions, fusions, passations, leçons.
- Un thème clair et un thème sombre, avec une luminosité réglable pour chacun.
- La mise à jour automatique : une vérification légère toutes les vingt secondes, une relecture seulement si quelque chose a bougé, et les éléments qui glissent vers leur place.

Vérifié par Lucas dans son navigateur, sur le vrai dépôt.

## Les règles à respecter

- Aucune installation et aucune étape de construction : des fichiers servis tels quels par GitHub Pages.
- Ce dépôt est public. Il ne contient jamais de donnée du projet, ni de jeton, ni d'adresse secrète.
- Tout texte venu du dépôt s'affiche comme du texte, jamais comme du code.
- Les jetons restent dans le navigateur de chaque appareil et ne partent que vers le service auquel ils servent.
- Aucun appel à Claude pour afficher ou surveiller : l'application ne doit rien coûter au repos.
- Accepter une fusion reste un geste de Lucas, confirmé à chaque fois.
- Les fichiers portent un numéro de version dans leur adresse (`?v=`), à augmenter à chaque livraison.
- Chaque livraison passe par une branche et une demande de fusion, avec ce qui a été vérifié et ce qui ne l'a pas été.

## Ce qui reste à construire

### 1. Écrire dans le dépôt

Depuis l'application : répondre à une question (choisir une option, ajouter une note, la garder en réflexion), noter une idée, changer l'état d'une tâche, accepter une fusion.

- Moyen : l'interface de GitHub pour écrire un fichier et pour fusionner. Il faut un second jeton, avec le droit d'écrire le contenu et les demandes de fusion, limité au dépôt de pilotage.
- La réponse à une question s'écrit dans les sections « Réponse de Lucas » et « Notes de Lucas » de son fichier, et son état passe à `repondue`.
- Une idée s'ajoute dans un fichier `pilotage/idees.md`, à créer.

À décider avec Lucas avant d'écrire le code :

- Où s'écrit une réponse quand la question est sur la branche d'une session : sur cette branche, ou ailleurs.
- Si l'application a le droit d'écrire directement sur la branche principale pour une idée ou un état de tâche. Les règles du dépôt de pilotage interdisent la branche principale aux sessions ; ici c'est Lucas lui-même qui écrit.

### 2. Lancer une session par tâche

Un bouton « Lancer » sur chaque tâche, avec le choix du modèle et de l'effort.

- Moyen prévu : une tâche planifiée de Claude Code dotée d'un déclencheur par appel HTTP. L'appel reçoit un texte et renvoie l'identifiant et l'adresse de la session créée. Documentation : `https://code.claude.com/docs/en/routines`.
- Ce déclencheur est en aperçu de recherche, avec une limite par heure. Jamais essayé.
- Le texte envoyé est traité par Claude comme une donnée. La consigne enregistrée dans la tâche planifiée doit donc dire quoi faire du nom de tâche reçu.
- L'adresse renvoyée sert au bouton « Ouvrir dans Claude ». Elle est à garder avec l'état de la session.

À vérifier en premier, car cela peut tout changer :

- Qu'un navigateur a le droit d'appeler ce déclencheur depuis une page web. Si ce n'est pas le cas, il faudra un relais.
- Comment choisir le modèle et l'effort au lancement : par la tâche planifiée, par plusieurs tâches planifiées, ou par la consigne.
- Le jeton du déclencheur est gardé dans le navigateur. Quiconque l'obtient peut lancer des sessions sur le compte de Lucas.

### 3. La reprise après une fusion

Quand Lucas accepte une fusion, la suite du travail repart seule.

- Moyen prévu : une tâche planifiée déclenchée par GitHub, sur l'événement « demande de fusion fermée » avec le filtre « fusionnée ». Elle lance une nouvelle session sur le dépôt de pilotage.
- Cette session lit la dernière passation. Elle ne continue que si la section « Suite après la fusion de cette note » nomme une tâche. Sinon elle s'arrête sans rien faire.
- C'est une nouvelle session, pas la même conversation.
- Ce déclencheur est en aperçu de recherche. Jamais essayé.

### 4. Les modules et les dispositions

- Chaque panneau est un module que Lucas place, agrandit ou retire.
- Des dispositions enregistrées, au moins trois : conception, construction, revue de la semaine.
- Un module peut se détacher dans sa propre fenêtre, pour le second écran.
- Le thème et la luminosité peuvent se choisir module par module.
- Sur le téléphone : la liste des questions, la lecture d'une question en entier avec toutes ses options, la réponse, et la note d'une idée.

Les maquettes : `https://claude.ai/artifact/TG4y2g9TQzePTE5dKb7qEP`.

### 5. Piloter les sessions du PC

Le plus lointain. Les sessions du PC n'écrivent pas de fichier d'état. Il faudra décider comment l'application les voit et les lance. La commande `claude` n'est pas installée dans le terminal du PC.

## Défauts connus

- Le script d'état crée un enregistrement par tour sur la branche de la session.
- L'identifiant de session du fichier d'état n'est pas celui de l'adresse de la session.
- Une branche fusionnée qui n'est pas supprimée reste affichée dans « Sessions ».
- Si un même fichier existe sur la branche principale et sur une branche, l'application montre celui de la branche principale.

## Comment vérifier sans navigateur

Les fonctions de `lib.js` se testent seules avec Node. La page entière se teste dans un navigateur simulé (le paquet `jsdom`), face à un faux GitHub : c'est ainsi que les premières versions ont été contrôlées avant d'être vues à l'écran.
