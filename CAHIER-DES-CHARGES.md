# Cahier des charges de l'application

Écrit le 6 décembre 2026, à la fin de la conversation de mise en place. Il dit ce qui reste à construire, dans quel ordre, et ce qui est sûr ou non.

## La décision de Lucas

On construit tout d'abord, et on teste ensuite. Chaque partie doit être écrite pour marcher du premier coup : pas de version à moitié faite, et tout ce qui n'a pas pu être vérifié est dit clairement.

Le 10 décembre 2026 : tout repose sur les abonnements Claude de Lucas. Pas d'API Claude facturée à part, pas de Managed Agents (des agents hébergés par Anthropic et facturés à l'usage), pas de relais payant (un petit serveur intermédiaire loué pour faire passer les appels). Pour la partie 2, le bouton « Lancer » crée une session, et « Ouvrir dans Claude » l'ouvre dans sa propre fenêtre de navigateur, que Lucas range où il veut, par exemple sur le second écran. La conversation avec la session ne se fait pas dans un module de l'application.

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

### L'écriture dans le dépôt (partie 1, livrée le 6 décembre 2026)

- Répondre à une question : choisir une option, ou « aucune » avec une note, ou la garder en réflexion (état `en_reflexion`, note seule). La réponse s'écrit dans « Réponse de Lucas » et « Notes de Lucas », et l'état passe à `repondue`.
- Noter une idée, à la fin de `pilotage/idees.md`.
- Changer l'état d'une tâche dans `pilotage/taches.md` : seule sa cellule change.
- Accepter une fusion, après une confirmation qui montre la description de la demande. La branche est supprimée si la case reste cochée.
- Un second jeton, « Jeton d'écriture », limité au dépôt de pilotage, avec Contents et Pull requests en lecture et écriture. Il sait lire aussi : seul, il suffit. Le téléphone a le droit d'écrire.
- Rien n'est écrasé sans le savoir : l'application envoie l'empreinte de la version lue. Si le fichier a changé, GitHub refuse, l'application relit et le dit.

Décisions de Lucas :

- Une réponse s'écrit sur la branche où se trouve la question. Si la question est sur la branche principale, elle s'écrit là.
- Une idée et un état de tâche s'écrivent directement sur la branche principale. C'est une exception réservée à Lucas, écrite dans les règles du dépôt de pilotage.

Dans le dépôt de pilotage, préparé sur la branche `application-ecriture` : le script d'état récupère la branche avant d'envoyer, sinon une réponse écrite par l'application bloquerait les envois de la session. Les règles et la commande `/decision` disent quoi faire d'une réponse.

Vérifié dans Chromium face à un faux GitHub, sur ordinateur, sur un téléphone simulé et en thème sombre.

Vérifié par Lucas sur le vrai dépôt :

- Le 6 décembre : noter une idée, depuis l'ordinateur et depuis le téléphone.
- Le 10 décembre : changer l'état d'une tâche, depuis le téléphone. Seule la case d'état a changé dans `pilotage/taches.md`.

Pas encore vérifié sur le vrai dépôt : répondre à une question (aucune n'attendait), accepter une fusion depuis l'application (les deux premières ont été fusionnées sur GitHub).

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

Livré : voir « Ce qui existe ». Restent deux essais sur le vrai dépôt : répondre à la première question posée par une session, et accepter la prochaine fusion depuis l'application.

### 2. Lancer une session par tâche

Un bouton « Lancer » sur chaque tâche, avec le choix du modèle et de l'effort.

- Moyen prévu : une tâche planifiée de Claude Code dotée d'un déclencheur par appel HTTP. L'appel reçoit un texte et renvoie l'identifiant et l'adresse de la session créée. Documentation : `https://code.claude.com/docs/en/routines`.
- Ce déclencheur est en aperçu de recherche. Jamais essayé avec un vrai jeton.
- Le texte envoyé est traité par Claude comme une donnée. La consigne enregistrée dans la tâche planifiée doit donc dire quoi faire du nom de tâche reçu.
- L'adresse renvoyée sert au bouton « Ouvrir dans Claude ». Elle est à garder avec l'état de la session.

Vérifié le 10 décembre 2026 dans la documentation (`https://code.claude.com/docs/en/routines` et `https://platform.claude.com/docs/en/api/claude-code/routines-fire`) :

- Le déclencheur se crée seulement sur le web, dans `claude.ai/code/routines` : ouvrir la tâche planifiée, ajouter un déclencheur « API », copier l'adresse d'appel, générer le jeton. Le jeton ne s'affiche qu'une fois. « Regenerate » le remplace, « Delete token » supprime le déclencheur. C'est un réglage du compte de Lucas : il le fait lui-même.
- L'appel : `POST https://api.anthropic.com/v1/claude_code/routines/{identifiant trig_…}/fire`, avec les en-têtes `Authorization: Bearer <jeton>` et `anthropic-version`, et un corps facultatif `{"text": "…"}` (65 536 caractères au plus).
- Le coût : les sessions lancées consomment l'abonnement Claude, comme une session ouverte à la main. Pas de facturation à part. Au-delà de la limite de l'abonnement, les lancements sont refusés, sauf si les crédits d'usage payants sont activés dans `claude.ai/settings/usage`.
- Les limites : 30 lancements par heure pour une tâche planifiée, 100 appels par heure pour le compte. Au-delà, l'appel échoue (erreur 429). Aucune limite par jour n'est écrite.
- Le statut : aperçu de recherche, interface expérimentale qui peut changer.
- La réponse : `claude_code_session_id` et `claude_code_session_url`, l'adresse de la session à ouvrir. L'appel rend la main dès la session créée. Chaque appel crée une nouvelle session : un appel répété lance deux sessions.
- Le modèle et l'effort se choisissent dans la tâche planifiée, pas dans l'appel. Le corps ne connaît que `text`. Pour plusieurs choix, il faut une tâche planifiée par couple modèle et effort, chacune avec son jeton.
- Le texte envoyé arrive dans la session comme une donnée, pas comme une consigne. La consigne enregistrée doit dire quoi en faire.
- Le jeton ne sert qu'à lancer cette tâche planifiée : il ne lit rien et n'ouvre pas le compte. Mais qui l'obtient peut lancer jusqu'à 30 sessions par heure et user l'abonnement.

Vérifié le 10 décembre 2026 par un appel sans jeton, qui ne peut rien lancer : le serveur refuse la demande préalable du navigateur (`OPTIONS`, réponse 405) et ne renvoie aucune autorisation CORS (la règle qui permet à une page d'un site d'appeler un autre site). **Une page servie par GitHub Pages ne peut donc pas appeler ce déclencheur directement.** Il faut un intermédiaire. Le choix est à faire avec Lucas.

Pas vérifié : l'essai dans un vrai navigateur (bloqué par le réseau de la session de vérification), et les réglages de GitHub Actions (droits du jeton, minutes gratuites), dont la documentation n'était pas joignable.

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
- Une branche fusionnée qui n'est pas supprimée reste affichée dans « Sessions ». Une fusion acceptée depuis l'application supprime la branche si la case reste cochée.
- Une question gardée en réflexion n'apparaît plus dans « Aujourd'hui », seulement dans « À décider ».
- Si l'application et une session modifient la même ligne d'un fichier en même temps, le script d'état annule la fusion et ne peut plus envoyer. La session doit réunir les deux versions à son tour suivant.
- Si un même fichier existe sur la branche principale et sur une branche, l'application montre celui de la branche principale.

### Résolus

- Sur l'ordinateur de Lucas, changer l'état d'une tâche échouait sans réponse de GitHub, alors que noter une idée passait, et que le même changement passait depuis le téléphone. La cause était le bloqueur de publicité d'Opera GX, qui coupait l'appel. Lucas l'a désactivé pour le site de l'application le 10 décembre 2026. L'application garde son explication en français du message d'échec (au lieu de « Failed to fetch ») : elle reste utile si un autre bloqueur coupe un appel.

## Comment vérifier sans navigateur

Les fonctions de `lib.js` se testent seules avec Node : `node tests/test-lib.js`. La page entière se teste dans Chromium piloté par Playwright, face à un faux GitHub : `node tests/test-page.js`. Les premières versions avaient été contrôlées dans un navigateur simulé (le paquet `jsdom`). Les essais n'utilisent que des données inventées.
